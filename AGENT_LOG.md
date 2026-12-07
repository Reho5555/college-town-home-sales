# Agent log

Agent: Claude Code (Claude Opus 5.5), running locally.

## 2026-12-06: Read the assignment and build the site

- **Asked:** "幫我看這份作業要幹嘛 並完成" ("Look at what this assignment asks for, and complete it.")
- **Agent produced:**
  - A summary of the assignment and a pandas script, kept outside the repository, that computed reference answers for Q1 to Q6 and for sample settings of Q7 to Q10.
  - `scripts/build_site_data.py`, which makes `data/site_data.json` from the CSV.
  - The site: `js/stats.js` (every calculation), `js/app.js` (filters, map, charts, comparison, table, page address, theme) and `css/style.css`.
- **Checked or changed:**
  - Every answer on the site was compared with the pandas reference values: Q1 Davis $889,000; Q2 Athens 32.8%; Q3 Madison +1, State College +1, Athens −2; Q4 UIUC +7.6%, with decreases for UNC −4.6% and UC Davis −1.7%; Q5 Georgia 27 days, with a four-way tie at 7 days; Q6 UIUC 1.93%, Purdue 0.63%. Q7 to Q10 were checked at 3 bedrooms, $200,000 to $400,000, Champaign 2025, and UIUC at $400,000 with 3 or more bedrooms. All matched.
  - **Mistake caught:** the first pandas check for Q5 used all rows instead of the $10,000 to $5,000,000 price rule. It was rerun under the rule, and the medians did not change.
  - **Mistake caught:** the data script first assigned each city to the campus of its first row. A few rows have a city that does not match their coordinates, so it was changed to use the campus that most of a city's sales belong to.
  - **Bug caught in the browser:** the CARTO map tiles showed an "API key required" watermark, so the map was switched to Esri gray canvas tiles, which need no key.
  - **Bug caught in the browser:** the map's labels layer crashed the page before the map had a view. It was fixed by giving the labels their own pane.

## 2026-12-06: Design rounds

- **Asked:** (same session) finish the design and polish items in Part 4.
- **Agent produced:** three design rounds, each its own commit: (1) typography, palette and chart finish; (2) styled controls, focus and hover states, and sort icons; (3) responsive layout for tablet and phone.
- **Checked or changed:** viewed the site at 375px, 768px and 1280px wide in light and dark mode. Fixed overlapping axis labels, chart titles cut off on phones, key numbers overflowing their cards on tablets, and a header that wrapped at tablet width.
