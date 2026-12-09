// Turns a chain's step templates into the prompt Claude gets. No server imports, so the admin's
// live preview runs the exact same code as the booth.
// The booth (Humor-Project-week1/lib/prompt-chain.ts) builds prompts with the same rules; keep them in step.

// Placeholders a step template can use, with what they're filled with. Shown in the editor's help.
export const PLACEHOLDERS: { key: string; meaning: string }[] = [
  { key: "count", meaning: "How many captions to write" },
  { key: "moods", meaning: "The allowed moods, comma-separated" },
  { key: "theme", meaning: "Today's theme" },
  { key: "context", meaning: "What the guest typed about the photo (optional)" },
  { key: "terms", meaning: "Active campus and city terms (optional)" },
  { key: "examples", meaning: "Few-shot caption examples (optional)" },
];

// A step that needs one of these and finds it empty is left out entirely.
const OPTIONAL = ["context", "terms", "examples"];

// Fills {{key}} placeholders and joins the steps.
export function assemblePrompt(templates: string[], values: Record<string, string>) {
  return templates
    .filter((t) => !OPTIONAL.some((key) => t.includes(`{{${key}}}`) && !values[key]))
    .map((t) => t.replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key] ?? ""))
    .join("\n\n");
}
