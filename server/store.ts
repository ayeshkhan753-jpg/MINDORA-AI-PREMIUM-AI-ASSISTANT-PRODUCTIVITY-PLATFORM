import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import type {
  ActivityItem,
  AIUsageRecord,
  MindoraDatabase,
  PlanTier,
  PromptItem,
} from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'mindora-db.json');

function createStarterPrompts(): PromptItem[] {
  const now = new Date().toISOString();
  const templates: Array<Omit<PromptItem, 'id' | 'userId' | 'isStarter' | 'ratings' | 'favoriteBy' | 'createdAt' | 'updatedAt'>> = [
    {
      title: 'Full-Stack API Architecture Review',
      category: 'Web Development',
      description: 'Audit REST endpoints, request validation, caching layers, and error contracts for production readiness.',
      template: 'Act as a {ROLE}. Review the following {FRAMEWORK} API design for {USE_CASE}. Evaluate input validation, pagination, rate limiting, and error payloads, and provide concrete refactored endpoints.',
      intendedUse: 'Design and harden backend web APIs before deployment.',
      exampleInput: 'ROLE=Principal Backend Architect, FRAMEWORK=Express + TypeScript, USE_CASE=multi-tenant SaaS workspace',
      expectedOutput: 'Structured review with risk severity, revised route contracts, and validation schema recommendations.',
      collectionName: 'Starter Examples · Engineering',
    },
    {
      title: 'Clean Pythonic Refactoring & Typing',
      category: 'Python Programming',
      description: 'Transform procedural Python scripts into modular, type-annotated, testable packages.',
      template: 'Act as a {ROLE}. Refactor the following Python module for {GOAL} using Python 3.12 type hints, Pydantic models, and dataclasses. Explain each architectural improvement for {AUDIENCE}.',
      intendedUse: 'Modernize legacy Python services and prepare codebases for pytest coverage.',
      exampleInput: 'ROLE=Staff Python Engineer, GOAL=async batch data pipeline, AUDIENCE=mid-level backend engineers',
      expectedOutput: 'Typed Python implementation with docstrings, error boundaries, and unit test stubs.',
      collectionName: 'Starter Examples · Engineering',
    },
    {
      title: 'RAG Pipeline Evaluation Rubric',
      category: 'Artificial Intelligence',
      description: 'Design chunking strategies, embedding benchmarks, and retrieval precision metrics.',
      template: 'Act as an {ROLE}. Design a Retrieval-Augmented Generation evaluation plan for {DOMAIN} documents. Compare chunk sizes, hybrid search weighting, and hallucination checks for {TARGET_LATENCY}.',
      intendedUse: 'Benchmark AI knowledge retrieval systems before scaling to production.',
      exampleInput: 'ROLE=Applied AI Engineer, DOMAIN=enterprise compliance policies, TARGET_LATENCY=under 1.2s p95',
      expectedOutput: 'Evaluation matrix, test dataset structure, and retrieval tuning checklist.',
      collectionName: 'Starter Examples · AI Systems',
    },
    {
      title: 'Structured Meta-Prompt Builder',
      category: 'Prompt Engineering',
      description: 'Convert rough instructions into deterministic, reusable prompt templates with guardrails.',
      template: 'Act as a {ROLE}. Rewrite my rough task "{RAW_TASK}" into a structured prompt with explicit role framing, constraints, edge-case handling, and {OUTPUT_FORMAT} output formatting.',
      intendedUse: 'Turn ad-hoc prompts into reliable team templates.',
      exampleInput: 'ROLE=Prompt Systems Designer, RAW_TASK=summarize customer support tickets, OUTPUT_FORMAT=JSON + executive summary',
      expectedOutput: 'Production-ready system instruction, user template with placeholders, and failure-mode checks.',
      collectionName: 'Starter Examples · AI Systems',
    },
    {
      title: 'Editorial Long-Form Outline & Hook',
      category: 'Content Writing',
      description: 'Craft compelling article narratives backed by clear thesis progression and concrete examples.',
      template: 'Act as a {ROLE}. Create a detailed outline and opening three paragraphs for an article on {TOPIC} aimed at {TARGET_AUDIENCE} in a {TONE} tone.',
      intendedUse: 'Draft flagship blog posts, technical essays, and thought-leadership pieces.',
      exampleInput: 'ROLE=Senior Tech Editor, TOPIC=the shift from chat UIs to structured AI workspaces, TARGET_AUDIENCE=product builders, TONE=Analytical yet accessible',
      expectedOutput: 'Working headline options, section-by-section narrative arc, and a polished introduction.',
      collectionName: 'Starter Examples · Writing',
    },
    {
      title: 'Product Launch Positioning Brief',
      category: 'Marketing',
      description: 'Align value propositions, ICP pain points, and channel messaging before launch week.',
      template: 'Act as a {ROLE}. Build a launch messaging brief for {PRODUCT_NAME} targeting {ICP}. Include core positioning statement, 3 objection-handling angles, and {CHANNEL} copy.',
      intendedUse: 'Prepare cohesive GTM messaging across landing pages and outbound campaigns.',
      exampleInput: 'ROLE=Product Marketing Lead, PRODUCT_NAME=Mindora Studio, ICP=technical founders, CHANNEL=product launch page + email',
      expectedOutput: 'Messaging hierarchy table, headline variations, and launch email sequence.',
      collectionName: 'Starter Examples · Growth',
    },
    {
      title: 'Executive Strategic Proposal Draft',
      category: 'Business',
      description: 'Structure client or stakeholder proposals with scope, timeline, ROI framing, and risks.',
      template: 'Act as a {ROLE}. Draft a concise business proposal for {CLIENT_OR_TEAM} covering {INITIATIVE}. Highlight measurable outcomes over {TIMEFRAME} in a {TONE} tone.',
      intendedUse: 'Accelerate B2B proposals, internal pitches, and quarterly project approvals.',
      exampleInput: 'ROLE=Management Consultant, CLIENT_OR_TEAM=VP of Operations, INITIATIVE=automated knowledge base triage, TIMEFRAME=90 days, TONE=Executive and data-driven',
      expectedOutput: 'Executive summary, phased milestones, resource assumptions, and success metrics.',
      collectionName: 'Starter Examples · Business',
    },
    {
      title: 'Concept Mastery Study Guide',
      category: 'Education',
      description: 'Break complex academic subjects into mental models, worked examples, and self-test quizzes.',
      template: 'Act as a {ROLE}. Teach {CONCEPT} to a {LEARNER_LEVEL} student. Start with an intuitive analogy, build up the formal mechanics, and finish with 4 diagnostic practice questions.',
      intendedUse: 'Create active-recall study guides for technical and university topics.',
      exampleInput: 'ROLE=University Lecturer, CONCEPT=gradient descent and learning rate schedules, LEARNER_LEVEL=undergraduate CS',
      expectedOutput: 'Layered explanation, step-by-step worked example, and answer key.',
      collectionName: 'Starter Examples · Learning',
    },
    {
      title: 'Comparative Literature Synthesis',
      category: 'Research',
      description: 'Organize competing methodologies, evidence gaps, and open research questions.',
      template: 'Act as a {ROLE}. Synthesize the key approaches to {RESEARCH_TOPIC}. Compare trade-offs across {CRITERIA} and identify 3 high-leverage open questions.',
      intendedUse: 'Structure literature reviews and technical feasibility memos.',
      exampleInput: 'ROLE=Research Fellow, RESEARCH_TOPIC=long-context memory compression in LLMs, CRITERIA=latency, recall fidelity, and compute cost',
      expectedOutput: 'Comparative breakdown, methodological limitations, and structured hypothesis list.',
      collectionName: 'Starter Examples · Learning',
    },
    {
      title: 'High-Retention LinkedIn Narrative',
      category: 'Social Media',
      description: 'Turn technical lessons or product insights into scannable, non-cringe social posts.',
      template: 'Act as a {ROLE}. Write a {PLATFORM} post sharing a concrete lesson about {TOPIC} for {TARGET_AUDIENCE}. Use a {TONE} voice, short paragraphs, and zero buzzword filler.',
      intendedUse: 'Publish authentic creator and founder updates that spark real discussion.',
      exampleInput: 'ROLE=Founder & Builder, PLATFORM=LinkedIn, TOPIC=reducing API latency by 60% with request batching, TARGET_AUDIENCE=engineering leaders, TONE=Candid and practical',
      expectedOutput: 'Hook line, structured story body, concrete takeaway, and discussion prompt.',
      collectionName: 'Starter Examples · Growth',
    },
    {
      title: 'Weekly Deep-Work Sprint Planner',
      category: 'Productivity',
      description: 'Convert scattered backlogs into prioritized daily focus blocks and milestone checkpoints.',
      template: 'Act as a {ROLE}. Organize these goals: {GOALS} into a realistic {TIME_HORIZON} execution plan. Separate deep-focus blocks from async admin tasks and flag dependency risks.',
      intendedUse: 'Run weekly planning rituals and clear project bottlenecks.',
      exampleInput: 'ROLE=Productivity Coach, GOALS=ship API v2 docs, record demo video, triage 15 bug reports, TIME_HORIZON=5-day workweek',
      expectedOutput: 'Day-by-day priority matrix, timebox suggestions, and risk mitigation notes.',
      collectionName: 'Starter Examples · Productivity',
    },
    {
      title: 'First-Principles Idea Matrix',
      category: 'Creative Ideas',
      description: 'Explore non-obvious angles, naming directions, and product concepts from core constraints.',
      template: 'Act as a {ROLE}. Generate 6 distinct creative concepts for {PROJECT_BRIEF} tailored to {AUDIENCE}. For each concept, detail the core twist, execution format, and why it stands out.',
      intendedUse: 'Break creative blocks for campaigns, essays, videos, and new products.',
      exampleInput: 'ROLE=Creative Director, PROJECT_BRIEF=interactive annual report for a climate-tech startup, AUDIENCE=institutional investors and engineers',
      expectedOutput: 'Six contrasted creative directions with titles, formats, and execution notes.',
      collectionName: 'Starter Examples · Creativity',
    },
  ];

  return templates.map((item, idx) => ({
    id: `starter-prompt-${idx + 1}`,
    userId: null,
    isStarter: true,
    ...item,
    ratings: {},
    favoriteBy: [],
    createdAt: now,
    updatedAt: now,
  }));
}

function createInitialDb(): MindoraDatabase {
  return {
    users: [],
    settings: [],
    conversations: [],
    messages: [],
    prompts: createStarterPrompts(),
    projects: [],
    folders: [],
    documents: [],
    usage: [],
    newsletter: [],
    activities: [],
    passwordResets: [],
    platformSettings: {
      allowSignups: true,
      maintenanceMode: false,
      defaultModel: 'gemini-4-hydrogen',
      freeDailyLimit: 30,
      proDailyLimit: 250,
      premiumDailyLimit: 1000,
    },
  };
}

let cachedDb: MindoraDatabase | null = null;
let writeQueue: Promise<void> = Promise.resolve();

async function ensureDbLoaded(): Promise<MindoraDatabase> {
  if (cachedDb) return cachedDb;
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<MindoraDatabase>;
    const initial = createInitialDb();
    cachedDb = {
      ...initial,
      ...parsed,
      prompts: parsed.prompts && parsed.prompts.length > 0 ? parsed.prompts : initial.prompts,
      platformSettings: {
        ...initial.platformSettings,
        ...(parsed.platformSettings ?? {}),
      },
    };
  } catch {
    cachedDb = createInitialDb();
    await persistDb(cachedDb);
  }
  return cachedDb;
}

async function persistDb(db: MindoraDatabase): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpFile = `${DB_FILE}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  await fs.rename(tmpFile, DB_FILE);
}

export async function readDb<T>(fn: (db: MindoraDatabase) => T | Promise<T>): Promise<T> {
  const db = await ensureDbLoaded();
  return fn(db);
}

export async function mutateDb<T>(fn: (db: MindoraDatabase) => T | Promise<T>): Promise<T> {
  const run = writeQueue.then(async () => {
    const db = await ensureDbLoaded();
    const result = await fn(db);
    await persistDb(db);
    return result;
  });
  writeQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export function getPlanDailyLimit(plan: PlanTier, db: MindoraDatabase): number {
  if (plan === 'premium') return db.platformSettings.premiumDailyLimit;
  if (plan === 'pro') return db.platformSettings.proDailyLimit;
  return db.platformSettings.freeDailyLimit;
}

export function getTodayUsageCount(db: MindoraDatabase, userId: string): number {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const cutoff = startOfDay.getTime();
  return db.usage.filter(
    (u) => u.userId === userId && new Date(u.createdAt).getTime() >= cutoff
  ).length;
}

export function recordActivity(
  db: MindoraDatabase,
  userId: string,
  action: string,
  targetTitle: string,
  targetType: ActivityItem['targetType']
): void {
  db.activities.unshift({
    id: crypto.randomUUID(),
    userId,
    action,
    targetTitle,
    targetType,
    createdAt: new Date().toISOString(),
  });
  if (db.activities.length > 500) {
    db.activities = db.activities.slice(0, 500);
  }
}

export function recordUsage(
  db: MindoraDatabase,
  entry: Omit<AIUsageRecord, 'id' | 'createdAt'>
): void {
  db.usage.unshift({
    id: crypto.randomUUID(),
    ...entry,
    createdAt: new Date().toISOString(),
  });
  if (db.usage.length > 2000) {
    db.usage = db.usage.slice(0, 2000);
  }
}
