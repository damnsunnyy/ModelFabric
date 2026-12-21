# ModelFabric — deployment and account setup

This repository contains the original local Python orchestrator plus a cloud web app.

## Free-first architecture

- Frontend: React + Vite, deployed to Cloudflare Pages.
- API/inference: Cloudflare Worker with Workers AI binding.
- Accounts, chat history and explicitly saved memories: Supabase Auth + Postgres with row-level security.
- Search: Wikipedia API in the initial release (not general live web search).
- Exports: Markdown and printable PDF; PPTX generated in the browser.
- GitHub: integration is intentionally not enabled until a secure OAuth flow is configured.

No credit card should be required for the intended free setup. AI usage is quota-limited; do not enable paid billing.

## 1. Create Supabase project

1. Open https://supabase.com/dashboard and create a free project.
2. Choose a strong database password and keep it private.
3. Open SQL Editor → New query.
4. Paste and run all of `supabase/schema.sql`.
5. Open Project Settings → API. Copy the Project URL and the publishable/anon public key (never use a service-role key in the browser).
6. Authentication → URL Configuration: set Site URL to your Cloudflare Pages URL after deployment. Add that URL and `http://localhost:5173` to Redirect URLs.
7. For easiest first test, Authentication → Providers → Email: decide whether to require email confirmation. This is a personal-only release: configure the same owner email in the frontend and Worker allowlist. If confirmation is enabled, users must verify their email.

## 2. Deploy the API Worker

1. Open https://dash.cloudflare.com/ and create a free account.
2. In Workers & Pages, create a Worker named `modelfabric-api`.
3. Easiest route: install Node.js 20+ locally, clone this repository, then run:
   ```bash
   cd worker
   npm install
   npx wrangler login
   npx wrangler secret put SUPABASE_URL
   npx wrangler secret put SUPABASE_ANON_KEY\nnpx wrangler secret put OWNER_EMAIL
   npm run deploy
   ```
   Enter the Supabase Project URL, public anon/publishable key, and the exact email address you will use for your personal account. The owner email allowlist keeps the AI endpoint private. These are not service-role secrets.
4. In Worker → Settings → Bindings, add a Workers AI binding named exactly `AI`. (The wrangler.toml already declares it; check it appears after deployment.)
5. In Worker → Settings → Variables, set `APP_ORIGIN` to your deployed Pages URL, e.g. `https://your-project.pages.dev`. Redeploy after changing configuration.
6. Copy the Worker URL, e.g. `https://modelfabric-api.<your-subdomain>.workers.dev`.

## 3. Deploy the frontend

1. In Cloudflare → Workers & Pages → Create → Pages → Connect to Git.
2. Select `damnsunnyy/ModelFabric`.
3. Set root directory to `web`, build command to `npm run build`, output directory to `dist`.
4. Add these environment variables for Production (and Preview if desired):
   - `VITE_SUPABASE_URL` = your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = your public anon/publishable key
   - `VITE_API_URL` = your Worker URL\n   - `VITE_OWNER_EMAIL` = the exact email address allowed to sign in
5. Deploy. Copy the Pages URL and add it to Supabase Auth URL Configuration and the Worker `APP_ORIGIN`.

## 4. Local development (optional)

```bash
cd web
cp .env.example .env
# Fill in the three VITE_ values
npm install
npm run dev
```
Open http://localhost:5173.

## What works in this first cloud release

- Email/password sign-up and sign-in.
- Per-user conversation history, deletion and title search.
- Explicitly saved long-term memory, injected into relevant chat context.
- One hosted AI model through Workers AI.
- Wikipedia topic search.
- Markdown export, browser print-to-PDF, and PPTX generation.
- Mobile-responsive chat workspace.

## Not yet enabled / limitations

- Multi-model fan-out and judge synthesis: next engineering milestone. The cloud API is deliberately single-model first to keep the free quota from being consumed rapidly.
- General live web search with source citations: not included yet; Wikipedia search is clearly labeled.
- PDF/DOCX upload parsing: initial uploads accept TXT, Markdown, CSV and JSON only.
- GitHub integration: read-only public profile/repository lookup and recent commit metadata are enabled through GitHub's unauthenticated API. Private repositories, OAuth, and write actions are not enabled. No personal access token is requested.
- Voice, image generation, arbitrary file conversion, and background agents are not included in this initial build.
- There is no unlimited free AI. Workers AI has a daily free allowance and requests may stop when it is exhausted. Supabase free projects may pause after inactivity. Free-tier terms can change.

## Privacy and security notes

- Supabase RLS policies isolate conversations, messages and memories by authenticated user.
- The browser only receives the public Supabase key. The service-role key must never be added to Vite variables.
- Worker validates the Supabase access token before inference.
- Long-term memory is opt-in/manual in this release; raw conversation history is stored separately.
- Before opening signups to the public, add abuse controls, usage caps, email verification and monitoring. This build is owner-only/personal-first: the Worker rejects inference requests unless the signed-in email matches OWNER_EMAIL. Do not advertise it as a public multi-tenant production service.
