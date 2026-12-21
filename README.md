# ModelFabric

[![Python CI](https://github.com/damnsunnyy/ModelFabric/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/damnsunnyy/ModelFabric/actions/workflows/ci.yml)

**A personal AI workspace and multi-model orchestration project.** ModelFabric combines a local Python/Ollama ensemble engine with a cloud-first web application designed to run on free tiers.

## Cloud application

The `web/` directory contains a React + TypeScript workspace with:
- Email/password authentication through Supabase.
- Private conversation history, search, and deletion.
- Explicitly saved long-term memory, kept separate from raw chat history.
- Hosted inference through a Cloudflare Worker + Workers AI.
- Wikipedia topic lookup. 
- Read-only public GitHub profile/repository explorer with recent commit context.
- Markdown export, browser print-to-PDF, and PPTX generation.
- Responsive desktop and mobile UI.

The first cloud release intentionally starts with one hosted model to preserve scarce free inference quota. The architecture is ready to grow into multi-model routing, but parallel calls are not enabled until quota and reliability controls are implemented.

## Cloud deployment

Read **[SETUP.md](SETUP.md)** for the complete beginner-friendly guide. It covers Supabase, Cloudflare Workers, Cloudflare Pages, environment variables, database schema and deployment.

**Free-tier warning:** this is a zero-cost-targeted student project, not unlimited free infrastructure. AI inference has provider quotas; free database projects can pause after inactivity; terms may change. Do not enable paid billing. The cloud inference endpoint supports a personal owner email allowlist.

## Local Python orchestrator

The `model_fabric/` package is a local-first Python orchestrator for Ollama models. It can return the fastest successful response, synthesize multiple model responses, or compare results with latency and failure details.

### Requirements
- Python 3.11+
- [Ollama](https://ollama.com/) running locally
- One or more local models

### Quick start
```bash
ollama serve
ollama pull mistral
ollama pull llama3.2
git clone https://github.com/damnsunnyy/ModelFabric.git
cd ModelFabric
python -m model_fabric --list
python -m model_fabric "Explain database indexing" --models mistral,llama3.2 --strategy synthesize --judge mistral
```

### Python tests
```bash
python -m unittest discover -s tests -v
python -m compileall -q model_fabric
```

The local package uses Python's standard library and tests do not require Ollama or network access.

## Repository layout
- `model_fabric/` — local Python orchestration engine and CLI.
- `tests/` — Python unit tests.
- `web/` — React web application.
- `worker/` — Cloudflare Worker API and hosted inference.
- `supabase/schema.sql` — database schema and row-level security.
- `SETUP.md` — cloud setup and deployment guide.
