import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Code2,
  FileText,
  FolderKanban,
  Layers,
  MessageSquare,
  PenTool,
  Search,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { ApiError, apiFetch } from '../lib/api.ts';
import {
  AI_HUB_TOOLS,
  AVATAR_ELENA_PATH,
  AVATAR_MARCUS_PATH,
  AVATAR_SARAH_PATH,
  HERO_IMAGE_PATH,
  PROMPT_CATEGORIES,
  STUDIO_IMAGE_PATH,
  type PromptItem,
} from '../types.ts';

const CAPABILITIES = [
  {
    num: '01.',
    title: 'Conversational Intelligence',
    description:
      'Multi-turn streaming chat with automatic conversation titling, adjustable response length, and reasoning depth controls.',
    icon: MessageSquare,
    target: 'chat' as const,
  },
  {
    num: '02.',
    title: 'Structured Writing Studio',
    description:
      'Sixteen specialized writing workflows across eight distinct tones with instant rewrite, grammar polish, and translation.',
    icon: PenTool,
    target: 'writing' as const,
  },
  {
    num: '03.',
    title: 'Variable Prompt Library',
    description:
      'Searchable repository with live placeholder inputs so teams standardize high-performing prompts across projects.',
    icon: BookOpen,
    target: 'prompts' as const,
  },
  {
    num: '04.',
    title: 'Content Creation Studio',
    description:
      'Distraction-free Markdown prose editor with version snapshots, AI co-writing assistance, and direct PDF export.',
    icon: FileText,
    target: 'studio' as const,
  },
  {
    num: '05.',
    title: 'Twelve Focused AI Tools',
    description:
      'Dedicated utilities for code debugging, SEO briefs, research synthesis, localization, and brand ideation.',
    icon: Wrench,
    target: 'tools' as const,
  },
  {
    num: '06.',
    title: 'Private Project Workspaces',
    description:
      'Organize documents, conversations, and favorite prompts into project folders with clear daily quota visibility.',
    icon: FolderKanban,
    target: 'workspace' as const,
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01.',
    title: 'Frame the objective',
    detail:
      'Start in Conversational Chat, pick one of sixteen Writing Tools, or load a parameterized template from the Prompt Library.',
  },
  {
    step: '02.',
    title: 'Generate with Gemini',
    detail:
      'Mindora routes your structured prompt through our server-side Gemini layer with tuned tone, length, and context window controls.',
  },
  {
    step: '03.',
    title: 'Refine, version, and export',
    detail:
      'Send drafts straight into Content Studio to edit prose, save milestone snapshots, organize in projects, and export TXT or PDF.',
  },
];

const USE_CASES = [
  {
    audience: 'Software Engineers',
    summary: 'Debug edge cases, explain unfamiliar SQL or TypeScript modules, and draft technical RFCs.',
    icon: Code2,
  },
  {
    audience: 'Content Creators & Marketers',
    summary: 'Turn rough product notes into structured articles, launch emails, SEO briefs, and LinkedIn posts.',
    icon: Sparkles,
  },
  {
    audience: 'Students & Researchers',
    summary: 'Synthesize complex papers, build active-recall study guides, and organize literature notes.',
    icon: Layers,
  },
  {
    audience: 'Founders & Operators',
    summary: 'Draft client proposals, standardize company prompt playbooks, and manage campaign assets.',
    icon: FolderKanban,
  },
];

const SAMPLE_TESTIMONIALS = [
  {
    name: 'Sarah Chen',
    role: 'Director of Product, Veridian Labs (Sample)',
    avatar: AVATAR_SARAH_PATH,
    quote:
      'Replacing scattered chat tabs with Mindora Content Studio and variable prompts cut our weekly release-brief drafting time from four hours to forty minutes.',
  },
  {
    name: 'Marcus Vance',
    role: 'Principal Architect, Northstar Cloud (Sample)',
    avatar: AVATAR_MARCUS_PATH,
    quote:
      'Having code debugging, structured Markdown chat, and reusable architecture review prompts in a single calm dark workspace keeps our team focused.',
  },
  {
    name: 'Elena Rostova',
    role: 'Editorial Strategist, Atelier Digital (Sample)',
    avatar: AVATAR_ELENA_PATH,
    quote:
      'Version history and one-click PDF export inside the Content Studio mean we never lose an earlier draft while iterating on tone.',
  },
];

const PLANS = [
  {
    name: 'Free',
    audience: 'For individual exploration',
    price: '$0',
    cadence: 'forever',
    limits: [
      '30 AI requests per day',
      'AI Chat Assistant with Gemini 4 Hydrogen',
      'All 16 Writing Assistant templates',
      'Starter Prompt Library & custom prompts',
      'TXT and PDF document export',
    ],
    cta: 'Start Free',
    highlighted: false,
  },
  {
    name: 'Pro',
    audience: 'For daily creators & builders',
    price: '$19',
    cadence: 'per month',
    limits: [
      '250 AI requests per day',
      'Extended conversation & document history',
      'Full 12-tool AI Hub access',
      'Unlimited project folders & version snapshots',
      'Priority model routing',
    ],
    cta: 'Explore Pro Plan',
    highlighted: true,
  },
  {
    name: 'Premium',
    audience: 'For high-volume teams',
    price: '$49',
    cadence: 'per month',
    limits: [
      '1,000 AI requests per day',
      'Workspace-wide prompt collections',
      'Admin analytics & usage oversight',
      'Custom daily quota configuration',
      'Dedicated team onboarding templates',
    ],
    cta: 'Explore Premium',
    highlighted: false,
  },
];

const FAQS = [
  {
    q: 'How does Mindora AI protect my Gemini API key?',
    a: 'All Gemini requests run strictly through the backend server using server-side environment credentials. Your browser never receives or stores API keys.',
  },
  {
    q: 'What happens if I want to export my work?',
    a: 'Every document in Content Creation Studio can be exported as plain TXT or formatted PDF, and chat threads can be copied or saved directly as studio documents.',
  },
  {
    q: 'Can I customize prompts with reusable variables?',
    a: 'Yes. Any placeholder wrapped in curly braces such as {ROLE} or {TARGET_AUDIENCE} automatically generates live input fields in the Prompt Library before running with AI.',
  },
  {
    q: 'How do paid plans work in this preview?',
    a: 'All users start on the Free tier immediately upon registration. Paid billing is not charged without an external payment provider configured; administrators can adjust tier limits in the Admin Console.',
  },
];

export function LandingPage() {
  const { user, openAuthModal, setActiveSection, notify } = useAuth();
  const [starterPrompts, setStarterPrompts] = useState<PromptItem[]>([]);
  const [promptCategory, setPromptCategory] = useState<string>('All');
  const [promptSearch, setPromptSearch] = useState('');
  const [previewTab, setPreviewTab] = useState<'chat' | 'writing' | 'studio'>('chat');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterSent, setNewsletterSent] = useState(false);
  const [newsletterError, setNewsletterError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [studioImgFailed, setStudioImgFailed] = useState(false);

  useEffect(() => {
    apiFetch<{ prompts: PromptItem[] }>('/api/prompts')
      .then((res) => setStarterPrompts(res.prompts.slice(0, 12)))
      .catch(() => undefined);
  }, []);

  const filteredPrompts = useMemo(() => {
    return starterPrompts
      .filter((p) => (promptCategory === 'All' ? true : p.category === promptCategory))
      .filter((p) => {
        if (!promptSearch.trim()) return true;
        const q = promptSearch.toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [starterPrompts, promptCategory, promptSearch]);

  const handlePrimaryStart = () => {
    if (user) {
      setActiveSection('dashboard');
    } else {
      openAuthModal('register');
    }
  };

  const handleNewsletter = async (e: FormEvent) => {
    e.preventDefault();
    setNewsletterError(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: newsletterEmail.trim() }),
      });
      setNewsletterSent(true);
      setNewsletterEmail('');
      notify('success', res.message);
    } catch (err) {
      setNewsletterError(err instanceof ApiError ? err.message : 'Unable to subscribe right now.');
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0C10] text-slate-100">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-white/8 bg-[#0B0C10]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="shrink-0 whitespace-nowrap font-display text-lg font-bold tracking-tight text-white"
          >
            Mindora AI
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 text-sm font-medium text-slate-300 md:flex"
          >
            <a
              href="#features"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-white"
            >
              Features
            </a>
            <a
              href="#tools"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-white"
            >
              AI Tools
            </a>
            <a
              href="#prompts"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-white"
            >
              Prompts
            </a>
            <a
              href="#pricing"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-white"
            >
              Pricing
            </a>
            {user ? (
              <button
                type="button"
                onClick={() => setActiveSection('dashboard')}
                className="shrink-0 whitespace-nowrap text-violet-300 transition-colors hover:text-violet-200"
              >
                Dashboard
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="shrink-0 whitespace-nowrap transition-colors hover:text-white"
              >
                Sign In
              </button>
            )}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handlePrimaryStart}
              className="shrink-0 whitespace-nowrap rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-violet-500"
            >
              {user ? 'Open Workspace' : 'Get Started'}
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="mx-auto max-w-7xl px-6 pb-20 pt-14 lg:pb-24 lg:pt-20">
          <div className="grid items-stretch gap-12 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-sm font-medium text-violet-300">
                Think Smarter · Create Better · Work Faster
              </p>
              <h1
                className="mt-4 max-w-2xl font-display font-semibold tracking-tight text-white"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.75rem)', lineHeight: 1.08, textWrap: 'balance' }}
              >
                Your Ideas Deserve More Intelligence.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Meet Mindora AI — your intelligent workspace for conversations, creativity, content
                generation and productivity.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={handlePrimaryStart}
                  className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-violet-600 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-violet-500"
                >
                  <span>Start Creating</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <a
                  href="#features"
                  className="inline-flex shrink-0 items-center whitespace-nowrap rounded-xl border border-white/12 bg-white/[0.03] px-6 py-3 text-sm font-medium text-slate-200 transition-colors hover:bg-white/[0.08] hover:text-white"
                >
                  Explore Features
                </a>
              </div>

              <div className="mt-10 grid grid-cols-3 gap-6 border-t border-white/8 pt-6">
                <div>
                  <p className="font-display text-2xl font-semibold tabular-nums text-white">16</p>
                  <p className="mt-1 text-xs text-slate-400">Writing workflows</p>
                </div>
                <div>
                  <p className="font-display text-2xl font-semibold tabular-nums text-white">12</p>
                  <p className="mt-1 text-xs text-slate-400">Dedicated AI tools</p>
                </div>
                <div>
                  <p className="font-display text-2xl font-semibold tabular-nums text-white">PDF</p>
                  <p className="mt-1 text-xs text-slate-400">Studio export & history</p>
                </div>
              </div>
            </div>

            {/* Interactive Workspace Hero Preview */}
            <div className="flex flex-col lg:col-span-6">
              <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#12141C]">
                <div className="relative h-56 w-full overflow-hidden border-b border-white/8 sm:h-64">
                  {!heroImgFailed ? (
                    <img
                      src={HERO_IMAGE_PATH}
                      alt="Mindora AI minimalist dark architectural workspace"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#181B26] to-[#0B0C10]">
                      <span className="font-display text-lg font-medium text-violet-300">
                        Mindora AI Studio Environment
                      </span>
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#12141C] via-transparent to-transparent" />
                </div>

                <div className="flex flex-1 flex-col justify-between p-6">
                  <div>
                    <div className="flex items-center justify-between gap-4 border-b border-white/8 pb-3">
                      <span className="text-xs font-medium text-slate-400">
                        Interactive Interface Preview
                      </span>
                      <div className="flex items-center gap-1 rounded-lg bg-[#0B0C10] p-1">
                        {(['chat', 'writing', 'studio'] as const).map((tab) => (
                          <button
                            key={tab}
                            type="button"
                            onClick={() => setPreviewTab(tab)}
                            className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                              previewTab === tab
                                ? 'bg-violet-600 text-white'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {tab}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 space-y-3 text-sm">
                      {previewTab === 'chat' && (
                        <>
                          <div className="rounded-xl border border-white/8 bg-[#0B0C10] p-3.5 text-slate-300">
                            <p className="text-xs text-slate-500">Prompt</p>
                            <p className="mt-1">
                              Design a clean indexing strategy for a multi-tenant workspace documents table.
                            </p>
                          </div>
                          <div className="rounded-xl border border-violet-500/20 bg-violet-500/[0.06] p-3.5 text-slate-200">
                            <p className="text-xs text-violet-300">Mindora Assistant · Gemini 4 Hydrogen</p>
                            <p className="mt-1 leading-relaxed">
                              Create a composite B-tree index on <span className="font-mono text-violet-200">(user_id, updated_at DESC)</span> so dashboard queries scan only the active user partition without sorting overhead.
                            </p>
                          </div>
                        </>
                      )}
                      {previewTab === 'writing' && (
                        <div className="rounded-xl border border-white/8 bg-[#0B0C10] p-4">
                          <p className="text-xs text-violet-300">
                            Professional Proposal Writer · Executive Tone
                          </p>
                          <p className="mt-2 font-display text-base font-semibold text-white">
                            Q2 Documentation & Workflow Automation Brief
                          </p>
                          <p className="mt-1.5 text-slate-300">
                            Structured around measurable onboarding velocity, clear 30-60-90 day milestones, and instant handoff into Content Studio.
                          </p>
                        </div>
                      )}
                      {previewTab === 'studio' && (
                        <div className="rounded-xl border border-white/8 bg-[#0B0C10] p-4">
                          <div className="flex items-center justify-between text-xs text-slate-400">
                            <span>Content Creation Studio</span>
                            <span className="tabular-nums">842 words · Version 4</span>
                          </div>
                          <p className="mt-2 font-display text-base font-semibold text-white">
                            Engineering Architecture Playbook.md
                          </p>
                          <p className="mt-1.5 text-slate-300">
                            Autosaved with snapshot checkpoints, inline AI co-writing polish, and one-click PDF export.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities Bento Grid */}
        <section id="features" className="border-t border-white/8 py-20">
          <div className="mx-auto max-w-7xl px-6">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-violet-300">Platform Architecture</p>
              <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                Everything needed to think, draft, and ship in one workspace
              </h2>
              <p className="mt-3 text-base text-slate-400">
                Built around real creative and engineering workflows rather than disconnected chat windows.
              </p>
            </div>

            <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {CAPABILITIES.map((cap, idx) => {
                const Icon = cap.icon;
                return (
                  <div
                    key={cap.num}
                    className={`flex flex-col justify-between rounded-2xl border border-white/8 bg-[#12141C] p-6 transition-colors hover:border-violet-500/35 ${
                      idx === 0 ? 'lg:col-span-2' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs text-violet-300">{cap.num}</span>
                        <Icon className="h-5 w-5 text-slate-400" />
                      </div>
                      <h3 className="mt-4 font-display text-xl font-semibold text-white">
                        {cap.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-400">
                        {cap.description}
                      </p>
                    </div>
                    <div className="mt-6">
                      <button
                        type="button"
                        onClick={() => setActiveSection(cap.target)}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-violet-300 transition-colors hover:text-violet-200"
                      >
                        <span>Open module</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* How Mindora AI Works */}
        <section className="border-t border-white/8 bg-[#0E1016] py-20">
          <div className="mx-auto max-w-7xl px-6">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-violet-300">How Mindora AI Works</p>
              <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white">
                From raw prompt to finished document in three deliberate steps
              </h2>
            </div>

            <div className="mt-12 grid gap-8 md:grid-cols-3">
              {WORKFLOW_STEPS.map((item) => (
                <div key={item.step} className="border-t border-white/12 pt-6">
                  <p className="font-mono text-sm text-violet-300">{item.step}</p>
                  <h3 className="mt-3 font-display text-xl font-semibold text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Featured AI Tools Hub Preview */}
        <section id="tools" className="border-t border-white/8 py-20">
          <div className="mx-auto max-w-7xl px-6">
            <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
              <div className="max-w-2xl">
                <p className="text-sm font-medium text-violet-300">AI Tools Hub</p>
                <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white">
                  Twelve specialized tools built for immediate execution
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection('tools')}
                className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-white/12 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-white/[0.06]"
              >
                <span>Launch Tools Hub</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {AI_HUB_TOOLS.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setActiveSection('tools')}
                  className="group rounded-2xl border border-white/8 bg-[#12141C] p-5 text-left transition-colors hover:border-violet-500/40"
                >
                  <p className="text-xs text-slate-400">{tool.category}</p>
                  <h3 className="mt-2 font-display text-base font-semibold text-white group-hover:text-violet-200">
                    {tool.name}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                    {tool.description}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Prompt Library Preview + Content Studio Preview */}
        <section id="prompts" className="border-t border-white/8 bg-[#0E1016] py-20">
          <div className="mx-auto max-w-7xl px-6 space-y-20">
            {/* Prompt Library Preview */}
            <div>
              <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
                <div className="max-w-2xl">
                  <p className="text-sm font-medium text-violet-300">Prompt Library Preview</p>
                  <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white">
                    Starter templates with reusable variable placeholders
                  </h2>
                </div>
                <div className="relative w-full max-w-xs">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={promptSearch}
                    onChange={(e) => setPromptSearch(e.target.value)}
                    placeholder="Filter starter prompts..."
                    className="w-full rounded-xl border border-white/10 bg-[#12141C] py-2 pl-10 pr-4 text-sm text-white placeholder-slate-500 outline-none focus:border-violet-500"
                  />
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-2">
                {['All', ...PROMPT_CATEGORIES.slice(0, 7)].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPromptCategory(cat)}
                    className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      promptCategory === cat
                        ? 'bg-violet-600 text-white'
                        : 'border border-white/8 bg-[#12141C] text-slate-300 hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredPrompts.map((prompt) => (
                  <div
                    key={prompt.id}
                    className="flex flex-col justify-between rounded-2xl border border-white/8 bg-[#12141C] p-5"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <span>{prompt.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>Starter Example</span>
                      </div>
                      <h3 className="mt-2 font-display text-base font-semibold text-white">
                        {prompt.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                        {prompt.description}
                      </p>
                      <p className="mt-3 rounded-lg bg-[#0B0C10] p-2.5 font-mono text-[11px] leading-relaxed text-violet-200/90">
                        {prompt.template.slice(0, 120)}...
                      </p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-white/6">
                      <button
                        type="button"
                        onClick={() => setActiveSection('prompts')}
                        className="text-xs font-medium text-violet-300 hover:text-violet-200"
                      >
                        Customize variables & run
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Content Studio Split Preview */}
            <div className="grid items-center gap-10 rounded-2xl border border-white/8 bg-[#12141C] p-6 sm:p-10 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <p className="text-sm font-medium text-violet-300">Content Creation Studio</p>
                <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white">
                  Edit prose, preserve snapshots, and export clean PDFs
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-300">
                  Move seamlessly from AI draft generation to final editorial control. Every
                  document tracks word count, project folder placement, milestone version history,
                  and direct TXT or formatted PDF downloads.
                </p>
                <ul className="mt-6 space-y-2.5 text-sm text-slate-300">
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-violet-400" />
                    <span>Ten structured formats from Articles to Study Notes</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-violet-400" />
                    <span>Inline AI polish, expand, outline, and continuation assist</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-violet-400" />
                    <span>One-click version restore and server-generated PDF export</span>
                  </li>
                </ul>
                <button
                  type="button"
                  onClick={() => setActiveSection('studio')}
                  className="mt-7 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-violet-500"
                >
                  <span>Open Content Studio</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              <div className="lg:col-span-6">
                <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0B0C10]">
                  {!studioImgFailed ? (
                    <img
                      src={STUDIO_IMAGE_PATH}
                      alt="Mindora Content Creation Studio editorial workspace"
                      referrerPolicy="no-referrer"
                      onError={() => setStudioImgFailed(true)}
                      className="aspect-[4/3] w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-[4/3] items-center justify-center bg-[#0B0C10] text-sm text-slate-400">
                      Mindora Content Creation Studio
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Benefits & Popular Use Cases */}
        <section id="about" className="border-t border-white/8 py-20">
          <div className="mx-auto max-w-7xl px-6">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-violet-300">Built for Focused Teams</p>
              <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white">
                Designed around how modern builders actually work
              </h2>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {USE_CASES.map((uc) => {
                const Icon = uc.icon;
                return (
                  <div
                    key={uc.audience}
                    className="rounded-2xl border border-white/8 bg-[#12141C] p-6"
                  >
                    <Icon className="h-5 w-5 text-violet-300" />
                    <h3 className="mt-4 font-display text-lg font-semibold text-white">
                      {uc.audience}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-400">{uc.summary}</p>
                  </div>
                );
              })}
            </div>

            {/* Sample Testimonials */}
            <div className="mt-20">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                <div>
                  <p className="text-sm font-medium text-violet-300">Sample Customer Stories</p>
                  <h2 className="mt-1 font-display text-2xl font-semibold text-white">
                    Representative workflows across product, engineering, and editorial teams
                  </h2>
                </div>
                <p className="text-xs text-slate-500">Illustrative sample profiles</p>
              </div>

              <div className="mt-8 grid gap-6 md:grid-cols-3">
                {SAMPLE_TESTIMONIALS.map((item) => (
                  <div
                    key={item.name}
                    className="flex flex-col justify-between rounded-2xl border border-white/8 bg-[#12141C] p-6"
                  >
                    <p className="text-sm leading-relaxed text-slate-300">"{item.quote}"</p>
                    <div className="mt-6 flex items-center gap-3 border-t border-white/8 pt-4">
                      <img
                        src={item.avatar}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 rounded-full object-cover"
                      />
                      <div>
                        <p className="text-sm font-medium text-white">{item.name}</p>
                        <p className="text-xs text-slate-400">{item.role}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Comparison */}
        <section id="pricing" className="border-t border-white/8 bg-[#0E1016] py-20">
          <div className="mx-auto max-w-7xl px-6">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-violet-300">Plans & Usage Tiers</p>
              <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white">
                Transparent limits built to scale with your workspace
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Every new account starts on Free with full access to chat, prompts, and Content
                Studio. Paid plan checkout activates once a billing provider is connected.
              </p>
            </div>

            <div className="mt-10 grid gap-6 lg:grid-cols-3">
              {PLANS.map((plan) => (
                <div
                  key={plan.name}
                  className={`flex flex-col justify-between rounded-2xl border p-7 ${
                    plan.highlighted
                      ? 'border-violet-500/50 bg-[#161925]'
                      : 'border-white/8 bg-[#12141C]'
                  }`}
                >
                  <div>
                    <p className="text-xs font-medium text-violet-300">{plan.audience}</p>
                    <h3 className="mt-2 font-display text-2xl font-semibold text-white">
                      {plan.name}
                    </h3>
                    <div className="mt-4 flex items-baseline gap-2">
                      <span className="font-display text-4xl font-semibold tabular-nums text-white">
                        {plan.price}
                      </span>
                      <span className="text-sm text-slate-400">{plan.cadence}</span>
                    </div>

                    <ul className="mt-6 space-y-3 border-t border-white/8 pt-6 text-sm text-slate-300">
                      {plan.limits.map((lim) => (
                        <li key={lim} className="flex items-start gap-2.5">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                          <span>{lim}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => (user ? setActiveSection('pricing') : openAuthModal('register'))}
                    className={`mt-8 w-full rounded-xl px-4 py-2.5 text-sm font-medium transition-colors ${
                      plan.highlighted
                        ? 'bg-violet-600 text-white hover:bg-violet-500'
                        : 'border border-white/12 bg-white/[0.04] text-white hover:bg-white/[0.09]'
                    }`}
                  >
                    {plan.cta}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ & Newsletter */}
        <section className="border-t border-white/8 py-20">
          <div className="mx-auto grid max-w-7xl gap-12 px-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <p className="text-sm font-medium text-violet-300">Frequently Asked Questions</p>
              <h2 className="mt-2 font-display text-2xl font-semibold text-white sm:text-3xl">
                Common questions about Mindora AI
              </h2>

              <div className="mt-8 divide-y divide-white/8 border-y border-white/8">
                {FAQS.map((faq, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={faq.q} className="py-4">
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="flex w-full items-center justify-between gap-4 text-left text-sm font-medium text-white sm:text-base"
                      >
                        <span>{faq.q}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <p className="mt-3 text-sm leading-relaxed text-slate-400">{faq.a}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-white/8 bg-[#12141C] p-6 sm:p-8">
                <p className="text-sm font-medium text-violet-300">Product Dispatch</p>
                <h3 className="mt-2 font-display text-2xl font-semibold text-white">
                  Stay updated on new Mindora releases
                </h3>
                <p className="mt-2 text-sm text-slate-400">
                  Occasional notes on new prompt packs, writing workflows, and studio capabilities.
                </p>

                <form onSubmit={handleNewsletter} className="mt-6 space-y-3">
                  <label htmlFor="newsletter-email" className="sr-only">
                    Email address
                  </label>
                  <input
                    id="newsletter-email"
                    type="email"
                    required
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-violet-500"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-violet-500"
                  >
                    Subscribe
                  </button>
                  {newsletterSent && (
                    <p className="text-xs text-emerald-400">
                      You are subscribed to Mindora AI product updates.
                    </p>
                  )}
                  {newsletterError && (
                    <p className="text-xs text-rose-400">{newsletterError}</p>
                  )}
                </form>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/8 bg-[#090A0F] py-12">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-8 px-6 sm:flex-row sm:items-center">
          <div>
            <p className="font-display text-base font-semibold text-white">Mindora AI</p>
            <p className="mt-1 text-xs text-slate-500">
              Think Smarter. Create Better. Work Faster.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-400">
            <a href="#features" className="hover:text-white">
              Features
            </a>
            <a href="#tools" className="hover:text-white">
              AI Tools
            </a>
            <a href="#prompts" className="hover:text-white">
              Prompt Library
            </a>
            <a href="#pricing" className="hover:text-white">
              Pricing
            </a>
            <button
              type="button"
              onClick={handlePrimaryStart}
              className="text-violet-300 hover:text-violet-200"
            >
              {user ? 'Open Workspace' : 'Create Account'}
            </button>
          </div>
          <p className="text-xs text-slate-500">© {new Date().getFullYear()} Mindora AI</p>
        </div>
      </footer>
    </div>
  );
}
