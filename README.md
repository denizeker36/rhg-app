# RHG Einsatzplaner

Handy-Web-App für die Reinigungsfirma: Einsätze, Kunden/Objekte, Lager, Schlüssel, Mängel, Zeiterfassung, Exporte.

- Frontend: `index.html` (eine Datei, GitHub Pages)
- Backend: Supabase (EU) – Schema in `supabase/schema.sql`, Benutzerverwaltung in `supabase/functions/users`
- Finanzdaten (Preise, Löhne, Marge, Verträge) liegen in der Tabelle `fin` und sind per Row Level Security nur für Chefs lesbar.

Tests (nachgebaute Datenbank, keine echten Daten): `NODE_PATH=$(npm root -g) node --test tests/app.test.js tests/plan-status.test.js`, parallel mit `SHARD=1/4` bis `SHARD=4/4`.
