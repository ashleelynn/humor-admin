// The admin area's create/read/update/delete tables, described once. The generic page and
// server actions only ever touch the tables and columns listed here; RLS does the rest.
import { MOODS } from "./confessions";

export type FieldType = "text" | "textarea" | "number" | "checkbox" | "select";
export type OptionSource = "chains" | "moods";

export type Field = {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  max?: number;
  min?: number;
  placeholder?: string;
  help?: string;
  lowercase?: boolean;
  options?: OptionSource;
  // For selects: what an empty choice means, if allowed.
  emptyLabel?: string;
  defaultValue?: string | number | boolean;
};

export type Resource = {
  slug: string;
  table: string;
  title: string;
  singular: string;
  lede: string;
  order: { column: string; ascending: boolean };
  // Which field is the row's headline in the list.
  headline: string;
  fields: Field[];
};

export const RESOURCES: Record<string, Resource> = {
  terms: {
    slug: "terms",
    table: "terms",
    title: "Terms",
    singular: "term",
    lede: "Campus and city vocabulary. Active terms are added to every prompt chain step that uses {{terms}}.",
    order: { column: "term", ascending: true },
    headline: "term",
    fields: [
      { name: "term", label: "Term", type: "text", required: true, max: 60, placeholder: "Butler" },
      { name: "definition", label: "Definition", type: "textarea", required: true, max: 280 },
      { name: "is_active", label: "Active", type: "checkbox", defaultValue: true },
    ],
  },
  examples: {
    slug: "examples",
    table: "generation_examples",
    title: "AI generation examples",
    singular: "example",
    lede: "Few-shot examples of the photo booth’s voice. Up to five active ones go into each prompt, for their chain or for every chain.",
    order: { column: "created_at", ascending: false },
    headline: "caption",
    fields: [
      { name: "scene", label: "What’s in the photo", type: "text", required: true, max: 200, placeholder: "A cat asleep on bodega cereal boxes" },
      { name: "caption", label: "Caption", type: "textarea", required: true, max: 280 },
      { name: "mood", label: "Mood", type: "select", required: true, options: "moods" },
      { name: "chain_id", label: "Prompt chain", type: "select", options: "chains", emptyLabel: "Every chain" },
      { name: "is_active", label: "Active", type: "checkbox", defaultValue: true },
    ],
  },
  "signup-domains": {
    slug: "signup-domains",
    table: "allowed_signup_domains",
    title: "Allowed signup domains",
    singular: "domain",
    lede: "New accounts must use one of these email domains (or a subdomain of one). With the list empty, anyone can sign up. Existing accounts are never affected.",
    order: { column: "domain", ascending: true },
    headline: "domain",
    fields: [
      { name: "domain", label: "Domain", type: "text", required: true, max: 100, lowercase: true, placeholder: "columbia.edu" },
      { name: "note", label: "Note", type: "text", max: 200 },
    ],
  },
};

export const MOOD_OPTIONS = MOODS.map((m) => ({ value: m.id, label: m.label }));
