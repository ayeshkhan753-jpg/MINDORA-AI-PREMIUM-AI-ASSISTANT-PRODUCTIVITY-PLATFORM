# Mindora AI

**Think Smarter. Create Better. Work Faster.**

Mindora AI is a full-stack AI assistant, writing studio, prompt engineering library, and content workspace powered by the Google Gemini API.

## Architecture

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons, `react-markdown`
- **Backend**: Node.js + Express (`server.ts`, `server/routes.ts`), atomic file-backed persistence (`server/store.ts` -> `data/mindora-db.json`), HMAC-SHA256 bearer authentication (`server/auth.ts`), `bcryptjs` password hashing, and server-side `pdfkit` PDF export
- **AI Layer**: Server-side `@google/genai` SDK (`server/gemini.ts`) supporting SSE streaming chat (`gemini-4-hydrogen` and `gemini-3.1-flash-lite`)

## Features

1. **Landing Page**: Editorial SaaS showcase with live workspace preview, interactive Prompt Library preview, pricing comparison, FAQ, and newsletter subscription.
2. **AI Chat Assistant**: Multi-turn SSE streaming chat, auto-generated titles, adjustable response length and reasoning depth, Markdown + syntax-highlighted code blocks, copy, regenerate, export TXT, and save to Content Studio.
3. **AI Writing Assistant**: 16 writing workflows across 8 tones with post-generation rewrite, grammar polish, shorten, expand, tone shift, and translation.
4. **Prompt Library**: 12 categories with starter examples, search, favourites, star ratings, custom prompt CRUD, and live `{VARIABLE}` placeholder substitution.
5. **Content Creation Studio**: 10 content formats, Markdown editor + live preview, debounced autosave, version snapshot history with restore, AI co-writing assist, and TXT/PDF export.
6. **AI Tools Hub**: 12 specialized tools (Idea Generator, Blog Generator, Email Assistant, Code Explainer, Code Debugger, Translator, Summarizer, SEO Assistant, Business Name Generator, Content Rewriter, Social Media Assistant, Research Assistant).
7. **My Workspace & Projects**: Private projects, folders, documents, and conversation history search.
8. **User Dashboard, Profile, Settings & Admin Console**: Real usage quota tracking, password management, role/plan administration, and API error monitoring.

## Environment Variables

Configure these in `.env` or your hosting platform's Secrets panel (see `.env.example`):

- `GEMINI_API_KEY` — Required for live Gemini AI generation
- `SESSION_SECRET` — Optional HMAC secret for signing session tokens
- `ADMIN_PASSCODE` — Optional passcode for unlocking administrator privileges
- `PORT` — Server port (defaults to `3000`)

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Production Build

```bash
npm run build
npm run start
```
