# Beta feedback — setup

In-app feedback (Yardım → Geri bildirim, ☰ on mobile, `#feedback` on phones, "Geri bildirimle gönder" after a device test) writes one row per submission to a Supabase table. Until it is configured, the form still works: it shows the text to copy and a `.json` download, so nothing is lost.

## 1 · Database (once)

Run [`supabase/migrations/20261202120000_beta_feedback.sql`](../supabase/migrations/20261202120000_beta_feedback.sql) in your Supabase project (SQL editor, or `supabase db push`).

What it enforces:

| Rule | How |
|---|---|
| The public key can only add feedback | RLS on, `grant insert` only, no select/update/delete policy |
| No e-mail without consent | `email_needs_consent` check |
| Bounded rows | length checks on every text column; screenshot ≤ ~300 KB JPEG data URL |
| Spam brake | trigger rejects inserts beyond 30 per minute (all clients) |

Read submissions in the dashboard (Table editor → `beta_feedback`), newest first.

## 2 · Build variables (GitHub)

Settings → Secrets and variables → Actions → **Variables**:

| Variable | Value |
|---|---|
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | the project's **anon / publishable** key |

The anon key is shipped to browsers by design; RLS is what protects the table. **Never** put the `service_role` key here.

The next deploy of `main` picks them up. Locally: put the same two lines in `.env.local`.

## Data and privacy (KVKK / GDPR)

Stored per submission: type, message, app version, page (studio / phone / test), browser user-agent and viewport, and — only if the user ticks them — the device-test report, a ~360 px camera-view snapshot, and an e-mail with consent to be contacted. No names, locations, contacts or scene content are collected. Delete rows when the beta question they answer is closed.
