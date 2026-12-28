from __future__ import annotations


from harness_helpers import (
    run_harness,
)


def test_syntax_error_runtime_error_and_tle() -> None:
    res_syn = run_harness(
        {
            "code": "def broken(:\n    pass\n",
            "entrypoint": "broken",
            "fixtures": [],
        }
    )
    assert res_syn["verdict"] == "SYNTAX_ERROR"
    assert res_syn["phase"] == "syntax"
    assert "SyntaxError" in (res_syn["error"] or "")

    res_re = run_harness(
        {
            "code": "def boom(x): return 1 / x",
            "entrypoint": "boom",
            "fixtures": [
                {
                    "id": "re-1",
                    "name": "zero division",
                    "args": [0],
                    "expected": 1,
                    "comparator_id": "exact_equal",
                }
            ],
        }
    )
    assert res_re["verdict"] == "RE"
    assert res_re["phase"] == "execution"
    assert "ZeroDivisionError" in (res_re["error"] or "")

    res_missing_ep = run_harness(
        {
            "code": "def other(): return 1",
            "entrypoint": "solve",
            "fixtures": [],
        }
    )
    assert res_missing_ep["verdict"] == "RE"
    assert "missing or not callable" in (res_missing_ep["error"] or "")

    res_tle = run_harness(
        {
            "code": "def spin():\n    while True:\n        pass\n",
            "entrypoint": "spin",
            "timeout_ms": 200,
            "fixtures": [
                {
                    "id": "tle-1",
                    "name": "infinite loop",
                    "args": [],
                    "expected": 0,
                    "comparator_id": "exact_equal",
                }
            ],
        }
    )
    assert res_tle["verdict"] == "TLE"
    assert res_tle["phase"] == "execution"
    assert res_tle["execution_ms"] >= 150.0


def test_runner_errors_unknown_comparator_forbidden_hook_and_missing_modules() -> None:
    # Unknown comparator_id -> RUNNER_ERROR
    res_unknown = run_harness(
        {
            "code": "def f(): return 1",
            "entrypoint": "f",
            "fixtures": [
                {
                    "id": "bad-cmp",
                    "name": "arbitrary comparator",
                    "args": [],
                    "expected": 1,
                    "comparator_id": "eval_custom_python",
                }
            ],
        }
    )
    assert res_unknown["verdict"] == "RUNNER_ERROR"
    assert "unknown or unapproved comparator_id" in (res_unknown["error"] or "")

    # Card-provided hook/code key inside comparator_config -> RUNNER_ERROR
    res_hook = run_harness(
        {
            "code": "def f(): return 1",
            "entrypoint": "f",
            "fixtures": [
                {
                    "id": "hook-cmp",
                    "name": "forbidden hook",
                    "args": [],
                    "expected": 1,
                    "comparator_id": "exact_equal",
                    "comparator_config": {"hook": "import os; os.system('echo pwned')"},
                }
            ],
        }
    )
    assert res_hook["verdict"] == "RUNNER_ERROR"
    assert "Forbidden executable key" in (res_hook["error"] or "")

    # Missing fake required module -> RUNNER_ERROR
    res_fake_mod = run_harness(
        {
            "code": "def f(): return 1",
            "entrypoint": "f",
            "required_modules": ["bagu_nonexistent_fake_module_xyz"],
            "fixtures": [
                {
                    "id": "m1",
                    "name": "ok",
                    "args": [],
                    "expected": 1,
                    "comparator_id": "exact_equal",
                }
            ],
        }
    )
    assert res_fake_mod["verdict"] == "RUNNER_ERROR"
    assert res_fake_mod["phase"] == "import"
    assert "bagu_nonexistent_fake_module_xyz" in (res_fake_mod["error"] or "")

    # Missing torch when fixture requires_torch=True -> RUNNER_ERROR (skip if torch happens to be installed)
    probe = run_harness(
        {"code": "def f(): return 1", "entrypoint": "f", "fixtures": []}
    )
    if not probe["torch_available"]:
        res_torch = run_harness(
            {
                "code": "import torch\ndef f(): return torch.zeros(2)",
                "entrypoint": "f",
                "fixtures": [
                    {
                        "id": "t1",
                        "name": "needs torch",
                        "args": [],
                        "expected": [0.0, 0.0],
                        "comparator_id": "tensor_allclose",
                        "requires_torch": True,
                    }
                ],
            }
        )
        assert res_torch["verdict"] == "RUNNER_ERROR"
        assert res_torch["phase"] == "import"
        assert "PyTorch" in (res_torch["error"] or "")

        # User code importing torch directly when torch isn't installed -> RUNNER_ERROR
        res_torch_imp = run_harness(
            {
                "code": "import torch\ndef f(): return 1",
                "entrypoint": "f",
                "fixtures": [],
            }
        )
        assert res_torch_imp["verdict"] == "RUNNER_ERROR"
        assert res_torch_imp["phase"] == "import"

    # Malformed JSON input -> RUNNER_ERROR
    res_bad_json = run_harness("{not valid json")
    assert res_bad_json["verdict"] == "RUNNER_ERROR"
    assert res_bad_json["phase"] == "startup"


def test_stdout_stderr_capture_and_truncation() -> None:
    res = run_harness(
        {
            "code": (
                "import sys\n"
                "def noisy():\n"
                "    print('A' * 500)\n"
                "    sys.stderr.write('B' * 500)\n"
                "    return 42\n"
            ),
            "entrypoint": "noisy",
            "max_output_bytes": 128,
            "fixtures": [
                {
                    "id": "out-1",
                    "name": "truncated output",
                    "args": [],
                    "expected": 42,
                    "comparator_id": "exact_equal",
                }
            ],
        }
    )
    assert res["verdict"] == "AC"
    assert res["truncated"] is True
    assert res["stdout_truncated"] is True
    assert res["stderr_truncated"] is True
    assert len(res["stdout"].encode("utf-8")) <= 128
    assert len(res["stderr"].encode("utf-8")) <= 128

    # Non-truncated multibyte output stays intact
    res_ok = run_harness(
        {
            "code": "def greet():\n    print('hello 世界')\n    return 'ok'\n",
            "entrypoint": "greet",
            "max_output_bytes": 1024,
            "fixtures": [
                {
                    "id": "out-2",
                    "name": "small output",
                    "args": [],
                    "expected": "ok",
                    "comparator_id": "exact_equal",
                }
            ],
        }
    )
    assert res_ok["verdict"] == "AC"
    assert res_ok["truncated"] is False
    assert "hello 世界" in res_ok["stdout"]


def test_deterministic_rng_seeding_per_fixture() -> None:
    code = (
        "import random\n"
        "import numpy as np\n"
        "def sample():\n"
        "    return [round(random.random(), 8), round(float(np.random.rand()), 8)]\n"
    )
    payload = {
        "code": code,
        "entrypoint": "sample",
        "seed": 12345,
        "fixtures": [
            {
                "id": "s1",
                "name": "seed A",
                "seed": 99,
                "args": [],
                "expected": [0.0, 0.0],
                "comparator_id": "exact_equal",
            },
            {
                "id": "s2",
                "name": "seed A again",
                "seed": 99,
                "args": [],
                "expected": [0.0, 0.0],
                "comparator_id": "exact_equal",
            },
            {
                "id": "s3",
                "name": "seed B",
                "seed": 100,
                "args": [],
                "expected": [0.0, 0.0],
                "comparator_id": "exact_equal",
            },
        ],
    }
    r1 = run_harness(payload)
    r2 = run_harness(payload)
    assert r1["verdict"] == "WA"
    assert r2["verdict"] == "WA"

    # Extract actual values from exact_equal diff messages: same seed -> identical, different seed -> different
    m1 = r1["cases"][0]["message"]
    m2 = r1["cases"][1]["message"]
    m3 = r1["cases"][2]["message"]
    assert m1 == m2
    assert m1 != m3
    # Identical across separate process runs
    assert [c["message"] for c in r1["cases"]] == [c["message"] for c in r2["cases"]]


def test_timing_separation_and_json_safety_with_nan() -> None:
    # Ensure NaN/Inf from user return value never break JSON serialization.
    res = run_harness(
        {
            "code": (
                "import time\n"
                "def slow_nan():\n"
                "    time.sleep(0.05)\n"
                "    return [float('nan'), float('inf'), float('-inf')]\n"
            ),
            "entrypoint": "slow_nan",
            "timeout_ms": 2000,
            "fixtures": [
                {
                    "id": "nan-json",
                    "name": "special floats",
                    "args": [],
                    "expected": [1.0, 2.0, 3.0],
                    "comparator_id": "tensor_allclose",
                    "comparator_config": {"allow_nan": True, "allow_inf": True},
                }
            ],
        }
    )
    assert res["verdict"] == "WA"
    assert res["execution_ms"] >= 45.0
    assert res["cases"][0]["details"]["first_mismatch"]["actual"] == "NaN"
