<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Sign-in is Lovable Auth (`lovable.auth`), never `supabase.auth`. Why: Supabase Auth cannot sign users in on this project.
- Access is enforced by RLS in `supabase/migrations/`; pages read and write through the browser Cloud client as the signed-in user. Why: the route guards only shape the UI.
- A user's school and role live in `school_members`, written only by `src/lib/membership.server.ts` (school registration, invitation claim) with the service-role client. Why: no client path may grant a role.
- Grades are a separate table from submissions. Why: students write submissions, only course staff write grades.
- Write new schema SQL as a file under `supabase/migrations/` and apply it with the migration tool's `source_path`. Why: the user wants the schema kept there.
- Pure homework rules (status, points validation) live in `src/lib/homework.ts` with tests in `src/test/homework.test.ts`.
- Feedback comments live in `submission_comments`, apart from the grade's own feedback line; the UI for them is `src/components/submission-comments.tsx`. Why: staff can comment any number of times, with or without a grade.
- Profile fields on `school_members` are saved through `updateProfile` → `updateOwnProfile`, which never touches school or role. Why: keeps the single server-side writer for memberships.
- The course grades CSV is built by `gradesCsv` in `src/lib/homework.ts` (one row per student, ungraded cells empty and left out of totals) and handed over with `deliverFile` in `src/lib/download.ts`, with the data loaded before the click. Why: phones drop the click's permission after a wait.
- Pasted invite lists are parsed and de-duplicated by `parseEmailList` / `splitNewInvites` in `src/lib/invites.ts` (tests in `src/test/invites.test.ts`); the People page inserts the invitations through the browser Cloud client. Why: an email can be invited once per school, so known addresses are skipped before the insert.
