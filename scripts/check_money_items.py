"""Audit item scores on the same synthetic natal charts before and after a rule change."""
from hashlib import sha256
from statistics import mean, pstdev
import sys

from backend.v3.money import score
from backend.v3.money_rules import COUNTS, RULES
from scripts.check_money_axes import charts


def audit(offset):
    columns = [[] for _ in RULES]
    first, split = [0] * len(columns), [0.] * len(columns)
    axis_hash, item_hash = sha256(), sha256()
    n = 0
    for birth in charts(offset):
        result = score(birth)
        axes = result["axes"]
        assert not result["reason"] and tuple(len(a["items"]) for a in axes) == COUNTS
        axis_hash.update(bytes(a["score"] for a in axes))
        base = 0
        for axis in axes:
            values = [i["score"] for i in axis["items"]]
            item_hash.update(bytes(values))
            assert axis["count"] == len(values) and axis["total"] == sum(values)
            assert axis["score"] == (sum(values) + len(values)//2) // len(values)
            top = max(values)
            # Distribution diagnostic only: first maximum vs equally split ties.
            first[base + values.index(top)] += 1
            for j, item in enumerate(axis["items"], base):
                assert item["name"] == RULES[j][0]
                assert 0 <= item["score"] <= 100
                assert item["score"] == sum(points for _, points in item["rows"])
                columns[j].append(item["score"] / 10)
                if item["score"] == top:
                    split[j] += 1 / values.count(top)
            base += len(values)
        n += 1
    print(result["version"], "sample", offset, "n", n, "axes", axis_hash.hexdigest(),
          "items", item_hash.hexdigest())
    print("name mean sd min max first% split%")
    for rule, col, count, share in zip(RULES, columns, first, split, strict=True):
        print(rule[0], f"{mean(col):.2f} {pstdev(col):.2f} {min(col):.1f} {max(col):.1f}",
              f"{100*count/n:.1f} {100*share/n:.1f}")


if __name__ == "__main__":
    for sample in map(int, sys.argv[1:] or ("0", "1", "2")):
        audit(sample)
