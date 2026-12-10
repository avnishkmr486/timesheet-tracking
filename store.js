/* Timesheet Tracking: data layer. SupabaseStore for real use, LocalStore for demo mode. */
(function (root) {
  'use strict';
  const CHUNK = 500;
  const OPTIONAL = ['stage', 'department', 'band'];

  function SupabaseStore(url, key) {
    const sb = root.supabase.createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const email = null; // no login: open access with the publishable key
    const must = ({ data, error }) => { if (error) throw new Error(error.message || String(error)); return data; };

    return {
      mode: 'supabase',
      /* Confirms the tables exist and are readable. */
      async check() {
        const { error } = await sb.from('tt_settings').select('id').limit(1);
        if (error) {
          if (/relation|does not exist|schema cache/i.test(error.message)) return { ok: false, reason: 'schema' };
          return { ok: false, reason: 'error', message: error.message };
        }
        return { ok: true };
      },

      sb,
      // Columns added after the first release. Any the database doesn't have yet are skipped
      // (see supabase/schema.sql), so the app keeps working until the ALTER TABLE lines are run.
      missing: new Set(),
      async loadEntries(onProgress) {
        const all = []; const page = 1000;
        const cols = () => ['id', 'row_hash', 'upload_id', 'employee', 'emp_id', 'team', 'client', 'project', 'task_type', 'task_id', 'description', 'work_date', 'hours', 'billable']
          .concat(OPTIONAL.filter(c => !this.missing.has(c))).join(',');
        for (let from = 0; ; from += page) {
          let res;
          for (let tries = 0; tries <= OPTIONAL.length; tries++) {
            res = await sb.from('tt_entries').select(cols()).order('id', { ascending: true }).range(from, from + page - 1);
            const miss = res.error && OPTIONAL.find(c => !this.missing.has(c) && new RegExp('\\b' + c + '\\b').test(res.error.message || ''));
            if (!miss) break;
            this.missing.add(miss);
          }
          const rows = must(res);
          rows.forEach(r => { r.hours = Number(r.hours); });
          all.push(...rows);
          if (onProgress) onProgress(all.length);
          if (rows.length < page) break;
        }
        return all;
      },
      async existingHashes(hashes) {
        const found = new Set();
        for (let i = 0; i < hashes.length; i += 100) {
          const rows = must(await sb.from('tt_entries').select('row_hash').in('row_hash', hashes.slice(i, i + 100)));
          rows.forEach(r => found.add(r.row_hash));
        }
        return found;
      },
      async createUpload(meta) {
        const row = must(await sb.from('tt_uploads').insert(Object.assign({ uploaded_by: email }, meta)).select().single());
        return row.id;
      },
      async insertEntries(rows, onProgress) {
        let inserted = 0;
        if (this.missing.size) rows = rows.map(r => { const c = Object.assign({}, r); this.missing.forEach(k => delete c[k]); return c; });
        for (let i = 0; i < rows.length; i += CHUNK) {
          const got = must(await sb.from('tt_entries')
            .upsert(rows.slice(i, i + CHUNK), { onConflict: 'row_hash', ignoreDuplicates: true }).select('id'));
          inserted += got.length;
          if (onProgress) onProgress(Math.min(i + CHUNK, rows.length));
        }
        return inserted;
      },
      async updateUpload(id, patch) { must(await sb.from('tt_uploads').update(patch).eq('id', id)); },
      async listUploads() { return must(await sb.from('tt_uploads').select('*').order('uploaded_at', { ascending: false })); },
      async deleteUpload(id) { must(await sb.from('tt_uploads').delete().eq('id', id)); },
      async deleteAllEntries() {
        must(await sb.from('tt_entries').delete().gt('id', 0));
        must(await sb.from('tt_uploads').delete().not('id', 'is', null));
      },

      async getSettings() {
        const rows = must(await sb.from('tt_settings').select('value').eq('id', 'main'));
        return rows.length ? rows[0].value : null;
      },
      async saveSettings(value) {
        must(await sb.from('tt_settings').upsert({ id: 'main', value, updated_by: email, updated_at: new Date().toISOString() }));
      },
      async getReviews() {
        const map = {};
        for (let from = 0; ; from += 1000) {
          const rows = must(await sb.from('tt_anomaly_reviews').select('*').range(from, from + 999));
          rows.forEach(r => { map[r.key] = r; });
          if (rows.length < 1000) break;
        }
        return map;
      },
      async saveReview(r) {
        const row = Object.assign({}, r, { reviewed_by: email, reviewed_at: new Date().toISOString() });
        if (r.status === 'open' && !r.note) { must(await sb.from('tt_anomaly_reviews').delete().eq('key', r.key)); return null; }
        must(await sb.from('tt_anomaly_reviews').upsert(row)); return row;
      },
    };
  }

  /* Demo mode: everything lives in this browser's localStorage. */
  function LocalStore() {
    const K = 'tt_demo_v1';
    let db;
    try { db = JSON.parse(localStorage.getItem(K)); } catch (e) { db = null; }
    db = db || { entries: [], uploads: [], settings: null, reviews: {}, seq: 1 };
    const save = () => { try { localStorage.setItem(K, JSON.stringify(db)); } catch (e) { /* storage full or blocked */ } };
    const uid = () => 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    return {
      mode: 'demo',
      missing: new Set(),
      async check() { return { ok: true }; },
      async loadEntries() { return db.entries.map(e => Object.assign({}, e)); },
      async existingHashes(h) { const s = new Set(db.entries.map(e => e.row_hash)); return new Set(h.filter(x => s.has(x))); },
      async createUpload(meta) { const id = uid(); db.uploads.unshift(Object.assign({ id, uploaded_by: 'demo@local', uploaded_at: new Date().toISOString() }, meta)); save(); return id; },
      async insertEntries(rows) {
        const s = new Set(db.entries.map(e => e.row_hash)); let n = 0;
        rows.forEach(r => { if (s.has(r.row_hash)) return; s.add(r.row_hash); db.entries.push(Object.assign({ id: db.seq++ }, r)); n++; });
        save(); return n;
      },
      async updateUpload(id, patch) { const u = db.uploads.find(x => x.id === id); if (u) Object.assign(u, patch); save(); },
      async listUploads() { return db.uploads.slice(); },
      async deleteUpload(id) { db.uploads = db.uploads.filter(u => u.id !== id); db.entries = db.entries.filter(e => e.upload_id !== id); save(); },
      async deleteAllEntries() { db.entries = []; db.uploads = []; save(); },
      async getSettings() { return db.settings; },
      async saveSettings(v) { db.settings = v; save(); },
      async getReviews() { return Object.assign({}, db.reviews); },
      async saveReview(r) {
        if (r.status === 'open' && !r.note) { delete db.reviews[r.key]; save(); return null; }
        const row = Object.assign({}, r, { reviewed_by: 'demo@local', reviewed_at: new Date().toISOString() });
        db.reviews[r.key] = row; save(); return row;
      },
      reset() { try { localStorage.removeItem(K); } catch (e) { /* ignore */ } },
    };
  }

  root.TSStore = { SupabaseStore, LocalStore };
})(typeof globalThis !== 'undefined' ? globalThis : this);
