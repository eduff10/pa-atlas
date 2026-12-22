# PA Atlas

A job-search site for a new-grad physician assistant (Class of 2027, Midwestern University — Downers Grove).

**Live:** https://eduff10.github.io/pa-atlas/

## What it does

- **Jobs** — live PA postings scraped from two public sources (Health eCareers + USAJOBS federal), with filters for state, specialty, source, "hide experience-required", and pay sort. Each row opens a detail sheet linking to the original posting.
- **Map** — a US choropleth (Albers projection, AK/HI insets, hand-projected from Natural Earth 1:50m data — no map library or API key) shaded by open postings per state under the map's own specialty/source/experience filters. Hover a state for count + top cities; click to select it and see its top cities/specialties; "View all jobs" jumps into the filtered list. Data: `data/us_map.json` (51 state paths + centroids + areas).
- **Places** — cities and states with the most openings; click to filter the job list. Includes the licensure path.
- **Timeline** — PANCE / graduation / licensure dates for a 2027 Midwestern Downers Grove graduate (from the program calendar + NCCPA policy), with a saved checklist.
- **Tracker** — bookmark jobs, then move them through Saved → Applied → Interview → Offer → Passed. Stored in `localStorage` (this device only).

## Data

- `data/jobs.json` — one snapshot (2026-12-22): 887 live postings (805 Health eCareers + 82 USAJOBS).
- `data/meta.json` — counts for the UI.
- `data/us_map.json` — US state shapes + centroids for the map view.
- `data/liveness-report.json` — the source audit: 892 URLs fetched on 2026-12-22; 5 federal postings had closed (removed), everything else returned HTTP 200 with no dead-listing markers.
- Listings are for immediate starts in Dec 2026 — re-run the scrape for new-grad season (spring 2027).

## Design

Built on the Quiet Kit: `tokens.css` (graphite & violet), `kit.css` (primitives), `shell.css` (app frame), plus `app.css` for job-specific pieces. Vanilla JS, no build step — open `index.html` through any static server.

## Local run

```bash
python3 -m http.server 8767 --bind 127.0.0.1
# then http://127.0.0.1:8767/
```

## Sources

- Health eCareers PA jobs: https://www.healthecareers.com/jobs/physician-assistant-pa
- USAJOBS: https://www.usajobs.gov/search?keyword=physician%20assistant
- NCCPA PANCE policy: https://www.nccpa.net/become-certified/
- Midwestern PA calendar: https://catalog.il.midwestern.edu/physician-assistant-program-calendar
- AAPA state licensing: https://www.aapa.org/advocacy-central/state-advocacy/state-licensing/
