# Schedular // Nanchon Signal

A Pacifica-inspired, green-blue CRT group meeting scheduler, built for crews across timezones.

**Code credit:** `jⒶ883rw0c|<`

## Use the hosted app

1. Open the GitHub Pages site.
2. Create a meeting schedule: choose a name, candidate date range (1–14 days), your timezone, 12-hour daily window start, and meeting duration.
3. Copy the invite link and share it with your group.
4. Participants open the link, choose a display timezone, enter a name or handle, click/drag available half-hours, then save. No registration or sign-in.
5. View the overlap heatmap, inspect someone's availability, and see ranked meeting windows. Rankings count people available for the entire meeting.

Changing display timezone changes labels, never the selected instants. A window is 12 actual hours (24 half-hour blocks), including across daylight-saving changes and midnight. For duplicated local times during a fall-back transition, the earlier or later occurrence is chosen by the timezone solver and labels include zone abbreviations.

## Shared data & privacy

The hosted app uses the dedicated Schedular Supabase database. The project's publishable client key is intentionally public; no privileged key is included. Row-level security restricts access to a known random meeting UUID. Edit keys are separate from public response identifiers and stored in the responding browser. Anyone holding a meeting link can read participant names and availability and add a response. Use handles rather than sensitive personal information; don't post private invite links publicly. A browser that loses its edit key cannot update its original response. This no-account design is intended for trusted small groups and does not enforce one response per person.

`schema.sql` contains the backend schema and policies. To use another Supabase project, apply that schema in its SQL editor and replace the URL and publishable key in `config.mjs`. Never include a service-role or secret key.

## Self-hosted alternative

Node.js 22.13+ required. For a standalone Node/SQLite instance, clone the repository and clear the two values in config.mjs before running:

```sh
npm start
```

Open http://localhost:3000. To share with remote members, deploy the server behind HTTPS with a persistent data directory (DATA_DIR) and configure PORT if needed. Do not publish the database file. Back up the data directory.

Run the test suite using `npm test`. No npm dependencies are required.

## Implementation

- `index.html`, `style.css`, `app.mjs`: responsive interface
- `core.mjs`: timezone conversion and meeting ranking
- `api.mjs`, `config.mjs`: shared backend adapter
- `schema.sql`: Supabase RLS-protected tables
- `server.mjs`: optional SQLite backend
- `*.test.mjs`: automated scheduling and persistence tests

Functional inspiration: Morgen Scheduling Poll. Original terminal-themed design.
