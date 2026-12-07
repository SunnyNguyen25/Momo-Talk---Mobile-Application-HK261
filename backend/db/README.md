# Database scripts

Run these in the Supabase Dashboard -> SQL Editor, in order, on a new project:

1. `001_schema.sql`: tables (`profiles`, `categories`, `cards`), triggers, row level security, the `child_cards` view and the storage buckets (`symbols`, `personal`).
2. `003_switch_to_arasaac.sql`: renames the image columns from OpenSymbols to ARASAAC and recreates the `child_cards` view.

The header of `003` says it runs "after 001 and 002", but there is no `002` file in this folder. If one exists (for example seed data for the built-in categories and cards), add it here as `002_*.sql`.

Never put the database password or the `sb_secret_...` key in the repo. The backend and the app only use the public (publishable) key.
