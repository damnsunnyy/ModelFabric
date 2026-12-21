from __future__ import annotations

import argparse
import asyncio
import json
from pathlib import Path

from .router import EnsembleRouter, OllamaClient


def load_config(path: Path) -> dict:
    if not path.exists():
        return {}
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("Configuration must be a JSON object")
    return data


def render_comparison(results: list[dict]) -> str:
    sections = []
    for item in results:
        status = "OK" if item["ok"] else "FAILED"
        sections.append(
            f"### {item['model']} — {status} ({item['latency_ms']} ms)\n"
            f"{item['response'] if item['ok'] else item['error']}"
        )
    return "\n\n".join(sections)


async def execute(args: argparse.Namespace) -> int:
    try:
        config = load_config(Path(args.config))
        base_url = args.base_url or config.get("base_url", "http://127.0.0.1:11434")
        timeout = args.timeout if args.timeout is not None else config.get("timeout_seconds", 120)
        client = OllamaClient(base_url, timeout)

        if args.list:
            for tag in await client.tags():
                print(tag)
            return 0

        configured_models = config.get("models", ["mistral"])
        models = args.models.split(",") if args.models else configured_models
        judge = args.judge if args.judge is not None else config.get("judge_model")
        router = EnsembleRouter(
            client,
            models,
            judge,
            config.get("max_concurrency", 3),
        )
        result = await router.run(args.prompt, args.strategy)
        payload = result.to_dict()

        if args.json:
            print(json.dumps(payload, indent=2, ensure_ascii=False))
        elif args.strategy == "compare":
            print(render_comparison(payload["models"]))
        else:
            print(result.answer)

        return 0 if any(item.ok for item in result.results) else 1
    except (OSError, ValueError, TypeError, json.JSONDecodeError) as exc:
        print(f"ModelFabric configuration error: {exc}")
        return 2
    except Exception as exc:
        print(f"ModelFabric request failed: {type(exc).__name__}: {exc}")
        return 2


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Run local Ollama models concurrently as an ensemble."
    )
    parser.add_argument("prompt", nargs="?", default="")
    parser.add_argument("--config", default="config.json")
    parser.add_argument("--base-url")
    parser.add_argument("--models", help="Comma-separated Ollama model tags")
    parser.add_argument("--judge", help="Model used to synthesize ensemble responses")
    parser.add_argument(
        "--strategy",
        choices=["fastest", "synthesize", "compare"],
        default="synthesize",
    )
    parser.add_argument("--timeout", type=float)
    parser.add_argument("--list", action="store_true", help="List locally installed Ollama models")
    parser.add_argument("--json", action="store_true", help="Print structured JSON output")
    args = parser.parse_args()

    if not args.list and not args.prompt.strip():
        parser.error("provide a prompt or use --list")
    if args.timeout is not None and args.timeout <= 0:
        parser.error("--timeout must be greater than zero")
    return asyncio.run(execute(args))


if __name__ == "__main__":
    raise SystemExit(main())
