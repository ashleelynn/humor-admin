# Prompt Chain Editor, Personas & Feedback — Iteration Spec

Status: built on 2026-12-09 (humor-admin `feature/chain-editor`, Humor-Project-week1 `feature/persona-picker`), from interview on 2026-12-09

> **Update 2026-12-09: personas removed.** The persona feature (§3 persona rows, §5.3, §6, persona acceptance criteria) was dropped. In its place the mix panel has **New chain**: create a chain from a copy of an existing one or a starter template, with a starting weight. The booth's `feature/persona-picker` branch was reverted, and `supabase/remove-personas.sql` drops the tables.
>
> **Where the build differs from this spec**
> - No `prompt_snapshot` column. `generation_requests.prompt` already stores the exact prompt, so only `persona_id` was added.
> - Placeholders use the existing `{{key}}` syntax. There is a single `{{persona}}` block, not `{persona.*}` fields.
> - Personas are readable by any signed-in user (active ones only), not through a `personas_public` view. The booth only *selects* name + summary for the browser, so goal and pain point never reach page payloads. They could still be read through the Supabase API directly.
> - Drag and drop uses native HTML5 drag events plus ↑/↓ buttons, so no new dependency.
> - The no-JS `?msg=` fallback was dropped on the prompt chains page. The editors need JS.
> - The guest's persona label appears in the picker and in the "Developed for …" confirmation, not on the public drop wall. That would need a `generations.persona_id` column.
Source: PM feedback on https://humor-admin-8mmlbtk9b-ashlees-projects-1f13f295.vercel.app/prompt-chains

## 1. Goal

Act on the PM's feedback for the admin's Prompt chains page:

1. **Layout polish.**
2. **Visible feedback** that actions had an effect.
3. **Step editing:** edit, add, remove, reorder and save a chain's steps.
4. **Keep the weighted mix.** The PM praised "fuse or mix", which means the existing weighted random chain mix. No new fuse feature.
5. **User personas:** admins can create a variety of consumer personas, and guests pick one in the booth.

## 2. Where the work happens

| Repo | Role in this iteration |
|---|---|
| `humor-admin` (github.com/ashleelynn/humor-admin) | **Main repo.** Branch `feature/chain-editor` off `main`. Step editor, persona CRUD, feedback UX, layout. |
| `Humor-Project-week1` (booth / consumer app) | **Second change.** Guest persona picker, persona injected into the prompt, prompt snapshot on each request. It has its own `lib/prompt-chain.ts`. |
| `prompt-chain-tool` | **Reference only.** It already has chain/step CRUD and reordering (commit `7427b39`). Port its logic; don't depend on it at runtime. |

Both apps use the same Supabase project. Schema changes go in a new SQL file in `humor-admin/supabase/`.

## 3. Decisions (from interview)

| Topic | Decision |
|---|---|
| Fuse vs mix | Means today's weighted random chain mix. Keep it as it is. |
| Step order | Drag to reorder, plus up/down buttons as the keyboard fallback. Positions renumbered 1..N on save. |
| Feedback | Optimistic update with **Undo**. On failure, roll back and show the error. |
| In-flight requests | **A snapshot on each request.** `generation_requests` stores the exact prompt sent, so edits never rewrite history. Edits take effect from the next drop. |
| Access | Admins only, through the existing `requireAdmin`. No new roles. |
| Persona meaning | **A consumer user persona**: a target person with a goal and a pain point, as the course defines it. |
| Persona fields | Name, summary, goal, pain point (plus an `is_active` flag for housekeeping). |
| Persona → prompt | The persona **shapes the prompt text**: name, summary, goal and pain point are injected as context into every chain. |
| Persona visibility | Admins see and edit everything. Guests see a label (name + summary) in the booth. |
| Persona selection | **The guest picks** a persona in the booth. There is no persona weight or random pick. |

## 4. Data model

New migration: `humor-admin/supabase/chain-editor-personas.sql`.

```sql
-- Personas
create table public.personas (
  id          bigint generated always as identity primary key,
  name        text not null check (length(name) between 1 and 60),
  summary     text not null check (length(summary) <= 200),
  goal        text not null,
  pain_point  text not null,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Request history: which persona was used and the exact prompt sent
alter table public.generation_requests
  add column persona_id      bigint references public.personas(id) on delete set null,
  add column prompt_snapshot text;
```

**RLS**
- `personas`: admins can do everything. Anonymous and authenticated booth users can `select` only `id, name, summary` where `is_active`. Use a view (`public.personas_public`) so `goal` and `pain_point` never reach the client.
- `prompt_chain_steps`: admins can write (check what `admin.sql` grants today). The booth stays read-only.

**Atomic step save:** an RPC `save_chain_steps(p_chain_id bigint, p_steps jsonb)`. It runs as `security invoker` with an admin check inside, and in one transaction it:
1. deletes the chain's steps that are missing from `p_steps`,
2. updates the existing ones (by id) and inserts new ones (no id),
3. renumbers `position` 1..N in the order given,
4. returns the old step set, which the client keeps for Undo.

This avoids leaving positions half-renumbered when one of many separate updates fails.

## 5. Admin UI (`humor-admin`)

### 5.1 Layout (`app/prompt-chains/page.tsx`)
Today the page is one long scroll: the mix table, then each chain's steps as read-only `<pre>` blocks.

New layout:
- **Header row:** page title, the lede, and a "New chain" button (optional, see open questions).
- **Two-column body** on desktop, stacked on mobile:
  - **Left: chain list.** One card per chain: name, Active/Inactive badge, weight, share of drops, requests so far. Clicking a card selects that chain (`?chain=<id>` in the URL so it can be linked).
  - **Right: editor for the selected chain** (§5.2), with an **assembled prompt preview** under it: the steps joined the way `buildBoothPrompt` joins them, with a sample persona filled in.
- **Mix panel:** stays its own panel above the list or as a tab. Weights are edited inline, with live share percentages as you type.
- **Personas:** a new route `app/personas/page.tsx` with a link in `admin-nav.tsx`.

### 5.2 Step editor (client component `app/prompt-chains/step-editor.tsx`)
- Each step is a row with a drag handle, title input, template textarea (auto-grow), up/down buttons and a delete button.
- An **Add step** button at the bottom, plus "insert below" on each row.
- The editor holds a **draft**. Dirty state shows as "Unsaved changes" with a count, and Save / Discard buttons. A `beforeunload` guard warns before leaving with unsaved changes.
- **Save** calls the `saveChainSteps` server action, which calls the RPC. Validation: at least 1 step, title 1–80 characters, template not empty.
- Drag and drop: use `@dnd-kit/sortable` (accessible, works with a keyboard), or port the reorder code from `prompt-chain-tool` if it already handles this.
- Template variables: document the placeholders the booth fills (for example `{theme}`, `{context}`, and new `{persona.name}`, `{persona.summary}`, `{persona.goal}`, `{persona.pain_point}`) in a help popover next to the textarea.

### 5.3 Persona admin (`app/personas/`)
- A list of personas with name, summary, active toggle and the number of requests that used each one.
- Create/edit in a drawer or inline form with name, summary, goal and pain point. Show character counters for name and summary, since guests see those.
- Delete is a soft delete (`is_active = false`) by default. Hard delete only when no requests use the persona.
- Seed 4–6 starter personas so there's variety from day one (drafts to be written; see open questions).

### 5.4 Feedback UX (applies everywhere)
- Add a **toast system** (`app/toast.tsx`, client) mounted in `shell.tsx`. Keep the existing `?msg=` / `?err=` banners as a no-JS fallback.
- **Optimistic updates** with React `useOptimistic` + `useTransition` for: mix weights, persona active toggle, persona create/edit, and step save.
- **Undo:** after a successful action, the toast shows "Saved · Undo" for about 8 seconds. Undo calls the inverse action with the previous state (the old step set returned by the RPC, the old weights, the old persona row).
- **Failure:** roll back the optimistic state and show an error toast with the server message. The draft stays, so nothing typed is lost.
- **Show the effect:** saved rows briefly highlight. Mix saves say what changes for drops, for example "Next drop: 60% Roast, 40% Wholesome". Step saves update the assembled prompt preview in place.
- Buttons show a pending state (spinner + disabled) while a request runs, so double submits can't happen.

## 6. Booth changes (`Humor-Project-week1`)

- **Persona picker** before generation: cards showing each active persona's name and summary (from `personas_public`). This is a required choice. Options for a "Surprise me" card are listed in the open questions.
- `buildBoothPrompt(supabase, { theme, context, personaId })`:
  - loads the persona's full fields on the server (with the service role, or an RPC that returns them for one id; they are never sent to the client),
  - fills `{persona.*}` placeholders in the chain steps, and if a chain has none, adds a short persona context block before the joined steps,
  - returns the final prompt string.
- `logGenerationRequest` also stores `persona_id` and `prompt_snapshot`.
- The booth result shows the persona label ("Written for Dana: grad student who…").

The admin's `lib/prompt-chain.ts` should stay in step with the booth's. Note in both files that the other copy exists, or move the logic to an RPC later.

## 7. Acceptance criteria

**Step editing**
- [ ] An admin can edit a step's title and template, add a step anywhere, delete a step, drag to reorder, and save. After a reload the saved order and text are there.
- [ ] Reordering works with the keyboard alone (up/down buttons or dnd-kit keyboard sensor).
- [ ] Saving renumbers positions to 1..N with no gaps or duplicates, in one transaction.
- [ ] Leaving with unsaved changes asks for confirmation.
- [ ] Undo after a save puts the previous steps back.

**Feedback**
- [ ] Every mutating action (mix save, step save, persona create/edit/toggle) gives a success toast within 300 ms (optimistic) and a confirmed state once the server responds.
- [ ] A failed action rolls back the UI and shows the server error. Typed drafts are not lost.
- [ ] The no-JS fallback still works through `?msg=` / `?err=`.

**Personas**
- [ ] An admin can create, edit, deactivate and (when unused) delete personas with name, summary, goal and pain point.
- [ ] At least 4 seeded personas exist.
- [ ] Booth guests see only active personas, and only name + summary. `goal` and `pain_point` never appear in client payloads (check the network tab).
- [ ] A guest's persona pick changes the prompt. `generation_requests.prompt_snapshot` shows the persona context and `persona_id` is set.

**Mix**
- [ ] The weighted mix works as before. Share percentages update live while typing.

**Layout**
- [ ] The page is usable at 375 px wide and at desktop width. No horizontal scroll except inside code blocks.

## 8. Build order

1. Create branch `feature/chain-editor` in `humor-admin`.
2. Migration: `personas`, `personas_public` view, `generation_requests` columns, `save_chain_steps` RPC, RLS. Apply to the Supabase project (confirm first: the booth uses the same database).
3. Toast + optimistic helpers in `humor-admin`. Apply them to the existing mix form first; it's the smallest proof of the feedback pattern.
4. Step editor + server action + Undo.
5. Layout rework of `/prompt-chains` (chain list, editor pane, prompt preview).
6. Persona admin pages + seed data.
7. Booth: persona picker, prompt injection, snapshot logging (on its own branch in `Humor-Project-week1`).
8. Deploy previews for both apps, test the full flow, and record the commit-specific Vercel URL for the next video submission.

## 9. Ties to the course assignment

The Week 11 video assignment asks for a specific consumer persona, a demonstrated improvement, and how PM feedback shaped it. This iteration gives that material directly:
- personas are real objects in the app, so the walkthrough persona can be one of them,
- the before/after story: read-only steps and silent saves became an editable chain with visible confirmations,
- the PM connection: each item in §1 maps to a line of the PM's feedback.

## 10. Open questions

1. **Surprise me:** should the booth picker offer a random persona option, or must the guest always choose?
2. **Starter personas:** which 4–6 target users? (For example: a grad student unwinding after a deadline, a parent looking for clean jokes, a meme-literate Gen Z user, an office worker at a team event.)
3. **Chain CRUD:** the PM asked about steps. Should admins also be able to create, rename, deactivate or delete whole chains in this iteration?
4. **Persona-specific chains:** should a persona ever restrict which chains it can use, or does every persona work with every chain?
5. **Undo window:** is 8 seconds right, and should Undo also be available from a "recent changes" list after the toast is gone?
6. **Shared prompt logic:** keep two copies of `lib/prompt-chain.ts` (admin and booth), or move prompt assembly into a Postgres RPC both apps call?
