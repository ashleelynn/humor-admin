-- Remove personas (added by chain-editor-personas.sql). Run after it.
-- Drops the personas table and generation_requests.persona_id. Prompts already logged keep their full text.
-- save_chain_steps() and the deferrable step-order rule stay: the chain editor still uses them.

-- The logger goes back to its original 10 arguments, without p_persona_id.
drop function public.record_generation_request(bigint, bigint, bigint, text, text, text, text, text, int, jsonb, bigint);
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
  p_response jsonb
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
    (user_id, generation_id, chain_id, model_id, theme, context, prompt, status, error, duration_ms)
  values
    (me, p_generation_id, p_chain_id, p_model_id, left(p_theme, 80), left(p_context, 120), left(p_prompt, 20000),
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
revoke execute on function public.record_generation_request(bigint, bigint, bigint, text, text, text, text, text, int, jsonb) from public, anon;
grant execute on function public.record_generation_request(bigint, bigint, bigint, text, text, text, text, text, int, jsonb) to authenticated;

drop index if exists public.generation_requests_persona_id;
alter table public.generation_requests drop column persona_id;
drop table public.personas;
