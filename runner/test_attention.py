from __future__ import annotations


from harness_helpers import (
    run_harness,
)


SOFTMAX_STABLE_CODE = """
import numpy as np

def softmax(x, axis=-1):
    arr = np.asarray(x, dtype=np.float64)
    shifted = arr - np.max(arr, axis=axis, keepdims=True)
    exps = np.exp(shifted)
    return exps / np.sum(exps, axis=axis, keepdims=True)
"""

SOFTMAX_NAIVE_CODE = """
import numpy as np

def softmax(x, axis=-1):
    arr = np.asarray(x, dtype=np.float64)
    exps = np.exp(arr)
    return exps / np.sum(exps, axis=axis, keepdims=True)
"""

ATTENTION_CODE = """
import numpy as np

def attention(q, k, v, mask=None, causal=False, mask_kind="auto"):
    q = np.asarray(q, dtype=np.float64)
    k = np.asarray(k, dtype=np.float64)
    v = np.asarray(v, dtype=np.float64)
    d_k = k.shape[-1]
    scores = np.matmul(q, np.swapaxes(k, -1, -2)) / np.sqrt(d_k)
    if causal:
        sq, sk = scores.shape[-2], scores.shape[-1]
        cmask = np.triu(np.ones((sq, sk), dtype=bool), k=1)
        scores = np.where(cmask, -np.inf, scores)
    if mask is not None:
        m = np.asarray(mask)
        if mask_kind == "boolean_keep" or (mask_kind == "auto" and m.dtype == np.bool_):
            scores = np.where(m, scores, -np.inf)
        elif mask_kind == "boolean_mask":
            scores = np.where(m, -np.inf, scores)
        else:
            scores = scores + m
    shifted = scores - np.max(scores, axis=-1, keepdims=True)
    exps = np.exp(shifted)
    weights = exps / np.sum(exps, axis=-1, keepdims=True)
    out = np.matmul(weights, v)
    return out.astype(np.float32), weights.astype(np.float32)
"""


def test_softmax_extreme_values_axis_shape_dtype_nan() -> None:
    # Passing stable softmax across extreme positive/negative values and multi-dim axes
    res_ac = run_harness(
        {
            "code": SOFTMAX_STABLE_CODE,
            "entrypoint": "softmax",
            "fixtures": [
                {
                    "id": "sm-extreme-pos",
                    "name": "extreme positive 1e4",
                    "args": [[[1e4, 1e4 + 1.0, 1e4 + 2.0], [1e4, 1e4, 1e4]]],
                    "kwargs": {"axis": -1},
                    "expected": None,
                    "comparator_id": "softmax_properties",
                    "comparator_config": {
                        "axis": -1,
                        "shape": [2, 3],
                        "dtype": "float64",
                        "atol": 1e-6,
                        "rtol": 1e-6,
                    },
                },
                {
                    "id": "sm-extreme-neg",
                    "name": "extreme negative -1e4",
                    "args": [[[-1e4, -1e4 - 1.0, -1e4 + 2.0]]],
                    "kwargs": {"axis": -1},
                    "expected": None,
                    "comparator_id": "softmax_properties",
                    "comparator_config": {
                        "axis": -1,
                        "shape": [1, 3],
                        "dtype": "float64",
                        "atol": 1e-6,
                        "rtol": 1e-6,
                    },
                },
                {
                    "id": "sm-3d-axis1",
                    "name": "3D tensor along axis=1",
                    "args": [
                        {
                            "__bagu_tensor__": True,
                            "generator": "uniform",
                            "shape": [2, 4, 3],
                            "low": -10.0,
                            "high": 10.0,
                            "dtype": "float64",
                            "seed": 7,
                        }
                    ],
                    "kwargs": {"axis": 1},
                    "expected": None,
                    "comparator_id": "softmax_properties",
                    "comparator_config": {"axis": 1, "shape": [2, 4, 3], "atol": 1e-6, "rtol": 1e-6},
                },
            ],
        }
    )
    assert res_ac["verdict"] == "AC"
    assert len(res_ac["cases"]) == 3

    # Naive softmax overflows to NaN on 1e4 and underflows to NaN on -1e4 -> WA
    res_naive = run_harness(
        {
            "code": SOFTMAX_NAIVE_CODE,
            "entrypoint": "softmax",
            "fixtures": [
                {
                    "id": "sm-overflow",
                    "name": "naive overflow",
                    "args": [[1e4, 1e4 + 1.0]],
                    "expected": None,
                    "comparator_id": "softmax_properties",
                    "comparator_config": {"axis": -1},
                },
                {
                    "id": "sm-underflow",
                    "name": "naive underflow",
                    "args": [[-1e4, -1e4 + 1.0]],
                    "expected": None,
                    "comparator_id": "softmax_properties",
                    "comparator_config": {"axis": -1},
                },
            ],
        }
    )
    assert res_naive["verdict"] == "WA"
    assert all(c["verdict"] == "WA" for c in res_naive["cases"])
    assert "NaN" in res_naive["cases"][0]["message"]
    assert "NaN" in res_naive["cases"][1]["message"]

    # Wrong axis / wrong shape / wrong dtype -> WA
    res_bad_props = run_harness(
        {
            "code": (
                "import numpy as np\n"
                "def wrong_axis(x): return np.exp(x) / np.sum(np.exp(x), axis=0, keepdims=True)\n"
            ),
            "entrypoint": "wrong_axis",
            "fixtures": [
                {
                    "id": "sm-wrong-axis",
                    "name": "normalizes wrong axis",
                    "args": [[[1.0, 2.0], [3.0, 4.0]]],
                    "expected": None,
                    "comparator_id": "softmax_properties",
                    "comparator_config": {"axis": -1},
                }
            ],
        }
    )
    assert res_bad_props["verdict"] == "WA"
    assert "sum to 1" in res_bad_props["cases"][0]["message"]

    res_bad_shape = run_harness(
        {
            "code": "import numpy as np\ndef f(x): return np.array([0.5, 0.5], dtype=np.float32)",
            "entrypoint": "f",
            "fixtures": [
                {
                    "id": "sm-bad-shape",
                    "name": "bad shape",
                    "args": [[[1.0, 2.0], [3.0, 4.0]]],
                    "expected": None,
                    "comparator_id": "softmax_properties",
                    "comparator_config": {"axis": -1, "shape": [2, 2]},
                }
            ],
        }
    )
    assert res_bad_shape["verdict"] == "WA"
    assert "shape mismatch" in res_bad_shape["cases"][0]["message"]

    res_bad_dtype = run_harness(
        {
            "code": "import numpy as np\ndef f(x): return np.array([0.5, 0.5], dtype=np.float64)",
            "entrypoint": "f",
            "fixtures": [
                {
                    "id": "sm-bad-dtype",
                    "name": "bad dtype",
                    "args": [[1.0, 1.0]],
                    "expected": None,
                    "comparator_id": "softmax_properties",
                    "comparator_config": {"axis": -1, "dtype": "float32"},
                }
            ],
        }
    )
    assert res_bad_dtype["verdict"] == "WA"
    assert "dtype mismatch" in res_bad_dtype["cases"][0]["message"]


def test_attention_and_mask_broadcast_shapes() -> None:
    # Test multiple broadcastable mask shapes: (Q, K), (1, 1, 1, K), (B, 1, Q, K), and causal
    q_spec = {"__bagu_tensor__": True, "generator": "randn", "shape": [2, 3, 4, 5], "dtype": "float32", "seed": 11}
    k_spec = {"__bagu_tensor__": True, "generator": "randn", "shape": [2, 3, 6, 5], "dtype": "float32", "seed": 12}
    v_spec = {"__bagu_tensor__": True, "generator": "randn", "shape": [2, 3, 6, 7], "dtype": "float32", "seed": 13}

    mask_2d = {
        "__bagu_tensor__": True,
        "values": [
            [0.0, 0.0, 0.0, 0.0, -1e9, -1e9],
            [0.0, 0.0, 0.0, -1e9, -1e9, -1e9],
            [0.0, 0.0, 0.0, 0.0, 0.0, -1e9],
            [0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
        ],
        "dtype": "float32",
    }
    mask_key_pad = {
        "__bagu_tensor__": True,
        "values": [[[[True, True, True, True, False, False]]]],
        "dtype": "bool",
    }
    mask_batch_q_k = {
        "__bagu_tensor__": True,
        "values": [
            [[[True, True, True, False, False, False]] * 4],
            [[[True, True, True, True, True, False]] * 4],
        ],
        "dtype": "bool",
    }

    res = run_harness(
        {
            "code": ATTENTION_CODE,
            "entrypoint": "attention",
            "fixtures": [
                {
                    "id": "attn-2d-additive",
                    "name": "mask shape (Q, K) additive",
                    "args": [q_spec, k_spec, v_spec, mask_2d],
                    "expected": None,
                    "comparator_id": "attention_properties",
                    "comparator_config": {
                        "shape": [2, 3, 4, 7],
                        "dtype": "float32",
                        "atol": 1e-4,
                        "rtol": 1e-4,
                        "return_weights": True,
                        "mask_kind": "additive",
                    },
                },
                {
                    "id": "attn-111k-bool",
                    "name": "mask shape (1, 1, 1, K) bool keep",
                    "args": [q_spec, k_spec, v_spec, mask_key_pad],
                    "kwargs": {"mask_kind": "boolean_keep"},
                    "expected": None,
                    "comparator_id": "attention_properties",
                    "comparator_config": {
                        "shape": [2, 3, 4, 7],
                        "dtype": "float32",
                        "atol": 1e-4,
                        "rtol": 1e-4,
                        "return_weights": True,
                        "mask_kind": "boolean_keep",
                    },
                },
                {
                    "id": "attn-b1qk-bool",
                    "name": "mask shape (B, 1, Q, K) bool keep",
                    "args": [q_spec, k_spec, v_spec, mask_batch_q_k],
                    "kwargs": {"mask_kind": "boolean_keep"},
                    "expected": None,
                    "comparator_id": "attention_properties",
                    "comparator_config": {
                        "shape": [2, 3, 4, 7],
                        "dtype": "float32",
                        "atol": 1e-4,
                        "rtol": 1e-4,
                        "return_weights": True,
                        "mask_kind": "boolean_keep",
                    },
                },
                {
                    "id": "attn-causal",
                    "name": "causal self-attention",
                    "args": [q_spec, k_spec, v_spec],
                    "kwargs": {"causal": True},
                    "expected": None,
                    "comparator_id": "attention_properties",
                    "comparator_config": {
                        "causal": True,
                        "shape": [2, 3, 4, 7],
                        "dtype": "float32",
                        "atol": 1e-4,
                        "rtol": 1e-4,
                        "return_weights": True,
                    },
                },
            ],
        }
    )
    assert res["verdict"] == "AC", res
    assert res["cases"][0]["details"]["mask_shape"] == [4, 6]
    assert res["cases"][1]["details"]["mask_shape"] == [1, 1, 1, 6]
    assert res["cases"][2]["details"]["mask_shape"] == [2, 1, 4, 6]

    # Unbroadcastable mask shape -> RUNNER_ERROR (invalid fixture)
    bad_mask = {"__bagu_tensor__": True, "values": [0.0, 0.0, 0.0], "dtype": "float32"}
    res_bad_mask = run_harness(
        {
            "code": (
                "import numpy as np\n"
                "def f(q, k, v, mask=None): return np.zeros((2, 3, 4, 7), dtype=np.float32)\n"
            ),
            "entrypoint": "f",
            "fixtures": [
                {
                    "id": "attn-bad-mask",
                    "name": "unbroadcastable mask",
                    "args": [q_spec, k_spec, v_spec, bad_mask],
                    "expected": None,
                    "comparator_id": "attention_properties",
                    "comparator_config": {},
                }
            ],
        }
    )
    assert res_bad_mask["verdict"] == "RUNNER_ERROR"
    assert "not broadcastable" in (res_bad_mask["error"] or "")

    # Missing scaling factor -> WA
    unscaled_code = ATTENTION_CODE.replace("/ np.sqrt(d_k)", "")
    res_unscaled = run_harness(
        {
            "code": unscaled_code,
            "entrypoint": "attention",
            "fixtures": [
                {
                    "id": "attn-unscaled",
                    "name": "forgot scaling",
                    "args": [q_spec, k_spec, v_spec],
                    "expected": None,
                    "comparator_id": "attention_properties",
                    "comparator_config": {"atol": 1e-4, "rtol": 1e-4, "return_weights": True},
                }
            ],
        }
    )
    assert res_unscaled["verdict"] == "WA"
