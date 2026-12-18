-- Dec 18: {{count}} is no longer a placeholder admins can use. Babble always writes 3 captions.
-- Ran once on the live database; it changed the Task steps of "Confession booth" (id 2) and "New in town" (id 10).
-- The booth still fills a leftover {{count}} with 3, so older steps keep working.
update prompt_chain_steps
   set template = replace(template, '{{count}}', '3')
 where template like '%{{count}}%';
