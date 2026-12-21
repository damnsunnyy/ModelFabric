# ModelFabric

[![CI](https://github.com/damnsunnyy/ModelFabric/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/damnsunnyy/ModelFabric/actions/workflows/ci.yml)
[![Python](https://img.shields.io/badge/python-3.11%2B-blue)](https://www.python.org/)
[![Ollama](https://img.shields.io/badge/runtime-Ollama-black)](https://ollama.com/)

**A local-first Python orchestrator for running multiple Ollama models as an ensemble.**

ModelFabric sends a prompt to local models concurrently, isolates individual model failures, and returns either the first successful response, a consolidated answer, or structured comparisons with per-model latency and error details.

- No hosted inference, API keys, telemetry, or paid services.
- No third-party Python runtime dependencies; uses the Python standard library.
- Supports bounded concurrency, request timeouts, model discovery, JSON output, and optional judge-model synthesis.

> ModelFabric is an inference-time ensemble router, not a model-weight merger. Parallel models still compete for your machine's RAM/VRAM and compute.

## Requirements

- Python 3.11+
- [Ollama](https://ollama.com/) installed and running locally
- One or more models pulled into Ollama

## Quick start

```bash
ollama serve
ollama pull mistral
ollama pull llama3.2

git clone https://github.com/damnsunnyy/ModelFabric.git
cd ModelFabric

python -m model_fabric --list
python -m model_fabric "Explain database indexing" --models mistral,llama3.2 --strategy synthesize --judge mistral
```

Install as a command-line tool (optional):

```bash
python -m pip install .
model-fabric "Explain database indexing" --models mistral,llama3.2 --strategy compare --json
```

## Strategies

| Strategy | Behaviour | Use it when |
|---|---|---|
| `fastest` | Returns the first successful model response and cancels pending calls | Latency matters most |
| `synthesize` | Runs selected models concurrently, then optionally asks a judge model to synthesize their responses | You want breadth and one consolidated answer |
| `compare` | Returns each model's response, latency, and any error without a judge pass | You want to inspect model differences |

For a machine-readable report, append `--json`. In compare mode, JSON includes every model result and its status.

## Configuration

Copy the example configuration and edit the model tags to match `ollama list`:

```bash
cp config.example.json config.json
```

```json
{
  "base_url": "http://127.0.0.1:11434",
  "timeout_seconds": 120,
  "max_concurrency": 3,
  "models": ["mistral", "llama3.2"],
  "judge_model": "mistral"
}
```

The local `config.json` is git-ignored. You can override settings with CLI flags:

```bash
python -m model_fabric "Summarize this question" \
  --models mistral,llama3.2 \
  --strategy fastest \
  --timeout 90 \
  --json
```

## Development

Run the test suite and syntax check:

```bash
python -m unittest discover -s tests -v
python -m compileall -q model_fabric
```

Tests use a fake asynchronous Ollama client; they do not require Ollama, downloaded models, a GPU, or network access.

## Architecture

1. **Discover** locally installed Ollama model tags through `/api/tags`.
2. **Fan out** one prompt to selected models using asynchronous tasks and bounded concurrency.
3. **Isolate failures** so a timeout, missing model, or empty response does not discard successful peers.
4. **Select or synthesize** results according to the chosen strategy.
5. **Report provenance** with model names, individual latency, errors, and total elapsed time.

The optional judge prompt asks the model to merge agreement, preserve meaningful disagreement, and avoid inventing facts. It remains an LLM-generated answer and should be independently checked for important decisions.

## Resource planning

Start with two small quantized models. Increase `max_concurrency` only when your system can sustain the memory and compute load. Ollama may queue requests or slow down concurrent generations under memory pressure. Choose `fastest` when time-to-first-answer is more important than answer breadth.

## Scope

ModelFabric is a local Python core and CLI. It does not download models, call cloud providers, or run background services. The Ollama server and model lifecycle remain under your control.
