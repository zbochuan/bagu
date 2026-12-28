from __future__ import annotations


from harness_helpers import (
    run_harness,
)


def test_exact_equal_and_unordered_equal() -> None:
    res = run_harness(
        {
            "code": "def add(a, b): return a + b",
            "entrypoint": "add",
            "fixtures": [
                {
                    "id": "int-1",
                    "name": "integers",
                    "args": [2, 3],
                    "expected": 5,
                    "comparator_id": "exact_equal",
                },
                {
                    "id": "str-1",
                    "name": "strings",
                    "args": ["ba", "gu"],
                    "expected": "bagu",
                    "comparator_id": "exact_equal",
                },
            ],
        }
    )
    assert res["verdict"] == "AC"
    assert all(c["passed"] for c in res["cases"])

    # Dict / list exact equal and bool != int strictness
    res_bool = run_harness(
        {
            "code": "def f(x): return x",
            "entrypoint": "f",
            "fixtures": [
                {
                    "id": "bool-mismatch",
                    "name": "bool vs int",
                    "args": [True],
                    "expected": 1,
                    "comparator_id": "exact_equal",
                }
            ],
        }
    )
    assert res_bool["verdict"] == "WA"

    # Unordered groups (group anagrams style)
    res_unord = run_harness(
        {
            "code": "def groups(): return [['tan', 'nat'], ['bat'], ['tea', 'eat', 'ate']]",
            "entrypoint": "groups",
            "fixtures": [
                {
                    "id": "g1",
                    "name": "anagram groups",
                    "args": [],
                    "expected": [["ate", "eat", "tea"], ["nat", "tan"], ["bat"]],
                    "comparator_id": "unordered_equal",
                }
            ],
        }
    )
    assert res_unord["verdict"] == "AC"

    # Unordered groups mismatch
    res_unord_wa = run_harness(
        {
            "code": "def groups(): return [['tan', 'nat'], ['bat']]",
            "entrypoint": "groups",
            "fixtures": [
                {
                    "id": "g2",
                    "name": "missing group",
                    "args": [],
                    "expected": [["nat", "tan"], ["bat"], ["eat"]],
                    "comparator_id": "unordered_equal",
                }
            ],
        }
    )
    assert res_unord_wa["verdict"] == "WA"


def test_numeric_close_and_tensor_allclose() -> None:
    res = run_harness(
        {
            "code": (
                "import numpy as np\n"
                "def make_tensor(scale):\n"
                "    return (np.array([[1.0, 2.0], [3.0, 4.0]], dtype=np.float32) * scale)\n"
            ),
            "entrypoint": "make_tensor",
            "fixtures": [
                {
                    "id": "nc1",
                    "name": "numeric close",
                    "args": [1.0],
                    "expected": [[1.000001, 2.0], [3.0, 3.999999]],
                    "comparator_id": "numeric_close",
                    "comparator_config": {"atol": 1e-5, "rtol": 1e-5},
                },
                {
                    "id": "ta1",
                    "name": "tensor allclose shape & dtype",
                    "args": [2.0],
                    "expected": [[2.0, 4.0], [6.0, 8.0]],
                    "comparator_id": "tensor_allclose",
                    "comparator_config": {
                        "shape": [2, 2],
                        "dtype": "float32",
                        "atol": 1e-5,
                        "rtol": 1e-5,
                        "axis": -1,
                    },
                },
            ],
        }
    )
    assert res["verdict"] == "AC"

    # Shape mismatch -> WA
    res_shape = run_harness(
        {
            "code": "import numpy as np\ndef f(): return np.zeros((2, 3), dtype=np.float32)",
            "entrypoint": "f",
            "fixtures": [
                {
                    "id": "shape-wa",
                    "name": "wrong shape",
                    "args": [],
                    "expected": [[0.0, 0.0], [0.0, 0.0], [0.0, 0.0]],
                    "comparator_id": "tensor_allclose",
                    "comparator_config": {"shape": [3, 2]},
                }
            ],
        }
    )
    assert res_shape["verdict"] == "WA"
    assert "shape mismatch" in res_shape["cases"][0]["message"]

    # Dtype mismatch -> WA
    res_dtype = run_harness(
        {
            "code": "import numpy as np\ndef f(): return np.zeros((2, 2), dtype=np.float64)",
            "entrypoint": "f",
            "fixtures": [
                {
                    "id": "dtype-wa",
                    "name": "wrong dtype",
                    "args": [],
                    "expected": [[0.0, 0.0], [0.0, 0.0]],
                    "comparator_id": "tensor_allclose",
                    "comparator_config": {"dtype": "float32"},
                }
            ],
        }
    )
    assert res_dtype["verdict"] == "WA"
    assert "dtype mismatch" in res_dtype["cases"][0]["message"]

    # NaN rejected when allow_nan=False
    res_nan = run_harness(
        {
            "code": "import numpy as np\ndef f(): return np.array([1.0, float('nan')])",
            "entrypoint": "f",
            "fixtures": [
                {
                    "id": "nan-wa",
                    "name": "unexpected nan",
                    "args": [],
                    "expected": [1.0, 0.0],
                    "comparator_id": "tensor_allclose",
                    "comparator_config": {"allow_nan": False},
                }
            ],
        }
    )
    assert res_nan["verdict"] == "WA"
    assert "NaN" in res_nan["cases"][0]["message"]

    # Inf rejected when allow_inf=False
    res_inf = run_harness(
        {
            "code": "import numpy as np\ndef f(): return np.array([1.0, float('inf')])",
            "entrypoint": "f",
            "fixtures": [
                {
                    "id": "inf-wa",
                    "name": "unexpected inf",
                    "args": [],
                    "expected": [1.0, 1.0],
                    "comparator_id": "tensor_allclose",
                    "comparator_config": {"allow_inf": False},
                }
            ],
        }
    )
    assert res_inf["verdict"] == "WA"
    assert "Inf" in res_inf["cases"][0]["message"]

    # Axis sum check
    res_axis = run_harness(
        {
            "code": "import numpy as np\ndef f(): return np.array([[0.2, 0.8], [0.5, 0.5]])",
            "entrypoint": "f",
            "fixtures": [
                {
                    "id": "axis-ac",
                    "name": "axis sum 1",
                    "args": [],
                    "expected": None,
                    "comparator_id": "tensor_allclose",
                    "comparator_config": {"axis": 1, "axis_sum": 1.0, "non_negative": True},
                }
            ],
        }
    )
    assert res_axis["verdict"] == "AC"
