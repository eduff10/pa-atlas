/* ═══════════════════════════════════════════════════════════════
   PA ATLAS — app logic (vanilla JS, no build step)
   data/jobs.json + data/meta.json · localStorage for tracker
   ═══════════════════════════════════════════════════════════════ */
(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = (n) => Number(n || 0).toLocaleString("en-US");

  let JOBS = [];
  let META = {};
  let BY_ID = new Map();
  let saved = {};      // id -> { status, at }
  let checklist = {};  // key -> true
  let MAP = null;
  const mapState = { spec: "", src: "", hideExp: false, sel: null };

  const state = { q: "", state: "", spec: "", src: "", hideExp: false, sort: "rel", limit: 40, view: "jobs" };
  const SAVED_KEY = "pa-atlas-saved-v1";
  const CHECK_KEY = "pa-atlas-checklist-v1";
  const THEME_KEY = "pa-atlas-theme";

  /* ── helpers ─────────────────────────────────────────────── */
  function displayTitle(j) {
    let t = j.title || "";
    if (/^[^a-z]+$/.test(t)) {
      t = t.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
      t = t.replace(/\bPa\b/g, "PA").replace(/\bNp\b/g, "NP").replace(/\bAprn\b/g, "APRN");
    }
    return t;
  }
  function locText(j) {
    if (j.state) return (j.city ? j.city : j.stateName) + ", " + j.state;
    if (j.city && j.city.length <= 32 && !/\./.test(j.city)) return j.city;
    return "Location varies";
  }
  function payNum(j) {
    const m = /([\d,.]+)k/i.exec(j.pay || "");
    if (m) return parseFloat(m[1].replace(/,/g, "")) * 1000;
    const m2 = /\$([\d,]+)/.exec(j.pay || "");
    return m2 ? parseFloat(m2[1].replace(/,/g, "")) : 0;
  }
  function rowTags(j) {
    const t = [];
    if (j.newGrad === "yes") t.push({ k: "ng", l: "New grad" });
    if (j.newGrad === "no") t.push({ k: "exp", l: "Exp. req." });
    if (j.tags.includes("Federal")) t.push({ k: "fed", l: "Federal" });
    if (j.tags.includes("Sign-On Bonus")) t.push({ k: "signon", l: "Sign-on" });
    if (j.tags.includes("Loan Assistance")) t.push({ k: "loan", l: "Loan help" });
    if (j.tags.includes("Relocation Assistance")) t.push({ k: "relo", l: "Reloc" });
    return t.slice(0, 3);
  }
  const ICON_BOOKMARK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg>';
  const ICON_TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>';
  const ICON_EXT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-9 9M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5"/></svg>';

  /* ── persistence ─────────────────────────────────────────── */
  function loadSaved() {
    try { saved = JSON.parse(localStorage.getItem(SAVED_KEY) || "{}"); } catch { saved = {}; }
    try { checklist = JSON.parse(localStorage.getItem(CHECK_KEY) || "{}"); } catch { checklist = {}; }
  }
  function persistSaved() {
    localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
    updateNavBadges();
  }
  function updateNavBadges() {
    const n = Object.keys(saved).length;
    const el = $("#navSaved");
    if (el) { el.style.display = n ? "" : "none"; el.textContent = n; }
  }

  /* ── filter + sort ───────────────────────────────────────── */
  function filtered() {
    const q = state.q.trim().toLowerCase();
    let list = JOBS.filter((j) => {
      if (state.state && j.state !== state.state) return false;
      if (state.spec && !j.spec.includes(state.spec)) return false;
      if (state.src && j.src !== state.src) return false;
      if (state.hideExp && j.newGrad === "no") return false;
      if (q) {
        const hay = (j.title + " " + j.employer + " " + j.city + " " + j.stateName + " " + j.spec.join(" ")).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (state.sort === "az") {
      list.sort((a, b) => displayTitle(a).localeCompare(displayTitle(b)));
    } else if (state.sort === "pay") {
      list.sort((a, b) => payNum(b) - payNum(a));
    } else {
      const rank = (j) => (j.newGrad === "yes" ? 4 : 0) + (j.pay ? 1 : 0);
      list.sort((a, b) => rank(b) - rank(a) || displayTitle(a).localeCompare(displayTitle(b)));
    }
    return list;
  }

  /* ── jobs view ───────────────────────────────────────────── */
  function renderJobs(resetLimit = true) {
    if (resetLimit) state.limit = 40;
    const list = filtered();
    const shown = list.slice(0, state.limit);
    const listEl = $("#jobList");

    $("#resCount").innerHTML = `<b>${fmt(list.length)}</b> of ${fmt(JOBS.length)} postings · ${state.src || "both sources"}`;
    $("#srcPill").textContent = `as of ${META.generated || "—"}`;

    if (!list.length) {
      listEl.innerHTML = `<div class="empty-panel">No postings match these filters. Try <b>Reset</b> or widen the search.<div style="margin-top:12px"><button class="btn btn-sm" id="emptyReset">Reset filters</button></div></div>`;
      const er = $("#emptyReset"); if (er) er.addEventListener("click", resetFilters);
      $("#moreBtn").style.display = "none";
      return;
    }

    listEl.innerHTML = shown.map((j) => {
      const tags = rowTags(j);
      const tagHtml = tags.map((t) => `<span class="jtag" data-k="${t.k}">${esc(t.l)}</span>`).join("");
      const isSaved = !!saved[j.id];
      return `<div class="job-row" data-id="${esc(j.id)}" tabindex="0" role="button" aria-label="Open ${esc(displayTitle(j))}">
        <div class="job-main">
          <div class="job-title" title="${esc(displayTitle(j))}">${esc(displayTitle(j))}</div>
          <div class="job-emp" title="${esc(j.employer)}">${esc(j.employer || "Employer not listed")}</div>
        </div>
        <div class="job-loc" title="${esc(locText(j) + " · " + (j.spec[0] || ""))}">${esc(locText(j))}<span>${esc(j.spec[0] || "")}</span></div>
        <div class="job-pay ${j.pay ? "" : "none"}">${esc(j.pay || "Pay n/s")}</div>
        <div class="job-tags">${tagHtml}</div>
        <div class="job-act">
          <button class="btn btn-icon btn-ghost btn-sm save-btn" data-saved="${isSaved}" aria-label="${isSaved ? "Unsave job" : "Save job"}" title="${isSaved ? "Saved — click to remove" : "Save to tracker"}">${ICON_BOOKMARK}</button>
        </div>
      </div>`;
    }).join("");

    const more = $("#moreBtn");
    if (list.length > shown.length) {
      more.style.display = "";
      more.textContent = `Show more (${fmt(list.length - shown.length)} left)`;
    } else {
      more.style.display = "none";
    }
  }

  function resetFilters() {
    state.q = ""; state.state = ""; state.spec = ""; state.src = ""; state.hideExp = false; state.sort = "rel";
    $("#q").value = ""; $("#fState").value = ""; $("#fSpec").value = ""; $("#fSrc").value = ""; $("#fHideExp").checked = false; $("#fSort").value = "rel";
    renderJobs();
  }

  /* ── sheet ───────────────────────────────────────────────── */
  let sheetId = null;
  function openSheet(id) {
    const j = BY_ID.get(id);
    if (!j) return;
    sheetId = id;
    $("#sheetSrc").textContent = j.src;
    const tags = rowTags(j);
    $("#sheetBody").innerHTML = `
      <div class="sheet-title">${esc(displayTitle(j))}</div>
      <div class="sheet-emp">${esc(j.employer || "Employer not listed")}</div>
      <div class="sheet-meta">
        ${j.spec.map((s) => `<span class="tag">${esc(s)}</span>`).join("")}
        ${tags.map((t) => `<span class="jtag" data-k="${t.k}">${esc(t.l)}</span>`).join("")}
      </div>
      <div class="sheet-section">
        <div class="eyebrow">Details</div>
        <dl class="kv">
          <dt>Location</dt><dd>${esc(locText(j))}${j.multi ? " · multiple locations" : ""}</dd>
          <dt>Pay</dt><dd>${esc(j.pay || "Not stated in the posting")}</dd>
          <dt>Specialty</dt><dd>${esc(j.spec.join(", "))}</dd>
          ${j.open ? `<dt>Open dates</dt><dd>${esc(j.open)}</dd>` : ""}
          <dt>Source</dt><dd>${esc(j.src)}</dd>
          ${j.tags.length ? `<dt>Tags</dt><dd>${esc(j.tags.join(" · "))}</dd>` : ""}
        </dl>
      </div>
      <div class="sheet-section">
        <div class="eyebrow">Before you apply</div>
        <div class="callout"><div>Postings are live as of <b>${esc(META.generated || "Dec 22, 2026")}</b> — confirm the listing is still open on the original page before spending time on it. Most of these are for immediate starts, not August 2027.</div></div>
      </div>`;
    const isSaved = !!saved[id];
    $("#sheetActions").innerHTML = `
      <button class="btn btn-sm ${isSaved ? "" : "btn-accent"}" id="sheetSave">${isSaved ? "Saved ✓" : "Save to tracker"}</button>
      <a class="btn btn-sm btn-primary" href="${esc(j.url)}" target="_blank" rel="noopener" style="margin-left:auto">Open original posting ${ICON_EXT}</a>`;
    $("#sheetSave").addEventListener("click", () => {
      toggleSave(id);
      openSheet(id);
    });
    $("#sheet").dataset.open = "true";
    $("#scrim").dataset.open = "true";
  }
  function closeSheet() {
    $("#sheet").dataset.open = "false";
    $("#scrim").dataset.open = "false";
    sheetId = null;
  }
  function toggleSave(id) {
    if (saved[id]) delete saved[id];
    else saved[id] = { status: "saved", at: new Date().toISOString() };
    persistSaved();
    renderJobs(false);
    renderTracker();
  }

  /* ── tracker ─────────────────────────────────────────────── */
  const ST = ["saved", "applied", "interview", "offer", "passed"];
  const ST_LABEL = { saved: "Saved", applied: "Applied", interview: "Interview", offer: "Offer", passed: "Passed" };
  function renderTracker() {
    const ids = Object.keys(saved).filter((id) => BY_ID.has(id));
    const listEl = $("#trackerList");
    const empty = $("#trackerEmpty");
    if (!ids.length) {
      listEl.innerHTML = "";
      empty.style.display = "";
      return;
    }
    empty.style.display = "none";
    ids.sort((a, b) => (saved[a].at < saved[b].at ? 1 : -1));
    listEl.innerHTML = ids.map((id) => {
      const j = BY_ID.get(id);
      const st = saved[id].status || "saved";
      return `<div class="tr-row" data-id="${esc(id)}">
        <div class="job-main">
          <div class="job-title" title="${esc(displayTitle(j))}" style="cursor:pointer" data-open="${esc(id)}">${esc(displayTitle(j))}</div>
          <div class="job-emp">${esc(j.employer || "")}</div>
        </div>
        <div class="job-loc" title="${esc(locText(j) + " · " + (j.spec[0] || ""))}">${esc(locText(j))}<span>${esc(j.spec[0] || "")}</span></div>
        <select class="tr-status" data-id="${esc(id)}" data-st="${st}" aria-label="Application status">
          ${ST.map((s) => `<option value="${s}" ${s === st ? "selected" : ""}>${ST_LABEL[s]}</option>`).join("")}
        </select>
        <button class="btn btn-icon btn-ghost btn-sm tr-remove" data-id="${esc(id)}" aria-label="Remove from tracker" title="Remove">${ICON_TRASH}</button>
      </div>`;
    }).join("");
  }

  /* ── places ──────────────────────────────────────────────── */
  function renderPlaces() {
    const cities = (META.topCities || []).slice(0, 24);
    $("#cityNote").textContent = `${fmt(JOBS.length)} postings · ${fmt(META.states || 0)} states`;
    $("#cityGrid").innerHTML = cities.map((c) =>
      `<button class="city-card" data-city="${esc(c.city)}" data-state="${esc(c.state)}">
         <span class="city-name">${esc(c.city)}</span>
         <span class="city-st">${esc(c.state)}</span>
         <span class="city-n">${fmt(c.n)} open</span>
       </button>`).join("");

    const states = (META.stateCounts || []).filter((s) => s.state).slice(0, 24);
    $("#stateList").innerHTML = states.map((s) =>
      `<div class="state-row">
         <a href="#jobs" data-state="${esc(abbrOf(s.state))}">${esc(s.state)}</a>
         <span class="state-n">${fmt(s.n)}</span>
       </div>`).join("");
  }
  function abbrOf(stateName) {
    const j = JOBS.find((x) => x.stateName === stateName);
    return j ? j.state : "";
  }

  /* ── timeline checklist ──────────────────────────────────── */
  const CHECKS = [
    ["cities", "Pick 5–8 target metros"],
    ["spec", "Shortlist 2–3 specialties"],
    ["refs", "Line up 3 references"],
    ["pance", "Submit PANCE application (~late Feb 2027)"],
    ["date", "Book PANCE test date (earliest: 7 days after completion)"],
    ["cv", "CV reviewed by 2 people"],
    ["interviews", "Schedule 3 informational calls"],
    ["offers", "Read every offer's contingency + noncompete"],
    ["pass", "Pass PANCE → apply for state license"],
    ["npi", "Apply for NPI"],
    ["dea", "Apply for DEA (if prescribing)"],
  ];
  function renderChecklist() {
    $("#checkList").innerHTML = CHECKS.map(([k, label]) =>
      `<label class="check-item"><input type="checkbox" data-key="${k}" ${checklist[k] ? "checked" : ""}><span>${esc(label)}</span></label>`
    ).join("");
    $$("#checkList input").forEach((cb) => cb.addEventListener("change", () => {
      checklist[cb.dataset.key] = cb.checked;
      if (!cb.checked) delete checklist[cb.dataset.key];
      localStorage.setItem(CHECK_KEY, JSON.stringify(checklist));
    }));
  }

  /* ── stat strip ──────────────────────────────────────────── */
  function renderStats() {
    const s = [
      { n: fmt(META.total || JOBS.length), l: "postings" },
      { n: fmt(META.states || 0), l: "states" },
      { n: fmt(META.withPay || 0), l: "with pay listed" },
      { n: "2", l: "sources" },
    ];
    $("#statStrip").innerHTML = s.map((x) => `<div class="s"><b>${x.n}</b><span>${x.l}</span></div>`).join("");
    $("#snapPill").textContent = `Snapshot ${META.generated || "Dec 22, 2026"}`;
    $("#footSnap").textContent = `snapshot ${META.generated || "Dec 22, 2026"} · sources audited ${(META.audited || "").slice(0, 10)} · Health eCareers + USAJOBS · ${fmt(JOBS.length)} PA postings`;
    $("#navCount").textContent = fmt(JOBS.length);
  }

  /* ── routing ─────────────────────────────────────────────── */
  const VIEWS = { jobs: "Jobs", map: "Map", places: "Places", timeline: "Timeline", tracker: "Tracker" };
  function showView(name) {
    if (!VIEWS[name]) name = "jobs";
    state.view = name;
    $$(".view").forEach((v) => v.classList.toggle("on", v.id === "view-" + name));
    // note: base .view is display:none; [data-view="on"] on jobs; others need .on class -> handle via style below
    $$(".view").forEach((v) => { v.style.display = v.id === "view-" + name ? "block" : "none"; });
    $$("[data-nav]").forEach((a) => a.dataset.active = a.dataset.nav === name ? "true" : "false");
    $("#crumb").textContent = VIEWS[name];
    if (location.hash !== "#" + name) history.replaceState(null, "", "#" + name);
    if (name === "tracker") renderTracker();
    if (name === "places") renderPlaces();
    if (name === "map") renderMap();
    hideMobileNav();
  }
  function hideMobileNav() {}


  /* ── map view ────────────────────────────────────────────── */
  function mapTip() {
    let t = $("#mapTip");
    if (!t) { t = document.createElement("div"); t.id = "mapTip"; t.className = "map-tip"; document.body.appendChild(t); }
    return t;
  }
  function mapJobs() {
    const q = state.q.trim().toLowerCase();
    return JOBS.filter((j) => {
      if (mapState.spec && !j.spec.includes(mapState.spec)) return false;
      if (mapState.src && j.src !== mapState.src) return false;
      if (mapState.hideExp && j.newGrad === "no") return false;
      if (q) {
        const hay = (j.title + " " + j.employer + " " + j.city + " " + j.stateName + " " + j.spec.join(" ")).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }
  function stateStats(list, ab) {
    const arr = list.filter((j) => j.state === ab);
    const cities = {}; const specs = {};
    arr.forEach((j) => {
      const c = j.city && j.city.length <= 28 && !/\./.test(j.city) ? j.city : null;
      if (c) cities[c] = (cities[c] || 0) + 1;
      j.spec.forEach((s) => (specs[s] = (specs[s] || 0) + 1));
    });
    return { n: arr.length,
      cities: Object.entries(cities).sort((a, b) => b[1] - a[1]).slice(0, 5),
      specs: Object.entries(specs).sort((a, b) => b[1] - a[1]).slice(0, 4) };
  }
  function mapAbbrName(ab) { const s = (MAP.states || []).find((x) => x.ab === ab); return s ? s.name : ab; }

  function initMap() {
    const svg = $("#usMap");
    if (!svg || !MAP) return;
    const NS = "http://www.w3.org/2000/svg";
    svg.innerHTML = "";
    for (const s of MAP.states) {
      const el = document.createElementNS(NS, "path");
      el.setAttribute("d", s.d); el.setAttribute("class", "map-state"); el.dataset.ab = s.ab;
      el.setAttribute("aria-label", s.name);
      el.addEventListener("mouseenter", (ev) => mapHover(s.ab, ev));
      el.addEventListener("mousemove", (ev) => positionMapTip(ev));
      el.addEventListener("mouseleave", hideMapTip);
      el.addEventListener("click", () => selectState(s.ab));
      svg.appendChild(el);
    }
    for (const s of MAP.states) {
      const t = document.createElementNS(NS, "text");
      t.setAttribute("x", s.cx); t.setAttribute("y", s.cy); t.setAttribute("class", "map-label");
      t.dataset.ab = s.ab; t.textContent = s.ab; svg.appendChild(t);
    }
    const counts = {};
    JOBS.forEach((j) => j.spec.forEach((s) => (counts[s] = (counts[s] || 0) + 1)));
    const specs = Object.entries(counts).filter(([n]) => n !== "General").sort((a, b) => b[1] - a[1]);
    const sel = $("#mSpec");
    if (sel && !sel.dataset.filled) {
      sel.insertAdjacentHTML("beforeend", specs.map(([n, c]) => `<option value="${esc(n)}">${esc(n)} (${c})</option>`).join(""));
      sel.dataset.filled = "1";
    }
    $("#mSpec").addEventListener("change", (e) => { mapState.spec = e.target.value; renderMap(); });
    $("#mSrc").addEventListener("change", (e) => { mapState.src = e.target.value; renderMap(); });
    $("#mHideExp").addEventListener("change", (e) => { mapState.hideExp = e.target.checked; renderMap(); });
    $("#mapStateList").addEventListener("click", (e) => {
      const row = e.target.closest(".map-state-row"); if (row) selectState(row.dataset.ab);
    });
    $("#mapStateList").addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        const row = e.target.closest(".map-state-row");
        if (row) { e.preventDefault(); selectState(row.dataset.ab); }
      }
    });
  }

  function renderMap() {
    if (!MAP) return;
    const list = mapJobs();
    const counts = {}; let total = 0, max = 0, maxAb = null;
    for (const j of list) {
      if (!j.state) continue;
      counts[j.state] = (counts[j.state] || 0) + 1; total++;
      if (counts[j.state] > max) { max = counts[j.state]; maxAb = j.state; }
    }
    $$("#usMap .map-state").forEach((el) => {
      const ab = el.dataset.ab; const n = counts[ab] || 0;
      el.style.fill = n === 0 ? "var(--wash)" : `rgba(var(--pick-rgb), ${(0.14 + 0.56 * Math.sqrt(n / max)).toFixed(3)})`;
      el.classList.toggle("sel", mapState.sel === ab);
    });
    $$("#usMap .map-label").forEach((t) => {
      const n = counts[t.dataset.ab] || 0;
      const sm = (MAP.states || []).find((x) => x.ab === t.dataset.ab) || { a: 0 };
      t.style.display = (n > 0 && (sm.a >= 1700 || n >= 30)) ? "" : "none";
      t.style.fillOpacity = (0.5 + 0.4 * Math.sqrt(n / Math.max(1, max))).toFixed(2);
    });

    $("#mapCount").innerHTML = `<b>${fmt(total)}</b> postings · <b>${Object.keys(counts).length}</b> states`;
    $("#mapLegendNote").textContent = maxAb ? `darkest = ${fmt(max)} · ${mapAbbrName(maxAb)}` : "no postings";

    const s1 = (0.14 + 0.56 * Math.sqrt(0.15)).toFixed(2);
    const s2 = (0.14 + 0.56 * Math.sqrt(0.45)).toFixed(2);
    const s3 = (0.14 + 0.56 * Math.sqrt(0.8)).toFixed(2);
    $("#mapLegend").innerHTML =
      `<span class="grp"><span class="sw" style="background:var(--wash)"></span>0</span>` +
      `<span class="grp">few <span class="sw" style="background:rgba(var(--pick-rgb),${s1})"></span>` +
      `<span class="sw" style="background:rgba(var(--pick-rgb),${s2})"></span>` +
      `<span class="sw" style="background:rgba(var(--pick-rgb),${s3})"></span> many</span>`;

    const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 9);
    $("#mapStateList").innerHTML = rows.length ? rows.map(([ab, n]) => {
      const w = Math.max(8, Math.round((100 * n) / max));
      return `<div class="map-state-row" data-ab="${esc(ab)}" data-sel="${mapState.sel === ab}" role="button" tabindex="0" aria-label="${esc(mapAbbrName(ab))}: ${n} open postings">
        <div><div class="ms-name"><b>${esc(mapAbbrName(ab))}</b></div><span class="meter"><i style="width:${w}%"></i></span></div>
        <span class="state-n">${fmt(n)}</span>
      </div>`;
    }).join("") : `<div class="empty-panel">No postings match these filters.</div>`;

    if (mapState.sel) renderMapDetail(list);
    else {
      $("#mapDetailTitle").textContent = "Selected state";
      $("#mapDetailCount").textContent = "";
      $("#mapDetailBody").innerHTML = `<p style="font-size:12.5px;line-height:1.55;color:var(--ink-3)">Click a state on the map — or pick one from the list — to see its cities and specialties, then jump into the postings.</p>`;
    }
  }

  function renderMapDetail(list) {
    const ab = mapState.sel;
    const st = stateStats(list, ab);
    $("#mapDetailTitle").textContent = mapAbbrName(ab);
    $("#mapDetailCount").textContent = `${fmt(st.n)} open`;
    if (!st.n) {
      $("#mapDetailBody").innerHTML = `<p style="font-size:12.5px;color:var(--ink-3)">No openings in ${esc(mapAbbrName(ab))} under these filters.</p>`;
      return;
    }
    const cityHtml = st.cities.length
      ? `<div class="city-mini">${st.cities.map(([c, n]) => `<button class="cm-row" data-city="${esc(c)}" data-ab="${esc(ab)}"><b>${esc(c)}</b><span class="cm-n">${fmt(n)}</span></button>`).join("")}</div>`
      : `<div class="faint" style="font-size:12px">No city-level detail in these postings.</div>`;
    $("#mapDetailBody").innerHTML = `
      <div class="eyebrow" style="margin-bottom:4px">Top cities</div>
      ${cityHtml}
      <div class="eyebrow" style="margin:14px 0 6px">Top specialties</div>
      <div class="row" style="flex-wrap:wrap;gap:5px">${st.specs.map(([s]) => `<span class="tag">${esc(s)}</span>`).join("")}</div>
      <div class="row" style="margin-top:14px">
        <button class="btn btn-sm btn-primary" id="mapOpenJobs">View all ${fmt(st.n)} jobs in ${esc(ab)} →</button>
      </div>`;
    const open = $("#mapOpenJobs");
    if (open) open.addEventListener("click", () => { resetFilters(); state.state = ab; $("#fState").value = ab; showView("jobs"); renderJobs(); });
    $$("#mapDetailBody .cm-row").forEach((b) => b.addEventListener("click", () => {
      resetFilters(); state.state = b.dataset.ab; state.q = b.dataset.city;
      $("#fState").value = state.state; $("#q").value = state.q;
      showView("jobs"); renderJobs();
    }));
  }

  function selectState(ab) { mapState.sel = ab; renderMap(); }

  function mapHover(ab, ev) {
    const list = mapJobs();
    const st = stateStats(list, ab);
    const t = mapTip();
    const cities = st.cities.slice(0, 3).map(([c, n]) => `<div class="mt-row"><span>${esc(c)}</span><span>${fmt(n)}</span></div>`).join("");
    t.innerHTML = `<div class="mt-h">${esc(mapAbbrName(ab))}</div>
      <div class="mt-c">${fmt(st.n)} open posting${st.n === 1 ? "" : "s"}</div>
      ${cities || `<div class="mt-row"><span>No city detail</span></div>`}
      <div class="mt-note">Click to select this state</div>`;
    t.dataset.on = "true";
    positionMapTip(ev);
  }
  function positionMapTip(ev) {
    const t = mapTip(); const pad = 14; const w = t.offsetWidth, h = t.offsetHeight;
    let x = ev.clientX + pad, y = ev.clientY + pad;
    if (x + w > innerWidth - 8) x = ev.clientX - w - pad;
    if (y + h > innerHeight - 8) y = ev.clientY - h - pad;
    t.style.left = Math.max(8, x) + "px"; t.style.top = Math.max(8, y) + "px";
  }
  function hideMapTip() { mapTip().dataset.on = "false"; }

  /* ── boot ────────────────────────────────────────────────── */
  async function boot() {
    loadSaved();
    // theme
    const savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme === "light" || savedTheme === "dark") document.documentElement.dataset.theme = savedTheme;
    $("#themeBtn").addEventListener("click", toggleTheme);

    renderChecklist();
    updateNavBadges();

    try {
      const [jobsRes, metaRes, mapRes] = await Promise.all([fetch("data/jobs.json"), fetch("data/meta.json"), fetch("data/us_map.json?v=2")]);
      JOBS = await jobsRes.json();
      META = await metaRes.json();
      MAP = await mapRes.json();
    } catch (e) {
      $("#resCount").textContent = "Could not load data/jobs.json — open the site through its server, not a local file.";
      return;
    }
    BY_ID = new Map(JOBS.map((j) => [j.id, j]));

    renderStats();
    renderJobs();
    initMap();

    // filter wiring
    $("#q").addEventListener("input", (e) => { state.q = e.target.value; renderJobs(); });
    $("#fState").addEventListener("change", (e) => { state.state = e.target.value; renderJobs(); });
    $("#fSpec").addEventListener("change", (e) => { state.spec = e.target.value; renderJobs(); });
    $("#fSrc").addEventListener("change", (e) => { state.src = e.target.value; renderJobs(); });
    $("#fHideExp").addEventListener("change", (e) => { state.hideExp = e.target.checked; renderJobs(); });
    $("#fSort").addEventListener("change", (e) => { state.sort = e.target.value; renderJobs(); });
    $("#clearFilters").addEventListener("click", resetFilters);
    $("#moreBtn").addEventListener("click", () => { state.limit += 40; renderJobs(false); });

    // populate selects
    const stateOpts = [...new Set(JOBS.map((j) => j.state).filter(Boolean))].sort();
    const nameOf = (ab) => (JOBS.find((j) => j.state === ab) || {}).stateName || ab;
    $("#fState").insertAdjacentHTML("beforeend", stateOpts.map((ab) => `<option value="${esc(ab)}">${esc(nameOf(ab))} (${JOBS.filter((j) => j.state === ab).length})</option>`).join(""));
    const specCounts = {};
    JOBS.forEach((j) => j.spec.forEach((s) => (specCounts[s] = (specCounts[s] || 0) + 1)));
    const specs = Object.entries(specCounts).filter(([n]) => n !== "General").sort((a, b) => b[1] - a[1]);
    $("#fSpec").insertAdjacentHTML("beforeend", specs.map(([n, c]) => `<option value="${esc(n)}">${esc(n)} (${c})</option>`).join(""));

    // row interactions (delegation)
    $("#jobList").addEventListener("click", (e) => {
      const saveBtn = e.target.closest(".save-btn");
      if (saveBtn) {
        e.stopPropagation();
        const row = saveBtn.closest(".job-row");
        toggleSave(row.dataset.id);
        return;
      }
      const row = e.target.closest(".job-row");
      if (row) openSheet(row.dataset.id);
    });
    $("#jobList").addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        const row = e.target.closest(".job-row");
        if (row) { e.preventDefault(); openSheet(row.dataset.id); }
      }
    });

    // tracker interactions
    $("#trackerList").addEventListener("change", (e) => {
      const sel = e.target.closest(".tr-status");
      if (!sel) return;
      const id = sel.dataset.id;
      if (saved[id]) { saved[id].status = sel.value; persistSaved(); renderTracker(); }
    });
    $("#trackerList").addEventListener("click", (e) => {
      const rm = e.target.closest(".tr-remove");
      if (rm) { delete saved[rm.dataset.id]; persistSaved(); renderTracker(); renderJobs(false); return; }
      const open = e.target.closest("[data-open]");
      if (open) openSheet(open.dataset.open);
    });

    // places interactions
    $("#cityGrid").addEventListener("click", (e) => {
      const card = e.target.closest(".city-card");
      if (!card) return;
      resetFilters();
      state.state = card.dataset.state;
      state.q = card.dataset.city;
      $("#fState").value = state.state;
      $("#q").value = state.q;
      showView("jobs"); renderJobs();
    });
    $("#stateList").addEventListener("click", (e) => {
      const a = e.target.closest("[data-state]");
      if (!a) return;
      e.preventDefault();
      resetFilters();
      state.state = a.dataset.state;
      $("#fState").value = state.state;
      showView("jobs"); renderJobs();
    });

    // sheet close
    $("#sheetClose").addEventListener("click", closeSheet);
    $("#scrim").addEventListener("click", closeSheet);

    // top search
    $("#topSearch").addEventListener("click", () => { showView("jobs"); $("#q").focus(); });

    // keyboard
    window.addEventListener("keydown", (e) => {
      const typing = /input|textarea|select/i.test((document.activeElement || {}).tagName || "");
      if (e.key === "Escape") closeSheet();
      if (typing) return;
      if (e.key === "/") { e.preventDefault(); showView("jobs"); $("#q").focus(); }
      if (e.key.toLowerCase() === "t" && !e.metaKey && !e.ctrlKey) toggleTheme();
    });

    // nav
    $$("[data-nav]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); showView(a.dataset.nav); window.scrollTo(0, 0); }));
    window.addEventListener("hashchange", () => showView(location.hash.replace("#", "")));

    showView((location.hash || "#jobs").replace("#", ""));
  }

  function toggleTheme() {
    const root = document.documentElement;
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    localStorage.setItem(THEME_KEY, root.dataset.theme);
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
