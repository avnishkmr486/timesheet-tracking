/* Timesheet Tracking: sample timesheet generator (used by demo mode and the sample CSV). */
(function (root) {
  'use strict';
  function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }

  function sampleRows(endDate, weeks) {
    const C = root.TSCore;
    const r = rng(42);
    const pick = a => a[Math.floor(r() * a.length)];
    const people = [
      ['Aarav Sharma', 'E101', 'Platform'], ['Priya Nair', 'E102', 'Platform'], ['Rohan Mehta', 'E103', 'Platform'], ['Neha Gupta', 'E104', 'Platform'],
      ['Vikram Singh', 'E105', 'Analytics'], ['Ananya Iyer', 'E106', 'Analytics'], ['Karan Patel', 'E107', 'Analytics'],
      ['Sneha Reddy', 'E108', 'QA'], ['Arjun Rao', 'E109', 'QA'], ['Meera Joshi', 'E110', 'QA'], ['Dev Malhotra', 'E111', 'Mobile'], ['Isha Kapoor', 'E112', 'Mobile'],
    ];
    const work = {
      'Northwind Foods': { 'POS Integration': ['Build menu sync API', 'Fix tax rounding in order total', 'Code review for payment module', 'Write unit tests for sync job'], 'Inventory Revamp': ['Design stock count screen', 'Map supplier item codes', 'Fix variance report filter'] },
      'Bluebay Cafes': { 'Labor Scheduling': ['Shift template editor', 'Overtime rule engine', 'Investigate schedule export bug', 'Sprint planning and estimation'] },
      'Summit Retail': { 'Data Warehouse': ['Build daily sales ETL', 'Tune slow store-level query', 'Validate loyalty dataset', 'Dashboard for regional managers'] },
      'Harbor Hotels': { 'Mobile App': ['Booking flow UI', 'Push notification service', 'Fix Android crash on login', 'Release build and store upload'] },
      'Internal': { 'Admin': ['Team meeting', 'Training on new CI pipeline', 'Daily standup'] },
    };
    const teamClients = { Platform: ['Northwind Foods', 'Bluebay Cafes'], Analytics: ['Summit Retail'], QA: ['Northwind Foods', 'Harbor Hotels', 'Bluebay Cafes'], Mobile: ['Harbor Hotels'] };
    const types = ['Development', 'Testing', 'Code Review', 'Meeting', 'Support'];
    const rows = [['Employee Name', 'Emp ID', 'Team', 'Date', 'Client', 'Project', 'Task Type', 'Stage', 'Description', 'Hours', 'Billable', 'Department', 'Band']];
    const DEPT = { Platform: 'Engineering', Mobile: 'Engineering', Analytics: 'Data & Analytics', QA: 'Quality Assurance' };
    const bandOf = id => ['B2', 'B3', 'B1', 'B4', 'B3', 'B2'][Number(id.slice(1)) % 6];
    // Stage comes from the project and the work itself (deterministic, so the random sequence and seeded issues stay the same)
    const STAGES = ['Requirements', 'Design', 'Development', 'Testing', 'Deployment'];
    const stageOf = (project, desc, type) => {
      if (!project || project === 'Admin') return project ? 'Internal' : '';
      if (type === 'Testing') return 'Testing';
      if (type === 'Support') return 'Deployment';
      if (/design|planning|estimation|map /i.test(desc)) return /design/i.test(desc) ? 'Design' : 'Requirements';
      if (/release|store upload/i.test(desc)) return 'Deployment';
      let h = 0; for (const ch of project + desc) h = (h * 31 + ch.charCodeAt(0)) % 997;
      return STAGES[[2, 2, 2, 3, 1, 2, 3][h % 7]];
    };
    const add = (p, date, client, project, desc, hours, type) => {
      const [y, m, d] = date.split('-');
      const tt = type || pick(types);
      rows.push([p[0], p[1], p[2], `${d}/${m}/${y}`, client, project, tt, stageOf(project, desc, tt), desc, hours, client === 'Internal' ? 'No' : 'Yes', DEPT[p[2]], bandOf(p[1])]);
    };
    const start = C.weekStart(C.addDays(endDate, -(weeks * 7 - 1)), 1);
    for (let d = start; d <= endDate; d = C.addDays(d, 1)) {
      const wd = C.dow(d);
      people.forEach((p, pi) => {
        if (wd === 0 || wd === 6) { if (pi === 4 && r() < 0.5) add(p, d, 'Summit Retail', 'Data Warehouse', 'Weekend ETL backfill', 4, 'Support'); return; }
        if (r() < 0.04) return; // leave day / missing
        add(p, d, 'Internal', 'Admin', 'Daily standup', 0.5, 'Meeting');
        let left = 7.5 + (r() < 0.2 ? 1 : 0);
        if (pi === 9) left = 3 + Math.round(r() * 2); // under-logger
        if (pi === 2 && r() < 0.25) left = 11; // over-logger
        const used = new Set(); let tries = 0;
        while (left > 0.1) {
          const client = pick(teamClients[p[2]]); const project = pick(Object.keys(work[client]));
          let desc = pick(work[client][project]);
          if (used.has(desc) && tries++ < 30) continue;
          used.add(desc);
          desc += ' (' + project.split(' ').map(w => w[0]).join('') + '-' + (100 + ((pi * 37 + desc.length * 13 + Math.floor(r() * 3)) % 900)) + ')';
          let h = Math.min(left, [1, 1.5, 2, 2.5, 3, 4][Math.floor(r() * 6)]);
          if (pi === 6) { desc = 'Worked on data warehouse tasks'; h = left; } // copy-paste person
          if (pi === 11 && r() < 0.5) desc = pick(['work', 'misc', 'dev']);
          add(p, d, client, project, desc, h);
          left -= h;
        }
      });
    }
    // Seeded issues
    const lastMon = C.weekStart(C.addDays(endDate, -7), 1);
    add(people[0], lastMon, 'Northwind Foods', 'POS Integration', 'Build menu sync API', 3, 'Development');
    add(people[0], lastMon, 'Northwind Foods', 'POS Integration', 'Build menu sync API', 3, 'Development');
    add(people[1], C.addDays(lastMon, 1), 'Bluebay Cafes', 'Labor Scheduling', 'Overtime rule engine', 2, 'Development');
    add(people[1], C.addDays(lastMon, 1), 'Bluebay Cafes', 'Labor Scheduling', 'Overtime rule engine', 4, 'Development');
    ['Sneha Reddy', 'Arjun Rao', 'Meera Joshi'].forEach(n => add(people.find(p => p[0] === n), C.addDays(lastMon, 2), 'Harbor Hotels', 'Mobile App', 'Regression testing for release 4.2', 6, 'Testing'));
    add(people[3], C.addDays(lastMon, 3), 'Northwind Foods', 'Inventory Revamp', 'Data migration for stock history', 12, 'Development');
    add(people[7], C.addDays(endDate, 9), 'Harbor Hotels', 'Mobile App', 'Booking flow UI', 4, 'Development');
    add(people[10], C.addDays(lastMon, 4), '', '', 'Investigating issue', 2, 'Support');
    return rows;
  }
  root.TSDemo = { sampleRows };
})(typeof globalThis !== 'undefined' ? globalThis : this);
