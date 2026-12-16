-- Rename: The Confession Booth is now Babble. Run after llm-and-access.sql.
-- Rewrites the app name inside every stored prompt chain step (the seeded Role steps say
-- "You are the Photo Booth at The Confession Booth, ..."), including any chain an admin made from them.
-- The chain named 'Confession booth' keeps its name: it is a voice, and prompt-chain-voice-fix.sql matches on it.
-- Changes: prompt_chain_steps.template only. Safe to run twice.

update public.prompt_chain_steps
   set template = replace(template, 'The Confession Booth', 'Babble')
 where template like '%The Confession Booth%';

-- Check: should return no rows.
select s.id, c.name as chain, s.title, s.template
  from public.prompt_chain_steps s
  join public.prompt_chains c on c.id = s.chain_id
 where s.template ilike '%confession booth%';
