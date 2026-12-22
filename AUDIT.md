# PA Atlas — audit report (2026-12-22)

## Design audit

Built on the Quiet Kit (graphite & violet tokens — site override, primitives, shell). Surface type: **Operate / Compare** — dense rows, filters, one accent with a budget.

### Passed
- **Contrast gate** (`scripts/contrast.py tokens.css`): **PASS** both themes. ink-4 = 5.19:1 (dark) / 4.95:1 (light); accent = 9.59:1 / 5.23:1; up/down/warn/info all ≥ 4.5:1. `ink-5` (3.9 / 2.6:1) is placeholder-only, never carries text.
- **Viewports**: 1440×900 dark + light, 390×844 mobile — reviewed visually. `document.documentElement.scrollWidth === 390` at mobile (zero horizontal scroll).
- **Truncation**: 4 truncated job titles in the first 40 rows — all carry `title` tooltips. Location cells also carry tooltips.
- **Fold**: filters, result count, and the "PANCE timeline" action sit at y ≈ 108–300 (above the fold at 1440×900). Row click opens the detail sheet with the "Open original posting" action pinned to the bottom.
- **States**: empty tracker state, no-results state with a Reset button, hover/focus-visible on rows and buttons, active nav, selected theme, saved/saved-tick states.
- **Accent budget**: the violet accent appears on active nav icon, saved bookmark, focus ring, primary "Save to tracker" action, one CTA in the rail — ≤ 3–4 per screen, everything else ink/alpha.
- **Slop diagnostic** (10 tells): **1 / 10** — only "Inter as default type" fires (paired with JetBrains Mono by kit rule). No gradients, feature tiles, accent rails, icon toppers, center stacks, or wrong-surface compositions.
- **Smallest type**: 9px avatar initials, 10px env badge/nav labels, 10.5px tags, 11px eyebrows — kit spec; all at ink-3/ink-4 or better.

### Fixed during the audit passes
1. Pay strings rendered like `$140,000–$180,000Annually` and overlapped the tags column → normalized to `$140k–$180k/yr`, column widened, ellipsis + tooltip added.
2. USAJOBS keyword search returned mostly non-PA roles (Medical Support Assistant, LPN, etc.) → filtered to PA/APP titles (removed 466, kept 87).
3. Health eCareers titles with leading `-` / `/PA)` artifacts cleaned.
4. Filter-bar "Reset" wrapped onto its own row → tightened so all filters sit on one row.
5. Places state list was right-aligning state names next to counts → left-aligned; count stays right.
6. Mobile: city and specialty ran together → `·` separator added.
7. 45 Health eCareers cards missing employer → filled 35 from detail pages (og:title); **10 remain "Employer not listed"** (posting hides the employer).
8. Cache-busted CSS/JS to avoid stale assets on GitHub Pages.

### Remaining minor notes (not blockers)
- 10 listings show "Employer not listed"; 462 show "Pay n/s" (posting states no pay).
- Search is substring match only — no fuzzy matching or saved-search alerts.
- Loading state is a text "Loading…" (no skeleton); `jobs.json` is ~440 KB.
- No auto light/dark detection (defaults dark; `T` toggles, persisted).
- 10 listings have no parseable state ("Location varies").

## Map view (added 2026-12-22, second pass)
- US choropleth, Albers equal-area; 51 state paths (50 states + DC) generated from Natural Earth 1:50m admin-1 (public domain), simplified with Douglas-Peucker; AK/HI insets placed bottom-left. No third-party map library, tiles or API — `data/us_map.json` is 50 KB.
- Shading: `rgba(--pick-rgb, 0.14 + 0.56·√(n/max))`; zero states use the wash. Legend, hover tooltip (state · count · top 3 cities), state selection with top cities/specialties and "View all N jobs" deep-link into the Jobs view.
- **Issues caught in the map audit:** AK/HI were initially projected off-canvas (box treated as x1/y1 instead of w/h) → fixed and verified by `getBBox` (AK 18–164 × 394–485 inside the 960×560 viewBox); NE labels collided (VT/NH/MA/RI/CT/NJ/DE/MD/DC cluster) → labels now only render for states with area ≥ 1700 px² or ≥ 30 postings; the map's JSON was cached stale → cache-busted.
- **Verified:** 51 paths, 50 labels shown, hover tooltip returns "Texas · 88 open postings · Fort Worth 16, Austin 8, Longview 7", click selects and shows detail, Neurology filter → 21 postings / 14 states, mobile 390px `scrollWidth === 390`, light theme checked.

## Source audit (2026-12-22, ~04:20–04:26 UTC)

Method: HTTP GET every listing URL (12 concurrent, browser UA). Health eCareers: HTTP 200 + page shows an apply action and no "no longer / expired / closed" markers. USAJOBS: parse the posted open-date window and compare the end date with 2026-12-22.

| Source | URLs checked | Live | Dead |
|---|---|---|---|
| Health eCareers | 805 | 805 | 0 |
| USAJOBS (PA-only set) | 87 | 82 | 5 (closed 12/21/2026, removed) |
| **Total** | **892** | **887** | **5 (0.6%)** |

- Health eCareers count matches the board's own header (806 PA jobs — one duplicate collapsed).
- USAJOBS: 553 keyword hits were filtered down to 87 PA / Advanced Practice Provider titles before auditing; the rest were unrelated roles.
- Dead listings removed from `data/jobs.json`; details in `data/liveness-report.json`.
- Caveat: this is a point-in-time snapshot. Health eCareers does not expose expiry dates, so "live" = page returns 200 and is applyable today. Re-run the scrape for new-grad season (spring 2027).
