/* Timesheet Tracking: core logic (no DOM). Works in the browser and in Node for tests. */
(function (root) {
  'use strict';

  /* ---------------- Column mapping ---------------- */
  const FIELDS = [
    { key: 'employee', label: 'Employee', required: true, syn: ['employee name', 'employee', 'emp name', 'resource name', 'resource', 'name', 'full name', 'associate name', 'user', 'user name', 'staff'] },
    { key: 'work_date', label: 'Date', required: true, syn: ['date', 'work date', 'entry date', 'worked date', 'log date', 'activity date', 'day date', 'timesheet date'] },
    { key: 'hours', label: 'Hours', required: true, syn: ['hours', 'hrs', 'hour', 'time spent', 'hours spent', 'duration', 'effort', 'effort hours', 'logged hours', 'total hours', 'time'] },
    { key: 'client', label: 'Client', syn: ['client', 'client name', 'customer', 'customer name', 'account', 'brand'] },
    { key: 'project', label: 'Project', syn: ['project', 'project name', 'project code', 'engagement'] },
    { key: 'team', label: 'Team', syn: ['team', 'team name', 'employee team', 'emp team', 'squad', 'pod'] },
    { key: 'department', label: 'Department', syn: ['department', 'dept', 'department name', 'dept name', 'business unit', 'division', 'practice'] },
    { key: 'band', label: 'Band', syn: ['band', 'employee band', 'emp band', 'job band', 'pay band', 'grade', 'employee grade', 'job grade'] },
    { key: 'description', label: 'Description', syn: ['description', 'task description', 'work description', 'task details', 'details', 'task', 'task name', 'activity', 'comments', 'remarks', 'notes', 'summary', 'work done'] },
    { key: 'task_type', label: 'Task type', syn: ['task type', 'activity type', 'type of task', 'work type', 'category', 'type'] },
    { key: 'stage', label: 'Stage', syn: ['stage', 'project stage', 'work stage', 'task stage', 'phase', 'project phase', 'sdlc stage', 'sdlc phase'] },
    { key: 'task_id', label: 'Ticket / Task ID', syn: ['ticket', 'ticket id', 'ticket no', 'ticket number', 'task id', 'jira id', 'issue id', 'jira', 'issue key', 'id'] },
    { key: 'emp_id', label: 'Employee ID', syn: ['emp id', 'employee id', 'empid', 'emp no', 'employee code', 'emp code', 'employee number', 'employee no'] },
    { key: 'billable', label: 'Billable', syn: ['is billable', 'billable', 'billable flag', 'billing', 'billable non billable'] },
  ];
  const normH = h => String(h == null ? '' : h).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  function autoMap(headers) {
    const map = {}; const used = new Set(); const nh = headers.map(normH);
    // pass 1: exact synonym match, pass 2: synonym contained in header
    FIELDS.forEach(f => {
      for (const s of f.syn) {
        const i = nh.findIndex((h, ix) => !used.has(ix) && h === s);
        if (i >= 0) { map[f.key] = i; used.add(i); return; }
      }
    });
    FIELDS.forEach(f => {
      if (map[f.key] != null) return;
      for (const s of f.syn) {
        if (s.length < 4) continue;
        const i = nh.findIndex((h, ix) => !used.has(ix) && h && (' ' + h + ' ').includes(' ' + s + ' '));
        if (i >= 0) { map[f.key] = i; used.add(i); return; }
      }
    });
    return map;
  }

  /* Find the header row: the first row (in the first 20) that maps at least 2 required fields. */
  function findHeaderRow(rows) {
    let best = 0, bestScore = -1;
    for (let r = 0; r < Math.min(rows.length, 20); r++) {
      const m = autoMap(rows[r] || []);
      const score = FIELDS.filter(f => m[f.key] != null).length + FIELDS.filter(f => f.required && m[f.key] != null).length * 2;
      if (score > bestScore) { best = r; bestScore = score; }
      if (FIELDS.every(f => !f.required || m[f.key] != null)) return r;
    }
    return best;
  }

  /* ---------------- Value parsing ---------------- */
  const pad = n => String(n).padStart(2, '0');
  const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const validYMD = (y, m, d) => {
    if (!(y > 1900 && y < 2200 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCMonth() === m - 1;
  };
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

  /* Look at every date string in a column and decide day-first or month-first. */
  function detectDateOrder(values) {
    let dmy = 0, mdy = 0;
    for (const v of values) {
      if (typeof v !== 'string') continue;
      const m = v.trim().match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/);
      if (!m) continue;
      const a = +m[1], b = +m[2];
      if (a > 12 && b <= 12) dmy++;
      else if (b > 12 && a <= 12) mdy++;
    }
    if (dmy > mdy) return 'DMY';
    if (mdy > dmy) return 'MDY';
    return null; // ambiguous
  }

  function parseDate(v, order) {
    if (v == null || v === '') return null;
    if (v instanceof Date) {
      if (isNaN(v)) return null;
      // SheetJS gives local-midnight dates; add 12h guard against DST/offset rounding
      const d = new Date(v.getTime() + 12 * 3600e3);
      return iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
    }
    if (typeof v === 'number') {
      if (v > 20000 && v < 80000) { // Excel serial date
        const d = new Date(Math.round((v - 25569) * 86400e3));
        return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
      }
      return null;
    }
    const s = String(v).trim();
    let m = s.match(/^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})/);
    if (m) return validYMD(+m[1], +m[2], +m[3]) ? iso(+m[1], +m[2], +m[3]) : null;
    m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/);
    if (m) {
      let a = +m[1], b = +m[2], y = +m[3]; if (y < 100) y += 2000;
      let d, mo;
      if (a > 12) { d = a; mo = b; } else if (b > 12) { mo = a; d = b; }
      else if (order === 'MDY') { mo = a; d = b; } else { d = a; mo = b; }
      return validYMD(y, mo, d) ? iso(y, mo, d) : null;
    }
    m = s.match(/^(\d{1,2})[\s\-\/]([A-Za-z]{3,9})[\s\-\/,]+(\d{2,4})/); // 12-Jan-2026
    const monthOf = w => MONTHS[w.slice(0, 3).toLowerCase()];
    if (m && monthOf(m[2])) {
      let y = +m[3]; if (y < 100) y += 2000;
      const mo = monthOf(m[2]);
      return validYMD(y, mo, +m[1]) ? iso(y, mo, +m[1]) : null;
    }
    m = s.match(/^(?:[A-Za-z]{3,9},?\s+)?([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})/); // Jan 12, 2026
    if (m) {
      const mo = monthOf(m[1]);
      if (mo && validYMD(+m[3], mo, +m[2])) return iso(+m[3], mo, +m[2]);
    }
    return null;
  }

  function parseHours(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date) return v.getHours() + v.getMinutes() / 60; // time-formatted cell
    if (typeof v === 'number') return isFinite(v) ? v : null;
    const s = String(v).trim().toLowerCase();
    let m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/); // 7:30
    if (m) return +m[1] + +m[2] / 60;
    m = s.match(/^(?:(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*m(?:in(?:ute)?s?)?)?$/); // 7h 30m
    if (m && (m[1] || m[2])) return (+m[1] || 0) + (+m[2] || 0) / 60;
    const n = parseFloat(s.replace(',', '.'));
    return isFinite(n) ? n : null;
  }

  function parseBool(v) {
    if (v == null || v === '') return null;
    if (typeof v === 'boolean') return v;
    const s = normH(v);
    if (['yes', 'y', 'true', '1', 'billable', 'b'].includes(s)) return true;
    if (['no', 'n', 'false', '0', 'non billable', 'nonbillable', 'not billable', 'nb'].includes(s)) return false;
    return null;
  }

  const clean = v => (v == null ? '' : String(v instanceof Date ? v.toISOString().slice(0, 10) : v)).replace(/\s+/g, ' ').trim();
  const normText = s => clean(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  /* Turn raw sheet rows into entries; returns { valid, invalid } */
  function buildEntries(rows, map, opts) {
    opts = opts || {};
    const dateOrder = opts.dateOrder || 'DMY';
    const today = opts.today || null;
    const valid = [], invalid = [];
    const get = (row, k) => (map[k] == null ? '' : row[map[k]]);
    rows.forEach((row, i) => {
      if (!row || row.every(c => c == null || String(c).trim() === '')) return;
      const e = {
        employee: clean(get(row, 'employee')),
        emp_id: clean(get(row, 'emp_id')) || null,
        team: clean(get(row, 'team')) || null,
        client: clean(get(row, 'client')) || null,
        project: clean(get(row, 'project')) || null,
        task_type: clean(get(row, 'task_type')) || null,
        stage: clean(get(row, 'stage')) || null,
        department: clean(get(row, 'department')) || null,
        band: clean(get(row, 'band')) || null,
        task_id: clean(get(row, 'task_id')) || null,
        description: clean(get(row, 'description')) || null,
        work_date: parseDate(get(row, 'work_date'), dateOrder),
        hours: parseHours(get(row, 'hours')),
        billable: parseBool(get(row, 'billable')),
      };
      const errs = [];
      if (!e.employee) errs.push('missing employee');
      if (!e.work_date) errs.push('bad or missing date');
      if (e.hours == null) errs.push('bad or missing hours');
      else if (e.hours <= 0) errs.push('hours must be above 0');
      else if (e.hours > 24) errs.push('hours above 24');
      if (e.hours != null) e.hours = Math.round(e.hours * 100) / 100;
      e._row = (opts.rowOffset || 0) + i + 1;
      if (errs.length) invalid.push({ row: e._row, errors: errs, raw: row });
      else valid.push(e);
    });
    return { valid, invalid };
  }

  /* ---------------- Duplicate fingerprints ---------------- */
  // Content key: what makes two entries "the same work". Team is excluded on purpose.
  function contentKey(e) {
    return [normText(e.employee), normText(e.emp_id), e.work_date, normText(e.client), normText(e.project),
      normText(e.task_type), normText(e.task_id), normText(e.description), Number(e.hours).toFixed(2)].join('|');
  }

  async function sha256(text) {
    const c = (root.crypto && root.crypto.subtle) ? root.crypto : (typeof require === 'function' ? require('crypto').webcrypto : null);
    const buf = await c.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /* Adds row_hash to every entry. The nth identical row inside one file gets occurrence n,
     so re-uploading a file maps to the same hashes (ignored) while genuine double entries
     inside a timesheet are kept and later flagged as duplicates. Returns count of in-file repeats. */
  async function assignHashes(entries) {
    const seen = new Map(); let repeats = 0;
    for (const e of entries) {
      const k = contentKey(e);
      const n = (seen.get(k) || 0) + 1; seen.set(k, n);
      if (n > 1) repeats++;
      e._occurrence = n;
      e.row_hash = await sha256(k + '#' + n);
    }
    return repeats;
  }

  /* ---------------- Dates ---------------- */
  const toD = s => new Date(s + 'T00:00:00Z');
  const dstr = d => d.toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = toD(s); d.setUTCDate(d.getUTCDate() + n); return dstr(d); };
  const dow = s => toD(s).getUTCDay(); // 0 Sun..6 Sat
  function weekStart(s, startDay) { // startDay 1 = Monday
    const diff = (dow(s) - startDay + 7) % 7; return addDays(s, -diff);
  }
  function daysBetween(a, b) { return Math.round((toD(b) - toD(a)) / 86400e3); }

  /* ---------------- Settings ---------------- */
  const SEVERITY_WEIGHT = { high: 5, medium: 3, low: 1 };

  const RULES = [
    { id: 'exact_dup', name: 'Duplicate entry', group: 'Duplicates', desc: 'Same person logs the same date, project, task, description and hours more than once.', severity: 'high', params: [] },
    { id: 'near_dup', name: 'Near-duplicate entry', group: 'Duplicates', desc: 'Same person, date, project and description logged more than once with different hours or task.', severity: 'medium', params: [] },
    { id: 'repeat_desc', name: 'Copy-paste description', group: 'Duplicates', desc: 'Same person repeats the exact same description on one project across many days (by default only when the hours are identical too).', severity: 'medium', params: [{ key: 'minDays', label: 'Flag when repeated on at least (days)', type: 'number', def: 5, min: 2 }, { key: 'sameHours', label: 'Only when the hours are also identical', type: 'bool', def: true }] },
    { id: 'cloned_team', name: 'Cloned across people', group: 'Duplicates', desc: 'Several people log the identical description on the same project and day.', severity: 'medium', params: [{ key: 'minPeople', label: 'Flag when shared by at least (people)', type: 'number', def: 3, min: 2 }] },
    { id: 'daily_over', name: 'Daily hours too high', group: 'Hours', desc: 'Total hours for one person on one day above the limit.', severity: 'high', params: [{ key: 'max', label: 'Max hours per day', type: 'number', def: 10, step: 0.5 }] },
    { id: 'daily_under', name: 'Daily hours too low', group: 'Hours', desc: 'A working day with some hours logged, but fewer than the minimum.', severity: 'low', params: [{ key: 'min', label: 'Min hours per working day', type: 'number', def: 4, step: 0.5 }] },
    { id: 'weekly_over', name: 'Weekly hours too high', group: 'Hours', desc: 'Total hours in a week above the limit.', severity: 'medium', params: [{ key: 'max', label: 'Max hours per week', type: 'number', def: 50, step: 1 }] },
    { id: 'weekly_under', name: 'Weekly hours too low', group: 'Hours', desc: 'Total hours in a complete week below the minimum.', severity: 'low', params: [{ key: 'min', label: 'Min hours per week', type: 'number', def: 35, step: 1 }] },
    { id: 'long_entry', name: 'Very long single entry', group: 'Hours', desc: 'One entry with more hours than the limit.', severity: 'medium', params: [{ key: 'max', label: 'Max hours in one entry', type: 'number', def: 9, step: 0.5 }] },
    { id: 'outlier', name: 'Unusual day for this person', group: 'Hours', desc: 'Daily total far from the person’s own normal (z-score).', severity: 'medium', params: [{ key: 'z', label: 'Standard deviations from their average', type: 'number', def: 2.5, step: 0.1 }, { key: 'minDays', label: 'Only when person has at least (days)', type: 'number', def: 10 }] },
    { id: 'missing_day', name: 'Missing working day', group: 'Coverage', desc: 'A working day with no entries, inside a week where the person logged time.', severity: 'low', params: [] },
    { id: 'weekend', name: 'Non-working-day entry', group: 'Coverage', desc: 'Time logged on a day that is not a working day.', severity: 'low', params: [] },
    { id: 'future_date', name: 'Future-dated entry', group: 'Coverage', desc: 'Entry dated after today.', severity: 'high', params: [] },
    { id: 'vague_desc', name: 'Vague description', group: 'Quality', desc: 'Description missing, too short, or only generic words.', severity: 'low', params: [{ key: 'minChars', label: 'Minimum description length', type: 'number', def: 10 }] },
    { id: 'missing_field', name: 'Missing client or project', group: 'Quality', desc: 'Entry without a client or a project.', severity: 'low', params: [] },
  ];

  function defaultSettings() {
    const rules = {};
    RULES.forEach(r => {
      rules[r.id] = { enabled: !['missing_day'].includes(r.id), severity: r.severity };
      r.params.forEach(p => { rules[r.id][p.key] = p.def; });
    });
    return {
      rules,
      workDays: [1, 2, 3, 4, 5],
      weekStartDay: 1,
      dateOrder: 'DMY',
      genericWords: 'work, misc, miscellaneous, tbd, na, n/a, none, task, tasks, meeting, meetings, general, support, others, other, same as above, ok, done, dev, testing',
      ignorePhrases: 'standup, stand-up, stand up, scrum, daily sync, daily meeting, leave, holiday, public holiday, sick leave, team meeting, all hands, training',
    };
  }

  function mergeSettings(saved) {
    const d = defaultSettings();
    if (!saved) return d;
    const out = Object.assign({}, d, saved, { rules: {} });
    RULES.forEach(r => { out.rules[r.id] = Object.assign({}, d.rules[r.id], (saved.rules || {})[r.id] || {}); });
    return out;
  }

  const splitList = s => String(s || '').split(',').map(x => normText(x)).filter(Boolean);

  /* ---------------- Anomaly engine ---------------- */
  function detectAnomalies(entries, settings, opts) {
    settings = mergeSettings(settings);
    opts = opts || {};
    const R = settings.rules;
    const today = opts.today || dstr(new Date());
    const work = new Set(settings.workDays);
    const generic = new Set(splitList(settings.genericWords));
    const ignore = splitList(settings.ignorePhrases);
    const isIgnored = d => { const n = normText(d); return !n || ignore.some(p => n === p || n.includes(p)); };
    const out = [];
    const push = (rule, entryList, title, detail, extra) => {
      const cfg = R[rule];
      const ids = entryList.map(e => e.id).sort((a, b) => (a > b ? 1 : -1));
      out.push(Object.assign({
        key: rule + ':' + ((extra && extra.keyPart) || ids.join(',')),
        rule, severity: cfg.severity, title, detail,
        entryIds: ids,
        employees: uniq(entryList.map(e => e.employee)),
        teams: uniq(entryList.map(e => e.team || 'Unassigned')),
        clients: uniq(entryList.map(e => e.client || 'No client')),
        projects: uniq(entryList.map(e => e.project || 'No project')),
        date: entryList.length ? entryList.map(e => e.work_date).sort()[0] : (extra && extra.date),
        hours: round2(entryList.reduce((s, e) => s + Number(e.hours), 0)),
      }, extra || {}));
    };
    const on = id => R[id] && R[id].enabled;
    const groupBy = (list, fn) => { const m = new Map(); list.forEach(e => { const k = fn(e); if (!m.has(k)) m.set(k, []); m.get(k).push(e); }); return m; };
    const pe = e => normText(e.employee);

    if (on('exact_dup')) {
      groupBy(entries, contentKey).forEach(g => {
        if (g.length > 1) push('exact_dup', g, `${g[0].employee} logged the same entry ${g.length} times`, `${fmtD(g[0].work_date)} · ${g[0].project || g[0].client || 'no project'} · ${g[0].hours}h · “${trunc(g[0].description)}”`);
      });
    }
    if (on('near_dup')) {
      groupBy(entries.filter(e => normText(e.description)), e => [pe(e), e.work_date, normText(e.client), normText(e.project), normText(e.description)].join('|')).forEach(g => {
        const keys = new Set(g.map(contentKey));
        if (g.length > 1 && keys.size > 1) push('near_dup', g, `${g[0].employee} logged “${trunc(g[0].description, 40)}” ${g.length} times on one day`, `${fmtD(g[0].work_date)} · ${g[0].project || g[0].client || 'no project'} · hours ${g.map(e => e.hours).join(' + ')}`);
      });
    }
    if (on('repeat_desc')) {
      const min = +R.repeat_desc.minDays || 5;
      const sameH = R.repeat_desc.sameHours !== false;
      groupBy(entries.filter(e => !isIgnored(e.description)), e => [pe(e), normText(e.project || e.client), normText(e.description), sameH ? Number(e.hours).toFixed(2) : ''].join('|')).forEach(g => {
        const days = uniq(g.map(e => e.work_date)).sort();
        if (days.length >= min) push('repeat_desc', g, `${g[0].employee} reused one description on ${days.length} days`, `${g[0].project || g[0].client || 'no project'} · “${trunc(g[0].description)}”${sameH ? ` · ${g[0].hours}h each time` : ''} · ${fmtD(days[0])} to ${fmtD(days[days.length - 1])}`);
      });
    }
    if (on('cloned_team')) {
      const min = +R.cloned_team.minPeople || 3;
      groupBy(entries.filter(e => !isIgnored(e.description)), e => [e.work_date, normText(e.project || e.client), normText(e.description)].join('|')).forEach(g => {
        const people = uniq(g.map(e => e.employee));
        if (people.length >= min) push('cloned_team', g, `${people.length} people logged the identical entry`, `${fmtD(g[0].work_date)} · ${g[0].project || g[0].client || 'no project'} · “${trunc(g[0].description)}” · ${people.join(', ')}`);
      });
    }

    // Daily totals per person
    const byDay = groupBy(entries, e => pe(e) + '|' + e.work_date);
    const dayTotals = [];
    byDay.forEach((g, k) => dayTotals.push({ k, emp: g[0].employee, empKey: pe(g[0]), date: g[0].work_date, total: round2(g.reduce((s, e) => s + Number(e.hours), 0)), entries: g }));

    if (on('daily_over')) {
      const max = +R.daily_over.max;
      dayTotals.forEach(d => { if (d.total > max) push('daily_over', d.entries, `${d.emp} logged ${d.total}h in one day`, `${fmtD(d.date)} · limit ${max}h · ${d.entries.length} entries`, { keyPart: d.k }); });
    }
    if (on('daily_under')) {
      const min = +R.daily_under.min;
      dayTotals.forEach(d => { if (work.has(dow(d.date)) && d.total < min) push('daily_under', d.entries, `${d.emp} logged only ${d.total}h`, `${fmtD(d.date)} · minimum ${min}h`, { keyPart: d.k }); });
    }
    if (on('outlier')) {
      const z = +R.outlier.z, minDays = +R.outlier.minDays;
      groupBy(dayTotals, d => d.empKey).forEach(days => {
        if (days.length < minDays) return;
        const mean = days.reduce((s, d) => s + d.total, 0) / days.length;
        const sd = Math.sqrt(days.reduce((s, d) => s + (d.total - mean) ** 2, 0) / days.length);
        if (sd < 0.25) return;
        days.forEach(d => {
          const zz = (d.total - mean) / sd;
          if (Math.abs(zz) >= z) push('outlier', d.entries, `${d.emp}: ${d.total}h is unusual (normal ${round1(mean)}h)`, `${fmtD(d.date)} · ${round1(zz)} standard deviations ${zz > 0 ? 'above' : 'below'} their average`, { keyPart: d.k });
        });
      });
    }

    // Weekly totals
    const wsd = settings.weekStartDay;
    const range = opts.range || {};
    const byWeek = groupBy(entries, e => pe(e) + '|' + weekStart(e.work_date, wsd));
    byWeek.forEach((g, k) => {
      const ws = weekStart(g[0].work_date, wsd), we = addDays(ws, 6);
      const total = round2(g.reduce((s, e) => s + Number(e.hours), 0));
      const complete = (!range.from || ws >= range.from) && (!range.to || we <= range.to) && we < today;
      if (on('weekly_over') && total > +R.weekly_over.max) push('weekly_over', g, `${g[0].employee} logged ${total}h in a week`, `Week of ${fmtD(ws)} · limit ${R.weekly_over.max}h`, { keyPart: k });
      if (on('weekly_under') && complete && total < +R.weekly_under.min) push('weekly_under', g, `${g[0].employee} logged only ${total}h in a week`, `Week of ${fmtD(ws)} · minimum ${R.weekly_under.min}h`, { keyPart: k });
      if (on('missing_day')) {
        const logged = new Set(g.map(e => e.work_date));
        for (let i = 0; i < 7; i++) {
          const d = addDays(ws, i);
          if (!work.has(dow(d)) || logged.has(d) || d >= today) continue;
          if ((range.from && d < range.from) || (range.to && d > range.to)) continue;
          push('missing_day', [], `${g[0].employee} has no entries`, `${fmtD(d)} (${DOW[dow(d)]})`, {
            keyPart: pe(g[0]) + '|' + d, date: d, employees: [g[0].employee], teams: [g[0].team || 'Unassigned'],
            clients: [], projects: [], hours: 0,
          });
        }
      }
    });

    entries.forEach(e => {
      if (on('long_entry') && e.hours > +R.long_entry.max) push('long_entry', [e], `${e.employee} logged ${e.hours}h in a single entry`, `${fmtD(e.work_date)} · ${e.project || e.client || 'no project'} · “${trunc(e.description)}”`);
      if (on('weekend') && !work.has(dow(e.work_date))) push('weekend', [e], `${e.employee} logged time on a ${DOW[dow(e.work_date)]}`, `${fmtD(e.work_date)} · ${e.hours}h · ${e.project || e.client || 'no project'}`);
      if (on('future_date') && e.work_date > today) push('future_date', [e], `${e.employee} logged time in the future`, `${fmtD(e.work_date)} · ${e.hours}h`);
      if (on('vague_desc')) {
        const n = normText(e.description);
        const words = n.split(' ').filter(Boolean);
        const isGeneric = words.length && words.every(w => generic.has(w)) || generic.has(n);
        if (!n || n.length < +R.vague_desc.minChars || isGeneric) push('vague_desc', [e], `${e.employee}: ${!n ? 'no description' : `vague description “${trunc(e.description, 30)}”`}`, `${fmtD(e.work_date)} · ${e.hours}h · ${e.project || e.client || 'no project'}`);
      }
      if (on('missing_field') && (!e.client || !e.project)) push('missing_field', [e], `${e.employee}: entry without ${!e.client && !e.project ? 'client and project' : !e.client ? 'client' : 'project'}`, `${fmtD(e.work_date)} · ${e.hours}h · “${trunc(e.description)}”`);
    });

    // Person-level hour totals are about the person, not about each client or project they touched
    const PERSON_LEVEL = ['daily_over', 'daily_under', 'weekly_over', 'weekly_under', 'outlier', 'missing_day'];
    out.forEach(a => {
      a.weight = SEVERITY_WEIGHT[a.severity] || 1;
      if (PERSON_LEVEL.includes(a.rule)) { a.personLevel = true; a.clients = []; a.projects = []; }
    });
    return out;
  }

  const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtD(s) { if (!s) return ''; const [y, m, d] = s.split('-'); return `${+d} ${MON[+m - 1]} ${y}`; }
  function uniq(a) { return Array.from(new Set(a.filter(x => x != null && x !== ''))); }
  function trunc(s, n) { s = clean(s); n = n || 60; return !s ? '(no description)' : s.length > n ? s.slice(0, n - 1) + '…' : s; }
  const round1 = n => Math.round(n * 10) / 10;
  const round2 = n => Math.round(n * 100) / 100;

  const api = {
    FIELDS, RULES, SEVERITY_WEIGHT, DOW, MON,
    normH, autoMap, findHeaderRow, detectDateOrder, parseDate, parseHours, parseBool, buildEntries,
    contentKey, sha256, assignHashes, normText, clean,
    addDays, dow, weekStart, daysBetween, dstr, fmtD, uniq, trunc, round1, round2,
    defaultSettings, mergeSettings, detectAnomalies,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TSCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
