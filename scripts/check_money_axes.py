"""Compare the same synthetic natal charts under the former and current axis rules."""
from collections import Counter
from datetime import date, timedelta
from statistics import mean, median, quantiles

from backend.v3.money import Birth, score
from backend.v3.money_rules import AXES
from backend.v3.money_score import rounded


def charts(offset=0):
    # Stratify across years, seasons, local hours and locations without sampling live data.
    places = [(35.68, 139.76, "Asia/Tokyo"), (43.06, 141.35, "Asia/Tokyo"),
              (26.21, 127.68, "Asia/Tokyo"), (51.51, -.13, "Europe/London"),
              (-33.87, 151.21, "Australia/Sydney"), (40.71, -74.01, "America/New_York")]
    for i in range(1500):
        lat, lon, zone = places[i % len(places)]
        day = date(1940, 1, 1) + timedelta(days=(i * 7919 + offset * 131) % 29220)
        minute = (i * 127 + i // 6 * 31 + offset * 43) % 1440
        yield Birth(day=day, clock=f"{minute//60:02}:{minute%60:02}", latitude=lat,
                    longitude=lon, zone=zone, fold=0)


def summary(matrix):
    spans = [max(row)-min(row) for row in matrix]
    def stats(values):
        deciles = quantiles(values, n=10, method="inclusive")
        return [round(v/10, 2) for v in (min(values), deciles[0], median(values), deciles[-1], max(values))]
    print("span min/p10/p50/p90/max", stats(spans), "ties at top",
          sum(row.count(max(row)) > 1 for row in matrix))
    for j, col in enumerate(zip(*matrix)):
        leads = sum(1 / row.count(max(row)) for row in matrix if row[j] == max(row))
        print(AXES[j], "mean", round(mean(col)/10, 2), "distribution", stats(col),
              "top share %", round(100*leads/len(matrix), 1))


def compare(offset):
    old, new, limits = [], [], Counter()
    for birth in charts(offset):
        axes = score(birth)["axes"]
        prior, current = [], []
        for axis in axes:
            items = axis["items"]
            prior.append(rounded(mean(item["score"] for item in items)))
            current.append(axis["score"])
            assert sum(row["points"] for row in axis["rows"]) == axis["score"]
            for row in axis["rows"]:
                if row["kind"] == "limit":
                    limits[row["label"][:2]] += 1
        old.append(prior)
        new.append(current)
    print("sample", offset, "old")
    summary(old)
    print("new", "limits", limits)
    summary(new)


if __name__ == "__main__":
    compare(0)
    compare(1)
    compare(2)
