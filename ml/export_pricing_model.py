"""
تصدير نموذج التسعير الذكي (models/pricing_model.joblib) لملف JSON بيشتغل جوه المتصفح (web/pricing.js).

ليه؟ الموقع static ومتصل بـ Supabase مباشرة. بالشكل ده التاجر بياخد اقتراح الخصم فورًا من غير ما نحتاج
سيرفر Python شغال، والـ API (/seller/offers/recommend-discount) بيفضل موجود للتطبيق.

    python export_pricing_model.py                  # يكتب ../web/models/pricing-model.json
    python export_pricing_model.py --fixture        # + ملف مقارنة (Python مقابل JS) للاختبار

لو scikit-learn مش متسطّب، السكريبت بيقرا الملف بفك "خفيف" (من غير ما يشغّل كود sklearn)،
بس ملف المقارنة محتاج sklearn عشان يحسب التوقعات الأصلية.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
MODEL = HERE / "models" / "pricing_model.joblib"
OUT = HERE.parent / "web" / "models" / "pricing-model.json"
FIXTURE = HERE.parent / "web" / "tests" / "pricing-fixture.json"
MODEL_VERSION = "pricing-gbm-v1"


def load_real():
    sys.path.insert(0, str(HERE))
    import joblib
    import pricing  # noqa: F401  (النموذج متحفظ باسم الوحدة pricing)

    return joblib.load(MODEL), True


def load_light():
    """فك الملف من غير sklearn: أي كلاس من sklearn أو pricing بيتحوّل لكائن بسيط بيحفظ حالته."""
    import joblib.numpy_pickle as jnp

    class Stub:
        def __init__(self, *args, **kwargs):
            self._args = args

        def __setstate__(self, state):
            if isinstance(state, dict):
                self.__dict__.update(state)
            elif isinstance(state, tuple) and len(state) == 2 and isinstance(state[1], dict):
                self.__dict__.update(state[1])
            else:
                self._state = state

    stubs: dict = {}
    original = jnp.NumpyUnpickler.find_class

    def find_class(self, module, name):
        if module.startswith("sklearn") or module == "pricing":
            return stubs.setdefault((module, name), type(name, (Stub,), {}))
        return original(self, module, name)

    jnp.NumpyUnpickler.find_class = find_class
    try:
        import joblib
        return joblib.load(MODEL), False
    finally:
        jnp.NumpyUnpickler.find_class = original


def export(pm) -> dict:
    model = pm.model
    feats = ["seller_id", "seller_type", "category", "original_price", "quantity", "discount", "hours_left",
             "dow", "is_weekend", "is_ramadan", "rain", "temp_c"]
    cats = ["seller_id", "seller_type", "category"]
    cat_idx = [feats.index(c) for c in cats]

    bin_mapper = model._bin_mapper
    is_cat = np.asarray(bin_mapper.is_categorical_, dtype=bool)
    assert list(np.flatnonzero(is_cat)) == cat_idx, "ترتيب الخصائص التصنيفية مختلف عن المتوقع"
    known = {str(i): sorted(int(v) for v in np.asarray(bin_mapper.bin_thresholds_[i])) for i in cat_idx}

    trees = []
    for iteration in model._predictors:
        assert len(iteration) == 1, "متوقع شجرة واحدة لكل دورة (انحدار)"
        pred = iteration[0]
        nodes = pred.nodes
        is_leaf = nodes["is_leaf"].astype(bool)
        is_categorical = nodes["is_categorical"].astype(bool)
        f = np.where(is_leaf, -1, nodes["feature_idx"]).astype(int)
        t = np.where(is_categorical, nodes["bitset_idx"], nodes["num_threshold"])
        trees.append({
            "f": f.tolist(),
            "t": [0 if leaf else (int(x) if c else float(np.float64(x))) for x, c, leaf in zip(t, is_categorical, is_leaf)],
            "l": nodes["left"].astype(int).tolist(),
            "r": nodes["right"].astype(int).tolist(),
            "m": nodes["missing_go_to_left"].astype(int).tolist(),
            "v": [round(float(v), 10) if leaf else 0 for v, leaf in zip(nodes["value"], is_leaf)],
            "b": np.asarray(pred.raw_left_cat_bitsets, dtype=np.uint32).tolist(),
        })

    maps = {c: {str(k.item() if hasattr(k, "item") else k): int(v) for k, v in pm.maps[c].items()} for c in cats}
    baseline = float(np.asarray(model._baseline_prediction).ravel()[0])

    return {
        "version": MODEL_VERSION,
        "features": feats,
        "categorical_idx": cat_idx,
        "maps": maps,
        "known_categories": known,
        "baseline": baseline,
        "discounts": [round(float(d), 2) for d in np.round(np.arange(0.10, 0.801, 0.05), 2)],
        "trees": trees,
    }


def make_fixture(pm, n=400, seed=7) -> list[dict]:
    """عروض عشوائية + توقعات sklearn الأصلية، عشان نتأكد إن نسخة JS بتطلع نفس الأرقام."""
    import pandas as pd

    rng = np.random.default_rng(seed)
    seller_ids = [int(s) for s in pm.maps["seller_id"]] + [999]                 # 999 = تاجر جديد
    seller_types = list(pm.maps["seller_type"]) + ["", "Other"]
    categories = list(pm.maps["category"]) + ["Meat"]
    rows = []
    for _ in range(n):
        rows.append({
            "seller_id": int(rng.choice(seller_ids)),
            "seller_type": str(rng.choice(seller_types)),
            "category": str(rng.choice(categories)),
            "original_price": float(np.round(rng.uniform(5, 120), 1)),
            "quantity": int(rng.integers(1, 120)),
            "discount": float(rng.choice(np.round(np.arange(0.10, 0.801, 0.05), 2))),
            "hours_left": float(np.round(rng.uniform(0.5, 16), 2)),
            "dow": int(rng.integers(0, 7)),
            "is_weekend": int(rng.integers(0, 2)),
            "is_ramadan": int(rng.integers(0, 2)),
            "rain": int(rng.integers(0, 2)),
            "temp_c": float(np.round(rng.uniform(8, 42), 1)),
        })
    preds = pm.predict(pd.DataFrame(rows))
    for row, p in zip(rows, preds):
        row["expected"] = float(p)

    recs = []
    for row in rows[:60]:
        offer = {k: v for k, v in row.items() if k not in ("discount", "expected")}
        recs.append({"offer": offer, "revenue": pm.recommend(offer, "revenue"), "rescue": pm.recommend(offer, "rescue")})
    return {"predictions": rows, "recommendations": recs}


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")   # رسائل عربي على ويندوز
    parser = argparse.ArgumentParser()
    parser.add_argument("--fixture", action="store_true", help="اكتب ملف مقارنة للاختبار (محتاج sklearn)")
    args = parser.parse_args()

    try:
        pm, real = load_real()
    except ImportError:
        pm, real = load_light()
        print("scikit-learn مش متسطّب: استخدمنا الفك الخفيف.")

    data = export(pm)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    n_nodes = sum(len(t["f"]) for t in data["trees"])
    print(f"wrote {OUT.relative_to(HERE.parent)}: {len(data['trees'])} trees, {n_nodes} nodes, "
          f"{OUT.stat().st_size / 1024:.0f} KB")

    if args.fixture:
        if not real:
            sys.exit("ملف المقارنة محتاج scikit-learn.")
        FIXTURE.parent.mkdir(parents=True, exist_ok=True)
        FIXTURE.write_text(json.dumps(make_fixture(pm), ensure_ascii=False), encoding="utf-8")
        print(f"wrote {FIXTURE.relative_to(HERE.parent)}")


if __name__ == "__main__":
    main()
