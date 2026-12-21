import asyncio
import unittest

from model_fabric.router import EnsembleRouter


class FakeClient:
    timeout = 1

    def __init__(self, responses):
        self.responses = responses

    async def chat(self, model, prompt):
        value = self.responses[model]
        if isinstance(value, Exception):
            raise value
        await asyncio.sleep(value[0])
        return value[1]


class RouterTests(unittest.IsolatedAsyncioTestCase):
    async def test_synthesize_falls_back_without_judge(self):
        client = FakeClient({"mistral": (0, "Answer A"), "llama": (0, "Answer B")})
        result = await EnsembleRouter(client, ["mistral", "llama"]).run("question")
        self.assertIn("Answer A", result.answer)
        self.assertIn("Answer B", result.answer)
        self.assertEqual(len(result.results), 2)

    async def test_fastest_returns_first_success(self):
        client = FakeClient({"slow": (0.08, "slow answer"), "fast": (0.01, "fast answer")})
        result = await EnsembleRouter(client, ["slow", "fast"]).run("question", "fastest")
        self.assertEqual(result.answer, "fast answer")

    async def test_peer_failure_does_not_abort_ensemble(self):
        client = FakeClient({"broken": RuntimeError("offline"), "healthy": (0, "usable")})
        result = await EnsembleRouter(client, ["broken", "healthy"]).run("question")
        self.assertIn("usable", result.answer)
        self.assertFalse(result.results[0].ok)
        self.assertTrue(result.results[1].ok)

    async def test_judge_synthesizes_successful_model_outputs(self):
        client = FakeClient({
            "alpha": (0, "The answer is 42."),
            "beta": (0, "I agree: 42."),
            "judge": (0, "Both models agree on 42."),
        })
        result = await EnsembleRouter(
            client, ["alpha", "beta"], judge_model="judge"
        ).run("What is the answer?")
        self.assertEqual(result.answer, "Both models agree on 42.")
        self.assertEqual(result.judge_model, "judge")

    async def test_failed_judge_falls_back_to_model_responses(self):
        client = FakeClient({
            "alpha": (0, "Primary answer"),
            "judge": RuntimeError("judge offline"),
        })
        result = await EnsembleRouter(
            client, ["alpha"], judge_model="judge"
        ).run("question")
        self.assertIn("Primary answer", result.answer)
        self.assertFalse(result.results[-1].ok)

    async def test_compare_preserves_each_model_result(self):
        client = FakeClient({"alpha": (0, "A"), "beta": (0, "B")})
        result = await EnsembleRouter(client, ["alpha", "beta"]).run("question", "compare")
        self.assertEqual(result.answer, "")
        self.assertEqual([item.response for item in result.results], ["A", "B"])

    async def test_empty_prompt_rejected(self):
        client = FakeClient({"mistral": (0, "ok")})
        with self.assertRaises(ValueError):
            await EnsembleRouter(client, ["mistral"]).run("  ")

    async def test_invalid_strategy_rejected(self):
        client = FakeClient({"mistral": (0, "ok")})
        with self.assertRaises(ValueError):
            await EnsembleRouter(client, ["mistral"]).run("question", "magic")

    async def test_empty_and_duplicate_model_names_normalized(self):
        client = FakeClient({"mistral": (0, "ok")})
        router = EnsembleRouter(client, ["mistral", "", "mistral"])
        self.assertEqual(router.models, ["mistral"])

    async def test_no_models_rejected(self):
        with self.assertRaises(ValueError):
            EnsembleRouter(FakeClient({}), ["", " "])

    async def test_non_positive_concurrency_rejected(self):
        with self.assertRaises(ValueError):
            EnsembleRouter(FakeClient({}), ["mistral"], max_concurrency=0)


if __name__ == "__main__":
    unittest.main()
