"""Score each axis only from the integer scores on its item list."""


def summarize_axis(name, items):
    count = len(items)
    if not count or any(item["score"] is None for item in items):
        return dict(name=name, items=items, count=count, total=None, score=None)
    total = sum(item["score"] for item in items)
    # One half-up rounding at the end, without a floating point conversion.
    score = (2 * total + count) // (2 * count)
    return dict(name=name, items=items, count=count, total=total, score=score)
