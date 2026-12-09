-- Chain editor + user personas. Run after llm-and-access.sql.
--   * personas: target consumers the booth writes for. Guests pick one; admins manage them.
--   * generation_requests.persona_id: which persona a drop was written for.
--     (generation_requests.prompt already stores the exact prompt sent, so edits never rewrite history.)
--   * save_chain_steps(): edit, add, remove and reorder a chain's steps in one transaction.

-- ---------------------------------------------------------------- personas
create table public.personas (
  id bigint generated always as identity primary key,
  name text not null unique check (char_length(name) between 1 and 60),
  summary text not null check (char_length(summary) between 1 and 200),
  goal text not null check (char_length(goal) between 1 and 400),
  pain_point text not null check (char_length(pain_point) between 1 and 400),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.personas enable row level security;
revoke all on public.personas from anon, authenticated;
grant select on public.personas to authenticated;
grant insert, update, delete on public.personas to authenticated;

create policy "Booth reads active personas" on public.personas for select to authenticated
  using (is_active or (select public.is_superadmin()));
create policy "Superadmins add" on public.personas for insert to authenticated
  with check ((select public.is_superadmin()));
create policy "Superadmins edit" on public.personas for update to authenticated
  using ((select public.is_superadmin())) with check ((select public.is_superadmin()));
create policy "Superadmins delete" on public.personas for delete to authenticated
  using ((select public.is_superadmin()));

-- ---------------------------------------------------------------- request log: persona
alter table public.generation_requests
  add column persona_id bigint references public.personas (id) on delete set null;
create index generation_requests_persona_id on public.generation_requests (persona_id);

-- Same as before plus p_persona_id. It defaults to null, so a booth that doesn't send it keeps working.
drop function public.record_generation_request(bigint, bigint, bigint, text, text, text, text, text, int, jsonb);
create function public.record_generation_request(
  p_chain_id bigint,
  p_model_id bigint,
  p_generation_id bigint,
  p_theme text,
  p_context text,
  p_prompt text,
  p_status text,
  p_error text,
  p_duration_ms int,
  p_response jsonb,
  p_persona_id bigint default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  rid bigint;
begin
  if me is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if p_generation_id is not null and not exists (
    select 1 from public.generations g where g.id = p_generation_id and g.user_id = me
  ) then
    raise exception 'Not your drop' using errcode = '42501';
  end if;
  if (select count(*) from public.generation_requests r
      where r.user_id = me and r.created_at > now() - interval '1 day') >= 50 then
    raise exception 'Too many requests today' using errcode = '54000';
  end if;

  insert into public.generation_requests
    (user_id, generation_id, chain_id, model_id, persona_id, theme, context, prompt, status, error, duration_ms)
  values
    (me, p_generation_id, p_chain_id, p_model_id,
     (select p.id from public.personas p where p.id = p_persona_id),
     left(p_theme, 80), left(p_context, 120), left(p_prompt, 20000),
     case when p_status = 'succeeded' then 'succeeded' else 'failed' end, left(p_error, 500), p_duration_ms)
  returning id into rid;

  if p_response is not null then
    insert into public.llm_responses (request_id, model, stop_reason, input_tokens, output_tokens, raw_text)
    values (
      rid,
      left(p_response ->> 'model', 100),
      left(p_response ->> 'stop_reason', 40),
      (p_response ->> 'input_tokens')::int,
      (p_response ->> 'output_tokens')::int,
      left(p_response ->> 'raw_text', 20000)
    );
  end if;
  return rid;
end;
$$;
revoke execute on function public.record_generation_request(bigint, bigint, bigint, text, text, text, text, text, int, jsonb, bigint) from public, anon;
grant execute on function public.record_generation_request(bigint, bigint, bigint, text, text, text, text, text, int, jsonb, bigint) to authenticated;

-- ---------------------------------------------------------------- saving a chain's steps
-- Renumbering 1..N would briefly collide with the unique (chain_id, position) rule, so check it at commit.
alter table public.prompt_chain_steps drop constraint prompt_chain_steps_chain_id_position_key;
alter table public.prompt_chain_steps
  add constraint prompt_chain_steps_chain_id_position_key unique (chain_id, position) deferrable initially immediate;

-- p_steps: [{ "id": 12 | null, "title": "...", "template": "..." }, ...] in the order to save.
-- A step whose id belongs to this chain is updated; any other is inserted; steps left out are deleted.
-- Returns the steps as they were before the save, so the admin can undo.
create function public.save_chain_steps(p_chain_id bigint, p_steps jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  previous jsonb;
  step jsonb;
  pos int := 0;
  sid bigint;
begin
  if not public.is_superadmin() then
    raise exception 'Only superadmins can edit prompt chains' using errcode = '42501';
  end if;
  if not exists (select 1 from public.prompt_chains c where c.id = p_chain_id) then
    raise exception 'That chain no longer exists' using errcode = 'P0002';
  end if;
  if jsonb_typeof(p_steps) <> 'array' or jsonb_array_length(p_steps) = 0 then
    raise exception 'A chain needs at least one step' using errcode = '22023';
  end if;
  if jsonb_array_length(p_steps) > 50 then
    raise exception 'A chain can have at most 50 steps' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'template', s.template) order by s.position), '[]'::jsonb)
    into previous
    from public.prompt_chain_steps s where s.chain_id = p_chain_id;

  set constraints public.prompt_chain_steps_chain_id_position_key deferred;

  delete from public.prompt_chain_steps s
   where s.chain_id = p_chain_id
     and s.id not in (
       select (e ->> 'id')::bigint from jsonb_array_elements(p_steps) e where e ->> 'id' is not null
     );

  for step in select value from jsonb_array_elements(p_steps) loop
    pos := pos + 1;
    sid := null;
    if step ->> 'id' is not null then
      update public.prompt_chain_steps s
         set position = pos, title = trim(step ->> 'title'), template = step ->> 'template'
       where s.id = (step ->> 'id')::bigint and s.chain_id = p_chain_id
      returning s.id into sid;
    end if;
    if sid is null then
      insert into public.prompt_chain_steps (chain_id, position, title, template)
      values (p_chain_id, pos, trim(step ->> 'title'), step ->> 'template');
    end if;
  end loop;

  return previous;
end;
$$;
revoke execute on function public.save_chain_steps(bigint, jsonb) from public, anon;
grant execute on function public.save_chain_steps(bigint, jsonb) to authenticated;

-- Superadmin insert/update/delete on prompt_chain_steps (grants + "Superadmins add/edit/delete" policies)
-- already exist from supabase/prompt-chain-tool.sql, so save_chain_steps (security invoker) can use them.

-- ---------------------------------------------------------------- starter personas
insert into public.personas (name, summary, goal, pain_point) values
  ('Maya, the deadline survivor',
   'Grad student, 26, just submitted a thesis chapter at 3am.',
   'Wants a quick laugh about the absurdity of campus life before going back to work.',
   'Most humor apps feel generic; nothing gets the specific misery of Butler Library at 2am.'),
  ('Theo, the group-chat comedian',
   'Sophomore, 19, the one who always posts first in the friend group chat.',
   'Wants captions sharp enough to screenshot and send so he looks funny.',
   'Writing a caption from scratch takes too long and the moment passes.'),
  ('Priya, the wholesome sharer',
   'Junior, 20, posts cozy dorm photos and dining hall finds.',
   'Wants warm, clever captions she''d be happy for her parents to see.',
   'AI humor often goes mean or crude, so she doesn''t trust it with her photos.'),
  ('Marcus, the new-in-town transfer',
   'Transfer student, 21, still learning the city and campus lore.',
   'Wants to feel like an insider by getting the local jokes and references.',
   'Inside jokes about campus and NYC go over his head, so he feels left out.'),
  ('Dana, the burned-out TA',
   'PhD candidate, 29, teaches two sections and grades at midnight.',
   'Wants dry, deadpan humor that matches how tired she is.',
   'Upbeat, try-hard jokes make her feel worse, not better.');
