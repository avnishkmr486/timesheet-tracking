/* Timesheet Tracking: UI */
(function () {
  'use strict';
  const C = window.TSCore;
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtH = n => (Math.round(n * 10) / 10).toLocaleString(undefined, { maximumFractionDigits: 1 });
  const fmtN = n => Number(n).toLocaleString();
  const pct = n => (isFinite(n) ? Math.round(n * 1000) / 10 : 0) + '%';
  const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } };
  const RULE = Object.fromEntries(C.RULES.map(r => [r.id, r]));
  const SEV_ORDER = { high: 3, medium: 2, low: 1 };
  const LENS = {
    employee: { label: 'Individual', plural: 'People', of: e => e.employee, list: a => a.employees },
    team: { label: 'Team', plural: 'Teams', of: e => e.team || 'Unassigned', list: a => a.teams },
    client: { label: 'Client', plural: 'Clients', of: e => e.client || 'No client', list: a => a.clients },
    project: { label: 'Project', plural: 'Projects', of: e => e.project || 'No project', list: a => a.projects },
  };
  // Filters in the top bar. The last four (XKEYS) come from optional columns.
  const FDIM = {
    team: { label: 'Team', all: 'All teams', of: LENS.team.of },
    client: { label: 'Client', all: 'All clients', of: LENS.client.of },
    project: { label: 'Project', all: 'All projects', of: LENS.project.of },
    employee: { label: 'Person', all: 'All people', of: e => e.employee },
    stage: { label: 'Stage', all: 'All stages', of: e => e.stage || 'No stage' },
    department: { label: 'Department', all: 'All departments', of: e => e.department || 'No department' },
    band: { label: 'Band', all: 'All bands', of: e => e.band || 'No band' },
    task_type: { label: 'Task type', all: 'All task types', of: e => e.task_type || 'No task type' },
  };
  const FKEYS = Object.keys(FDIM);
  const XKEYS = ['stage', 'department', 'band', 'task_type'];
  const emptyFilters = () => Object.assign({ preset: 'all', from: '', to: '' }, Object.fromEntries(FKEYS.map(k => [k, ''])));

  const S = {
    store: null, user: null, demo: false,
    entries: [], byId: new Map(), uploads: [], settings: C.defaultSettings(), settingsVer: 0, reviews: {},
    route: 'dashboard',
    f: Object.assign(emptyFilters(), lsGet('tt_filters', {})),
    an: { lens: 'employee', sev: '', rule: '', status: 'open', sort: 'score', dir: -1, shown: 40, expanded: new Set(), note: null },
    hv: { cols: lsGet('tt_hv_cols', 'client'), rows: lsGet('tt_hv_rows', ''), sort: 'hours', dir: -1, open: new Set() },
    ai: {},
    hm: lsGet('tt_hm_mode', 'shade'), // daily hours grid: shade | decimal | rag
    ex: { q: '', flagged: false, rule: '', sort: 'work_date', dir: -1, page: 1, size: 50 },
    up: null, draft: null, drill: [], charts: {}, cache: {},
  };

  /* ---------------- Icons ---------------- */
  const I = {
    dash: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    alert: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17.5v.5"/></svg>',
    table: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/></svg>',
    upload: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>',
    gear: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    clock: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    x: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    back: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 6l-6 6 6 6"/></svg>',
    bars: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20h16"/><rect x="5" y="11" width="3.5" height="6" rx="1"/><rect x="10.25" y="6" width="3.5" height="11" rx="1"/><rect x="15.5" y="9" width="3.5" height="8" rx="1"/></svg>',
    spark: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>',
    chev: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6l6 6-6 6"/></svg>',
    file: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>',
  };
  const ROUTES = [
    ['dashboard', 'Dashboard', I.dash], ['anomalies', 'Anomalies', I.alert], ['timesheets', 'Timesheets', I.table], ['hours', 'Hours', I.bars],
    ['upload', 'Upload', I.upload], ['settings', 'Settings', I.gear],
  ];

  /* ---------------- Helpers ---------------- */
  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3200); }
  function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
  function sevBadge(s) { return `<span class="sev ${esc(s)}">${esc(s)}</span>`; }
  function sevBar(h, m, l) {
    const t = h + m + l; if (!t) return '<div class="sevbar"></div>';
    return `<div class="sevbar" title="${h} high · ${m} medium · ${l} low"><i class="h" style="width:${h / t * 100}%"></i><i class="m" style="width:${m / t * 100}%"></i><i class="l" style="width:${l / t * 100}%"></i></div>`;
  }
  function drillLink(lens, val, label) { return `<button class="link" data-act="drill" data-lens="${lens}" data-val="${esc(val)}">${esc(label == null ? val : label)}</button>`; }

  function rangeFor(f) {
    const t = localToday();
    const maxD = S.entries.reduce((m, e) => (e.work_date > m && e.work_date <= t ? e.work_date : m), '') || t;
    switch (f.preset) {
      case 'week': { const ws = C.weekStart(t, S.settings.weekStartDay); return { from: ws, to: C.addDays(ws, 6) }; }
      case 'lastweek': { const ws = C.weekStart(t, S.settings.weekStartDay); return { from: C.addDays(ws, -7), to: C.addDays(ws, -1) }; }
      case 'latest4': return { from: C.addDays(maxD, -27), to: maxD };
      case '4w': return { from: C.addDays(t, -27), to: t };
      case 'month': return { from: t.slice(0, 8) + '01', to: t };
      case 'lastmonth': { const d = new Date(t.slice(0, 8) + '01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1); const from = C.dstr(d); return { from, to: C.addDays(t.slice(0, 8) + '01', -1) }; }
      case '3m': return { from: C.addDays(t, -90), to: t };
      case 'year': return { from: t.slice(0, 4) + '-01-01', to: t };
      case 'custom': return { from: f.from || '', to: f.to || '' };
      default: return { from: '', to: '' };
    }
  }

  /* ---------------- Compute ---------------- */
  function compute() {
    const { from, to } = rangeFor(S.f);
    S.range = { from, to };
    const inRange = S.entries.filter(e => (!from || e.work_date >= from) && (!to || e.work_date <= to));
    const key = [from, to, S.entries.length, S.settingsVer].join('|');
    if (S.cache.key !== key) {
      S.cache.key = key;
      const dates = inRange.map(e => e.work_date).sort();
      S.cache.all = C.detectAnomalies(inRange, S.settings, { today: localToday(), range: { from: from || dates[0], to: to || dates[dates.length - 1] } });
    }
    const all = S.cache.all;
    S.anByKey = new Map();
    all.forEach(a => { const r = S.reviews[a.key]; a.status = r ? r.status : 'open'; a.review = r || null; S.anByKey.set(a.key, a); });
    S.rangeEntries = inRange;
    S.fEntries = inRange.filter(matchEntry);
    S.fAnoms = all.filter(matchAnom);
    S.flagMap = new Map();
    S.fAnoms.forEach(a => { if (a.status === 'dismissed') return; a.entryIds.forEach(id => { if (!S.flagMap.has(id)) S.flagMap.set(id, []); S.flagMap.get(id).push(a); }); });
  }
  function matchEntry(e, skip) {
    const f = S.f;
    return FKEYS.every(k => skip === k || !f[k] || FDIM[k].of(e) === f[k]);
  }
  // Stage / department / band / task type filters for anomalies: keep an anomaly when one of its entries matches,
  // or (for anomalies without entries, such as missing days) when that person has matching entries in range.
  function anomExtra(a) {
    const ok = e => XKEYS.every(k => !S.f[k] || FDIM[k].of(e) === S.f[k]);
    if (a.entryIds.length) return a.entryIds.some(id => { const e = S.byId.get(id); return e && ok(e); });
    return S.rangeEntries.some(e => a.employees.includes(e.employee) && ok(e));
  }
  function matchAnom(a) {
    const f = S.f;
    return (!f.team || a.teams.includes(f.team)) && (!f.client || a.clients.includes(f.client)) && (!f.project || a.projects.includes(f.project)) && (!f.employee || a.employees.includes(f.employee))
      && (!XKEYS.some(k => f[k]) || anomExtra(a));
  }
  const live = list => list.filter(a => a.status !== 'dismissed');

  function entityStats(lens, entries, anoms, raw) {
    const L = LENS[lens]; const m = new Map();
    const get = k => { if (!m.has(k)) m.set(k, { name: k, hours: 0, entries: 0, days: new Set(), people: new Set(), billH: 0, high: 0, medium: 0, low: 0, score: 0, anoms: 0, flagged: 0 }); return m.get(k); };
    entries.forEach(e => {
      const s = get(L.of(e)); s.hours += e.hours; s.entries++; s.days.add(e.employee + '|' + e.work_date); s.people.add(e.employee);
      if (e.billable) s.billH += e.hours; if (S.flagMap.has(e.id)) s.flagged++;
    });
    (raw ? anoms : live(anoms)).forEach(a => L.list(a).forEach(k => { if (!m.has(k)) return; const s = m.get(k); s[a.severity]++; s.score += a.weight; s.anoms++; }));
    return Array.from(m.values()).map(s => Object.assign(s, { days: s.days.size, people: s.people.size, rate: s.entries ? s.flagged / s.entries : 0, avgDay: s.days.size ? s.hours / s.days.size : 0 }));
  }
  function metrics(entries, anoms) {
    const hours = entries.reduce((t, e) => t + e.hours, 0);
    const pd = new Set(entries.map(e => e.employee + '|' + e.work_date)).size;
    const flagged = entries.filter(e => S.flagMap.has(e.id)).length;
    const bill = entries.filter(e => e.billable).reduce((t, e) => t + e.hours, 0);
    const la = live(anoms);
    return { hours, entries: entries.length, people: new Set(entries.map(e => e.employee)).size, avgDay: pd ? hours / pd : 0, rate: entries.length ? flagged / entries.length : 0, per100: entries.length ? la.length / entries.length * 100 : 0, bill: hours ? bill / hours : 0, anoms: la.length, high: la.filter(a => a.severity === 'high').length };
  }

  /* ---------------- Boot ---------------- */
  async function boot() {
    const params = new URLSearchParams(location.search);
    S.demo = params.has('demo');
    const cfg = window.APP_CONFIG || {};
    if (S.demo) S.store = window.TSStore.LocalStore();
    else if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return renderSetup('config');
    else if (!window.supabase) return renderSetup('offline');
    else S.store = window.TSStore.SupabaseStore(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    await start();
  }
  async function start() {
    showLoading('Connecting…');
    const chk = await Promise.race([
      S.store.check().catch(e => ({ ok: false, reason: 'error', message: e.message })),
      new Promise(r => setTimeout(() => r({ ok: false, reason: 'error', message: `Could not reach Supabase at ${(window.APP_CONFIG || {}).SUPABASE_URL}. The project may be paused or deleted: open supabase.com to restore it, or put a new project's URL and key in config.js.` }), 12000)),
    ]);
    if (!chk.ok && /fetch|network/i.test(chk.message || '')) chk.message = `Could not reach Supabase at ${(window.APP_CONFIG || {}).SUPABASE_URL}. The project may be paused or deleted: open supabase.com to restore it, or put a new project's URL and key in config.js.`;
    if (!chk.ok) return renderSetup(chk.reason, chk.message);
    await loadAll();
    if (S.demo && !S.entries.length) await loadSample(true);
    window.addEventListener('hashchange', onRoute);
    onRoute();
  }
  async function loadAll(msg) {
    showLoading(msg || 'Loading timesheets…');
    const [entries, uploads, settings, reviews] = await Promise.all([
      S.store.loadEntries(n => { const el = $('#load-msg'); if (el) el.textContent = `Loading timesheets… ${fmtN(n)} rows`; }),
      S.store.listUploads(), S.store.getSettings(), S.store.getReviews()]);
    S.entries = entries; S.byId = new Map(entries.map(e => [e.id, e])); S.uploads = uploads;
    S.settings = C.mergeSettings(settings); S.settingsVer++; S.reviews = reviews; S.cache = {};
  }
  async function reloadEntries() {
    const [entries, uploads] = await Promise.all([S.store.loadEntries(), S.store.listUploads()]);
    S.entries = entries; S.byId = new Map(entries.map(e => [e.id, e])); S.uploads = uploads; S.cache = {};
  }
  function showLoading(msg) { $('#root').innerHTML = `<div class="loading"><div class="spinner"></div><span id="load-msg">${esc(msg)}</span></div>`; }

  function onRoute() {
    const h = location.hash.replace(/^#\/?/, '');
    const [route, qs] = h.split('?');
    S.route = ROUTES.some(r => r[0] === route) ? route : 'dashboard';
    render();
    if (qs) {
      const p = new URLSearchParams(qs);
      if (p.get('drill')) { const [lens, ...v] = p.get('drill').split(':'); openDrill(lens, v.join(':'), true); }
    }
  }

  /* ---------------- Auth / setup screens ---------------- */
  function renderSetup(reason, message) {
    const bodies = {
      config: `<p>Add your Supabase project URL and publishable key to <code>config.js</code>, then reload.</p>`,
      offline: `<p>The Supabase library did not load. Check your internet connection and reload.</p>`,
      schema: `<p>The database tables are not set up yet. One-time setup:</p>
        <ol><li>Open your Supabase project, then <b>SQL Editor → New query</b>.</li>
        <li>Paste everything from <code>supabase/schema.sql</code> (in this app's folder) and click <b>Run</b>.</li>
        <li>Come back and click <b>Check again</b>.</li></ol>`,
      error: `<div class="err">${esc(message || 'Unknown error')}</div>`,
    };
    $('#root').innerHTML = `<div class="center"><div class="card setup">
      <div class="brand" style="padding:0"><span class="brand-mark">${I.clock}</span>Timesheet Tracking</div>
      <h1>Finish setup</h1>
      ${bodies[reason] || bodies.error}
      <div class="toolbar"><button class="btn primary" onclick="location.reload()">Check again</button>
      <a class="btn ghost" href="?demo=1">Explore with sample data</a></div></div></div>`;
  }

  /* ---------------- Shell ---------------- */
  function render() {
    destroyCharts();
    compute();
    const openCount = live(S.fAnoms).filter(a => a.status === 'open').length;
    const showFilters = ['dashboard', 'anomalies', 'timesheets', 'hours'].includes(S.route);
    const title = ROUTES.find(r => r[0] === S.route)[1];
    $('#root').innerHTML = `<div class="app">
      <nav class="sidebar">
        <div class="brand"><span class="brand-mark">${I.clock}</span>Timesheet Tracking</div>
        <div class="nav">${ROUTES.map(([id, label, icon]) => `<a href="#/${id}" class="${S.route === id ? 'active' : ''}">${icon}${label}${id === 'anomalies' && openCount ? `<span class="count">${fmtN(openCount)}</span>` : ''}</a>`).join('')}</div>
        <div class="sidebar-foot">
          <div class="who">${S.demo ? 'Demo mode (this browser only)' : 'Shared workspace'}</div>
          <div class="row"><button class="btn sm" data-act="theme" title="Switch light / dark">Theme: ${esc(lsGet('tt_theme_label', 'Auto'))}</button>
          ${S.demo ? '<a class="btn sm" href="./">Exit demo</a>' : ''}</div>
        </div>
      </nav>
      <div class="main">
        <div class="mobile-nav">${ROUTES.map(([id, label]) => `<a href="#/${id}" class="${S.route === id ? 'active' : ''}">${label}</a>`).join('')}</div>
        <header class="topbar"><h1>${title}</h1>${showFilters ? filterBar() : ''}</header>
        <div class="content" id="content">${S.demo ? demoBanner() : ''}${page()}</div>
      </div></div>`;
    afterRender();
  }
  function demoBanner() {
    return `<div class="banner"><span><b>Demo mode.</b> Sample data stored only in this browser. Uploads work here too, but nothing reaches Supabase.</span>
      <span style="margin-left:auto;display:flex;gap:6px"><button class="btn sm" data-act="demo-reset">Reset sample data</button><a class="btn sm" href="./">Use real data</a></span></div>`;
  }
  function page() {
    if (!S.entries.length && ['dashboard', 'anomalies', 'timesheets', 'hours'].includes(S.route)) {
      return `<div class="card empty"><div class="big">No timesheets yet</div><div>Upload an Excel or CSV timesheet to see the dashboard and anomaly review.</div><div style="margin-top:14px"><a class="btn primary" href="#/upload">${I.upload} Upload timesheet</a></div></div>`;
    }
    return ({ dashboard: pageDashboard, anomalies: pageAnomalies, timesheets: pageTimesheets, hours: pageHours, upload: pageUpload, settings: pageSettings })[S.route]();
  }
  function afterRender() {
    if (S.route === 'dashboard' && S.entries.length) drawDashboardCharts();
    if (S.route === 'upload') bindUpload();
  }
  function destroyCharts(prefix) {
    Object.keys(S.charts).forEach(k => { if (!prefix || k.startsWith(prefix)) { S.charts[k].destroy(); delete S.charts[k]; } });
  }
  function chart(id, cfg) {
    const el = document.getElementById(id); if (!el || !window.Chart) return;
    if (S.charts[id]) S.charts[id].destroy();
    Chart.defaults.font.family = 'Inter, system-ui, sans-serif'; Chart.defaults.font.size = 11;
    Chart.defaults.color = css('--text-2'); Chart.defaults.borderColor = css('--border');
    S.charts[id] = new Chart(el, cfg);
  }

  function filterBar() {
    const f = S.f;
    const opts = (dim) => {
      const vals = C.uniq(S.rangeEntries.filter(e => matchEntry(e, dim)).map(FDIM[dim].of)).sort((a, b) => a.localeCompare(b));
      if (f[dim] && !vals.includes(f[dim])) vals.unshift(f[dim]);
      return vals.map(v => `<option ${v === f[dim] ? 'selected' : ''}>${esc(v)}</option>`).join('');
    };
    const presets = [['all', 'All dates'], ['week', 'This week'], ['lastweek', 'Last week'], ['latest4', 'Latest 4 weeks of data'], ['4w', 'Last 4 weeks'], ['month', 'This month'], ['lastmonth', 'Last month'], ['3m', 'Last 3 months'], ['year', 'This year'], ['custom', 'Custom range']];
    const active = FKEYS.some(k => f[k]) || f.preset !== 'all';
    return `<div class="filters">
      <select data-f="preset" aria-label="Date range">${presets.map(([v, l]) => `<option value="${v}" ${f.preset === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      ${f.preset === 'custom' ? `<input type="date" data-f="from" value="${esc(f.from)}" aria-label="From"><input type="date" data-f="to" value="${esc(f.to)}" aria-label="To">` : ''}
      ${FKEYS.map(k => `<select data-f="${k}" aria-label="${FDIM[k].label}" class="${f[k] ? 'on' : ''}"><option value="">${FDIM[k].all}</option>${opts(k)}</select>`).join('')}
      ${active ? '<button class="btn ghost sm" data-act="clear-filters">Clear</button>' : ''}
    </div>`;
  }

  /* ---------------- Dashboard ---------------- */
  function pageDashboard() {
    const m = metrics(S.fEntries, S.fAnoms);
    const la = live(S.fAnoms);
    const dupes = la.filter(a => ['exact_dup', 'near_dup', 'repeat_desc', 'cloned_team'].includes(a.rule)).length;
    const r = S.range; const dates = S.fEntries.map(e => e.work_date).sort();
    const span = dates.length ? `${C.fmtD(r.from || dates[0])} – ${C.fmtD(r.to || dates[dates.length - 1])}` : '';
    const hot = lens => {
      const rows = entityStats(lens, S.fEntries, S.fAnoms).filter(s => s.anoms).sort((a, b) => b.score - a.score).slice(0, 6);
      return `<div class="card"><div class="card-h"><h2>${LENS[lens].plural} to review</h2><span class="sub">by risk score</span><div class="right"><button class="btn ghost sm" data-act="lens-go" data-lens="${lens}">See all</button></div></div>
        <div class="card-b lb">${rows.length ? rows.map(s => `<div class="lb-row" data-act="drill" data-lens="${lens}" data-val="${esc(s.name)}">
          <div><div class="name">${esc(s.name)}</div><div class="meta">${s.anoms} anomalies · ${pct(s.rate)} of entries flagged</div></div>${sevBar(s.high, s.medium, s.low)}<div class="score" title="Risk score: high 5, medium 3, low 1">${s.score}</div></div>`).join('') : '<div class="faint small">Nothing flagged.</div>'}</div></div>`;
    };
    return `
      <div class="kpis">
        <div class="card kpi"><div class="label">Hours logged</div><div class="value">${fmtH(m.hours)}</div><div class="foot">${esc(span)}</div></div>
        <div class="card kpi"><div class="label">Entries</div><div class="value">${fmtN(m.entries)}</div><div class="foot">${fmtN(m.people)} people</div></div>
        <div class="card kpi"><div class="label">Avg hours per person-day</div><div class="value">${fmtH(m.avgDay)}</div><div class="foot">Billable ${pct(m.bill)}</div></div>
        <div class="card kpi alert click" data-act="go-anoms" data-sev="high"><div class="label">High-severity anomalies</div><div class="value">${fmtN(m.high)}</div><div class="foot">${fmtN(m.anoms)} anomalies in total</div></div>
        <div class="card kpi click" data-act="go-anoms" data-group="dup"><div class="label">Duplicate / copied entries</div><div class="value">${fmtN(dupes)}</div><div class="foot">exact, near, copy-paste, cloned</div></div>
        <div class="card kpi"><div class="label">Entries flagged</div><div class="value">${pct(m.rate)}</div><div class="foot">${fmtN(S.fEntries.filter(e => S.flagMap.has(e.id)).length)} entries</div></div>
      </div>
      <div class="grid g-wide">
        <div class="card"><div class="card-h"><h2>Hours and anomalies by week</h2><span class="sub">bars: hours · line: anomalies</span></div><div class="card-b"><div class="chart-box"><canvas id="ch-week"></canvas></div></div></div>
        <div class="card"><div class="card-h"><h2>Anomalies by type</h2><span class="sub">click a bar to review</span></div><div class="card-b"><div class="chart-box"><canvas id="ch-rules"></canvas></div></div></div>
      </div>
      <div class="grid g3">${hot('employee')}${hot('team')}${hot('client')}</div>
      <div class="card"><div class="card-h"><h2>Daily hours by person</h2><span class="sub">click a row or cell to drill in</span>
        <div class="right"><div class="seg" role="group" aria-label="Daily hours view">${HM_MODES.map(([k, l]) => `<button data-act="hm-mode" data-key="${k}" class="${S.hm === k ? 'on' : ''}" aria-pressed="${S.hm === k}">${l}</button>`).join('')}</div></div></div>
        <div class="card-b"><div class="legend" style="margin-bottom:10px">${hmLegend()}
        <span><i class="sw" style="box-shadow:inset 0 0 0 2px var(--high)"></i>high anomaly</span><span><i class="sw" style="box-shadow:inset 0 0 0 2px var(--med)"></i>medium</span></div>
        ${heatmap(S.fEntries, S.fAnoms)}</div></div>
      <div class="grid g2">
        <div class="card"><div class="card-h"><h2>Hours by client</h2></div><div class="card-b"><div class="chart-box sm"><canvas id="ch-client"></canvas></div></div></div>
        <div class="card"><div class="card-h"><h2>Latest high-severity anomalies</h2><div class="right"><button class="btn ghost sm" data-act="go-anoms" data-sev="high">Review all</button></div></div>
          <div class="card-b feed">${live(S.fAnoms).filter(a => a.severity === 'high' && a.status === 'open').sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 4).map(a => anomCard(a, { compact: true })).join('') || '<div class="faint small">No open high-severity anomalies.</div>'}</div></div>
      </div>`;
  }

  const HM_MODES = [['shade', 'Shaded'], ['decimal', 'Decimal'], ['rag', 'Colored']];
  // Colored view: under 6h red, 6 to 8h yellow, over 8h green
  const ragClass = v => (v < 6 ? 'r-red' : v <= 8 ? 'r-amber' : 'r-green');
  const fmtDec = v => String(Math.round(v * 100) / 100);
  function hmLegend() {
    if (S.hm === 'rag') return '<span><i class="sw r-red"></i>under 6h</span><span><i class="sw r-amber"></i>6–8h</span><span><i class="sw r-green"></i>over 8h</span><span><i class="sw" style="background:var(--heat-0)"></i>no entries</span>';
    if (S.hm === 'decimal') return '<span class="faint">Total hours logged per day, in decimal hours (7.5 = 7h 30m)</span>';
    return '<span><i class="sw" style="background:var(--heat-1)"></i>&lt;4h</span><span><i class="sw" style="background:var(--heat-2)"></i>4–7h</span><span><i class="sw" style="background:var(--heat-3)"></i>7–9h</span><span><i class="sw" style="background:var(--heat-4)"></i>9h+</span>';
  }
  function heatmap(entries, anoms, opts) {
    opts = opts || {};
    const mode = opts.mode || S.hm;
    if (!entries.length) return '<div class="faint small">No entries.</div>';
    const t = localToday();
    let maxD = entries.reduce((m, e) => (e.work_date > m && e.work_date <= t ? e.work_date : m), '');
    if (!maxD) maxD = entries.reduce((m, e) => (e.work_date > m ? e.work_date : m), '');
    const minD = entries.reduce((m, e) => (e.work_date < m ? e.work_date : m), maxD);
    const span = opts.days || 35;
    let start = C.addDays(maxD, -(span - 1)); if (start < minD) start = minD;
    const days = []; for (let d = start; d <= maxD; d = C.addDays(d, 1)) days.push(d);
    const tot = new Map(); entries.forEach(e => { if (e.work_date < start) return; const k = e.employee + '|' + e.work_date; tot.set(k, (tot.get(k) || 0) + e.hours); });
    const sev = new Map();
    live(anoms).forEach(a => {
      if (a.rule === 'weekly_over' || a.rule === 'weekly_under') return;
      const keys = a.entryIds.length ? a.entryIds.map(id => S.byId.get(id)).filter(Boolean).map(e => e.employee + '|' + e.work_date) : a.employees.map(p => p + '|' + a.date);
      keys.forEach(k => { const cur = sev.get(k); if (!cur || SEV_ORDER[a.severity] > SEV_ORDER[cur]) sev.set(k, a.severity); });
    });
    const people = C.uniq(entries.filter(e => e.work_date >= start).map(e => e.employee)).sort((a, b) => a.localeCompare(b));
    const cap = opts.cap || 40; const shown = people.slice(0, cap);
    const work = new Set(S.settings.workDays);
    const cols = `grid-template-columns: ${opts.noNames ? '' : '150px '}repeat(${days.length}, minmax(${mode === 'shade' ? 16 : 32}px, 1fr))`;
    let h = `<div class="heat m-${mode}" style="${cols}">${opts.noNames ? '' : '<div></div>'}`;
    days.forEach(d => { const dd = +d.slice(8); h += `<div class="hd ${work.has(C.dow(d)) ? '' : 'we'}" title="${C.fmtD(d)}">${C.DOW[C.dow(d)][0]}<br>${dd}</div>`; });
    shown.forEach(p => {
      if (!opts.noNames) h += `<div class="hl-name" data-act="drill" data-lens="employee" data-val="${esc(p)}" title="${esc(p)}">${esc(p)}</div>`;
      days.forEach(d => {
        const k = p + '|' + d; const v = tot.get(k) || 0; const s = sev.get(k);
        const cls = v === 0 ? '' : mode === 'rag' ? ragClass(v) : mode === 'decimal' ? 'num-cell' : v < 4 ? 'v1' : v < 7 ? 'v2' : v < 9 ? 'v3' : 'v4';
        const txt = mode !== 'shade' && v ? fmtDec(v) : '';
        h += `<div class="c ${cls} ${s ? 'a-' + s : ''}" data-act="drill" data-lens="employee" data-val="${esc(p)}" title="${esc(p)} · ${C.fmtD(d)} · ${fmtDec(v)}h${s ? ' · ' + s + ' anomaly' : ''}">${txt}</div>`;
      });
    });
    h += '</div>';
    if (people.length > cap) h += `<div class="faint small" style="margin-top:8px">Showing ${cap} of ${people.length} people. Use the filters to narrow down.</div>`;
    return h;
  }

  function weekSeries(entries, anoms) {
    const ws = S.settings.weekStartDay;
    const hrs = new Map(), an = new Map();
    entries.forEach(e => { const w = C.weekStart(e.work_date, ws); hrs.set(w, (hrs.get(w) || 0) + e.hours); });
    live(anoms).forEach(a => { if (!a.date) return; const w = C.weekStart(a.date, ws); an.set(w, (an.get(w) || 0) + 1); });
    const weeks = Array.from(new Set([...hrs.keys(), ...an.keys()])).sort();
    return { labels: weeks.map(w => C.fmtD(w).replace(/ \d{4}$/, '')), hours: weeks.map(w => Math.round((hrs.get(w) || 0) * 10) / 10), anoms: weeks.map(w => an.get(w) || 0) };
  }

  function drawDashboardCharts() {
    const acc = css('--accent'), hi = css('--high'), md = css('--med'), lo = css('--low');
    const w = weekSeries(S.fEntries, S.fAnoms);
    chart('ch-week', {
      data: { labels: w.labels, datasets: [
        { type: 'bar', label: 'Hours', data: w.hours, backgroundColor: acc + 'cc', borderRadius: 4, yAxisID: 'y', order: 2 },
        { type: 'line', label: 'Anomalies', data: w.anoms, borderColor: hi, backgroundColor: hi, tension: .3, pointRadius: 3, yAxisID: 'y2', order: 1 }] },
      options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10 } } },
        scales: { y: { beginAtZero: true, title: { display: true, text: 'Hours' } }, y2: { beginAtZero: true, position: 'right', grid: { display: false }, title: { display: true, text: 'Anomalies' } }, x: { grid: { display: false } } } },
    });
    const byRule = {}; live(S.fAnoms).forEach(a => { byRule[a.rule] = (byRule[a.rule] || 0) + 1; });
    const rules = Object.keys(byRule).sort((a, b) => byRule[b] - byRule[a]);
    const sc = { high: hi, medium: md, low: lo };
    chart('ch-rules', {
      type: 'bar',
      data: { labels: rules.map(r => RULE[r].name), datasets: [{ data: rules.map(r => byRule[r]), backgroundColor: rules.map(r => sc[S.settings.rules[r].severity]), borderRadius: 4 }] },
      options: { indexAxis: 'y', maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, grid: { display: false } }, y: { grid: { display: false }, ticks: { autoSkip: false } } },
        onClick: (ev, els) => { if (els.length) { S.an.rule = rules[els[0].index]; S.an.sev = ''; location.hash = '#/anomalies'; } },
        onHover: (ev, els) => { ev.native.target.style.cursor = els.length ? 'pointer' : 'default'; } },
    });
    const cl = entityStats('client', S.fEntries, []).sort((a, b) => b.hours - a.hours).slice(0, 8);
    chart('ch-client', {
      type: 'bar',
      data: { labels: cl.map(c => c.name), datasets: [{ label: 'Hours', data: cl.map(c => Math.round(c.hours * 10) / 10), backgroundColor: acc + 'cc', borderRadius: 4 }] },
      options: { indexAxis: 'y', maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, grid: { display: false } }, y: { grid: { display: false } } },
        onClick: (ev, els) => { if (els.length) openDrill('client', cl[els[0].index].name); },
        onHover: (ev, els) => { ev.native.target.style.cursor = els.length ? 'pointer' : 'default'; } },
    });
  }

  /* ---------------- Anomalies page ---------------- */
  function anomList() {
    const a = S.an;
    return S.fAnoms.filter(x => (!a.sev || x.severity === a.sev) && (!a.rule || (a.rule === 'dup' ? RULE[x.rule].group === 'Duplicates' : x.rule === a.rule))
      && (a.status === 'all' || x.status === a.status))
      .sort((x, y) => SEV_ORDER[y.severity] - SEV_ORDER[x.severity] || (y.date || '').localeCompare(x.date || ''));
  }
  function pageAnomalies() {
    const a = S.an;
    const byStatus = S.fAnoms.filter(x => a.status === 'all' || x.status === a.status);
    const counts = {}; byStatus.forEach(x => { counts[x.rule] = (counts[x.rule] || 0) + 1; });
    const rulesShown = C.RULES.filter(r => counts[r.id]);
    return `
      <div class="toolbar">
        <div class="seg" role="tablist" aria-label="View by">${Object.keys(LENS).map(k => `<button class="${a.lens === k ? 'on' : ''}" data-act="lens" data-lens="${k}">${LENS[k].label}</button>`).join('')}</div>
        <div class="grow"></div>
        <select data-an="sev" aria-label="Severity"><option value="">All severities</option>${['high', 'medium', 'low'].map(s => `<option value="${s}" ${a.sev === s ? 'selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}</select>
        <select data-an="status" aria-label="Review status">${[['open', 'Open'], ['confirmed', 'Confirmed'], ['dismissed', 'Dismissed'], ['all', 'Any status']].map(([v, l]) => `<option value="${v}" ${a.status === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </div>
      <div class="rule-strip">
        <button class="rule-card ${!a.rule ? 'on' : ''}" data-act="rule" data-rule=""><span class="n">${fmtN(byStatus.length)}</span><span class="t">All anomaly types</span></button>
        <button class="rule-card ${a.rule === 'dup' ? 'on' : ''}" data-act="rule" data-rule="dup"><span class="n">${fmtN(byStatus.filter(x => RULE[x.rule].group === 'Duplicates').length)}</span><span class="t">All duplicate types</span></button>
        ${rulesShown.map(r => `<button class="rule-card ${a.rule === r.id ? 'on' : ''}" data-act="rule" data-rule="${r.id}" title="${esc(r.desc)}"><span class="n">${fmtN(counts[r.id])}</span><span class="t">${sevBadge(S.settings.rules[r.id].severity)} ${esc(r.name)}</span></button>`).join('')}
      </div>
      <div class="grid g-wide" style="align-items:start">
        <div class="card"><div class="card-h"><h2>${LENS[a.lens].plural}</h2><span class="sub">compare who needs review · click to drill in</span></div><div class="card-b" style="padding-top:8px">${leaderboard()}</div></div>
        <div class="card"><div class="card-h"><h2>Anomalies</h2><span class="sub" id="an-count"></span></div><div class="card-b feed" id="an-feed">${feed()}</div></div>
      </div>`;
  }
  function leaderboard() {
    const a = S.an;
    const rows = entityStats(a.lens, S.fEntries, anomList(), true);
    const key = a.sort; const dir = a.dir;
    rows.sort((x, y) => (typeof x[key] === 'string' ? x[key].localeCompare(y[key]) : x[key] - y[key]) * dir || y.score - x.score);
    const th = (k, l, r) => `<th class="sortable ${r ? 'r' : ''}" data-act="an-sort" data-key="${k}">${l}${a.sort === k ? `<span class="arrow"> ${a.dir < 0 ? '↓' : '↑'}</span>` : ''}</th>`;
    return `<div class="table-wrap"><table><thead><tr>${th('name', LENS[a.lens].label)}${th('hours', 'Hours', 1)}${th('entries', 'Entries', 1)}${a.lens !== 'employee' ? th('people', 'People', 1) : th('avgDay', 'Avg h/day', 1)}${th('anoms', 'Anomalies', 1)}<th>Severity</th>${th('rate', 'Flagged', 1)}${th('score', 'Risk', 1)}</tr></thead>
      <tbody>${rows.map(s => `<tr class="click" data-act="drill" data-lens="${a.lens}" data-val="${esc(s.name)}"><td><b>${esc(s.name)}</b></td><td class="r num">${fmtH(s.hours)}</td><td class="r num">${fmtN(s.entries)}</td>
        <td class="r num">${a.lens !== 'employee' ? s.people : fmtH(s.avgDay)}</td><td class="r num">${s.anoms}</td><td>${sevBar(s.high, s.medium, s.low)}</td><td class="r num">${pct(s.rate)}</td><td class="r num"><b>${s.score}</b></td></tr>`).join('')}</tbody></table></div>`;
  }
  function feed() {
    const list = anomList();
    const shown = list.slice(0, S.an.shown);
    setTimeout(() => { const c = $('#an-count'); if (c) c.textContent = `${fmtN(list.length)} shown · newest and most severe first`; });
    if (!list.length) return '<div class="empty"><div class="big">Nothing here</div>No anomalies match these filters.</div>';
    return shown.map(a => anomCard(a)).join('') + (list.length > shown.length ? `<button class="btn" data-act="more-anoms">Show more (${fmtN(list.length - shown.length)} left)</button>` : '');
  }

  function anomCard(a, opts) {
    opts = opts || {};
    const open = S.an.expanded.has(a.key);
    const r = RULE[a.rule];
    const people = a.employees.slice(0, 6).map(p => drillLink('employee', p)).join(', ') + (a.employees.length > 6 ? ` +${a.employees.length - 6}` : '');
    const statusPill = a.status === 'confirmed' ? '<span class="pill warn">Confirmed issue</span>' : a.status === 'dismissed' ? '<span class="pill">Dismissed</span>' : '';
    const ents = open ? a.entryIds.map(id => S.byId.get(id)).filter(Boolean) : [];
    return `<div class="an status-${a.status}" data-key="${esc(a.key)}"${opts.compact ? ' data-compact="1"' : ''}>
      <div class="top">${sevBadge(a.severity)}<div class="title">${esc(a.title)}</div>${statusPill}</div>
      <div class="detail">${esc(a.detail)}</div>
      <div class="meta"><span class="pill" title="${esc(r.desc)}">${esc(r.name)}</span>${opts.compact ? '' : `<span class="small muted">${people}${a.teams.length ? ' · ' + a.teams.map(t => drillLink('team', t)).join(', ') : ''}${a.clients.length ? ' · ' + a.clients.slice(0, 3).map(c => drillLink('client', c)).join(', ') : ''}</span>`}</div>
      ${a.review && a.review.note ? `<div class="note"><b>Note:</b> ${esc(a.review.note)} <span class="faint">· ${esc(a.review.reviewed_by || '')}</span></div>` : ''}
      ${S.an.note === a.key ? `<div class="field"><textarea id="note-${esc(a.key)}" placeholder="Why is this fine, or what action was taken?">${esc(a.review ? a.review.note || '' : '')}</textarea><div class="actions"><button class="btn sm primary" data-act="note-save" data-key="${esc(a.key)}">Save note</button><button class="btn sm ghost" data-act="note-cancel">Cancel</button></div></div>` : ''}
      ${opts.compact ? '' : `<div class="actions">
        ${a.entryIds.length ? `<button class="btn sm" data-act="an-expand" data-key="${esc(a.key)}">${open ? 'Hide' : 'Show'} ${a.entryIds.length} ${a.entryIds.length === 1 ? 'entry' : 'entries'}</button>` : ''}
        ${a.status !== 'confirmed' ? `<button class="btn sm" data-act="an-status" data-status="confirmed" data-key="${esc(a.key)}">Confirm issue</button>` : ''}
        ${a.status !== 'dismissed' ? `<button class="btn sm" data-act="an-status" data-status="dismissed" data-key="${esc(a.key)}">Dismiss</button>` : ''}
        ${a.status !== 'open' ? `<button class="btn sm ghost" data-act="an-status" data-status="open" data-key="${esc(a.key)}">Reopen</button>` : ''}
        <button class="btn sm ghost" data-act="note" data-key="${esc(a.key)}">${a.review && a.review.note ? 'Edit note' : 'Add note'}</button></div>`}
      ${open ? `<div class="table-wrap">${entryTable(ents, { mini: true })}</div>` : ''}
    </div>`;
  }

  function entryTable(list, opts) {
    opts = opts || {};
    const flagCell = e => { const fl = S.flagMap.get(e.id) || []; return `<div class="flags" title="${esc(C.uniq(fl.map(a => RULE[a.rule].name)).join(', '))}">${fl.slice(0, 6).map(a => `<span class="flag ${a.severity}"></span>`).join('')}</div>`; };
    return `<table><thead><tr><th>Date</th>${opts.mini ? '' : '<th>Person</th>'}<th>Client · Project</th><th>Description</th><th class="r">Hours</th>${opts.mini ? '' : '<th>Flags</th>'}</tr></thead><tbody>
      ${list.map(e => { const fl = S.flagMap.get(e.id) || []; const top = fl.reduce((m, a) => (SEV_ORDER[a.severity] > SEV_ORDER[m] ? a.severity : m), 'low');
        return `<tr class="${fl.length && !opts.mini ? 'flagged ' + top : ''}"><td class="num" style="white-space:nowrap">${C.fmtD(e.work_date)}<div class="faint small">${C.DOW[C.dow(e.work_date)].slice(0, 3)}</div></td>
        ${opts.mini ? '' : `<td>${drillLink('employee', e.employee)}<div class="faint small">${esc(e.team || '')}</div></td>`}
        <td>${esc(e.client || '—')}<div class="faint small">${esc(e.project || '')}${e.task_type ? ' · ' + esc(e.task_type) : ''}</div></td>
        <td><div class="desc">${esc(e.description || '—')}</div>${e.task_id ? `<div class="faint small">${esc(e.task_id)}</div>` : ''}</td>
        <td class="r num">${fmtH(e.hours)}</td>${opts.mini ? '' : `<td>${flagCell(e)}</td>`}</tr>`; }).join('')}
      </tbody></table>`;
  }

  /* ---------------- Drill-through drawer ---------------- */
  function openDrill(lens, val, reset) {
    if (!LENS[lens]) return;
    if (reset) S.drill = [];
    const top = S.drill[S.drill.length - 1];
    if (!top || top.lens !== lens || top.val !== val) S.drill.push({ lens, val, tab: 'anoms' });
    renderDrawer();
  }
  function closeDrill() {
    S.drill = []; destroyCharts('dr-');
    $('#drawer').classList.remove('open'); $('#scrim').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true');
  }
  function renderDrawer() {
    const d = S.drill[S.drill.length - 1]; if (!d) return closeDrill();
    destroyCharts('dr-');
    if (d.kind === 'cell') return renderCellDrawer(d);
    const L = LENS[d.lens];
    const ents = S.fEntries.filter(e => L.of(e) === d.val);
    const anoms = S.fAnoms.filter(a => L.list(a).includes(d.val));
    const m = metrics(ents, anoms);
    const la = live(anoms);
    const sevC = s => la.filter(a => a.severity === s).length;

    // comparison rows
    const cmp = [[`This ${L.label.toLowerCase()}`, m]];
    if (d.lens === 'employee') {
      const team = mode(ents.map(e => e.team || 'Unassigned'));
      if (team) cmp.push([`Team ${team}`, metrics(S.fEntries.filter(e => (e.team || 'Unassigned') === team), S.fAnoms.filter(a => a.teams.includes(team)))]);
    }
    cmp.push([d.lens === 'employee' ? 'Everyone' : `All ${L.plural.toLowerCase()}`, metrics(S.fEntries, S.fAnoms)]);

    const breakdown = (lens2) => {
      const rows = entityStats(lens2, ents, anoms).sort((a, b) => b.hours - a.hours);
      return `<div class="card"><div class="card-h"><h2>By ${LENS[lens2].label.toLowerCase()}</h2></div><div class="card-b table-wrap"><table><thead><tr><th>${LENS[lens2].label}</th><th class="r">Hours</th><th class="r">Entries</th><th class="r">Anomalies</th><th>Severity</th><th class="r">Flagged</th></tr></thead><tbody>
        ${rows.map(s => `<tr class="click" data-act="drill" data-lens="${lens2}" data-val="${esc(s.name)}"><td><b>${esc(s.name)}</b></td><td class="r num">${fmtH(s.hours)}</td><td class="r num">${s.entries}</td><td class="r num">${s.anoms}</td><td>${sevBar(s.high, s.medium, s.low)}</td><td class="r num">${pct(s.rate)}</td></tr>`).join('')}</tbody></table></div></div>`;
    };
    const tabs = [['anoms', `Anomalies (${la.length})`], ['entries', `Entries (${ents.length})`], ['break', 'Breakdown']];
    const listAn = anoms.slice().sort((x, y) => (x.status === 'dismissed') - (y.status === 'dismissed') || SEV_ORDER[y.severity] - SEV_ORDER[x.severity] || (y.date || '').localeCompare(x.date || ''));
    const body = d.tab === 'entries'
      ? `<div class="card"><div class="card-b table-wrap" style="padding:0">${entryTable(ents.slice().sort((a, b) => b.work_date.localeCompare(a.work_date)).slice(0, d.limit || 200))}</div>${ents.length > (d.limit || 200) ? `<div class="pager"><button class="btn sm" data-act="dr-more">Show more</button></div>` : ''}</div>`
      : d.tab === 'break'
        ? (d.lens !== 'employee' ? breakdown('employee') : '') + (d.lens !== 'project' ? breakdown('project') : '') + (d.lens === 'employee' ? breakdown('client') : '')
        : `<div class="feed">${listAn.map(a => anomCard(a)).join('') || '<div class="empty">No anomalies for this selection.</div>'}</div>`;

    $('#drawer').innerHTML = `
      <div class="drawer-h">
        ${S.drill.length > 1 ? `<button class="btn ghost sm" data-act="dr-back" aria-label="Back">${I.back}</button>` : ''}
        <div style="min-width:0;flex:1"><div class="kind">${L.label}${d.lens === 'employee' && ents[0] ? ' · ' + esc(ents[0].team || 'Unassigned') + (ents[0].emp_id ? ' · ' + esc(ents[0].emp_id) : '') : ''}</div><h1 style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(d.val)}</h1>
          ${S.drill.length > 1 ? `<div class="crumbs">${S.drill.map((x, i) => `<span>${i ? '› ' : ''}${esc(x.val)}</span>`).join('')}</div>` : ''}</div>
        <button class="btn sm" data-act="dr-explore">Open in Timesheets</button>
        <button class="btn ghost sm" data-act="dr-close" aria-label="Close">${I.x}</button>
      </div>
      <div class="drawer-b">
        <div class="kpis">
          <div class="card kpi"><div class="label">Hours</div><div class="value">${fmtH(m.hours)}</div><div class="foot">${fmtN(m.entries)} entries</div></div>
          <div class="card kpi"><div class="label">Avg hours per person-day</div><div class="value">${fmtH(m.avgDay)}</div><div class="foot">${d.lens === 'employee' ? '' : fmtN(m.people) + ' people · '}billable ${pct(m.bill)}</div></div>
          <div class="card kpi ${sevC('high') ? 'alert' : ''}"><div class="label">Anomalies</div><div class="value">${la.length}</div><div class="foot">${sevC('high')} high · ${sevC('medium')} medium · ${sevC('low')} low</div></div>
          <div class="card kpi"><div class="label">Entries flagged</div><div class="value">${pct(m.rate)}</div><div class="foot">${la.filter(a => a.status === 'confirmed').length} confirmed · ${anoms.filter(a => a.status === 'dismissed').length} dismissed</div></div>
        </div>
        <div class="grid">
          <div class="card"><div class="card-h"><h2>Daily hours</h2><span class="sub">${d.lens === 'employee' ? `dashed line: ${S.settings.rules.daily_over.max}h daily limit` : 'total across people'} · red: days with anomalies</span></div><div class="card-b"><div class="chart-box sm"><canvas id="dr-daily"></canvas></div></div></div>
          <div class="card"><div class="card-h"><h2>Compared with</h2><span class="sub">same filters and dates</span></div><div class="card-b table-wrap"><table><thead><tr><th></th><th class="r">Avg h/day</th><th class="r">Flagged</th><th class="r">Anomalies per 100 entries</th></tr></thead><tbody>
            ${cmp.map(([n, x], i) => `<tr><td>${i === 0 ? `<b>${esc(n)}</b>` : esc(n)}</td><td class="r num">${fmtH(x.avgDay)}</td><td class="r num">${pct(x.rate)}</td><td class="r num">${fmtH(x.per100)}</td></tr>`).join('')}</tbody></table></div></div>
        </div>
        ${d.lens === 'employee' ? '' : `<div class="card"><div class="card-h"><h2>Daily hours by person</h2></div><div class="card-b">${heatmap(ents, anoms, { cap: 30 })}</div></div>`}
        <div class="seg">${tabs.map(([k, l]) => `<button class="${d.tab === k ? 'on' : ''}" data-act="dr-tab" data-tab="${k}">${l}</button>`).join('')}</div>
        ${body}
      </div>`;
    $('#drawer').classList.add('open'); $('#scrim').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false');

    // daily chart
    const daily = new Map(); ents.forEach(e => daily.set(e.work_date, (daily.get(e.work_date) || 0) + e.hours));
    const flaggedDays = new Set(); la.forEach(a => { if (a.rule.startsWith('weekly')) return; a.entryIds.forEach(id => { const e = S.byId.get(id); if (e && L.of(e) === d.val) flaggedDays.add(e.work_date); }); if (!a.entryIds.length && a.date) flaggedDays.add(a.date); });
    const days = Array.from(new Set([...daily.keys()])).sort();
    const acc = css('--accent'), hi = css('--high');
    const ds = [{ type: 'bar', label: 'Hours', data: days.map(x => Math.round((daily.get(x) || 0) * 100) / 100), backgroundColor: days.map(x => (flaggedDays.has(x) ? hi : acc + 'bb')), borderRadius: 3 }];
    if (d.lens === 'employee') ds.push({ type: 'line', label: 'Daily limit', data: days.map(() => +S.settings.rules.daily_over.max), borderColor: css('--text-3'), borderDash: [5, 4], pointRadius: 0, borderWidth: 1.5 });
    chart('dr-daily', { data: { labels: days.map(x => C.fmtD(x).replace(/ \d{4}$/, '')), datasets: ds }, options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true }, x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 10 } } } } });
  }
  function mode(arr) { const m = new Map(); arr.forEach(x => m.set(x, (m.get(x) || 0) + 1)); let best = null, n = 0; m.forEach((v, k) => { if (v > n) { best = k; n = v; } }); return best; }

  /* ---------------- Timesheets explorer ---------------- */
  function exRows() {
    const x = S.ex; const q = C.normText(x.q);
    let list = S.fEntries;
    if (x.flagged) list = list.filter(e => S.flagMap.has(e.id));
    if (x.rule) list = list.filter(e => (S.flagMap.get(e.id) || []).some(a => a.rule === x.rule));
    if (q) list = list.filter(e => C.normText([e.employee, e.emp_id, e.team, e.department, e.band, e.client, e.project, e.task_type, e.stage, e.task_id, e.description].join(' ')).includes(q));
    const k = x.sort;
    return list.slice().sort((a, b) => {
      let va = k === 'flags' ? (S.flagMap.get(a.id) || []).length : a[k], vb = k === 'flags' ? (S.flagMap.get(b.id) || []).length : b[k];
      if (va == null) va = ''; if (vb == null) vb = '';
      return (typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb))) * x.dir || b.work_date.localeCompare(a.work_date);
    });
  }
  function pageTimesheets() {
    const x = S.ex;
    return `<div class="card">
      <div class="card-h"><div class="toolbar" style="width:100%">
        <input type="search" id="ex-q" placeholder="Search person, client, project, description, ticket…" value="${esc(x.q)}" style="flex:1 1 260px;height:32px">
        <label class="small" style="display:inline-flex;gap:6px;align-items:center"><span class="switch"><input type="checkbox" data-ex="flagged" ${x.flagged ? 'checked' : ''}><span></span></span>Flagged only</label>
        <select data-ex="rule" aria-label="Anomaly type"><option value="">Any anomaly type</option>${C.RULES.map(r => `<option value="${r.id}" ${x.rule === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select>
        <button class="btn" data-act="export">Export CSV</button>
      </div></div>
      <div class="card-b" style="padding:12px 0 0" id="ex-table">${exTable()}</div></div>`;
  }
  function exTable() {
    const x = S.ex; const rows = exRows();
    const pages = Math.max(1, Math.ceil(rows.length / x.size)); if (x.page > pages) x.page = pages;
    const slice = rows.slice((x.page - 1) * x.size, x.page * x.size);
    const th = (k, l, r) => `<th class="sortable ${r ? 'r' : ''}" data-act="ex-sort" data-key="${k}">${l}${x.sort === k ? `<span class="arrow"> ${x.dir < 0 ? '↓' : '↑'}</span>` : ''}</th>`;
    const hours = rows.reduce((t, e) => t + e.hours, 0);
    return `<div class="table-wrap"><table><thead><tr>${th('work_date', 'Date')}${th('employee', 'Person')}${th('team', 'Team')}${th('client', 'Client')}${th('project', 'Project')}${th('task_type', 'Type')}<th>Description</th>${th('hours', 'Hours', 1)}${th('billable', 'Bill.')}${th('flags', 'Flags')}</tr></thead><tbody>
      ${slice.map(e => { const fl = S.flagMap.get(e.id) || []; const top = fl.reduce((m, a) => (SEV_ORDER[a.severity] > SEV_ORDER[m] ? a.severity : m), 'low');
        return `<tr class="${fl.length ? 'flagged ' + top : ''}"><td class="num" style="white-space:nowrap">${C.fmtD(e.work_date)}</td><td>${drillLink('employee', e.employee)}</td><td>${e.team ? drillLink('team', e.team) : '<span class="faint">—</span>'}</td>
        <td>${e.client ? drillLink('client', e.client) : '<span class="faint">—</span>'}</td><td>${e.project ? drillLink('project', e.project) : '<span class="faint">—</span>'}</td><td class="small">${esc(e.task_type || '')}${e.stage ? `<div class="faint">${esc(e.stage)}</div>` : ''}</td>
        <td><div class="desc">${esc(e.description || '—')}</div>${e.task_id ? `<div class="faint small">${esc(e.task_id)}</div>` : ''}</td><td class="r num">${fmtH(e.hours)}</td>
        <td class="small">${e.billable === true ? 'Yes' : e.billable === false ? 'No' : ''}</td>
        <td>${fl.length ? `<div class="flags" title="${esc(C.uniq(fl.map(a => RULE[a.rule].name)).join(', '))}">${fl.slice(0, 6).map(a => `<span class="flag ${a.severity}"></span>`).join('')}</div><div class="faint small">${esc(RULE[fl[0].rule].name)}${fl.length > 1 ? ` +${fl.length - 1}` : ''}</div>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="10" class="empty">No entries match.</td></tr>'}
    </tbody></table></div>
    <div class="pager"><span>${fmtN(rows.length)} entries · ${fmtH(hours)} hours</span><span style="flex:1"></span>
      <button class="btn sm" data-act="ex-page" data-d="-1" ${x.page <= 1 ? 'disabled' : ''}>Previous</button><span>Page ${x.page} of ${pages}</span><button class="btn sm" data-act="ex-page" data-d="1" ${x.page >= pages ? 'disabled' : ''}>Next</button></div>`;
  }
  function exportCsv() {
    const rows = exRows();
    const head = ['Date', 'Employee', 'Emp ID', 'Team', 'Department', 'Band', 'Client', 'Project', 'Task Type', 'Stage', 'Task ID', 'Description', 'Hours', 'Billable', 'Anomalies'];
    const q = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const lines = [head.join(',')].concat(rows.map(e => [e.work_date, e.employee, e.emp_id, e.team, e.department, e.band, e.client, e.project, e.task_type, e.stage, e.task_id, e.description, e.hours, e.billable == null ? '' : e.billable ? 'Yes' : 'No', C.uniq((S.flagMap.get(e.id) || []).map(a => RULE[a.rule].name)).join('; ')].map(q).join(',')));
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `timesheets-${localToday()}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ---------------- Hours by person (by client / by stage) ---------------- */
  const HV_DIM = {
    client: { label: 'Client', none: 'No client', of: e => e.client || 'No client' },
    stage: { label: 'Stage', none: 'No stage', of: e => e.stage || 'No stage' },
    task_type: { label: 'Task type', none: 'No task type', of: e => e.task_type || 'No task type' },
    project: { label: 'Project', none: 'No project', of: e => e.project || 'No project' },
  };
  const HV_COLS = ['client', 'stage'];
  function hvDims() {
    const colKey = HV_COLS.includes(S.hv.cols) ? S.hv.cols : 'client';
    let rowKey = S.hv.rows;
    if (!HV_DIM[rowKey] || rowKey === colKey) rowKey = colKey === 'client' ? 'stage' : 'task_type';
    return { colKey, rowKey, colDim: HV_DIM[colKey], rowDim: HV_DIM[rowKey] };
  }
  function hvData() {
    const { colKey, rowKey, colDim, rowDim } = hvDims();
    const people = new Map(); const colTot = new Map(); let total = 0;
    S.fEntries.forEach(e => {
      const c = colDim.of(e), r = rowDim.of(e), h = e.hours;
      if (!people.has(e.employee)) people.set(e.employee, { name: e.employee, team: e.team, total: 0, cells: new Map(), subs: new Map() });
      const p = people.get(e.employee);
      p.total += h; p.cells.set(c, (p.cells.get(c) || 0) + h);
      if (!p.subs.has(r)) p.subs.set(r, { name: r, total: 0, cells: new Map() });
      const sub = p.subs.get(r); sub.total += h; sub.cells.set(c, (sub.cells.get(c) || 0) + h);
      colTot.set(c, (colTot.get(c) || 0) + h); total += h;
    });
    // columns by total hours, the "No ..." bucket last
    const cols = Array.from(colTot.keys()).sort((a, b) => (a === colDim.none) - (b === colDim.none) || colTot.get(b) - colTot.get(a));
    const { sort, dir } = S.hv;
    const val = p => (sort === 'hours' ? p.total : p.cells.get(sort) || 0);
    const rows = Array.from(people.values()).sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : val(a) - val(b)) * dir || a.name.localeCompare(b.name));
    let max = 0; rows.forEach(p => p.cells.forEach(v => { if (v > max) max = v; }));
    return { colKey, rowKey, colDim, rowDim, cols, colTot, rows, total, max };
  }
  function pageHours() {
    const d = hvData(); const hv = S.hv;
    const miss = S.store && S.store.missing ? Array.from(S.store.missing) : [];
    const note = miss.length
      ? `<div class="banner"><span><b>${esc(miss.map(c => c[0].toUpperCase() + c.slice(1)).join(', '))} ${miss.length > 1 ? 'are' : 'is'} not in the database yet.</b> In Supabase, open <b>SQL Editor</b>, run the lines below, then reload. Files uploaded after that keep these columns.
          <code class="sql">${miss.map(c => `alter table public.tt_entries add column if not exists ${c} text;`).join('<br>')}</code></span></div>`
      : !S.fEntries.some(e => e.stage) ? `<div class="banner"><span><b>No stage data for these filters.</b> Stage is read from a <i>Stage</i> or <i>Phase</i> column when you upload a timesheet. Rows uploaded before Stage was added show as “No stage”.</span></div>` : '';
    const dates = S.fEntries.map(e => e.work_date).sort();
    const from = S.range.from || dates[0], to = S.range.to || dates[dates.length - 1];
    const span = from ? `${C.fmtD(from)} – ${C.fmtD(to)}` : '';
    return `${note}${insightsCard()}<div class="card">
      <div class="card-h"><h2>Hours by person</h2><span class="sub">${esc(span)} · ${fmtH(d.total)} hours · ${fmtN(d.rows.length)} people · click a number for details</span>
        <div class="right toolbar">
          <div class="seg">${HV_COLS.map(k => `<button data-act="hv-cols" data-key="${k}" class="${d.colKey === k ? 'on' : ''}">By ${HV_DIM[k].label.toLowerCase()}</button>`).join('')}</div>
          <label class="small muted" style="display:inline-flex;gap:6px;align-items:center">Expand by <select data-hv="rows" aria-label="Expand rows by">${Object.keys(HV_DIM).filter(k => k !== d.colKey).map(k => `<option value="${k}" ${d.rowKey === k ? 'selected' : ''}>${HV_DIM[k].label}</option>`).join('')}</select></label>
          <button class="btn sm" data-act="hv-all">${d.rows.length && d.rows.every(p => hv.open.has(p.name)) ? 'Collapse all' : 'Expand all'}</button>
          <button class="btn sm" data-act="hv-export">Export CSV</button>
        </div></div>
      <div class="card-b" style="padding:12px 0 0">${hvTable(d)}</div></div>`;
  }
  function hvTable(d) {
    if (!d.rows.length) return '<div class="empty" style="padding:24px">No entries match these filters.</div>';
    const hv = S.hv;
    const th = (k, l, cls) => `<th class="sortable ${cls || ''}" data-act="hv-sort" data-key="${esc(k)}">${esc(l)}${hv.sort === k ? `<span class="arrow"> ${hv.dir < 0 ? '↓' : '↑'}</span>` : ''}</th>`;
    const at = (emp, col, row) => `data-act="hv-cell"${emp != null ? ` data-emp="${esc(emp)}"` : ''}${col != null ? ` data-col="${esc(col)}"` : ''}${row != null ? ` data-row="${esc(row)}"` : ''}`;
    const cell = (v, strong, emp, col, row) => {
      if (!v) return '<td class="r num faint">·</td>';
      const a = Math.round(4 + Math.min(1, v / (d.max || 1)) * 30);
      return `<td class="r num hv-c${strong ? ' b' : ''}" ${at(emp, col, row)} title="See entries" style="background:color-mix(in srgb, var(--accent) ${a}%, transparent)">${fmtH(v)}</td>`;
    };
    const body = d.rows.map(p => {
      const open = hv.open.has(p.name);
      const subs = Array.from(p.subs.values()).sort((a, b) => (a.name === d.rowDim.none) - (b.name === d.rowDim.none) || b.total - a.total);
      return `<tr class="hv-p${open ? ' open' : ''}"><td><button class="hv-tg" data-act="hv-toggle" data-key="${esc(p.name)}" aria-expanded="${open}" title="Show ${esc(d.rowDim.label.toLowerCase())} breakdown">${I.chev}</button>${drillLink('employee', p.name)}${p.team ? `<span class="faint small"> · ${esc(p.team)}</span>` : ''}</td>
        ${d.cols.map(c => cell(p.cells.get(c), true, p.name, c)).join('')}<td class="r num b hv-c" ${at(p.name)} title="See entries">${fmtH(p.total)}</td></tr>`
        + (open ? subs.map(s => `<tr class="hv-s"><td><span class="hv-ind">${esc(s.name)}</span></td>${d.cols.map(c => cell(s.cells.get(c), false, p.name, c, s.name)).join('')}<td class="r num hv-c" ${at(p.name, null, s.name)} title="See entries">${fmtH(s.total)}</td></tr>`).join('') : '');
    }).join('');
    return `<div class="table-wrap hv"><table><thead><tr>${th('name', 'Person')}${d.cols.map(c => th(c, c, 'r')).join('')}${th('hours', 'Total', 'r')}</tr></thead>
      <tbody>${body}</tbody>
      <tfoot><tr><td class="b">Total</td>${d.cols.map(c => `<td class="r num b hv-c" ${at(null, c)} title="See entries">${fmtH(d.colTot.get(c))}</td>`).join('')}<td class="r num b hv-c" ${at()} title="See entries">${fmtH(d.total)}</td></tr></tfoot></table></div>
      <div class="pager"><span>Columns: ${esc(d.colDim.label.toLowerCase())} · expand a person to see hours by ${esc(d.rowDim.label.toLowerCase())}</span></div>`;
  }
  const csvCell = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  function downloadCsv(name, rows) {
    const blob = new Blob(['﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function hvExport() {
    const d = hvData();
    const r2 = v => (v ? Math.round(v * 100) / 100 : 0);
    const rows = [['Person', 'Team', d.rowDim.label].concat(d.cols, ['Total'])];
    d.rows.forEach(p => {
      rows.push([p.name, p.team, 'All'].concat(d.cols.map(c => r2(p.cells.get(c))), [r2(p.total)]));
      Array.from(p.subs.values()).sort((a, b) => b.total - a.total).forEach(s => rows.push([p.name, p.team, s.name].concat(d.cols.map(c => r2(s.cells.get(c))), [r2(s.total)])));
    });
    rows.push(['Total', '', ''].concat(d.cols.map(c => r2(d.colTot.get(c))), [r2(d.total)]));
    downloadCsv(`hours-by-${d.colKey}-${localToday()}.csv`, rows);
  }

  /* ---- drill-through: every entry behind a number in the Hours table ---- */
  function openCell(sel) {
    const { colKey, rowKey } = hvDims();
    const val = [sel.emp || 'Everyone', sel.col, sel.row].filter(Boolean).join(' · ');
    S.drill.push({ kind: 'cell', emp: sel.emp, col: sel.col, row: sel.row, colKey, rowKey, val, tab: 'tasks' });
    renderDrawer();
  }
  function cellEntries(d) {
    return S.fEntries.filter(e => (d.emp == null || e.employee === d.emp) && (d.col == null || HV_DIM[d.colKey].of(e) === d.col) && (d.row == null || HV_DIM[d.rowKey].of(e) === d.row))
      .sort((a, b) => b.work_date.localeCompare(a.work_date) || a.employee.localeCompare(b.employee) || b.hours - a.hours);
  }
  function renderCellDrawer(d) {
    const ents = cellEntries(d);
    const hours = ents.reduce((t, e) => t + e.hours, 0);
    const bill = ents.filter(e => e.billable).reduce((t, e) => t + e.hours, 0);
    const people = new Set(ents.map(e => e.employee));
    const days = new Set(ents.map(e => e.employee + '|' + e.work_date)).size;
    const tasks = new Map();
    ents.forEach(e => {
      const k = [e.description, e.task_id, e.stage, e.task_type, e.client, e.project].join('|');
      if (!tasks.has(k)) tasks.set(k, { e, hours: 0, n: 0, first: e.work_date, last: e.work_date, people: new Set() });
      const t = tasks.get(k); t.hours += e.hours; t.n++; t.people.add(e.employee);
      if (e.work_date < t.first) t.first = e.work_date; if (e.work_date > t.last) t.last = e.work_date;
    });
    const taskList = Array.from(tasks.values()).sort((a, b) => b.hours - a.hours);
    const showPerson = d.emp == null;
    const dash = '<span class="faint">—</span>';
    const crumbs = [[HV_DIM[d.colKey].label, d.col], [HV_DIM[d.rowKey].label, d.row]].filter(x => x[1] != null);
    const first = ents.find(e => e.employee === d.emp);
    const who = first ? [first.team, first.department, first.band, first.emp_id].filter(Boolean).join(' · ') : '';
    const lim = d.limit || 200;
    const taskTable = `<table><thead><tr><th>Task</th><th>Stage</th><th>Task type</th><th>Client · Project</th>${showPerson ? '<th class="r">People</th>' : ''}<th>Dates</th><th class="r">Entries</th><th class="r">Hours</th></tr></thead><tbody>
      ${taskList.slice(0, lim).map(t => `<tr><td><div class="desc">${esc(t.e.description || '—')}</div>${t.e.task_id ? `<div class="faint small">${esc(t.e.task_id)}</div>` : ''}</td>
        <td class="small">${t.e.stage ? esc(t.e.stage) : dash}</td><td class="small">${t.e.task_type ? esc(t.e.task_type) : dash}</td>
        <td class="small">${esc(t.e.client || '—')}<div class="faint">${esc(t.e.project || '')}</div></td>
        ${showPerson ? `<td class="r num" title="${esc(Array.from(t.people).join(', '))}">${t.people.size}</td>` : ''}
        <td class="small num" style="white-space:nowrap">${C.fmtD(t.first)}${t.last !== t.first ? `<div class="faint">to ${C.fmtD(t.last)}</div>` : ''}</td>
        <td class="r num">${t.n}</td><td class="r num b">${fmtH(t.hours)}</td></tr>`).join('')}</tbody></table>`;
    const entryRows = `<table><thead><tr><th>Date</th>${showPerson ? '<th>Person</th>' : ''}<th>Task</th><th>Stage</th><th>Task type</th><th>Client · Project</th><th class="r">Hours</th><th>Bill.</th><th>Flags</th></tr></thead><tbody>
      ${ents.slice(0, lim).map(e => { const fl = S.flagMap.get(e.id) || []; const top = fl.reduce((m, a) => (SEV_ORDER[a.severity] > SEV_ORDER[m] ? a.severity : m), 'low');
        return `<tr class="${fl.length ? 'flagged ' + top : ''}"><td class="num" style="white-space:nowrap">${C.fmtD(e.work_date)}<div class="faint small">${C.DOW[C.dow(e.work_date)].slice(0, 3)}</div></td>
        ${showPerson ? `<td>${drillLink('employee', e.employee)}<div class="faint small">${esc([e.team, e.band].filter(Boolean).join(' · '))}</div></td>` : ''}
        <td><div class="desc">${esc(e.description || '—')}</div>${e.task_id ? `<div class="faint small">${esc(e.task_id)}</div>` : ''}</td>
        <td class="small">${e.stage ? esc(e.stage) : dash}</td><td class="small">${e.task_type ? esc(e.task_type) : dash}</td>
        <td class="small">${esc(e.client || '—')}<div class="faint">${esc(e.project || '')}</div></td>
        <td class="r num b">${fmtH(e.hours)}</td><td class="small">${e.billable === true ? 'Yes' : e.billable === false ? 'No' : ''}</td>
        <td>${fl.length ? `<div class="flags" title="${esc(C.uniq(fl.map(a => RULE[a.rule].name)).join(', '))}">${fl.slice(0, 6).map(a => `<span class="flag ${a.severity}"></span>`).join('')}</div>` : ''}</td></tr>`; }).join('')}</tbody></table>`;
    const count = d.tab === 'entries' ? ents.length : taskList.length;
    $('#drawer').innerHTML = `
      <div class="drawer-h">
        ${S.drill.length > 1 ? `<button class="btn ghost sm" data-act="dr-back" aria-label="Back">${I.back}</button>` : ''}
        <div style="min-width:0;flex:1"><div class="kind">Hours detail${who ? ' · ' + esc(who) : ''}</div><h1 style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(d.emp || 'Everyone')}</h1>
          <div class="crumbs">${crumbs.map(([l, v]) => `<span class="chip">${esc(l)}: <b>${esc(v)}</b></span>`).join(' ') || '<span>All hours</span>'}<span class="faint"> · ${esc(S.range.from || S.range.to ? `${C.fmtD(S.range.from)} – ${C.fmtD(S.range.to)}` : 'All dates')}</span></div></div>
        <button class="btn sm" data-act="dr-export">Export CSV</button>
        <button class="btn ghost sm" data-act="dr-close" aria-label="Close">${I.x}</button>
      </div>
      <div class="drawer-b">
        <div class="kpis">
          <div class="card kpi"><div class="label">Hours</div><div class="value">${fmtH(hours)}</div><div class="foot">${fmtN(ents.length)} entries</div></div>
          <div class="card kpi"><div class="label">Tasks</div><div class="value">${fmtN(taskList.length)}</div><div class="foot">${showPerson ? fmtN(people.size) + ' people' : 'distinct tasks'}</div></div>
          <div class="card kpi"><div class="label">Person-days</div><div class="value">${fmtN(days)}</div><div class="foot">${days ? fmtH(hours / days) + 'h per day' : ''}</div></div>
          <div class="card kpi"><div class="label">Billable</div><div class="value">${pct(hours ? bill / hours : 0)}</div><div class="foot">${fmtH(bill)}h</div></div>
        </div>
        <div class="seg">${[['tasks', `By task (${taskList.length})`], ['entries', `All entries (${ents.length})`]].map(([k, l]) => `<button class="${d.tab === k ? 'on' : ''}" data-act="dr-tab" data-tab="${k}">${l}</button>`).join('')}</div>
        <div class="card"><div class="card-b table-wrap" style="padding:0">${ents.length ? (d.tab === 'entries' ? entryRows : taskTable) : '<div class="empty">No entries.</div>'}</div>
          ${count > lim ? `<div class="pager"><span>Showing ${fmtN(lim)} of ${fmtN(count)}</span><span style="flex:1"></span><button class="btn sm" data-act="dr-more">Show more</button></div>` : ''}</div>
      </div>`;
    $('#drawer').classList.add('open'); $('#scrim').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false');
  }
  function cellExport() {
    const d = S.drill[S.drill.length - 1]; if (!d || d.kind !== 'cell') return;
    const rows = [['Date', 'Employee', 'Emp ID', 'Team', 'Department', 'Band', 'Client', 'Project', 'Stage', 'Task Type', 'Task', 'Task ID', 'Hours', 'Billable']];
    cellEntries(d).forEach(e => rows.push([e.work_date, e.employee, e.emp_id, e.team, e.department, e.band, e.client, e.project, e.stage, e.task_type, e.description, e.task_id, e.hours, e.billable == null ? '' : e.billable ? 'Yes' : 'No']));
    downloadCsv(`hours-detail-${(d.emp || 'everyone').replace(/[^\w-]+/g, '-').toLowerCase()}-${localToday()}.csv`, rows);
  }

  /* ---- insights: calculated ones always, Claude ones on request ---- */
  function groupHours(list, of) {
    const m = new Map(); list.forEach(e => { const k = of(e); m.set(k, (m.get(k) || 0) + e.hours); });
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  }
  function quickInsights() {
    const E = S.fEntries; if (!E.length) return [];
    const out = []; const total = E.reduce((t, e) => t + e.hours, 0);
    const b = v => `<b>${esc(v)}</b>`;
    const people = groupHours(E, e => e.employee);
    if (people.length >= 3) out.push(['info', `${b(people[0][0])} logged the most hours (${fmtH(people[0][1])}h) and ${b(people[people.length - 1][0])} the fewest (${fmtH(people[people.length - 1][1])}h).`]);
    const pd = new Map(); E.forEach(e => { if (!pd.has(e.employee)) pd.set(e.employee, { h: 0, d: new Set() }); const x = pd.get(e.employee); x.h += e.hours; x.d.add(e.work_date); });
    const hi = +((S.settings.rules.daily_over || {}).max) || 10, lo = +((S.settings.rules.daily_under || {}).min) || 4;
    const over = [], under = [];
    pd.forEach((x, k) => { const a = x.h / x.d.size; if (a > hi) over.push(k); else if (a < lo && x.d.size >= 3) under.push(k); });
    if (over.length) out.push(['risk', `${over.length} ${over.length > 1 ? 'people average' : 'person averages'} more than ${hi}h per working day: ${over.slice(0, 4).map(b).join(', ')}${over.length > 4 ? '…' : ''}.`]);
    if (under.length) out.push(['risk', `${under.length} ${under.length > 1 ? 'people average' : 'person averages'} under ${lo}h per day they logged: ${under.slice(0, 4).map(b).join(', ')}${under.length > 4 ? '…' : ''}.`]);
    const staged = E.filter(e => e.stage);
    if (staged.length) {
      const st = groupHours(staged, e => e.stage); const sh = staged.reduce((t, e) => t + e.hours, 0);
      if (st.length > 1) out.push(['trend', `${b(st[0][0])} is the biggest stage with ${pct(st[0][1] / sh)} of staged hours${st[1] ? `, then ${b(st[1][0])} (${pct(st[1][1] / sh)})` : ''}.`]);
      const none = 1 - sh / total; if (none > 0.15) out.push(['data_quality', `${pct(none)} of hours have no stage, so the stage view is incomplete.`]);
    }
    const cl = groupHours(E, e => e.client || 'No client');
    if (cl.length > 1) out.push(['trend', `${b(cl[0][0])} takes ${pct(cl[0][1] / total)} of all hours across ${cl.length} clients.`]);
    const wk = groupHours(E, e => C.weekStart(e.work_date, S.settings.weekStartDay)).sort((x, y) => x[0].localeCompare(y[0]));
    if (wk.length >= 2) {
      const [pw, ph] = wk[wk.length - 2], [lw, lh] = wk[wk.length - 1]; const ch = ph ? (lh - ph) / ph : 0;
      out.push([Math.abs(ch) > 0.15 ? 'risk' : 'trend', `Week of ${C.fmtD(lw)}: ${fmtH(lh)}h, ${ch >= 0 ? 'up' : 'down'} ${pct(Math.abs(ch))} on the week of ${C.fmtD(pw)} (${fmtH(ph)}h)${lw <= localToday() && C.addDays(lw, 6) >= localToday() ? ' (this week is still in progress)' : ''}.`]);
    }
    const bill = E.filter(e => e.billable).reduce((t, e) => t + e.hours, 0);
    if (E.some(e => e.billable != null)) out.push(['info', `${pct(bill / total)} of hours are billable (${fmtH(bill)} of ${fmtH(total)}h).`]);
    return out;
  }
  const KIND = { risk: 'Risk', trend: 'Trend', opportunity: 'Opportunity', data_quality: 'Data quality', info: 'Note' };
  const aiKey = () => JSON.stringify([S.range, FKEYS.map(k => S.f[k] || ''), S.entries.length]);
  function insightsCard() {
    const q = quickInsights(); const ai = S.ai; const stale = ai.key && ai.key !== aiKey();
    const r = ai.res && ai.res.result;
    let aiBody;
    if (ai.loading) aiBody = `<div class="muted small ai-wait"><span class="spinner"></span> Claude is reading the summary… this usually takes 15–60 seconds.</div>`;
    else if (ai.err) aiBody = `<div class="err">${esc(ai.err)}</div>${ai.setup ? `<div class="small muted" style="margin-top:8px">AI insights need the <code>tt-insights</code> Supabase Edge Function. One-time setup (see README): <code>supabase secrets set ANTHROPIC_API_KEY=…</code> then <code>supabase functions deploy tt-insights --no-verify-jwt</code>.</div>` : ''}`;
    else if (r) aiBody = `${stale ? '<div class="small warn-note">These were generated for different filters or dates. Click Regenerate to update them.</div>' : ''}
        <p class="ai-sum">${esc(r.summary)}</p>
        <ul class="ins-list">${(r.insights || []).map(x => `<li><span class="kind k-${esc(x.kind)}">${esc(KIND[x.kind] || x.kind)}</span><div><b>${esc(x.title)}</b><div class="muted">${esc(x.detail)}</div></div></li>`).join('')}</ul>
        ${(r.recommendations || []).length ? `<div class="ins-h" style="margin-top:12px">Recommendations</div><ol class="ai-rec">${r.recommendations.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
        <div class="faint small" style="margin-top:8px">Generated by ${esc(ai.res.model || 'Claude')} · ${esc(new Date(ai.res.generated_at).toLocaleString())} · AI can make mistakes, so check the numbers in the table.</div>`;
    else aiBody = `<div class="muted small">Claude reads a summary of the hours for the current filters and dates (totals per person, client, stage, task type, department, band and week, plus the 30 largest tasks) and points out risks, trends and next steps. No individual entries are sent.</div>`;
    return `<div class="card" id="ins-card"><div class="card-h"><h2>Insights</h2><span class="sub">for the current filters and dates</span>
        <div class="right"><button class="btn primary sm" data-act="ai-run" ${ai.loading || !S.fEntries.length ? 'disabled' : ''}>${I.spark} ${r ? 'Regenerate AI insights' : 'Generate AI insights'}</button></div></div>
      <div class="card-b ins">
        <div><div class="ins-h">At a glance <span class="faint small">calculated</span></div>
          <ul class="ins-list">${q.map(([k, t]) => `<li><span class="kind k-${k}">${KIND[k]}</span><div>${t}</div></li>`).join('') || '<li class="faint">No data for these filters.</li>'}</ul></div>
        <div class="ai-col"><div class="ins-h">${I.spark} AI insights <span class="faint small">Claude</span></div>${aiBody}</div>
      </div></div>`;
  }
  function refreshInsights() { const el = $('#ins-card'); if (el && S.route === 'hours') el.outerHTML = insightsCard(); }
  function aiSummary() {
    const E = S.fEntries; const r1 = v => Math.round(v * 10) / 10;
    const obj = (pairs, cap) => Object.fromEntries(pairs.slice(0, cap || 40).map(([k, v]) => [k, r1(v)]));
    const total = E.reduce((t, e) => t + e.hours, 0);
    const per = new Map();
    E.forEach(e => {
      if (!per.has(e.employee)) per.set(e.employee, { e, list: [], days: new Set() });
      const p = per.get(e.employee); p.list.push(e); p.days.add(e.work_date);
    });
    const by_person = Array.from(per.entries()).map(([name, p]) => {
      const h = p.list.reduce((t, e) => t + e.hours, 0);
      return { name, team: p.e.team, department: p.e.department, band: p.e.band, hours: r1(h), days_logged: p.days.size, avg_per_day: r1(h / p.days.size),
        by_stage: obj(groupHours(p.list, FDIM.stage.of), 8), by_client: obj(groupHours(p.list, FDIM.client.of), 8), by_task_type: obj(groupHours(p.list, FDIM.task_type.of), 8) };
    }).sort((a, b) => b.hours - a.hours).slice(0, 80);
    const tasks = new Map();
    E.forEach(e => {
      const k = [e.description, e.stage, e.client].join('|');
      if (!tasks.has(k)) tasks.set(k, { task: e.description || '(no description)', stage: e.stage, task_type: e.task_type, client: e.client, project: e.project, hours: 0, people: new Set() });
      const t = tasks.get(k); t.hours += e.hours; t.people.add(e.employee);
    });
    const top_tasks = Array.from(tasks.values()).sort((a, b) => b.hours - a.hours).slice(0, 30).map(t => Object.assign({}, t, { hours: r1(t.hours), people: Array.from(t.people).slice(0, 10) }));
    const la = live(S.fAnoms); const byRule = {};
    la.forEach(a => { const n = RULE[a.rule].name; byRule[n] = (byRule[n] || 0) + 1; });
    const dates = E.map(e => e.work_date).sort();
    const filters = {}; FKEYS.forEach(k => { if (S.f[k]) filters[k] = S.f[k]; });
    return {
      today: localToday(), range: { from: S.range.from || dates[0], to: S.range.to || dates[dates.length - 1] }, filters,
      limits: { max_hours_per_day: +S.settings.rules.daily_over.max, min_hours_per_day: +S.settings.rules.daily_under.min, week_starts: C.DOW[S.settings.weekStartDay] },
      totals: { hours: r1(total), entries: E.length, people: per.size, billable_share: total ? r1(E.filter(e => e.billable).reduce((t, e) => t + e.hours, 0) / total * 100) + '%' : null },
      by_week: obj(groupHours(E, e => C.weekStart(e.work_date, S.settings.weekStartDay)).sort((x, y) => x[0].localeCompare(y[0])), 60),
      by_client: obj(groupHours(E, FDIM.client.of)), by_stage: obj(groupHours(E, FDIM.stage.of)), by_task_type: obj(groupHours(E, FDIM.task_type.of)),
      by_department: obj(groupHours(E, FDIM.department.of)), by_band: obj(groupHours(E, FDIM.band.of)), by_person, top_tasks,
      anomalies: { open: la.filter(a => a.status === 'open').length, high: la.filter(a => a.severity === 'high').length, by_type: byRule },
    };
  }
  async function runAI() {
    const cfg = window.APP_CONFIG || {};
    const key = aiKey();
    if (!window.supabase || !cfg.SUPABASE_URL) { S.ai = { key, err: 'Supabase is not configured, so AI insights are unavailable.', setup: false }; refreshInsights(); return; }
    const sb = (S.store && S.store.sb) || (S.aiSb = S.aiSb || window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } }));
    S.ai = { key, loading: true }; refreshInsights();
    try {
      const { data, error } = await sb.functions.invoke('tt-insights', { body: { summary: aiSummary() } });
      if (error) {
        const status = error.context && error.context.status;
        let msg = error.message;
        try { const body = await error.context.json(); if (body && (body.error || body.message)) msg = body.error || body.message; } catch (e) { /* not JSON */ }
        const notThere = status === 404 || /failed to send|not found/i.test(msg);
        S.ai = { key, err: notThere ? 'The AI insights function is not deployed yet, or could not be reached.' : msg, setup: notThere };
      } else if (!data || !data.result) S.ai = { key, err: 'The AI insights function returned an unexpected response.', setup: false };
      else S.ai = { key, res: data };
    } catch (e) { S.ai = { key, err: e.message, setup: true }; }
    refreshInsights();
  }

  /* ---------------- Upload ---------------- */
  function pageUpload() {
    const u = S.up;
    return `
      <div class="card"><div class="card-h"><h2>Upload a timesheet</h2><span class="sub">Excel (.xlsx, .xls) or CSV · rows already in the database are skipped automatically</span></div>
        <div class="card-b">
          <label class="drop" id="drop"><input type="file" id="file" accept=".xlsx,.xls,.xlsm,.csv,.txt" hidden>
            <div class="faint">${I.file}</div><div class="big">${u && u.file ? esc(u.file.name) : 'Drop a file here or click to choose'}</div>
            <div class="muted small">${u && u.file ? `${fmtN(u.file.size / 1024 | 0)} KB · click to choose a different file` : 'First row with column names is detected automatically. You can fix the mapping before importing.'}</div></label>
        </div></div>
      <div id="up-work">${u && u.rows ? uploadWork() : ''}</div>
      <div class="card"><div class="card-h"><h2>Upload history</h2><span class="sub">deleting an upload removes the rows it added</span></div>
        <div class="card-b table-wrap">${S.uploads.length ? `<table><thead><tr><th>File</th><th>Uploaded</th><th>Dates covered</th><th class="r">Rows read</th><th class="r">Added</th><th class="r">Duplicates skipped</th><th class="r">Invalid</th><th></th></tr></thead><tbody>
          ${S.uploads.map(x => `<tr><td><b>${esc(x.file_name)}</b>${x.sheet_name ? `<div class="faint small">${esc(x.sheet_name)}</div>` : ''}</td><td>${esc(new Date(x.uploaded_at).toLocaleString())}<div class="faint small">${esc(x.uploaded_by || '')}</div></td>
            <td class="small">${x.date_from ? `${C.fmtD(x.date_from)} – ${C.fmtD(x.date_to)}` : '—'}</td><td class="r num">${fmtN(x.total_rows)}</td><td class="r num">${fmtN(x.inserted_rows)}</td><td class="r num">${fmtN(x.duplicate_rows)}</td><td class="r num">${fmtN(x.invalid_rows)}</td>
            <td class="r"><button class="btn sm danger" data-act="del-upload" data-id="${esc(x.id)}">Delete</button></td></tr>`).join('')}</tbody></table>` : '<div class="faint small">No uploads yet.</div>'}</div></div>`;
  }
  function uploadWork() {
    const u = S.up;
    const sample = idx => { for (let r = u.hr + 1; r < Math.min(u.rows.length, u.hr + 30); r++) { const v = u.rows[r] && u.rows[r][idx]; if (v !== '' && v != null) return v instanceof Date ? v.toISOString().slice(0, 10) : String(v); } return ''; };
    const p = u.preview;
    const missing = C.FIELDS.filter(f => f.required && u.map[f.key] == null);
    return `<div class="card"><div class="card-h"><h2>1. Check the columns</h2><span class="sub">auto-detected · change any that are wrong</span></div><div class="card-b" style="display:grid;gap:14px">
        <div class="toolbar">
          ${u.sheetNames.length > 1 ? `<label class="field"><span>Sheet</span><select data-up="sheet">${u.sheetNames.map(n => `<option ${n === u.sheet ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` : ''}
          <label class="field"><span>Header row</span><select data-up="hr">${u.rows.slice(0, 20).map((r, i) => `<option value="${i}" ${i === u.hr ? 'selected' : ''}>Row ${i + 1}: ${esc((r || []).filter(Boolean).slice(0, 4).join(' | ').slice(0, 60))}</option>`).join('')}</select></label>
          <label class="field"><span>Date format${u.detected ? ` (detected ${u.detected === 'DMY' ? 'day first' : 'month first'})` : ''}</span><select data-up="order"><option value="DMY" ${u.order === 'DMY' ? 'selected' : ''}>Day first (31/12/2026)</option><option value="MDY" ${u.order === 'MDY' ? 'selected' : ''}>Month first (12/31/2026)</option></select></label>
        </div>
        <div class="map-grid">${C.FIELDS.map(f => `<label><span>${esc(f.label)}${f.required ? ' <span class="req">*</span>' : ''}</span><select data-map="${f.key}"><option value="">— not in file —</option>${u.headers.map((h, i) => `<option value="${i}" ${u.map[f.key] === i ? 'selected' : ''}>${esc(h || `Column ${i + 1}`)}</option>`).join('')}</select><span class="ex">${u.map[f.key] != null ? 'e.g. ' + esc(sample(u.map[f.key])) : '&nbsp;'}</span></label>`).join('')}</div>
        ${missing.length ? `<div class="err">Choose a column for: ${missing.map(f => esc(f.label)).join(', ')}</div>` : ''}
      </div></div>
      ${p ? `<div class="card"><div class="card-h"><h2>2. Review and import</h2></div><div class="card-b" style="display:grid;gap:14px">
        ${p.loading ? '<div class="muted"><span class="spinner" style="display:inline-block;width:14px;height:14px;border-width:2px;vertical-align:-2px"></span> Checking against existing records…</div>' : `
        <div class="stat-row">
          <div class="stat"><div class="v">${fmtN(p.total)}</div><div class="l">Rows read</div></div>
          <div class="stat good"><div class="v">${fmtN(p.newRows.length)}</div><div class="l">New, will be added</div></div>
          <div class="stat ${p.existing ? 'warn' : ''}"><div class="v">${fmtN(p.existing)}</div><div class="l">Already uploaded, skipped</div></div>
          <div class="stat ${p.repeats ? 'warn' : ''}"><div class="v">${fmtN(p.repeats)}</div><div class="l">Repeated inside file, kept and flagged</div></div>
          <div class="stat ${p.invalid.length ? 'bad' : ''}"><div class="v">${fmtN(p.invalid.length)}</div><div class="l">Invalid, skipped</div></div>
        </div>
        ${p.repeats ? `<div class="banner"><span>${fmtN(p.repeats)} ${p.repeats === 1 ? 'row appears' : 'rows appear'} more than once in this file with identical details. ${p.repeats === 1 ? 'It is' : 'They are'} imported so the dashboard can flag ${p.repeats === 1 ? 'it' : 'them'} as <b>duplicate entries</b>. Uploading this same file again will not add ${p.repeats === 1 ? 'it' : 'them'} twice.</span></div>` : ''}
        ${p.invalid.length ? `<details><summary class="small" style="cursor:pointer">Show invalid rows (${p.invalid.length})</summary><div class="table-wrap" style="max-height:240px;margin-top:8px"><table><thead><tr><th>Row</th><th>Problem</th><th>Data</th></tr></thead><tbody>${p.invalid.slice(0, 100).map(x => `<tr><td class="num">${x.row}</td><td>${esc(x.errors.join(', '))}</td><td class="small faint">${esc(x.raw.map(v => v instanceof Date ? v.toISOString().slice(0, 10) : v).filter(v => v !== '').join(' | ').slice(0, 140))}</td></tr>`).join('')}</tbody></table></div></details>` : ''}
        ${p.valid.length ? `<div class="table-wrap" style="max-height:300px"><table><thead><tr><th>Status</th><th>Date</th><th>Person</th><th>Team</th><th>Client · Project</th><th>Description</th><th class="r">Hours</th></tr></thead><tbody>
          ${p.valid.slice(0, 25).map(e => `<tr><td>${p.existingSet.has(e.row_hash) ? '<span class="pill">Already uploaded</span>' : e._occurrence > 1 ? '<span class="pill warn">Repeated in file</span>' : '<span class="pill ok">New</span>'}</td><td class="num" style="white-space:nowrap">${C.fmtD(e.work_date)}</td><td>${esc(e.employee)}</td><td>${esc(e.team || '')}</td><td>${esc(e.client || '—')}<div class="faint small">${esc(e.project || '')}</div></td><td><div class="desc">${esc(e.description || '')}</div></td><td class="r num">${e.hours}</td></tr>`).join('')}
          </tbody></table></div>${p.valid.length > 25 ? `<div class="faint small">Showing first 25 of ${fmtN(p.valid.length)} valid rows.</div>` : ''}` : ''}
        ${u.importing ? `<div class="progress"><i style="width:${u.progress || 0}%"></i></div>` : ''}
        <div class="toolbar"><button class="btn primary" data-act="do-import" ${!p.newRows.length || u.importing ? 'disabled' : ''}>${u.importing ? 'Importing…' : p.newRows.length ? `Import ${fmtN(p.newRows.length)} new rows` : 'Nothing new to import'}</button><button class="btn ghost" data-act="up-cancel">Cancel</button></div>`}
      </div></div>` : ''}`;
  }
  function bindUpload() {
    const drop = $('#drop'), inp = $('#file'); if (!drop) return;
    inp.onchange = () => { if (inp.files[0]) readFile(inp.files[0]); };
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]); };
  }
  function renderUploadWork() { const w = $('#up-work'); if (w) w.innerHTML = S.up && S.up.rows ? uploadWork() : ''; }

  async function readFile(file) {
    if (!window.XLSX) return toast('Spreadsheet library did not load. Check your connection.');
    try {
      const isText = /\.(csv|txt)$/i.test(file.name);
      let wb;
      if (isText) {
        let text = await file.text(); if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
        wb = XLSX.read(text, { type: 'string', raw: true });
      } else wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
      S.up = { file, wb, sheetNames: wb.SheetNames };
      // choose the sheet that looks most like a timesheet
      let best = wb.SheetNames[0], bestScore = -1;
      wb.SheetNames.forEach(n => {
        const rows = sheetRows(wb, n); const hr = C.findHeaderRow(rows); const m = C.autoMap(rows[hr] || []);
        const score = Object.keys(m).length * 1000 + Math.min(rows.length, 999);
        if (score > bestScore) { bestScore = score; best = n; }
      });
      selectSheet(best);
      render();
    } catch (e) { console.error(e); toast('Could not read this file: ' + e.message); }
  }
  function sheetRows(wb, name) { return XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '', blankrows: true }); }
  function selectSheet(name) { const u = S.up; u.sheet = name; u.rows = sheetRows(u.wb, name); setHeader(C.findHeaderRow(u.rows)); }
  function setHeader(hr) {
    const u = S.up; u.hr = hr; u.headers = (u.rows[hr] || []).map(h => String(h == null ? '' : h).trim());
    u.map = C.autoMap(u.headers);
    detectOrder(); runCheck();
  }
  function detectOrder() {
    const u = S.up; const col = u.map.work_date;
    u.detected = col == null ? null : C.detectDateOrder(u.rows.slice(u.hr + 1).map(r => r[col]));
    u.order = u.detected || S.settings.dateOrder || 'DMY';
  }
  async function runCheck() {
    const u = S.up; const token = (u.token = (u.token || 0) + 1);
    if (C.FIELDS.some(f => f.required && u.map[f.key] == null)) { u.preview = null; renderUploadWork(); return; }
    const body = u.rows.slice(u.hr + 1);
    const { valid, invalid } = C.buildEntries(body, u.map, { dateOrder: u.order, rowOffset: u.hr + 1 });
    u.preview = { loading: true }; renderUploadWork();
    const repeats = await C.assignHashes(valid);
    let existingSet;
    try { existingSet = await S.store.existingHashes(valid.map(e => e.row_hash)); }
    catch (e) { if (token === u.token) { u.preview = null; renderUploadWork(); toast('Could not check for duplicates: ' + e.message); } return; }
    if (token !== u.token) return;
    const newRows = valid.filter(e => !existingSet.has(e.row_hash));
    u.preview = { total: valid.length + invalid.length, valid, invalid, repeats: newRows.filter(e => e._occurrence > 1).length, existing: valid.length - newRows.length, existingSet, newRows };
    renderUploadWork();
  }
  async function commitImport(p, meta, onProgress) {
    const dates = p.newRows.map(e => e.work_date).sort();
    const uploadId = await S.store.createUpload(Object.assign({ total_rows: p.total, invalid_rows: p.invalid.length, inserted_rows: 0, duplicate_rows: p.existing, date_from: dates[0] || null, date_to: dates[dates.length - 1] || null }, meta));
    const rows = p.newRows.map(e => ({ row_hash: e.row_hash, upload_id: uploadId, employee: e.employee, emp_id: e.emp_id, team: e.team, client: e.client, project: e.project, task_type: e.task_type, stage: e.stage, department: e.department, band: e.band, task_id: e.task_id, description: e.description, work_date: e.work_date, hours: e.hours, billable: e.billable }));
    const inserted = await S.store.insertEntries(rows, onProgress);
    await S.store.updateUpload(uploadId, { inserted_rows: inserted, duplicate_rows: p.existing + (rows.length - inserted) });
    return { inserted, skipped: p.existing + (rows.length - inserted) };
  }
  async function doImport() {
    const u = S.up; const p = u.preview; if (!p || !p.newRows.length) return;
    u.importing = true; u.progress = 2; renderUploadWork();
    try {
      const res = await commitImport(p, { file_name: u.file.name, sheet_name: u.sheetNames.length > 1 ? u.sheet : null }, n => { u.progress = Math.round(n / p.newRows.length * 100); renderUploadWork(); });
      await reloadEntries();
      S.up = null; render();
      toast(`Imported ${fmtN(res.inserted)} rows${res.skipped ? `, skipped ${fmtN(res.skipped)} duplicates` : ''}.`);
    } catch (e) { console.error(e); u.importing = false; renderUploadWork(); toast('Import failed: ' + e.message); }
  }
  async function loadSample(silent) {
    const rows = window.TSDemo.sampleRows(C.addDays(localToday(), -1), 6);
    const hr = C.findHeaderRow(rows); const map = C.autoMap(rows[hr]);
    const { valid, invalid } = C.buildEntries(rows.slice(hr + 1), map, { dateOrder: 'DMY' });
    await C.assignHashes(valid);
    const ex = await S.store.existingHashes(valid.map(e => e.row_hash));
    const newRows = valid.filter(e => !ex.has(e.row_hash));
    await commitImport({ total: valid.length + invalid.length, valid, invalid, existing: valid.length - newRows.length, newRows }, { file_name: 'sample-timesheet.csv' });
    await reloadEntries();
    if (!silent) render();
  }

  /* ---------------- Settings ---------------- */
  function pageSettings() {
    if (!S.draft) S.draft = JSON.parse(JSON.stringify(S.settings));
    const d = S.draft;
    const dirty = JSON.stringify(d) !== JSON.stringify(S.settings);
    const groups = C.uniq(C.RULES.map(r => r.group));
    return `
      <div class="toolbar" style="position:sticky;top:64px;z-index:5;background:var(--bg);padding:4px 0">
        <div class="grow muted small">${dirty ? '<b style="color:var(--med)">Unsaved changes</b> · ' : ''}Settings are shared by everyone using this app.</div>
        <button class="btn" data-act="set-reset">Restore defaults</button><button class="btn primary" data-act="set-save" ${dirty ? '' : 'disabled'}>Save settings</button>
      </div>
      ${groups.map(g => `<div class="card"><div class="card-h"><h2>${esc(g)} rules</h2></div><div class="card-b rule-set">
        ${C.RULES.filter(r => r.group === g).map(r => { const c = d.rules[r.id]; return `<div class="rule-item ${c.enabled ? '' : 'off'}">
          <label class="switch" title="Turn rule on or off"><input type="checkbox" data-rule="${r.id}" data-key="enabled" ${c.enabled ? 'checked' : ''}><span></span></label>
          <div><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b>${esc(r.name)}</b>
            <select data-rule="${r.id}" data-key="severity" aria-label="Severity">${['high', 'medium', 'low'].map(s => `<option value="${s}" ${c.severity === s ? 'selected' : ''}>${s[0].toUpperCase() + s.slice(1)} severity</option>`).join('')}</select></div>
            <div class="muted small" style="margin-top:2px">${esc(r.desc)}</div>
            ${r.params.length ? `<div class="params">${r.params.map(p => p.type === 'bool'
              ? `<label><input type="checkbox" data-rule="${r.id}" data-key="${p.key}" ${c[p.key] ? 'checked' : ''}> ${esc(p.label)}</label>`
              : `<label>${esc(p.label)} <input type="number" data-rule="${r.id}" data-key="${p.key}" value="${esc(c[p.key])}" step="${p.step || 1}" min="${p.min != null ? p.min : 0}"></label>`).join('')}</div>` : ''}
          </div></div>`; }).join('')}
      </div></div>`).join('')}
      <div class="card"><div class="card-h"><h2>Working week and words</h2></div><div class="card-b" style="display:grid;gap:16px">
        <div class="field"><span>Working days (other days count as non-working)</span><div class="days">${[1, 2, 3, 4, 5, 6, 0].map(i => `<label><input type="checkbox" data-wd="${i}" ${d.workDays.includes(i) ? 'checked' : ''}> ${C.DOW[i].slice(0, 3)}</label>`).join('')}</div></div>
        <div class="toolbar">
          <label class="field"><span>Week starts on</span><select data-set="weekStartDay">${[1, 0, 6].map(i => `<option value="${i}" ${+d.weekStartDay === i ? 'selected' : ''}>${C.DOW[i]}</option>`).join('')}</select></label>
          <label class="field"><span>Default date format for ambiguous files</span><select data-set="dateOrder"><option value="DMY" ${d.dateOrder === 'DMY' ? 'selected' : ''}>Day first (31/12/2026)</option><option value="MDY" ${d.dateOrder === 'MDY' ? 'selected' : ''}>Month first (12/31/2026)</option></select></label>
        </div>
        <label class="field"><span>Generic words (a description made only of these is "vague"), comma separated</span><textarea data-set="genericWords">${esc(d.genericWords)}</textarea></label>
        <label class="field"><span>Phrases that may legitimately repeat (ignored by copy-paste and cloned rules), comma separated</span><textarea data-set="ignorePhrases">${esc(d.ignorePhrases)}</textarea></label>
      </div></div>
      <div class="card"><div class="card-h"><h2>Data</h2></div><div class="card-b" style="display:grid;gap:10px">
        <div class="muted small">${fmtN(S.entries.length)} entries from ${fmtN(S.uploads.length)} uploads${S.demo ? ' (stored in this browser)' : ' in Supabase'}. To remove one file's rows, delete it from Upload history.</div>
        <div><button class="btn danger" data-act="wipe">Delete all timesheet data…</button></div></div></div>`;
  }
  /* ---------------- Events ---------------- */
  document.addEventListener('click', async ev => {
    const t = ev.target.closest('[data-act]'); if (!t) return;
    const act = t.dataset.act;
    const key = t.dataset.key;
    switch (act) {
      case 'drill': ev.preventDefault(); openDrill(t.dataset.lens, t.dataset.val); break;
      case 'dr-close': closeDrill(); break;
      case 'dr-back': S.drill.pop(); renderDrawer(); break;
      case 'dr-tab': S.drill[S.drill.length - 1].tab = t.dataset.tab; renderDrawer(); break;
      case 'dr-more': { const d = S.drill[S.drill.length - 1]; d.limit = (d.limit || 200) + 300; renderDrawer(); break; }
      case 'dr-explore': {
        const d = S.drill[S.drill.length - 1]; S.f[d.lens] = d.val; lsSet('tt_filters', S.f); S.ex.page = 1; closeDrill();
        if (location.hash === '#/timesheets') render(); else location.hash = '#/timesheets'; break;
      }
      case 'clear-filters': S.f = emptyFilters(); lsSet('tt_filters', S.f); render(); break;
      case 'lens': S.an.lens = t.dataset.lens; S.an.sort = 'score'; S.an.dir = -1; render(); break;
      case 'lens-go': S.an.lens = t.dataset.lens; location.hash = '#/anomalies'; break;
      case 'go-anoms': S.an.sev = t.dataset.sev || ''; S.an.rule = t.dataset.group === 'dup' ? 'dup' : ''; S.an.status = 'open'; if (location.hash === '#/anomalies') render(); else location.hash = '#/anomalies'; break;
      case 'rule': S.an.rule = t.dataset.rule; S.an.shown = 40; render(); break;
      case 'an-sort': if (S.an.sort === key) S.an.dir *= -1; else { S.an.sort = key; S.an.dir = key === 'name' ? 1 : -1; } render(); break;
      case 'more-anoms': S.an.shown += 60; refreshAnoms(); break;
      case 'an-expand': if (S.an.expanded.has(key)) S.an.expanded.delete(key); else S.an.expanded.add(key); refreshCard(key); break;
      case 'an-status': await setReview(key, t.dataset.status); break;
      case 'note': S.an.note = key; refreshCard(key); setTimeout(() => { const n = document.getElementById('note-' + key); if (n) n.focus(); }); break;
      case 'note-cancel': { const k = S.an.note; S.an.note = null; refreshCard(k); break; }
      case 'note-save': { const n = document.getElementById('note-' + key); await setReview(key, null, n ? n.value.trim() : ''); break; }
      case 'ex-sort': if (S.ex.sort === key) S.ex.dir *= -1; else { S.ex.sort = key; S.ex.dir = ['work_date', 'hours', 'flags'].includes(key) ? -1 : 1; } refreshEx(); break;
      case 'ex-page': S.ex.page += +t.dataset.d; refreshEx(); break;
      case 'export': exportCsv(); break;
      case 'hv-cols': S.hv.cols = key; lsSet('tt_hv_cols', key); if (!['name', 'hours'].includes(S.hv.sort)) S.hv.sort = 'hours'; render(); break;
      case 'hv-sort': if (S.hv.sort === key) S.hv.dir *= -1; else { S.hv.sort = key; S.hv.dir = key === 'name' ? 1 : -1; } render(); break;
      case 'hv-toggle': if (S.hv.open.has(key)) S.hv.open.delete(key); else S.hv.open.add(key); render(); break;
      case 'hv-all': { const names = hvData().rows.map(p => p.name); S.hv.open = names.every(n => S.hv.open.has(n)) ? new Set() : new Set(names); render(); break; }
      case 'hv-cell': openCell({ emp: t.dataset.emp, col: t.dataset.col, row: t.dataset.row }); break;
      case 'dr-export': cellExport(); break;
      case 'ai-run': runAI(); break;
      case 'hm-mode': S.hm = key; lsSet('tt_hm_mode', key); render(); break;
      case 'hv-export': hvExport(); break;
      case 'do-import': doImport(); break;
      case 'up-cancel': S.up = null; render(); break;
      case 'del-upload': {
        const up = S.uploads.find(x => String(x.id) === t.dataset.id);
        if (!up || !confirm(`Delete "${up.file_name}" and the ${up.inserted_rows} rows it added?`)) return;
        t.disabled = true;
        try { await S.store.deleteUpload(up.id); await reloadEntries(); render(); toast('Upload deleted'); } catch (e) { toast(e.message); t.disabled = false; }
        break;
      }
      case 'set-save': {
        try { await S.store.saveSettings(S.draft); S.settings = C.mergeSettings(S.draft); S.draft = null; S.settingsVer++; S.cache = {}; render(); toast('Settings saved. Anomalies recalculated.'); } catch (e) { toast('Could not save: ' + e.message); }
        break;
      }
      case 'set-reset': S.draft = C.defaultSettings(); render(); toast('Defaults restored. Click Save to keep them.'); break;
      case 'wipe': {
        const v = prompt('This permanently deletes every timesheet entry and upload. Type DELETE to confirm.');
        if (v !== 'DELETE') return;
        try { await S.store.deleteAllEntries(); await reloadEntries(); render(); toast('All timesheet data deleted'); } catch (e) { toast(e.message); }
        break;
      }
      case 'theme': {
        const order = ['Auto', 'Light', 'Dark']; const cur = lsGet('tt_theme_label', 'Auto'); const next = order[(order.indexOf(cur) + 1) % 3];
        lsSet('tt_theme_label', next);
        try { if (next === 'Auto') { localStorage.removeItem('tt_theme'); document.documentElement.removeAttribute('data-theme'); } else { localStorage.setItem('tt_theme', next.toLowerCase()); document.documentElement.setAttribute('data-theme', next.toLowerCase()); } } catch (e) { document.documentElement.setAttribute('data-theme', next === 'Auto' ? '' : next.toLowerCase()); }
        render(); if (S.drill.length) renderDrawer(); break;
      }
      case 'demo-reset': if (confirm('Reset the sample data in this browser?')) { S.store.reset(); location.reload(); } break;
      default: break;
    }
  });
  $('#scrim').addEventListener('click', closeDrill);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.drill.length) closeDrill(); });

  document.addEventListener('change', ev => {
    const t = ev.target;
    if (t.dataset.f) {
      S.f[t.dataset.f] = t.value;
      if (t.dataset.f === 'preset' && t.value === 'custom') { const r = rangeFor({ preset: 'all' }); const ds = S.entries.map(e => e.work_date).sort(); S.f.from = S.f.from || ds[0] || ''; S.f.to = S.f.to || ds[ds.length - 1] || r.to; }
      lsSet('tt_filters', S.f); S.ex.page = 1; S.an.shown = 40; render(); return;
    }
    if (t.dataset.hv === 'rows') { S.hv.rows = t.value; lsSet('tt_hv_rows', t.value); render(); return; }
    if (t.dataset.an) { S.an[t.dataset.an] = t.value; S.an.shown = 40; render(); return; }
    if (t.dataset.ex) { S.ex[t.dataset.ex] = t.type === 'checkbox' ? t.checked : t.value; S.ex.page = 1; refreshEx(); return; }
    if (t.dataset.up) {
      const u = S.up;
      if (t.dataset.up === 'sheet') selectSheet(t.value);
      else if (t.dataset.up === 'hr') setHeader(+t.value);
      else if (t.dataset.up === 'order') { u.order = t.value; runCheck(); }
      renderUploadWork(); return;
    }
    if (t.dataset.map) {
      const u = S.up; const v = t.value === '' ? null : +t.value;
      Object.keys(u.map).forEach(k => { if (u.map[k] === v && v != null) delete u.map[k]; });
      if (v == null) delete u.map[t.dataset.map]; else u.map[t.dataset.map] = v;
      if (t.dataset.map === 'work_date') detectOrder();
      runCheck(); renderUploadWork(); return;
    }
    if (t.dataset.rule) {
      const r = S.draft.rules[t.dataset.rule]; const k = t.dataset.key;
      r[k] = t.type === 'checkbox' ? t.checked : t.type === 'number' ? (t.value === '' ? r[k] : +t.value) : t.value;
      render(); return;
    }
    if (t.dataset.wd != null) {
      const i = +t.dataset.wd; const set = new Set(S.draft.workDays); if (t.checked) set.add(i); else set.delete(i);
      S.draft.workDays = Array.from(set).sort(); render(); return;
    }
    if (t.dataset.set) { S.draft[t.dataset.set] = t.dataset.set === 'weekStartDay' ? +t.value : t.value; render(); }
  });
  let qT;
  document.addEventListener('input', ev => {
    if (ev.target.id === 'ex-q') { clearTimeout(qT); qT = setTimeout(() => { S.ex.q = ev.target.value; S.ex.page = 1; refreshEx(); }, 180); }
  });

  function refreshEx() { const el = $('#ex-table'); if (el) el.innerHTML = exTable(); }
  function refreshAnoms() { const el = $('#an-feed'); if (el) el.innerHTML = feed(); }
  function refreshCard(key) {
    if (!key) return;
    document.querySelectorAll(`.an[data-key="${CSS.escape(key)}"]`).forEach(el => {
      const a = S.anByKey.get(key); if (!a) return;
      el.outerHTML = anomCard(a, { compact: el.dataset.compact === '1' });
    });
  }
  async function setReview(key, status, note) {
    const a = S.anByKey.get(key); if (!a) return;
    const prev = S.reviews[key];
    const row = { key, status: status || (prev ? prev.status : 'open'), note: note != null ? note : (prev ? prev.note || null : null) };
    try {
      const saved = await S.store.saveReview(row);
      if (saved) S.reviews[key] = saved; else delete S.reviews[key];
      S.an.note = null;
      compute();
      if (S.route === 'anomalies') { const sc = window.scrollY; render(); window.scrollTo(0, sc); } else render();
      if (S.drill.length) { const b = $('#drawer .drawer-b'); const sc = b ? b.scrollTop : 0; renderDrawer(); const b2 = $('#drawer .drawer-b'); if (b2) b2.scrollTop = sc; }
      toast(status === 'confirmed' ? 'Marked as a confirmed issue' : status === 'dismissed' ? 'Dismissed' : status === 'open' ? 'Reopened' : 'Note saved');
    } catch (e) { toast('Could not save: ' + e.message); }
  }


  boot().catch(e => { console.error(e); renderSetup('error', e.message); });
})();
