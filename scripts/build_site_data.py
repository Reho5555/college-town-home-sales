"""Build data/site_data.json, a compact copy of the columns the site uses.

Run from the repository root:

    python3 scripts/build_site_data.py

It reads data/college_town_home_sales.csv (never edited) and writes data/site_data.json.
Only the Python standard library is used. Every row is kept: no price rule or other
filter is applied here, so the site can apply the rules itself (Q2, Q3 and Q9 need all rows).

Output layout (column arrays, one entry per sale, in CSV order):
  cities, universities   lookup lists; rows store an index into them
  cityCenters            median latitude and longitude of each city's sales (for the map)
  rows.city, rows.uni    index into cities / universities
  rows.price             sale_price in dollars
  rows.year, rows.month  from sale_date (null when sale_date is blank)
  rows.dom               days on market = contract_date - list_date, null unless both dates exist
  rows.beds, rows.area, rows.miles, rows.built, rows.tax
  rows.garage, rows.basement, rows.fireplace   1, 0, or null (blank = not reported)
"""

import csv
import json
import statistics
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "college_town_home_sales.csv"
OUT = ROOT / "data" / "site_data.json"


def to_date(s):
    return date.fromisoformat(s) if s else None


def to_int(s):
    return int(float(s)) if s not in ("", None) else None


def to_num(s):
    if s in ("", None):
        return None
    x = float(s)
    return int(x) if x.is_integer() else x


def main():
    with SRC.open(newline="", encoding="utf-8") as f:
        records = list(csv.DictReader(f))

    cities = sorted({f'{r["city"]}, {r["state"]}' for r in records})
    unis = sorted({r["university"] for r in records})
    ci = {c: i for i, c in enumerate(cities)}
    ui = {u: i for i, u in enumerate(unis)}

    cols = {k: [] for k in ["city", "uni", "price", "year", "month", "dom", "beds", "area",
                            "miles", "built", "tax", "garage", "basement", "fireplace"]}
    lat_by_city = {c: [] for c in cities}
    lon_by_city = {c: [] for c in cities}

    for r in records:
        city = f'{r["city"]}, {r["state"]}'
        sale = to_date(r["sale_date"])
        listed, contract = to_date(r["list_date"]), to_date(r["contract_date"])
        cols["city"].append(ci[city])
        cols["uni"].append(ui[r["university"]])
        cols["price"].append(to_int(r["sale_price"]))
        cols["year"].append(sale.year if sale else None)
        cols["month"].append(sale.month if sale else None)
        cols["dom"].append((contract - listed).days if listed and contract else None)
        cols["beds"].append(to_int(r["beds"]))
        cols["area"].append(to_int(r["living_area_sqft"]))
        cols["miles"].append(to_num(r["miles_to_campus"]))
        cols["built"].append(to_int(r["year_built"]))
        cols["tax"].append(to_num(r["tax_annual_amount"]))
        cols["garage"].append(to_int(r["has_garage"]))
        cols["basement"].append(to_int(r["has_basement"]))
        cols["fireplace"].append(to_int(r["has_fireplace"]))
        lat_by_city[city].append(float(r["latitude"]))
        lon_by_city[city].append(float(r["longitude"]))

    centers = [[round(statistics.median(lat_by_city[c]), 5),
                round(statistics.median(lon_by_city[c]), 5)] for c in cities]

    out = {
        "source": "data/college_town_home_sales.csv (version 1.0)",
        "rowCount": len(records),
        "cities": cities,
        "universities": unis,
        # The campus most of a city's sales belong to (used to group cities on the map)
        "cityUniversity": [
            statistics.mode(u for cc, u in zip(cols["city"], cols["uni"]) if cc == ci[c])
            for c in cities
        ],
        "cityCenters": centers,
        "rows": cols,
    }
    OUT.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)}: {len(records)} rows, {OUT.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
