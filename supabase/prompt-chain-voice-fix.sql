-- Voice fix for the seeded prompt chains. Run after llm-and-access.sql.
-- The old Task step had the model speak as the object in the photo ("I'm the everything bagel"),
-- which reads as odd. Captions are now short, natural, third-person observations. No "I", "me", "my", "we", "us".
-- Changes: prompt_chain_steps (Task and Rules) and generation_examples (captions). Nothing else.

update public.prompt_chain_steps s
   set template = 'Look at the photo. Pick the most interesting thing in it (an object, an animal, a place, a snack) and write {{count}} short, deadpan captions that treat it as if it has a secret. Write in the third person, about the thing itself.'
  from public.prompt_chains c
 where s.chain_id = c.id and c.name = 'Confession booth' and s.title = 'Task';

update public.prompt_chain_steps s
   set template = 'Look at the photo. Pick the most interesting thing in it and write {{count}} short captions about how it feels to be new in New York, as if from someone who just moved from a small Midwestern town. Write in the third person and tie each one to something in the photo.'
  from public.prompt_chains c
 where s.chain_id = c.id and c.name = 'New in town' and s.title = 'Task';

update public.prompt_chain_steps s
   set template = E'Rules:\n- One or two sentences each, under 140 characters.\n- Be specific to what is actually in the photo. Dry, deadpan, chronically online. No hashtags, no emoji.\n- Write in the third person. Never use I, me, my, we or us.\n- Give each caption a different mood from: {{moods}}. Only use food-crime if there is food or drink in the photo.\n- If there are people in the photo, never comment on their bodies, faces, clothes, race, gender or age. Describe the place or the moment instead.\n- Keep it PG-13.'
  from public.prompt_chains c
 where s.chain_id = c.id and c.name = 'Confession booth' and s.title = 'Rules';

update public.prompt_chain_steps s
   set template = E'Rules:\n- One or two sentences each, under 140 characters.\n- Be specific to what is actually in the photo. Earnest on the surface, a little unhinged underneath. No hashtags, no emoji.\n- Write in the third person. Never use I, me, my, we or us.\n- Give each caption a different mood from: {{moods}}. Only use food-crime if there is food or drink in the photo.\n- If there are people in the photo, never comment on their bodies, faces, clothes, race, gender or age. Describe the place or the moment instead.\n- Keep it PG-13.'
  from public.prompt_chains c
 where s.chain_id = c.id and c.name = 'New in town' and s.title = 'Rules';

update public.generation_examples
   set caption = 'This everything bagel has sat on the lecture hall desk since 9am, and it has heard every excuse for the unfinished problem set.'
 where scene = 'A half-eaten bagel on a lecture hall desk';

update public.generation_examples
   set caption = 'The bodega cat sleeps on the cereal boxes, and nobody has ever been allowed to move it.'
 where scene = 'A cat sleeping on bodega cereal boxes';

update public.generation_examples
   set caption = 'A pigeon from somewhere quiet took the 1 train alone today. Nobody clapped, but it got where it was going.'
 where scene = 'A pigeon on a subway platform';
