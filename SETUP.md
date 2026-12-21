# ModelFabric — complete free-first deployment guide

This guide deploys the personal web app. The existing local Python/Ollama engine remains available separately.

## What the cloud version includes

- Email/password sign-up and sign-in.
- Private conversation history, chat-title filtering, and deletion.
- Manually saved long-term memories, injected into relevant prompts.
- One hosted AI model through Cloudflare Workers AI.
- Wikipedia topic search (not general live web search).
- Read-only public GitHub profile/repository lookup and recent commit metadata.
- Markdown export, browser print-to-PDF, and PPTX generation.
- Responsive desktop/mobile interface.

The cloud app is intentionally personal/owner-only. The Worker requires your configured email address. It does not expose a public AI endpoint.

## Free-tier reality

The configured model is Google Gemma 4 26B A4B: @cf/google/gemma-4-26b-a4b-it. Cloudflare currently lists this model among models available on the Workers Free plan. Workers AI provides 10,000 Neurons per day on the Free plan; after that allowance is exhausted, inference requests fail until the daily reset. Other models can require a paid plan. Do not enable paid billing or switch models without checking their current plan requirements.

The target setup should cost ₹0. Free quotas, availability, inactivity policies and provider terms can change. No free provider promises unlimited usage.

## Part 1 — Create the Supabase database and login system

1. Open https://supabase.com/dashboard and create a free project.
2. Pick a database password and save it somewhere private. You will not need to put it in the website.
3. In your project, open SQL Editor → New query.
4. Open this repository file in another tab: https://github.com/damnsunnyy/ModelFabric/blob/main/supabase/schema.sql
5. Copy the entire SQL file, paste it into Supabase SQL Editor, and press Run. This creates the chat, messages and memory tables plus user-isolation policies.
6. Open Project Settings → API. Copy:
   - Project URL.
   - Publishable key (or legacy anon public key).
   Never use the service_role key in the frontend.
7. Open Authentication → URL Configuration. You will return here after Cloudflare Pages gives you the website URL. Add the final Pages URL to the allowed redirect URLs.
8. Under Authentication → Providers → Email, keep email/password enabled. For the first test, you may turn email confirmation off; if you leave it on, verify the confirmation email before signing in.

## Part 2 — Create and deploy the AI API

1. Create a free account at https://dash.cloudflare.com/.
2. Install Node.js 20 or newer from https://nodejs.org/ if it is not already installed. On a Mac, download the macOS installer and complete the installation.
3. Open Terminal and paste these commands one at a time:

       git clone https://github.com/damnsunnyy/ModelFabric.git
       cd ModelFabric/worker
       npm install
       npx wrangler login

   A browser window opens. Sign in to Cloudflare and authorize Wrangler.

4. Still in Terminal, run these commands one at a time. Wrangler will prompt you to paste a value after each command:

       npx wrangler secret put SUPABASE_URL
       npx wrangler secret put SUPABASE_ANON_KEY
       npx wrangler secret put OWNER_EMAIL

   - SUPABASE_URL: paste the Project URL from Supabase.
   - SUPABASE_ANON_KEY: paste the public publishable/anon key from Supabase.
   - OWNER_EMAIL: paste the exact email address you will use to sign in to ModelFabric.

   These are Worker-side settings. Do not paste them into a public GitHub issue or commit them to the repository.

5. Deploy the Worker:

       npm run deploy

6. Terminal prints a URL similar to https://modelfabric-api.your-subdomain.workers.dev. Copy it. This is your Worker URL.
7. The worker/wrangler.toml file already declares the Workers AI binding named AI and the Gemma model. You should not need to add the binding manually. In the Cloudflare dashboard, open Workers & Pages → modelfabric-api → Settings → Bindings and confirm that the AI binding exists.
8. The Worker accepts Cloudflare Pages *.pages.dev origins. If you later attach a custom domain, change APP_ORIGIN in worker/wrangler.toml to your exact HTTPS domain and redeploy.

## Part 3 — Deploy the website

1. In Cloudflare Dashboard, open Workers & Pages → Create → Pages → Connect to Git.
2. Connect your GitHub account if prompted, then select damnsunnyy/ModelFabric.
3. Set:
   - Project name: modelfabric (or another available name).
   - Production branch: main.
   - Root directory: web.
   - Build command: npm run build.
   - Build output directory: dist.
4. Before the first deployment, add these Production environment variables in the Pages project settings:

   | Variable | Value |
   |---|---|
   | VITE_SUPABASE_URL | Supabase Project URL |
   | VITE_SUPABASE_ANON_KEY | Supabase publishable/anon public key |
   | VITE_API_URL | Worker URL from Part 2 |
   | VITE_OWNER_EMAIL | The exact owner email configured in the Worker |

5. Save the variables and deploy the Pages project.
6. Cloudflare gives you a URL similar to https://modelfabric.pages.dev. Copy it. This is your Website URL.

## Part 4 — Finish Supabase authentication settings

1. Return to Supabase → Authentication → URL Configuration.
2. Set Site URL to your Website URL, e.g. https://modelfabric.pages.dev.
3. Add the same Website URL to Redirect URLs.
4. Save the changes.
5. Open the Website URL, create your account using the owner email, verify email if required, and sign in.

## Part 5 — Test the app

Run these tests in order:

1. Sign up and sign in.
2. Send a normal prompt and confirm a response appears.
3. Refresh the page, open the same chat from the left history list, and confirm messages remain.
4. Open Saved memory, save a harmless preference, then start another chat and verify it is used when relevant.
5. Open Search topics and search for a subject. This currently searches Wikipedia.
6. Open GitHub from the composer tools. Search damnsunnyy, choose one of the listed repositories, then press Inspect. Open a repository and try Use repository context in chat.
7. In a conversation, test Export MD, Save PDF (choose Save as PDF in the browser print dialog), and Make PPTX.
8. Delete a test conversation and a test memory.

## Optional local development

From the repository root:

       cd web
       cp .env.example .env

Fill in the four VITE_ values in .env, then run:

       npm install
       npm run dev

Open http://localhost:5173.

## Current limitations — do not mistake these for completed features

- Multi-model cloud orchestration and judge synthesis: not enabled yet. The cloud app currently calls one hosted model to protect the free quota. The local Python CLI still supports multi-model Ollama orchestration.
- General web search and citations: not enabled. The search panel is a Wikipedia lookup, not Google/Bing-style web search.
- File parsing: uploads currently accept TXT, Markdown, CSV and JSON text. PDF/DOCX extraction is not enabled.
- Documents: PDF is produced through the browser's print-to-PDF dialog. PPTX is generated from the assistant's response text; it is a basic editable slide deck, not a full design engine.
- GitHub: public repositories/profiles and recent commits only. No private repository access, OAuth, or write operations.
- Voice, image generation, background agents, and arbitrary file conversion: not included in this first release.
- Streaming: responses currently arrive after the model completes, not token-by-token.

## Privacy and security

- Supabase Row Level Security restricts conversations, messages and memories to their owner.
- The frontend uses only the public Supabase key. Never put a Supabase service-role key in a VITE_ variable.
- The Worker validates the Supabase access token and checks the owner email allowlist before inference. It fails closed if the allowlist is missing.
- Long-term memory is manually saved; raw chat history is stored separately.
- Do not make the project public-facing or remove the owner allowlist without adding proper abuse prevention, rate limits and security review.
