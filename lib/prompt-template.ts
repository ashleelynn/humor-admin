// Turns a chain's step templates into the prompt Claude gets. No server imports, so the admin's
// live preview runs the exact same code as the booth.
// Keep in step with Humor-Project-week1/lib/prompt-template.ts.

export type PersonaContext = { name: string; summary: string; goal: string; pain_point: string };

// Placeholders a step template can use, with what they're filled with. Shown in the editor's help.
export const PLACEHOLDERS: { key: string; meaning: string }[] = [
  { key: "count", meaning: "How many captions to write" },
  { key: "moods", meaning: "The allowed moods, comma-separated" },
  { key: "theme", meaning: "Today's theme" },
  { key: "context", meaning: "What the guest typed about the photo (optional)" },
  { key: "terms", meaning: "Active campus and city terms (optional)" },
  { key: "examples", meaning: "Few-shot caption examples (optional)" },
  { key: "persona", meaning: "Who the guest is: name, summary, goal, pain point (optional)" },
];

// A step that needs one of these and finds it empty is left out entirely.
const OPTIONAL = ["context", "terms", "examples", "persona"];

export function personaBlock(p: PersonaContext | null) {
  if (!p) return "";
  return [
    `Write for this person: ${p.name}, ${p.summary}`,
    `What they want: ${p.goal}`,
    `What frustrates them: ${p.pain_point}`,
  ].join("\n");
}

// Fills {{key}} placeholders and joins the steps. If a persona is given but no step uses {{persona}},
// the persona block goes first so every chain still writes for the guest's pick.
export function assemblePrompt(templates: string[], values: Record<string, string>) {
  const parts = templates
    .filter((t) => !OPTIONAL.some((key) => t.includes(`{{${key}}}`) && !values[key]))
    .map((t) => t.replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key] ?? ""));
  if (values.persona && !templates.some((t) => t.includes("{{persona}}"))) parts.unshift(values.persona);
  return parts.join("\n\n");
}
