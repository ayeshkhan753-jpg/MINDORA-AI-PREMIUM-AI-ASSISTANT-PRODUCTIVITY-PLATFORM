export type UserRole = 'user' | 'admin';
export type UserStatus = 'active' | 'suspended';
export type PlanTier = 'free' | 'pro' | 'premium';
export type GeminiModelId = 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  bio: string;
  jobTitle: string;
  avatarUrl: string;
  plan: PlanTier;
  createdAt: string;
  lastActiveAt: string;
}

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  bio: string;
  jobTitle: string;
  avatarUrl: string;
  plan: PlanTier;
  createdAt: string;
  lastActiveAt: string;
}

export interface UserSettings {
  userId: string;
  defaultModel: GeminiModelId;
  defaultTone: string;
  defaultLength: 'concise' | 'balanced' | 'detailed';
  emailNotifications: boolean;
  compactSidebar: boolean;
}

export interface Conversation {
  id: string;
  userId: string;
  projectId: string | null;
  title: string;
  model: GeminiModelId;
  responseLength: 'concise' | 'balanced' | 'detailed';
  creativity: 'low' | 'medium' | 'high';
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  model: string;
  tokensEstimated: number;
  createdAt: string;
}

export interface PromptItem {
  id: string;
  userId: string | null;
  isStarter: boolean;
  title: string;
  category: string;
  description: string;
  template: string;
  intendedUse: string;
  exampleInput: string;
  expectedOutput: string;
  collectionName: string;
  ratings: Record<string, number>;
  favoriteBy: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  userId: string;
  name: string;
  description: string;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectFolder {
  id: string;
  userId: string;
  projectId: string;
  name: string;
  createdAt: string;
}

export interface DocumentVersion {
  id: string;
  content: string;
  savedAt: string;
  note: string;
}

export interface DocumentItem {
  id: string;
  userId: string;
  projectId: string | null;
  folderId: string | null;
  title: string;
  contentType: string;
  content: string;
  wordCount: number;
  versions: DocumentVersion[];
  createdAt: string;
  updatedAt: string;
}

export interface AIUsageRecord {
  id: string;
  userId: string;
  feature: 'chat' | 'writing' | 'tool' | 'studio' | 'prompt';
  toolName: string;
  model: string;
  promptChars: number;
  responseChars: number;
  status: 'success' | 'error';
  errorMessage?: string;
  createdAt: string;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  createdAt: string;
}

export interface ActivityItem {
  id: string;
  userId: string;
  action: string;
  targetTitle: string;
  targetType: 'chat' | 'document' | 'prompt' | 'project' | 'tool' | 'account';
  createdAt: string;
}

export interface PasswordResetRecord {
  token: string;
  email: string;
  expiresAt: string;
}

export interface PlatformSettings {
  allowSignups: boolean;
  maintenanceMode: boolean;
  defaultModel: GeminiModelId;
  freeDailyLimit: number;
  proDailyLimit: number;
  premiumDailyLimit: number;
}

export interface MindoraDatabase {
  users: User[];
  settings: UserSettings[];
  conversations: Conversation[];
  messages: Message[];
  prompts: PromptItem[];
  projects: Project[];
  folders: ProjectFolder[];
  documents: DocumentItem[];
  usage: AIUsageRecord[];
  newsletter: NewsletterSubscriber[];
  activities: ActivityItem[];
  passwordResets: PasswordResetRecord[];
  platformSettings: PlatformSettings;
}

export const PROMPT_CATEGORIES = [
  'Web Development',
  'Python Programming',
  'Artificial Intelligence',
  'Prompt Engineering',
  'Content Writing',
  'Marketing',
  'Business',
  'Education',
  'Research',
  'Social Media',
  'Productivity',
  'Creative Ideas',
] as const;

export const WRITING_TOOLS = [
  'Blog Writer',
  'Article Writer',
  'Email Writer',
  'Professional Proposal Writer',
  'Social Media Caption Generator',
  'LinkedIn Post Generator',
  'Facebook Post Generator',
  'Product Description Writer',
  'Website Content Writer',
  'Resume and Cover Letter Assistant',
  'Marketing Copy Generator',
  'Academic Writing Assistant',
  'Story and Creative Writing Assistant',
  'Grammar Improvement',
  'Text Rewriter',
  'Text Summarizer',
] as const;

export const WRITING_TONES = [
  'Professional',
  'Friendly',
  'Creative',
  'Formal',
  'Conversational',
  'Persuasive',
  'Informative',
  'Academic',
] as const;

export const STUDIO_CONTENT_TYPES = [
  'Blog Post',
  'Article',
  'Social Media Content',
  'Business Proposal',
  'Website Copy',
  'Product Description',
  'Email',
  'Marketing Campaign',
  'Creative Writing',
  'Study Notes',
] as const;

export const AI_HUB_TOOLS = [
  {
    id: 'idea-generator',
    name: 'AI Idea Generator',
    category: 'Ideation',
    description: 'Generate structured product, content, or startup concepts tailored to your constraints.',
    inputLabel: 'Domain, audience, or problem space',
    placeholder: 'e.g., Micro-SaaS tools for independent architectural photographers',
  },
  {
    id: 'blog-generator',
    name: 'AI Blog Generator',
    category: 'Publishing',
    description: 'Produce outlined, SEO-structured blog drafts with clear headings and takeaways.',
    inputLabel: 'Blog topic and target angle',
    placeholder: 'e.g., Why async documentation accelerates remote engineering teams',
  },
  {
    id: 'email-assistant',
    name: 'AI Email Assistant',
    category: 'Communication',
    description: 'Draft crisp client updates, outreach notes, or executive follow-ups.',
    inputLabel: 'Email purpose and key points',
    placeholder: 'e.g., Follow up after product demo with Acme Corp about Q2 pilot timeline',
  },
  {
    id: 'code-explainer',
    name: 'AI Code Explainer',
    category: 'Engineering',
    description: 'Break down complex functions, algorithms, or SQL queries line by line.',
    inputLabel: 'Paste code snippet to explain',
    placeholder: 'async function debounce(fn, ms) { ... }',
  },
  {
    id: 'code-debugger',
    name: 'AI Code Debugger',
    category: 'Engineering',
    description: 'Diagnose bugs, edge cases, and race conditions with corrected code.',
    inputLabel: 'Paste code and observed error or unexpected behavior',
    placeholder: 'Paste your code and error stack trace here...',
  },
  {
    id: 'translator',
    name: 'AI Translator',
    category: 'Localization',
    description: 'Translate prose while preserving tone, idioms, and domain terminology.',
    inputLabel: 'Source text to translate',
    placeholder: 'Enter text to translate into your chosen target language...',
  },
  {
    id: 'summarizer',
    name: 'AI Summarizer',
    category: 'Synthesis',
    description: 'Condense dense reports, transcripts, or research notes into executive bullets.',
    inputLabel: 'Paste text or notes to summarize',
    placeholder: 'Paste long-form article, meeting notes, or research paper excerpt...',
  },
  {
    id: 'seo-assistant',
    name: 'AI SEO Assistant',
    category: 'Growth',
    description: 'Generate search-intent keywords, meta titles, descriptions, and H2 content briefs.',
    inputLabel: 'Target topic, URL niche, or draft article',
    placeholder: 'e.g., B2B API observability platform for fintech teams',
  },
  {
    id: 'business-name-generator',
    name: 'AI Business Name Generator',
    category: 'Branding',
    description: 'Craft memorable brand names with positioning notes and tagline pairings.',
    inputLabel: 'Describe your product, values, and industry',
    placeholder: 'e.g., Minimalist acoustic workspace pods for hybrid offices',
  },
  {
    id: 'content-rewriter',
    name: 'AI Content Rewriter',
    category: 'Editing',
    description: 'Refactor drafts for clarity, brevity, or stronger persuasive structure.',
    inputLabel: 'Paste draft text to rewrite',
    placeholder: 'Paste your paragraph or landing page copy...',
  },
  {
    id: 'social-media-assistant',
    name: 'AI Social Media Assistant',
    category: 'Social',
    description: 'Create platform-ready threads, hooks, and captions across LinkedIn and X.',
    inputLabel: 'Topic, announcement, or core insight',
    placeholder: 'e.g., Launching our open-source Python CLI for database migrations',
  },
  {
    id: 'research-assistant',
    name: 'AI Research Assistant',
    category: 'Research',
    description: 'Map comparative frameworks, literature questions, and structured hypotheses.',
    inputLabel: 'Research question or topic',
    placeholder: 'e.g., Compare retrieval-augmented generation chunking strategies for legal contracts',
  },
] as const;
