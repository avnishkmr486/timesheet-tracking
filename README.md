# Timesheet Tracking

Upload your team's timesheets (Excel or CSV). The app skips rows that were already uploaded and flags anomalies, such as duplicate entries, copied descriptions and unusual hours. You can review them by person, team, client or project. Data is stored in Supabase.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page shell (open this) |
| `app.js` | Screens: dashboard, anomalies, timesheets, upload, settings |
| `core.js` | File parsing, duplicate fingerprints, anomaly rules |
| `store.js` | Supabase access (plus a browser-only store for demo mode) |
| `config.js` | Supabase URL and publishable key |
| `supabase/schema.sql` | Tables and access rules. Run once. |
| `sample/sample-timesheet.csv` | Example file to try the upload |

## One-time setup

1. Put your Supabase project's URL and publishable key in `config.js` (Supabase: **Project Settings → API Keys**). All tables start with `tt_`, so they can share a project with other apps.
2. In Supabase, open **SQL Editor → New query**, paste all of `supabase/schema.sql` and click **Run**.
3. Open `index.html` (or the GitHub Pages URL). The dashboard opens directly, with no login.

There is no login, so anyone who has the link can view, upload and delete data. Share the link only with people who should have that access.

**Trying it without setup:** open `index.html?demo=1`. This loads six weeks of sample data, which stays only in your browser.

## Hours screen

The **Hours** screen shows each person's hours in a table. Switch between **By client** and **By stage** columns, and expand a person to see their hours by stage, task type, project or client. Click any number to open its detail: every task and entry behind it, with task name, ticket, stage, task type, client, project, hours and billable, which you can export to CSV.

It uses the same filters as the other screens: date range (including **This week** and **Last week**), team, client, project, person, stage, department, band and task type.

### Stage, Department and Band columns

These are read from the uploaded file. *Stage* or *Phase* go to Stage, *Department* or *Dept* to Department, and *Band* or *Grade* to Band. A database created before these columns were added needs these lines run once in the SQL Editor (they're also in `schema.sql`):

```sql
alter table public.tt_entries add column if not exists stage text;
alter table public.tt_entries add column if not exists department text;
alter table public.tt_entries add column if not exists band text;
```

Rows uploaded before that show as "No stage", "No department" and "No band". These columns are not part of the duplicate fingerprint, so re-uploading an old file won't add its rows again just to fill them in.

### AI insights

The Insights card always shows a few calculated points. **Generate AI insights** sends a summary of the current filters to Claude: totals per person, client, stage, task type, department, band and week, plus the 30 largest tasks. No individual entries are sent. Claude replies with risks, trends and recommendations.

This runs in a Supabase Edge Function (`supabase/functions/tt-insights`), so the Anthropic API key stays on the server. One-time setup with the [Supabase CLI](https://supabase.com/docs/guides/cli):

1. Run `supabase/schema.sql` again. It adds the `tt_ai_usage` table used to cap calls.
2. Run these commands from this folder:
   ```
   supabase login
   supabase link --project-ref <your project ref>
   supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
   supabase functions deploy tt-insights --no-verify-jwt
   ```
   `--no-verify-jwt` is needed because the app uses a publishable key, not a signed-in user.
3. Optionally, change the daily cap with `supabase secrets set AI_DAILY_LIMIT=100`. The default is 100 calls per 24 hours across all users.

Anyone who has the app link can press the button, and each call is billed to your Anthropic account (usually a few cents). The daily cap limits the total.

## How duplicate uploads are handled

Each row gets a fingerprint built from: person, employee ID, date, client, project, task type, ticket, description and hours. The database rejects any fingerprint it already has, so:

- **Re-uploading the same file, or a file that overlaps an earlier one** (for example, a monthly export after weekly ones) adds only the rows that are new. The preview shows "Already uploaded, skipped" before you import.
- **The same row appearing twice inside one timesheet** is treated as a real double entry by the employee. Both copies are kept and flagged as a *Duplicate entry*. Uploading that file again still won't add them a third time.
- **Uploaded the wrong file?** Go to **Upload history** and click **Delete**. This removes exactly the rows that upload added.

## Anomaly rules (Settings)

You can turn each rule on or off, set its severity (high, medium or low) and adjust its thresholds. Settings are shared by everyone who uses the app.

| Group | Rule | Default |
|---|---|---|
| Duplicates | Duplicate entry: same person, date, project, task, description and hours | high |
| | Near-duplicate: same person, date, project and description, but different hours or task | medium |
| | Copy-paste description: same description and hours on 5 or more days | medium |
| | Cloned across people: 3 or more people log the identical entry on the same day | medium |
| Hours | Daily total above 10h / under 4h on a working day | high / low |
| | Weekly total above 50h / under 35h | medium / low |
| | Single entry over 8h | medium |
| | Unusual day for this person: 2.5 standard deviations from their own average | medium |
| Coverage | Missing working day (off by default), weekend entries, future-dated entries | low / low / high |
| Quality | Vague description (too short or generic words), missing client or project | low |

There are also two word lists in Settings. Phrases like "standup" or "leave" can repeat legitimately, so the copy-paste and cloned rules ignore them. You can also edit the list of generic words that count as a vague description.

Rules about a person's total hours (daily, weekly, unusual day, missing day) count against the person and their team only. They don't count against each client the person worked for that day.

## Reviewing

- **Dashboard:** key numbers, hours and anomalies per week, anomalies by type, the people, teams and clients to review first, and a heatmap of daily hours per person.
- **Anomalies:** switch between **Individual / Team / Client / Project** to compare them side by side. Click any row to open the drill-through panel. It shows that person's (or team's, client's, project's) daily hours, a comparison with their team and with everyone, a breakdown, the related anomalies and the matching entries.
- For each anomaly you can **Confirm issue**, **Dismiss** (a false positive) or **Add note**. Reviews are saved in Supabase. Dismissed items stop counting toward scores.
- **Timesheets:** search, show flagged entries only, filter by anomaly type, and export to CSV.

The **risk score** adds up the open anomalies, weighted by severity: high = 5, medium = 3, low = 1.

## Accepted file formats

`.xlsx`, `.xls`, `.csv`. The header row is found automatically, even below title rows, and if the workbook has several sheets the best one is chosen. Common column names are matched automatically, for example *Employee Name / Resource*, *Date / Work Date*, *Hours / Time Spent*, *Client*, *Project*, *Team*, *Description / Task*, *Task Type*, *Ticket*, *Emp ID* and *Billable*. You can change any of the matches before importing.

- **Dates:** day-first or month-first is detected from the data, and you can override it.
- **Hours:** `7.5`, `7:30` and `7h 30m` are all accepted.

## Hosting

This is a static site, so it runs on GitHub Pages: push this folder and enable Pages. The publishable key in `config.js` is safe to make public, because the row-level security rules in `schema.sql` protect the data.
