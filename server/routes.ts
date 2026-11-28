import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import PDFDocument from 'pdfkit';
import {
  clampString,
  createAuthMiddleware,
  hashPassword,
  isSafeAvatarUrl,
  isValidEmail,
  sanitizeUser,
  signAuthToken,
  verifyPassword,
  type AuthRequest,
} from './auth.ts';
import {
  generateAIText,
  isGeminiConfigured,
  resolveModel,
  streamAIChat,
  translateGeminiError,
} from './gemini.ts';
import {
  getPlanDailyLimit,
  getTodayUsageCount,
  mutateDb,
  readDb,
  recordActivity,
  recordUsage,
} from './store.ts';
import {
  AI_HUB_TOOLS,
  PROMPT_CATEGORIES,
  STUDIO_CONTENT_TYPES,
  WRITING_TONES,
  WRITING_TOOLS,
  type Conversation,
  type DocumentItem,
  type MindoraDatabase,
  type PromptItem,
} from './types.ts';

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: AuthRequest, res: Response, next: express.NextFunction) => {
    const key = req.user?.id || req.ip || 'anon';
    const now = Date.now();
    const existing = hits.get(key);
    if (!existing || existing.resetAt < now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (existing.count >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
    }
    existing.count += 1;
    next();
  };
}

function checkQuota(db: MindoraDatabase, userId: string): { allowed: boolean; used: number; limit: number } {
  const user = db.users.find((u) => u.id === userId);
  const limit = getPlanDailyLimit(user?.plan ?? 'free', db);
  const used = getTodayUsageCount(db, userId);
  return { allowed: used < limit, used, limit };
}

export function createApiRouter() {
  const router = express.Router();

  const { requireAuth, optionalAuth, requireAdmin } = createAuthMiddleware(async (id) =>
    readDb((db) => db.users.find((u) => u.id === id))
  );

  const aiRateLimit = createRateLimiter(45, 60_000);
  const authRateLimit = createRateLimiter(25, 60_000);

  // Health & Platform Metadata
  router.get('/health', async (_req: Request, res: Response) => {
    const stats = await readDb((db) => ({
      starterPrompts: db.prompts.filter((p) => p.isStarter).length,
      allowSignups: db.platformSettings.allowSignups,
    }));
    res.json({
      ok: true,
      geminiConfigured: isGeminiConfigured(),
      ...stats,
    });
  });

  // Public Catalog (Prompts starter/public + AI Tools list + Plans)
  router.get('/catalog', (_req: Request, res: Response) => {
    res.json({
      promptCategories: PROMPT_CATEGORIES,
      writingTools: WRITING_TOOLS,
      writingTones: WRITING_TONES,
      studioContentTypes: STUDIO_CONTENT_TYPES,
      aiTools: AI_HUB_TOOLS,
    });
  });

  // Newsletter
  router.post('/newsletter', authRateLimit, async (req: Request, res: Response) => {
    const email = clampString(req.body?.email, 254).toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    await mutateDb((db) => {
      if (!db.newsletter.some((n) => n.email === email)) {
        db.newsletter.push({
          id: crypto.randomUUID(),
          email,
          createdAt: new Date().toISOString(),
        });
      }
    });
    res.json({ ok: true, message: 'Subscribed to Mindora AI product updates.' });
  });

  // ======================== AUTHENTICATION ========================
  router.post('/auth/register', authRateLimit, async (req: Request, res: Response) => {
    const name = clampString(req.body?.name, 80);
    const email = clampString(req.body?.email, 254).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (name.length < 2) {
      return res.status(400).json({ error: 'Name must be at least 2 characters.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    }

    const allowSignups = await readDb((db) => db.platformSettings.allowSignups);
    if (!allowSignups) {
      return res.status(403).json({ error: 'New registrations are currently paused by the administrator.' });
    }

    const existing = await readDb((db) => db.users.find((u) => u.email === email));
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await hashPassword(password);
    const now = new Date().toISOString();

    const created = await mutateDb((db) => {
      const hasAdmin = db.users.some((u) => u.role === 'admin');
      const role: 'user' | 'admin' = !hasAdmin && db.users.length === 0 ? 'admin' : 'user';
      const userId = crypto.randomUUID();
      const user = {
        id: userId,
        name,
        email,
        passwordHash,
        role,
        status: 'active' as const,
        emailVerified: true,
        bio: '',
        jobTitle: '',
        avatarUrl: '',
        plan: 'free' as const,
        createdAt: now,
        lastActiveAt: now,
      };
      db.users.push(user);
      db.settings.push({
        userId,
        defaultModel: db.platformSettings.defaultModel,
        defaultTone: 'Professional',
        defaultLength: 'balanced',
        emailNotifications: true,
        compactSidebar: false,
      });

      // Starter workspace project so new users land in an organized workspace
      const projectId = crypto.randomUUID();
      db.projects.push({
        id: projectId,
        userId,
        name: 'My First Workspace',
        description: 'Default project for drafts, research notes, and saved AI outputs.',
        color: '#8B5CF6',
        createdAt: now,
        updatedAt: now,
      });
      recordActivity(db, userId, 'Created account', 'Mindora AI Workspace', 'account');
      return user;
    });

    const token = signAuthToken(created.id, created.role);
    const settings = await readDb((db) => db.settings.find((s) => s.userId === created.id));
    res.status(201).json({ token, user: sanitizeUser(created), settings });
  });

  router.post('/auth/login', authRateLimit, async (req: Request, res: Response) => {
    const email = clampString(req.body?.email, 254).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email) || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await readDb((db) => db.users.find((u) => u.email === email));
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (user.status === 'suspended') {
      return res.status(403).json({ error: 'This account has been suspended.' });
    }
    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    await mutateDb((db) => {
      const target = db.users.find((u) => u.id === user.id);
      if (target) target.lastActiveAt = new Date().toISOString();
    });

    const token = signAuthToken(user.id, user.role);
    const settings = await readDb((db) => db.settings.find((s) => s.userId === user.id));
    res.json({ token, user: sanitizeUser(user), settings });
  });

  router.post('/auth/logout', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  router.get('/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
    const settings = await readDb((db) => db.settings.find((s) => s.userId === req.user!.id));
    res.json({ user: req.user, settings });
  });

  router.patch('/auth/profile', requireAuth, async (req: AuthRequest, res: Response) => {
    const name = clampString(req.body?.name, 80);
    const bio = clampString(req.body?.bio, 400);
    const jobTitle = clampString(req.body?.jobTitle, 80);
    const avatarUrl = clampString(req.body?.avatarUrl, 500);

    if (name && name.length < 2) {
      return res.status(400).json({ error: 'Display name must be at least 2 characters.' });
    }
    if (!isSafeAvatarUrl(avatarUrl)) {
      return res.status(400).json({ error: 'Avatar URL must use http://, https://, or a built-in asset path.' });
    }

    const updated = await mutateDb((db) => {
      const user = db.users.find((u) => u.id === req.user!.id);
      if (!user) return null;
      if (name) user.name = name;
      user.bio = bio;
      user.jobTitle = jobTitle;
      user.avatarUrl = avatarUrl;
      user.lastActiveAt = new Date().toISOString();
      recordActivity(db, user.id, 'Updated profile', user.name, 'account');
      return sanitizeUser(user);
    });
    res.json({ user: updated });
  });

  router.patch('/auth/settings', requireAuth, async (req: AuthRequest, res: Response) => {
    const defaultModel = resolveModel(req.body?.defaultModel);
    const defaultTone = clampString(req.body?.defaultTone, 40) || 'Professional';
    const defaultLength =
      req.body?.defaultLength === 'concise' || req.body?.defaultLength === 'detailed'
        ? req.body.defaultLength
        : 'balanced';
    const emailNotifications = Boolean(req.body?.emailNotifications ?? true);
    const compactSidebar = Boolean(req.body?.compactSidebar ?? false);

    const updated = await mutateDb((db) => {
      let settings = db.settings.find((s) => s.userId === req.user!.id);
      if (!settings) {
        settings = {
          userId: req.user!.id,
          defaultModel,
          defaultTone,
          defaultLength,
          emailNotifications,
          compactSidebar,
        };
        db.settings.push(settings);
      } else {
        settings.defaultModel = defaultModel;
        settings.defaultTone = defaultTone;
        settings.defaultLength = defaultLength;
        settings.emailNotifications = emailNotifications;
        settings.compactSidebar = compactSidebar;
      }
      return settings;
    });
    res.json({ settings: updated });
  });

  router.post('/auth/change-password', requireAuth, async (req: AuthRequest, res: Response) => {
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
    }
    const user = await readDb((db) => db.users.find((u) => u.id === req.user!.id));
    if (!user || !(await verifyPassword(currentPassword, user.passwordHash))) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }
    const newHash = await hashPassword(newPassword);
    await mutateDb((db) => {
      const target = db.users.find((u) => u.id === user.id);
      if (target) target.passwordHash = newHash;
      recordActivity(db, user.id, 'Changed password', 'Account security', 'account');
    });
    res.json({ ok: true, message: 'Password updated successfully.' });
  });

  router.post('/auth/forgot-password', authRateLimit, async (req: Request, res: Response) => {
    const email = clampString(req.body?.email, 254).toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    const resetToken = crypto.randomBytes(16).toString('hex');
    const exists = await mutateDb((db) => {
      const user = db.users.find((u) => u.email === email);
      if (!user) return false;
      db.passwordResets = db.passwordResets.filter((r) => r.email !== email);
      db.passwordResets.push({
        token: resetToken,
        email,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      });
      return true;
    });
    res.json({
      ok: true,
      message: 'If an account matches that email, a reset token has been generated.',
      // Returned in local preview when SMTP is not configured
      previewResetToken: exists ? resetToken : undefined,
    });
  });

  router.post('/auth/reset-password', authRateLimit, async (req: Request, res: Response) => {
    const token = clampString(req.body?.token, 128);
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!token || newPassword.length < 8) {
      return res.status(400).json({ error: 'Valid reset token and password (8+ chars) are required.' });
    }
    const record = await readDb((db) => db.passwordResets.find((r) => r.token === token));
    if (!record || new Date(record.expiresAt).getTime() < Date.now()) {
      return res.status(400).json({ error: 'Reset token is invalid or expired.' });
    }
    const newHash = await hashPassword(newPassword);
    await mutateDb((db) => {
      const user = db.users.find((u) => u.email === record.email);
      if (user) user.passwordHash = newHash;
      db.passwordResets = db.passwordResets.filter((r) => r.token !== token);
    });
    res.json({ ok: true, message: 'Password has been reset. You can now sign in.' });
  });

  // ======================== DASHBOARD & USAGE ========================
  router.get('/dashboard', requireAuth, async (req: AuthRequest, res: Response) => {
    const data = await readDb((db) => {
      const uid = req.user!.id;
      const conversations = db.conversations
        .filter((c) => c.userId === uid)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const documents = db.documents
        .filter((d) => d.userId === uid)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const projects = db.projects
        .filter((p) => p.userId === uid)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const savedPromptsCount = db.prompts.filter(
        (p) => p.userId === uid || p.favoriteBy.includes(uid)
      ).length;
      const quota = checkQuota(db, uid);
      const totalRequests = db.usage.filter((u) => u.userId === uid).length;
      const activities = db.activities.filter((a) => a.userId === uid).slice(0, 12);

      // Tool breakdown for usage insights
      const toolCounts: Record<string, number> = {};
      for (const u of db.usage) {
        if (u.userId === uid) {
          toolCounts[u.toolName] = (toolCounts[u.toolName] ?? 0) + 1;
        }
      }

      return {
        stats: {
          conversationsCount: conversations.length,
          documentsCount: documents.length,
          projectsCount: projects.length,
          savedPromptsCount,
          todayUsage: quota.used,
          dailyLimit: quota.limit,
          totalRequests,
        },
        recentConversations: conversations.slice(0, 5),
        recentDocuments: documents.slice(0, 5).map(({ versions: _v, ...rest }) => rest),
        projects: projects.slice(0, 6),
        activities,
        toolCounts,
        geminiConfigured: isGeminiConfigured(),
      };
    });
    res.json(data);
  });

  router.get('/usage', requireAuth, async (req: AuthRequest, res: Response) => {
    const data = await readDb((db) => {
      const uid = req.user!.id;
      const quota = checkQuota(db, uid);
      const records = db.usage.filter((u) => u.userId === uid).slice(0, 50);
      return { quota, records, plan: req.user!.plan };
    });
    res.json(data);
  });

  // ======================== AI CHAT ASSISTANT ========================
  router.get('/chat/conversations', requireAuth, async (req: AuthRequest, res: Response) => {
    const items = await readDb((db) => {
      const convs = db.conversations
        .filter((c) => c.userId === req.user!.id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return convs.map((c) => {
        const msgs = db.messages.filter((m) => m.conversationId === c.id);
        return {
          ...c,
          messageCount: msgs.length,
          lastMessagePreview: msgs.length ? msgs[msgs.length - 1].content.slice(0, 110) : '',
        };
      });
    });
    res.json({ conversations: items });
  });

  router.get('/chat/conversations/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    const conv = await readDb((db) =>
      db.conversations.find((c) => c.id === req.params.id && c.userId === req.user!.id)
    );
    if (!conv) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }
    const messages = await readDb((db) =>
      db.messages
        .filter((m) => m.conversationId === conv.id)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    );
    res.json({ conversation: conv, messages });
  });

  router.post('/chat/conversations', requireAuth, async (req: AuthRequest, res: Response) => {
    const title = clampString(req.body?.title, 120) || 'New Conversation';
    const model = resolveModel(req.body?.model);
    const responseLength =
      req.body?.responseLength === 'concise' || req.body?.responseLength === 'detailed'
        ? req.body.responseLength
        : 'balanced';
    const creativity =
      req.body?.creativity === 'low' || req.body?.creativity === 'high'
        ? req.body.creativity
        : 'medium';
    const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId : null;

    const now = new Date().toISOString();
    const conv: Conversation = {
      id: crypto.randomUUID(),
      userId: req.user!.id,
      projectId,
      title,
      model,
      responseLength,
      creativity,
      createdAt: now,
      updatedAt: now,
    };

    await mutateDb((db) => {
      db.conversations.unshift(conv);
      recordActivity(db, req.user!.id, 'Started chat', conv.title, 'chat');
    });

    res.status(201).json({ conversation: conv, messages: [] });
  });

  router.patch('/chat/conversations/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    const updated = await mutateDb((db) => {
      const conv = db.conversations.find(
        (c) => c.id === req.params.id && c.userId === req.user!.id
      );
      if (!conv) return null;
      if (typeof req.body?.title === 'string') {
        const clean = clampString(req.body.title, 120);
        if (clean) conv.title = clean;
      }
      if (req.body?.model) conv.model = resolveModel(req.body.model);
      if (
        req.body?.responseLength === 'concise' ||
        req.body?.responseLength === 'balanced' ||
        req.body?.responseLength === 'detailed'
      ) {
        conv.responseLength = req.body.responseLength;
      }
      if (
        req.body?.creativity === 'low' ||
        req.body?.creativity === 'medium' ||
        req.body?.creativity === 'high'
      ) {
        conv.creativity = req.body.creativity;
      }
      if (req.body?.projectId !== undefined) {
        conv.projectId = typeof req.body.projectId === 'string' ? req.body.projectId : null;
      }
      conv.updatedAt = new Date().toISOString();
      return conv;
    });
    if (!updated) return res.status(404).json({ error: 'Conversation not found.' });
    res.json({ conversation: updated });
  });

  router.delete('/chat/conversations/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    const deleted = await mutateDb((db) => {
      const idx = db.conversations.findIndex(
        (c) => c.id === req.params.id && c.userId === req.user!.id
      );
      if (idx === -1) return false;
      db.conversations.splice(idx, 1);
      db.messages = db.messages.filter((m) => m.conversationId !== req.params.id);
      return true;
    });
    if (!deleted) return res.status(404).json({ error: 'Conversation not found.' });
    res.json({ ok: true });
  });

  router.delete('/chat/conversations/:id/messages', requireAuth, async (req: AuthRequest, res: Response) => {
    const cleared = await mutateDb((db) => {
      const conv = db.conversations.find(
        (c) => c.id === req.params.id && c.userId === req.user!.id
      );
      if (!conv) return false;
      db.messages = db.messages.filter((m) => m.conversationId !== conv.id);
      conv.updatedAt = new Date().toISOString();
      return true;
    });
    if (!cleared) return res.status(404).json({ error: 'Conversation not found.' });
    res.json({ ok: true });
  });

  // Streaming SSE endpoint for Chat messages
  router.post('/chat/conversations/:id/send', requireAuth, aiRateLimit, async (req: AuthRequest, res: Response) => {
    const prompt = clampString(req.body?.message, 12000);
    if (!prompt) {
      return res.status(400).json({ error: 'Message content cannot be empty.' });
    }

    const state = await readDb((db) => {
      const conv = db.conversations.find(
        (c) => c.id === req.params.id && c.userId === req.user!.id
      );
      if (!conv) return { error: 'Conversation not found.', status: 404 as const };
      const quota = checkQuota(db, req.user!.id);
      if (!quota.allowed) {
        return {
          error: `Daily AI request limit reached (${quota.used}/${quota.limit}).`,
          status: 429 as const,
        };
      }
      const history = db.messages
        .filter((m) => m.conversationId === conv.id)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((m) => ({ role: m.role, content: m.content }));
      return { conv, history };
    });

    if ('error' in state && typeof state.error === 'string') {
      return res.status(state.status ?? 400).json({ error: state.error });
    }

    const { conv, history } = state as { conv: Conversation; history: Array<{ role: 'user' | 'assistant'; content: string }> };
    const model = resolveModel(req.body?.model ?? conv.model);
    const responseLength =
      req.body?.responseLength === 'concise' || req.body?.responseLength === 'detailed'
        ? req.body.responseLength
        : conv.responseLength;
    const creativity =
      req.body?.creativity === 'low' || req.body?.creativity === 'high'
        ? req.body.creativity
        : conv.creativity;

    const userMsgId = crypto.randomUUID();
    const userNow = new Date().toISOString();

    await mutateDb((db) => {
      db.messages.push({
        id: userMsgId,
        conversationId: conv.id,
        role: 'user',
        content: prompt,
        model,
        tokensEstimated: Math.ceil(prompt.length / 4),
        createdAt: userNow,
      });
      const targetConv = db.conversations.find((c) => c.id === conv.id);
      if (targetConv) {
        targetConv.model = model;
        targetConv.responseLength = responseLength;
        targetConv.creativity = creativity;
        targetConv.updatedAt = userNow;
      }
    });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const { fullText, model: usedModel } = await streamAIChat({
        history,
        message: prompt,
        model,
        responseLength,
        creativity,
        onChunk: (delta) => {
          sendEvent('chunk', { delta });
        },
      });

      const assistantMsgId = crypto.randomUUID();
      const assistantNow = new Date().toISOString();
      let newTitle = conv.title;

      // Auto-generate clean conversation title on first turn
      if (history.length === 0 && (conv.title === 'New Conversation' || conv.title.startsWith('New '))) {
        try {
          const titleRes = await generateAIText({
            prompt: `Create a concise 3-to-6 word title (no quotes, no punctuation at end) summarizing this user message:\n\n${prompt.slice(0, 400)}`,
            model: 'gemini-3.1-flash-lite',
            creativity: 'low',
          });
          newTitle = titleRes.text.replace(/^["']|["']$/g, '').slice(0, 80) || conv.title;
        } catch {
          newTitle = prompt.slice(0, 48) + (prompt.length > 48 ? '...' : '');
        }
      }

      await mutateDb((db) => {
        db.messages.push({
          id: assistantMsgId,
          conversationId: conv.id,
          role: 'assistant',
          content: fullText,
          model: usedModel,
          tokensEstimated: Math.ceil(fullText.length / 4),
          createdAt: assistantNow,
        });
        const targetConv = db.conversations.find((c) => c.id === conv.id);
        if (targetConv) {
          targetConv.title = newTitle;
          targetConv.updatedAt = assistantNow;
        }
        recordUsage(db, {
          userId: req.user!.id,
          feature: 'chat',
          toolName: 'AI Chat Assistant',
          model: usedModel,
          promptChars: prompt.length,
          responseChars: fullText.length,
          status: 'success',
        });
      });

      sendEvent('done', {
        userMessageId: userMsgId,
        assistantMessageId: assistantMsgId,
        title: newTitle,
        content: fullText,
        model: usedModel,
      });
      res.end();
    } catch (err) {
      const translated = translateGeminiError(err);
      await mutateDb((db) => {
        recordUsage(db, {
          userId: req.user!.id,
          feature: 'chat',
          toolName: 'AI Chat Assistant',
          model,
          promptChars: prompt.length,
          responseChars: 0,
          status: 'error',
          errorMessage: translated.message,
        });
      });
      sendEvent('error', { error: translated.message, code: translated.code });
      res.end();
    }
  });

  // Regenerate last assistant response
  router.post('/chat/conversations/:id/regenerate', requireAuth, aiRateLimit, async (req: AuthRequest, res: Response) => {
    const state = await readDb((db) => {
      const conv = db.conversations.find(
        (c) => c.id === req.params.id && c.userId === req.user!.id
      );
      if (!conv) return { error: 'Conversation not found.', status: 404 as const };
      const quota = checkQuota(db, req.user!.id);
      if (!quota.allowed) {
        return { error: `Daily AI request limit reached (${quota.used}/${quota.limit}).`, status: 429 as const };
      }
      const msgs = db.messages
        .filter((m) => m.conversationId === conv.id)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return { conv, msgs };
    });

    if ('error' in state && typeof state.error === 'string') {
      return res.status(state.status ?? 400).json({ error: state.error });
    }

    const { conv, msgs } = state as { conv: Conversation; msgs: Array<{ id: string; role: 'user' | 'assistant'; content: string }> };
    if (msgs.length === 0) {
      return res.status(400).json({ error: 'No messages to regenerate.' });
    }

    const withoutLastAssistant =
      msgs[msgs.length - 1].role === 'assistant' ? msgs.slice(0, -1) : msgs;
    const lastUser = [...withoutLastAssistant].reverse().find((m) => m.role === 'user');
    if (!lastUser) {
      return res.status(400).json({ error: 'No user prompt found to regenerate from.' });
    }
    const historyBeforeLast = withoutLastAssistant
      .slice(0, -1)
      .map((m) => ({ role: m.role, content: m.content }));

    try {
      let fullText = '';
      const result = await streamAIChat({
        history: historyBeforeLast,
        message: lastUser.content,
        model: conv.model,
        responseLength: conv.responseLength,
        creativity: conv.creativity,
        onChunk: (delta) => {
          fullText += delta;
        },
      });
      fullText = result.fullText;

      const newMsg = await mutateDb((db) => {
        if (msgs[msgs.length - 1].role === 'assistant') {
          const dropId = msgs[msgs.length - 1].id;
          db.messages = db.messages.filter((m) => m.id !== dropId);
        }
        const created = {
          id: crypto.randomUUID(),
          conversationId: conv.id,
          role: 'assistant' as const,
          content: fullText,
          model: result.model,
          tokensEstimated: Math.ceil(fullText.length / 4),
          createdAt: new Date().toISOString(),
        };
        db.messages.push(created);
        recordUsage(db, {
          userId: req.user!.id,
          feature: 'chat',
          toolName: 'AI Chat Regenerate',
          model: result.model,
          promptChars: lastUser.content.length,
          responseChars: fullText.length,
          status: 'success',
        });
        return created;
      });

      res.json({ message: newMsg });
    } catch (err) {
      const translated = translateGeminiError(err);
      res.status(translated.status).json({ error: translated.message, code: translated.code });
    }
  });

  // ======================== AI WRITING ASSISTANT ========================
  router.post('/writing/generate', requireAuth, aiRateLimit, async (req: AuthRequest, res: Response) => {
    const tool = clampString(req.body?.tool, 80) || 'Blog Writer';
    const topic = clampString(req.body?.topic, 2000);
    const keywords = clampString(req.body?.keywords, 300);
    const audience = clampString(req.body?.audience, 200);
    const purpose = clampString(req.body?.purpose, 300);
    const tone = clampString(req.body?.tone, 40) || 'Professional';
    const language = clampString(req.body?.language, 40) || 'English';
    const length = clampString(req.body?.length, 40) || 'Medium (500-800 words)';
    const instructions = clampString(req.body?.instructions, 1500);
    const model = resolveModel(req.body?.model);

    if (!topic) {
      return res.status(400).json({ error: 'Please provide a topic or brief for the writing assistant.' });
    }

    const quota = await readDb((db) => checkQuota(db, req.user!.id));
    if (!quota.allowed) {
      return res.status(429).json({ error: `Daily AI limit reached (${quota.used}/${quota.limit}).` });
    }

    const prompt = [
      `Writing Tool: ${tool}`,
      `Topic / Brief: ${topic}`,
      keywords ? `Keywords to weave naturally: ${keywords}` : '',
      audience ? `Target Audience: ${audience}` : '',
      purpose ? `Content Purpose: ${purpose}` : '',
      `Tone: ${tone}`,
      `Language: ${language}`,
      `Target Length: ${length}`,
      instructions ? `Special Instructions: ${instructions}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const systemInstruction = `You are an expert editorial writer and content strategist inside Mindora AI. Produce clean, publication-ready ${tool} output in ${language} using a ${tone} tone. Format with crisp Markdown headings where appropriate, zero filler disclaimers.`;

    try {
      const result = await generateAIText({ prompt, systemInstruction, model });
      await mutateDb((db) => {
        recordUsage(db, {
          userId: req.user!.id,
          feature: 'writing',
          toolName: tool,
          model: result.model,
          promptChars: prompt.length,
          responseChars: result.text.length,
          status: 'success',
        });
        recordActivity(db, req.user!.id, `Generated ${tool}`, topic.slice(0, 60), 'document');
      });
      res.json({ content: result.text, model: result.model });
    } catch (err) {
      const translated = translateGeminiError(err);
      await mutateDb((db) => {
        recordUsage(db, {
          userId: req.user!.id,
          feature: 'writing',
          toolName: tool,
          model,
          promptChars: prompt.length,
          responseChars: 0,
          status: 'error',
          errorMessage: translated.message,
        });
      });
      res.status(translated.status).json({ error: translated.message, code: translated.code });
    }
  });

  router.post('/writing/transform', requireAuth, aiRateLimit, async (req: AuthRequest, res: Response) => {
    const action = clampString(req.body?.action, 40);
    const content = clampString(req.body?.content, 16000);
    const targetTone = clampString(req.body?.tone, 40) || 'Professional';
    const targetLanguage = clampString(req.body?.language, 40) || 'Spanish';
    const model = resolveModel(req.body?.model);

    if (!content) {
      return res.status(400).json({ error: 'Provide text to transform.' });
    }

    const quota = await readDb((db) => checkQuota(db, req.user!.id));
    if (!quota.allowed) {
      return res.status(429).json({ error: `Daily AI limit reached (${quota.used}/${quota.limit}).` });
    }

    const actionMap: Record<string, string> = {
      rewrite: 'Rewrite this text for stronger clarity, flow, and impact while preserving its core meaning.',
      grammar: 'Correct all grammar, punctuation, syntax, and readability issues while keeping the author voice intact.',
      shorten: 'Condense this text by ~40% into sharper, punchier prose without losing key arguments.',
      expand: 'Expand this text with richer supporting detail, concrete transitions, and depth.',
      tone: `Adapt this text to a ${targetTone} tone while preserving every factual point.`,
      translate: `Translate this text accurately and idiomatically into ${targetLanguage}, preserving formatting.`,
    };

    const instruction = actionMap[action] ?? actionMap.rewrite;

    try {
      const result = await generateAIText({
        prompt: `${instruction}\n\n---\n${content}`,
        systemInstruction: 'You are a senior editor. Return only the improved text cleanly formatted in Markdown without meta commentary.',
        model,
      });
      await mutateDb((db) => {
        recordUsage(db, {
          userId: req.user!.id,
          feature: 'writing',
          toolName: `Transform: ${action}`,
          model: result.model,
          promptChars: content.length,
          responseChars: result.text.length,
          status: 'success',
        });
      });
      res.json({ content: result.text, model: result.model });
    } catch (err) {
      const translated = translateGeminiError(err);
      res.status(translated.status).json({ error: translated.message, code: translated.code });
    }
  });

  // ======================== PROMPT LIBRARY ========================
  router.get('/prompts', optionalAuth, async (req: AuthRequest, res: Response) => {
    const uid = req.user?.id;
    const prompts = await readDb((db) =>
      db.prompts
        .filter((p) => p.isStarter || (uid && p.userId === uid))
        .map((p) => {
          const ratingValues = Object.values(p.ratings);
          const avgRating =
            ratingValues.length > 0
              ? Number((ratingValues.reduce((a, b) => a + b, 0) / ratingValues.length).toFixed(1))
              : 0;
          return {
            ...p,
            avgRating,
            ratingCount: ratingValues.length,
            isFavorite: uid ? p.favoriteBy.includes(uid) : false,
            userRating: uid ? p.ratings[uid] ?? 0 : 0,
            isOwned: Boolean(uid && p.userId === uid),
          };
        })
    );
    res.json({ prompts, categories: PROMPT_CATEGORIES });
  });

  router.post('/prompts', requireAuth, async (req: AuthRequest, res: Response) => {
    const title = clampString(req.body?.title, 120);
    const category = clampString(req.body?.category, 60) || 'Productivity';
    const description = clampString(req.body?.description, 400);
    const template = clampString(req.body?.template, 4000);
    const intendedUse = clampString(req.body?.intendedUse, 300);
    const exampleInput = clampString(req.body?.exampleInput, 400);
    const expectedOutput = clampString(req.body?.expectedOutput, 400);
    const collectionName = clampString(req.body?.collectionName, 80) || 'Personal Collection';

    if (!title || !template) {
      return res.status(400).json({ error: 'Prompt title and template are required.' });
    }

    const now = new Date().toISOString();
    const created: PromptItem = {
      id: crypto.randomUUID(),
      userId: req.user!.id,
      isStarter: false,
      title,
      category,
      description,
      template,
      intendedUse,
      exampleInput,
      expectedOutput,
      collectionName,
      ratings: {},
      favoriteBy: [],
      createdAt: now,
      updatedAt: now,
    };

    await mutateDb((db) => {
      db.prompts.unshift(created);
      recordActivity(db, req.user!.id, 'Created prompt', created.title, 'prompt');
    });

    res.status(201).json({
      prompt: {
        ...created,
        avgRating: 0,
        ratingCount: 0,
        isFavorite: false,
        userRating: 0,
        isOwned: true,
      },
    });
  });

  router.patch('/prompts/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    const updated = await mutateDb((db) => {
      const prompt = db.prompts.find((p) => p.id === req.params.id && p.userId === req.user!.id);
      if (!prompt) return null;
      if (typeof req.body?.title === 'string') prompt.title = clampString(req.body.title, 120) || prompt.title;
      if (typeof req.body?.category === 'string') prompt.category = clampString(req.body.category, 60) || prompt.category;
      if (typeof req.body?.description === 'string') prompt.description = clampString(req.body.description, 400);
      if (typeof req.body?.template === 'string') prompt.template = clampString(req.body.template, 4000) || prompt.template;
      if (typeof req.body?.intendedUse === 'string') prompt.intendedUse = clampString(req.body.intendedUse, 300);
      if (typeof req.body?.exampleInput === 'string') prompt.exampleInput = clampString(req.body.exampleInput, 400);
      if (typeof req.body?.expectedOutput === 'string') prompt.expectedOutput = clampString(req.body.expectedOutput, 400);
      if (typeof req.body?.collectionName === 'string') prompt.collectionName = clampString(req.body.collectionName, 80) || prompt.collectionName;
      prompt.updatedAt = new Date().toISOString();
      return prompt;
    });
    if (!updated) return res.status(404).json({ error: 'Personal prompt not found.' });
    res.json({ prompt: updated });
  });

  router.delete('/prompts/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    const removed = await mutateDb((db) => {
      const idx = db.prompts.findIndex((p) => p.id === req.params.id && p.userId === req.user!.id);
      if (idx === -1) return false;
      db.prompts.splice(idx, 1);
      return true;
    });
    if (!removed) return res.status(404).json({ error: 'Personal prompt not found.' });
    res.json({ ok: true });
  });

  router.post('/prompts/:id/favorite', requireAuth, async (req: AuthRequest, res: Response) => {
    const result = await mutateDb((db) => {
      const prompt = db.prompts.find(
        (p) => p.id === req.params.id && (p.isStarter || p.userId === req.user!.id)
      );
      if (!prompt) return null;
      const uid = req.user!.id;
      const exists = prompt.favoriteBy.includes(uid);
      if (exists) {
        prompt.favoriteBy = prompt.favoriteBy.filter((id) => id !== uid);
      } else {
        prompt.favoriteBy.push(uid);
      }
      return { isFavorite: !exists };
    });
    if (!result) return res.status(404).json({ error: 'Prompt not found.' });
    res.json(result);
  });

  router.post('/prompts/:id/rate', requireAuth, async (req: AuthRequest, res: Response) => {
    const score = Number(req.body?.rating);
    if (!Number.isInteger(score) || score < 1 || score > 5) {
      return res.status(400).json({ error: 'Rating must be an integer between 1 and 5.' });
    }
    const result = await mutateDb((db) => {
      const prompt = db.prompts.find(
        (p) => p.id === req.params.id && (p.isStarter || p.userId === req.user!.id)
      );
      if (!prompt) return null;
      prompt.ratings[req.user!.id] = score;
      const vals = Object.values(prompt.ratings);
      const avgRating = Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1));
      return { avgRating, ratingCount: vals.length, userRating: score };
    });
    if (!result) return res.status(404).json({ error: 'Prompt not found.' });
    res.json(result);
  });

  router.post('/prompts/run', requireAuth, aiRateLimit, async (req: AuthRequest, res: Response) => {
    const filledPrompt = clampString(req.body?.prompt, 8000);
    const title = clampString(req.body?.title, 120) || 'Custom Prompt';
    const model = resolveModel(req.body?.model);
    if (!filledPrompt) {
      return res.status(400).json({ error: 'Prompt text is required.' });
    }
    const quota = await readDb((db) => checkQuota(db, req.user!.id));
    if (!quota.allowed) {
      return res.status(429).json({ error: `Daily AI limit reached (${quota.used}/${quota.limit}).` });
    }
    try {
      const result = await generateAIText({
        prompt: filledPrompt,
        systemInstruction: 'You are Mindora AI. Follow the user prompt accurately and format the output cleanly in Markdown.',
        model,
      });
      await mutateDb((db) => {
        recordUsage(db, {
          userId: req.user!.id,
          feature: 'prompt',
          toolName: `Prompt: ${title}`,
          model: result.model,
          promptChars: filledPrompt.length,
          responseChars: result.text.length,
          status: 'success',
        });
      });
      res.json({ output: result.text, model: result.model });
    } catch (err) {
      const translated = translateGeminiError(err);
      res.status(translated.status).json({ error: translated.message, code: translated.code });
    }
  });

  // ======================== CONTENT CREATION STUDIO & DOCUMENTS ========================
  router.get('/documents', requireAuth, async (req: AuthRequest, res: Response) => {
    const docs = await readDb((db) =>
      db.documents
        .filter((d) => d.userId === req.user!.id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    );
    res.json({ documents: docs });
  });

  router.post('/documents', requireAuth, async (req: AuthRequest, res: Response) => {
    const title = clampString(req.body?.title, 160) || 'Untitled Document';
    const contentType = clampString(req.body?.contentType, 60) || 'Blog Post';
    const content = typeof req.body?.content === 'string' ? req.body.content.slice(0, 120000) : '';
    const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId : null;
    const folderId = typeof req.body?.folderId === 'string' ? req.body.folderId : null;

    const now = new Date().toISOString();
    const doc: DocumentItem = {
      id: crypto.randomUUID(),
      userId: req.user!.id,
      projectId,
      folderId,
      title,
      contentType,
      content,
      wordCount: countWords(content),
      versions: content
        ? [{ id: crypto.randomUUID(), content, savedAt: now, note: 'Initial draft' }]
        : [],
      createdAt: now,
      updatedAt: now,
    };

    await mutateDb((db) => {
      db.documents.unshift(doc);
      recordActivity(db, req.user!.id, 'Saved document', doc.title, 'document');
    });

    res.status(201).json({ document: doc });
  });

  router.patch('/documents/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    const createSnapshot = Boolean(req.body?.createSnapshot);
    const snapshotNote = clampString(req.body?.snapshotNote, 80) || 'Manual checkpoint';

    const updated = await mutateDb((db) => {
      const doc = db.documents.find((d) => d.id === req.params.id && d.userId === req.user!.id);
      if (!doc) return null;
      if (typeof req.body?.title === 'string') {
        doc.title = clampString(req.body.title, 160) || doc.title;
      }
      if (typeof req.body?.contentType === 'string') {
        doc.contentType = clampString(req.body.contentType, 60) || doc.contentType;
      }
      if (req.body?.projectId !== undefined) {
        doc.projectId = typeof req.body.projectId === 'string' ? req.body.projectId : null;
      }
      if (req.body?.folderId !== undefined) {
        doc.folderId = typeof req.body.folderId === 'string' ? req.body.folderId : null;
      }
      if (typeof req.body?.content === 'string') {
        const nextContent = req.body.content.slice(0, 120000);
        if (createSnapshot && nextContent !== doc.content) {
          doc.versions.unshift({
            id: crypto.randomUUID(),
            content: nextContent,
            savedAt: new Date().toISOString(),
            note: snapshotNote,
          });
          if (doc.versions.length > 25) doc.versions = doc.versions.slice(0, 25);
        }
        doc.content = nextContent;
        doc.wordCount = countWords(nextContent);
      }
      doc.updatedAt = new Date().toISOString();
      return doc;
    });

    if (!updated) return res.status(404).json({ error: 'Document not found.' });
    res.json({ document: updated });
  });

  router.post('/documents/:id/duplicate', requireAuth, async (req: AuthRequest, res: Response) => {
    const copy = await mutateDb((db) => {
      const source = db.documents.find((d) => d.id === req.params.id && d.userId === req.user!.id);
      if (!source) return null;
      const now = new Date().toISOString();
      const dup: DocumentItem = {
        ...source,
        id: crypto.randomUUID(),
        title: `${source.title} (Copy)`.slice(0, 160),
        versions: [
          { id: crypto.randomUUID(), content: source.content, savedAt: now, note: 'Duplicated draft' },
        ],
        createdAt: now,
        updatedAt: now,
      };
      db.documents.unshift(dup);
      return dup;
    });
    if (!copy) return res.status(404).json({ error: 'Document not found.' });
    res.status(201).json({ document: copy });
  });

  router.post('/documents/:id/restore', requireAuth, async (req: AuthRequest, res: Response) => {
    const versionId = clampString(req.body?.versionId, 80);
    const updated = await mutateDb((db) => {
      const doc = db.documents.find((d) => d.id === req.params.id && d.userId === req.user!.id);
      if (!doc) return null;
      const version = doc.versions.find((v) => v.id === versionId);
      if (!version) return 'VERSION_NOT_FOUND' as const;
      doc.versions.unshift({
        id: crypto.randomUUID(),
        content: doc.content,
        savedAt: new Date().toISOString(),
        note: 'Before restore',
      });
      doc.content = version.content;
      doc.wordCount = countWords(version.content);
      doc.updatedAt = new Date().toISOString();
      return doc;
    });
    if (!updated) return res.status(404).json({ error: 'Document not found.' });
    if (updated === 'VERSION_NOT_FOUND') return res.status(404).json({ error: 'Version not found.' });
    res.json({ document: updated });
  });

  router.delete('/documents/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    const removed = await mutateDb((db) => {
      const idx = db.documents.findIndex((d) => d.id === req.params.id && d.userId === req.user!.id);
      if (idx === -1) return false;
      db.documents.splice(idx, 1);
      return true;
    });
    if (!removed) return res.status(404).json({ error: 'Document not found.' });
    res.json({ ok: true });
  });

  router.post('/documents/:id/assist', requireAuth, aiRateLimit, async (req: AuthRequest, res: Response) => {
    const doc = await readDb((db) =>
      db.documents.find((d) => d.id === req.params.id && d.userId === req.user!.id)
    );
    if (!doc) return res.status(404).json({ error: 'Document not found.' });

    const mode = clampString(req.body?.mode, 40) || 'continue';
    const promptInput = clampString(req.body?.content, 16000) || doc.content;
    const model = resolveModel(req.body?.model);

    const quota = await readDb((db) => checkQuota(db, req.user!.id));
    if (!quota.allowed) {
      return res.status(429).json({ error: `Daily AI limit reached (${quota.used}/${quota.limit}).` });
    }

    const modePrompt =
      mode === 'polish'
        ? 'Refine and polish the following draft for clarity, rhythm, and executive readability.'
        : mode === 'expand'
          ? 'Expand the following draft with deeper insights, clear examples, and structured sections.'
          : mode === 'outline'
            ? `Create a comprehensive structured outline for a ${doc.contentType} titled "${doc.title}".`
            : 'Continue writing seamlessly from where the following draft ends, matching its tone and formatting.';

    try {
      const result = await generateAIText({
        prompt: `${modePrompt}\n\nDocument Title: ${doc.title}\nType: ${doc.contentType}\n\n${promptInput}`,
        systemInstruction: 'You are an editorial co-writer in Mindora Content Studio. Return clean Markdown prose without meta chatter.',
        model,
      });
      await mutateDb((db) => {
        recordUsage(db, {
          userId: req.user!.id,
          feature: 'studio',
          toolName: `Studio Assist (${mode})`,
          model: result.model,
          promptChars: promptInput.length,
          responseChars: result.text.length,
          status: 'success',
        });
      });
      res.json({ suggestion: result.text, model: result.model });
    } catch (err) {
      const translated = translateGeminiError(err);
      res.status(translated.status).json({ error: translated.message, code: translated.code });
    }
  });

  router.get('/documents/:id/export/txt', requireAuth, async (req: AuthRequest, res: Response) => {
    const doc = await readDb((db) =>
      db.documents.find((d) => d.id === req.params.id && d.userId === req.user!.id)
    );
    if (!doc) return res.status(404).json({ error: 'Document not found.' });

    const safeName = doc.title.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 60) || 'mindora_document';
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.txt"`);
    res.send(`${doc.title}\nType: ${doc.contentType}\nWords: ${doc.wordCount}\nUpdated: ${doc.updatedAt}\n\n${doc.content}`);
  });

  router.get('/documents/:id/export/pdf', requireAuth, async (req: AuthRequest, res: Response) => {
    const doc = await readDb((db) =>
      db.documents.find((d) => d.id === req.params.id && d.userId === req.user!.id)
    );
    if (!doc) return res.status(404).json({ error: 'Document not found.' });

    const safeName = doc.title.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 60) || 'mindora_document';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pdf"`);

    const pdf = new PDFDocument({ margin: 56, size: 'A4' });
    pdf.pipe(res);

    pdf.fontSize(10).fillColor('#6D28D9').text('MINDORA AI · CONTENT STUDIO');
    pdf.moveDown(0.35);
    pdf.fontSize(20).fillColor('#111827').text(doc.title);
    pdf.moveDown(0.25);
    pdf
      .fontSize(10)
      .fillColor('#6B7280')
      .text(`${doc.contentType}  ·  ${doc.wordCount} words  ·  Exported ${new Date().toLocaleDateString()}`);
    pdf.moveDown(1);
    pdf
      .moveTo(56, pdf.y)
      .lineTo(539, pdf.y)
      .strokeColor('#E5E7EB')
      .stroke();
    pdf.moveDown(1);

    const cleanBody = doc.content
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/`{1,3}/g, '');

    pdf.fontSize(11).fillColor('#1F2937').text(cleanBody || '(Empty document)', {
      lineGap: 5,
      align: 'left',
    });

    pdf.end();
  });

  // ======================== WORKSPACE, PROJECTS & FOLDERS ========================
  router.get('/workspace', requireAuth, async (req: AuthRequest, res: Response) => {
    const data = await readDb((db) => {
      const uid = req.user!.id;
      const projects = db.projects
        .filter((p) => p.userId === uid)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const folders = db.folders.filter((f) => f.userId === uid);
      const documents = db.documents
        .filter((d) => d.userId === uid)
        .map(({ versions: _v, ...rest }) => rest);
      const conversations = db.conversations.filter((c) => c.userId === uid);
      const prompts = db.prompts.filter((p) => p.userId === uid || p.favoriteBy.includes(uid));
      return { projects, folders, documents, conversations, prompts };
    });
    res.json(data);
  });

  router.post('/projects', requireAuth, async (req: AuthRequest, res: Response) => {
    const name = clampString(req.body?.name, 100);
    const description = clampString(req.body?.description, 300);
    const color = clampString(req.body?.color, 20) || '#8B5CF6';
    if (!name) return res.status(400).json({ error: 'Project name is required.' });

    const now = new Date().toISOString();
    const project = {
      id: crypto.randomUUID(),
      userId: req.user!.id,
      name,
      description,
      color,
      createdAt: now,
      updatedAt: now,
    };
    await mutateDb((db) => {
      db.projects.unshift(project);
      recordActivity(db, req.user!.id, 'Created project', project.name, 'project');
    });
    res.status(201).json({ project });
  });

  router.patch('/projects/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    const updated = await mutateDb((db) => {
      const proj = db.projects.find((p) => p.id === req.params.id && p.userId === req.user!.id);
      if (!proj) return null;
      if (typeof req.body?.name === 'string') proj.name = clampString(req.body.name, 100) || proj.name;
      if (typeof req.body?.description === 'string') proj.description = clampString(req.body.description, 300);
      if (typeof req.body?.color === 'string') proj.color = clampString(req.body.color, 20) || proj.color;
      proj.updatedAt = new Date().toISOString();
      return proj;
    });
    if (!updated) return res.status(404).json({ error: 'Project not found.' });
    res.json({ project: updated });
  });

  router.delete('/projects/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    const removed = await mutateDb((db) => {
      const idx = db.projects.findIndex((p) => p.id === req.params.id && p.userId === req.user!.id);
      if (idx === -1) return false;
      db.projects.splice(idx, 1);
      db.folders = db.folders.filter((f) => f.projectId !== req.params.id);
      for (const doc of db.documents) {
        if (doc.projectId === req.params.id) {
          doc.projectId = null;
          doc.folderId = null;
        }
      }
      for (const conv of db.conversations) {
        if (conv.projectId === req.params.id) conv.projectId = null;
      }
      return true;
    });
    if (!removed) return res.status(404).json({ error: 'Project not found.' });
    res.json({ ok: true });
  });

  router.post('/folders', requireAuth, async (req: AuthRequest, res: Response) => {
    const projectId = clampString(req.body?.projectId, 80);
    const name = clampString(req.body?.name, 80);
    if (!projectId || !name) {
      return res.status(400).json({ error: 'Project ID and folder name are required.' });
    }
    const proj = await readDb((db) =>
      db.projects.find((p) => p.id === projectId && p.userId === req.user!.id)
    );
    if (!proj) return res.status(404).json({ error: 'Project not found.' });

    const folder = {
      id: crypto.randomUUID(),
      userId: req.user!.id,
      projectId,
      name,
      createdAt: new Date().toISOString(),
    };
    await mutateDb((db) => {
      db.folders.push(folder);
    });
    res.status(201).json({ folder });
  });

  router.delete('/folders/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    const removed = await mutateDb((db) => {
      const idx = db.folders.findIndex((f) => f.id === req.params.id && f.userId === req.user!.id);
      if (idx === -1) return false;
      db.folders.splice(idx, 1);
      for (const doc of db.documents) {
        if (doc.folderId === req.params.id) doc.folderId = null;
      }
      return true;
    });
    if (!removed) return res.status(404).json({ error: 'Folder not found.' });
    res.json({ ok: true });
  });

  // ======================== AI TOOLS HUB (12 DEDICATED TOOLS) ========================
  router.post('/tools/:toolId', requireAuth, aiRateLimit, async (req: AuthRequest, res: Response) => {
    const tool = AI_HUB_TOOLS.find((t) => t.id === req.params.toolId);
    if (!tool) {
      return res.status(404).json({ error: 'AI tool not found.' });
    }

    const input = clampString(req.body?.input, 12000);
    const extra = clampString(req.body?.extra, 500);
    const model = resolveModel(req.body?.model);
    if (!input) {
      return res.status(400).json({ error: 'Please provide input for this tool.' });
    }

    const quota = await readDb((db) => checkQuota(db, req.user!.id));
    if (!quota.allowed) {
      return res.status(429).json({ error: `Daily AI limit reached (${quota.used}/${quota.limit}).` });
    }

    const systemPrompts: Record<string, string> = {
      'idea-generator': 'Generate 6 original, actionable concepts with clear target market, differentiation, and first validation step.',
      'blog-generator': 'Write a structured, publication-ready blog post with an engaging hook, clear H2 sections, practical insights, and conclusion.',
      'email-assistant': 'Draft a polished, concise email with a strong subject line, clear body, and unmistakable call-to-action.',
      'code-explainer': 'Explain the provided code clearly: overall purpose, step-by-step execution, complexity/edge cases, and improvement suggestions.',
      'code-debugger': 'Diagnose the root cause of the bug, explain why it happens, and provide the corrected, production-safe code.',
      'translator': 'Translate the text accurately and naturally, preserving tone, technical terms, and Markdown formatting.',
      'summarizer': 'Produce an executive summary: 1-sentence TL;DR, key bullet points, decisions/actions, and critical figures.',
      'seo-assistant': 'Provide primary/secondary keywords, search intent analysis, 3 meta title/description pairs, and a structured H2 outline.',
      'business-name-generator': 'Generate 10 distinctive brand name candidates grouped by naming style, with rationale and tagline ideas.',
      'content-rewriter': 'Rewrite the text for maximum clarity, active voice, and natural flow while preserving all key facts.',
      'social-media-assistant': 'Craft 3 tailored post variations (LinkedIn narrative, X thread hook, concise announcement) without cringe filler.',
      'research-assistant': 'Deliver a structured research brief: core thesis, comparative framework, key evidence angles, and open questions.',
    };

    const userPrompt = extra ? `Context / Options: ${extra}\n\nInput:\n${input}` : input;

    try {
      const result = await generateAIText({
        prompt: userPrompt,
        systemInstruction: `You are Mindora AI's ${tool.name}. ${systemPrompts[tool.id] ?? ''}`,
        model,
      });
      await mutateDb((db) => {
        recordUsage(db, {
          userId: req.user!.id,
          feature: 'tool',
          toolName: tool.name,
          model: result.model,
          promptChars: userPrompt.length,
          responseChars: result.text.length,
          status: 'success',
        });
        recordActivity(db, req.user!.id, `Ran ${tool.name}`, input.slice(0, 60), 'tool');
      });
      res.json({ output: result.text, model: result.model, tool });
    } catch (err) {
      const translated = translateGeminiError(err);
      await mutateDb((db) => {
        recordUsage(db, {
          userId: req.user!.id,
          feature: 'tool',
          toolName: tool.name,
          model,
          promptChars: userPrompt.length,
          responseChars: 0,
          status: 'error',
          errorMessage: translated.message,
        });
      });
      res.status(translated.status).json({ error: translated.message, code: translated.code });
    }
  });

  // ======================== ADMIN DASHBOARD ========================
  router.get('/admin/status', requireAuth, async (req: AuthRequest, res: Response) => {
    const hasAdmin = await readDb((db) => db.users.some((u) => u.role === 'admin'));
    res.json({
      isAdmin: req.user!.role === 'admin',
      hasAdmin,
      passcodeConfigured: Boolean(process.env.ADMIN_PASSCODE?.trim()),
    });
  });

  router.post('/admin/claim', requireAuth, async (req: AuthRequest, res: Response) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    if (envPasscode) {
      const a = Buffer.from(passcode, 'utf8');
      const b = Buffer.from(envPasscode, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(403).json({ error: 'Invalid administrator passcode.' });
      }
    } else {
      const hasAdmin = await readDb((db) => db.users.some((u) => u.role === 'admin'));
      if (hasAdmin) {
        return res.status(403).json({ error: 'An administrator account already exists.' });
      }
    }

    const updatedUser = await mutateDb((db) => {
      const user = db.users.find((u) => u.id === req.user!.id);
      if (!user) return null;
      user.role = 'admin';
      recordActivity(db, user.id, 'Claimed administrator access', user.email, 'account');
      return sanitizeUser(user);
    });
    if (!updatedUser) return res.status(404).json({ error: 'User not found.' });
    const newToken = signAuthToken(updatedUser.id, 'admin');
    res.json({ user: updatedUser, token: newToken });
  });

  router.get('/admin/overview', requireAuth, requireAdmin, async (_req: AuthRequest, res: Response) => {
    const data = await readDb((db) => {
      const now = Date.now();
      const dayAgo = now - 24 * 60 * 60 * 1000;
      const activeUsers24h = db.users.filter(
        (u) => new Date(u.lastActiveAt).getTime() >= dayAgo
      ).length;
      const totalRequests = db.usage.length;
      const errorRecords = db.usage.filter((u) => u.status === 'error').slice(0, 25);
      const featureCounts: Record<string, number> = {};
      for (const u of db.usage) {
        featureCounts[u.feature] = (featureCounts[u.feature] ?? 0) + 1;
      }

      return {
        metrics: {
          totalUsers: db.users.length,
          activeUsers24h,
          totalRequests,
          errorCount: db.usage.filter((u) => u.status === 'error').length,
          totalDocuments: db.documents.length,
          totalConversations: db.conversations.length,
          totalPrompts: db.prompts.length,
          newsletterCount: db.newsletter.length,
        },
        featureCounts,
        users: db.users.map(sanitizeUser),
        recentErrors: errorRecords,
        recentUsage: db.usage.slice(0, 30),
        platformSettings: db.platformSettings,
        geminiConfigured: isGeminiConfigured(),
      };
    });
    res.json(data);
  });

  router.patch('/admin/users/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
    const updated = await mutateDb((db) => {
      const user = db.users.find((u) => u.id === req.params.id);
      if (!user) return null;
      if (req.body?.status === 'active' || req.body?.status === 'suspended') {
        if (user.id === req.user!.id && req.body.status === 'suspended') {
          return 'SELF_SUSPEND' as const;
        }
        user.status = req.body.status;
      }
      if (req.body?.role === 'user' || req.body?.role === 'admin') {
        user.role = req.body.role;
      }
      if (req.body?.plan === 'free' || req.body?.plan === 'pro' || req.body?.plan === 'premium') {
        user.plan = req.body.plan;
      }
      return sanitizeUser(user);
    });
    if (!updated) return res.status(404).json({ error: 'User not found.' });
    if (updated === 'SELF_SUSPEND') {
      return res.status(400).json({ error: 'You cannot suspend your own administrator account.' });
    }
    res.json({ user: updated });
  });

  router.patch('/admin/settings', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
    const updated = await mutateDb((db) => {
      if (typeof req.body?.allowSignups === 'boolean') {
        db.platformSettings.allowSignups = req.body.allowSignups;
      }
      if (typeof req.body?.maintenanceMode === 'boolean') {
        db.platformSettings.maintenanceMode = req.body.maintenanceMode;
      }
      if (req.body?.defaultModel) {
        db.platformSettings.defaultModel = resolveModel(req.body.defaultModel);
      }
      for (const key of ['freeDailyLimit', 'proDailyLimit', 'premiumDailyLimit'] as const) {
        const n = Number(req.body?.[key]);
        if (Number.isInteger(n) && n >= 1 && n <= 100000) {
          db.platformSettings[key] = n;
        }
      }
      return db.platformSettings;
    });
    res.json({ platformSettings: updated });
  });

  router.post('/admin/prompts', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
    const title = clampString(req.body?.title, 120);
    const category = clampString(req.body?.category, 60) || 'Productivity';
    const description = clampString(req.body?.description, 400);
    const template = clampString(req.body?.template, 4000);
    if (!title || !template) {
      return res.status(400).json({ error: 'Title and prompt template are required.' });
    }
    const now = new Date().toISOString();
    const prompt: PromptItem = {
      id: crypto.randomUUID(),
      userId: null,
      isStarter: true,
      title,
      category,
      description,
      template,
      intendedUse: clampString(req.body?.intendedUse, 300) || 'Curated platform prompt',
      exampleInput: clampString(req.body?.exampleInput, 400),
      expectedOutput: clampString(req.body?.expectedOutput, 400),
      collectionName: 'Starter Examples · Curated',
      ratings: {},
      favoriteBy: [],
      createdAt: now,
      updatedAt: now,
    };
    await mutateDb((db) => {
      db.prompts.unshift(prompt);
    });
    res.status(201).json({ prompt });
  });

  router.delete('/admin/prompts/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
    const removed = await mutateDb((db) => {
      const idx = db.prompts.findIndex((p) => p.id === req.params.id);
      if (idx === -1) return false;
      db.prompts.splice(idx, 1);
      return true;
    });
    if (!removed) return res.status(404).json({ error: 'Prompt not found.' });
    res.json({ ok: true });
  });

  return router;
}
