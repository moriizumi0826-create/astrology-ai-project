"""Check equal-weight axes on deterministic synthetic natal charts."""
from datetime import date, timedelta
from statistics import mean, median, quantiles

from backend.v3.money import Birth, score
from backend.v3.money_rules import AXES, COUNTS, VERSION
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


def audit(offset):
    matrix = []
    for birth in charts(offset):
        axes = score(birth)["axes"]
        assert [a["name"] for a in axes] == list(AXES)
        for axis, count in zip(axes, COUNTS, strict=True):
            values = [item["score"] for item in axis["items"]]
            assert len(values) == count == axis["count"]
            assert axis["total"] == sum(values)
            assert axis["score"] == rounded(mean(values))
        matrix.append([a["score"] for a in axes])
    print(VERSION, "sample", offset, "n", len(matrix))
    summary(matrix)
    sizes = [sum(max(row)-value <= 3 for value in row) for row in matrix]
    print("within 0.3, groups 1 to 4", [sizes.count(n) for n in range(1, 5)])


if __name__ == "__main__":
    for i in range(3):
        audit(i)
