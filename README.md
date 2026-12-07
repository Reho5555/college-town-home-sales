# College-Town Home Sales

An interactive website that analyzes 35,442 home sales around 11 university campuses in 18 college towns, from Davis, CA to Charlottesville, VA (2023 to early 2026).

## Live site

https://reho5555.github.io/college-town-home-sales/

## What the site answers

- **Ten market questions (Q1 to Q10)**, each with a written answer and a chart: which city is most expensive, how a few extreme sales distort averages, how prices changed from 2024 to 2025, how fast homes sell, how heavy property taxes are, and four questions you can set yourself (a number of bedrooms, a price range, a city and year, a campus area with a budget).
- **Explore the market:** filters for campus area, city, year, bedrooms, price, distance to campus, year built, and garage, basement and fireplace (with Any, Yes, No and Unknown). Key numbers, a map, two charts and a sortable table all follow the filters. Clicking a city on the map filters to it.
- **Compare two places:** two cities or two campus areas side by side.
- **Shareable views:** every filter and question setting is saved in the page address, so a copied link opens the same view.
- **Insights:** how blank listing dates affect days on market, and what it was like to build this with a coding agent.
- Light and dark modes, and a layout that works on desktop, tablet and phone.

## Data notes

- **Source:** College-town home sales dataset, version 1.0 (2026), in `data/`. The five dataset files are not edited.
- **Price rule:** every figure uses sales from $10,000 to $5,000,000, inclusive (35,371 of 35,442 sales), except Q2 and the "all rows" ranking in Q3, which use every row, and Q9, which uses every row with a sale date. The rule removes a $0 sale and other errors, and a few very high sales (up to $81,510,000).
- **Days on market** is `contract_date - list_date`, only on sales with both dates. A blank is left out, never counted as zero.
- **Year and month** come from `sale_date`. **City** is city and state together. **Campus area** is the `university` column.
- **Medians** unless a question asks for the mean; **ties** are all reported.
- **Duplicates:** no rows are removed for sharing a street address; `listing_id` is the key.
- **Property tax (Q6):** only rows with a tax amount above $0 and below 10% of the sale price.
- **Missing values:** garage, basement and fireplace blanks count as Unknown. Living area of 0 is left out of living-area figures.
- **Home type** is unreliable (condo units are labeled single family), so the site does not use it.

The full rules are in the site's "Data & methods" section.

## How it is built

- Plain HTML, CSS and JavaScript, published by GitHub Pages with no build step.
- `scripts/build_site_data.py` makes `data/site_data.json`, a 1.8 MB copy of the columns the site uses, from the CSV. It keeps every row and adds days on market and each city's median location. To rebuild it (Python 3, standard library only):

  ```
  python3 scripts/build_site_data.py
  ```

- `js/stats.js` computes every answer from that file in the browser. `js/app.js` draws the page.
- Charts: [Apache ECharts](https://echarts.apache.org/). Map: [Leaflet](https://leafletjs.com/) with Esri gray canvas basemaps. Fonts: Inter and Fraunces (Google Fonts).

## Tools we used

Built with **Claude Code (Claude Opus 5.5)**, an AI coding agent running locally. The agent wrote the code. Its answers for Q1 to Q10 were checked against a separate pandas calculation. See `AGENT_LOG.md` for the sessions.

## Citation

College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026.
