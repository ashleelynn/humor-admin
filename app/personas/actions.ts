"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";

export type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
export type PersonaInput = { name: string; summary: string; goal: string; pain_point: string };
export type Persona = PersonaInput & { id: number; is_active: boolean };

const LIMITS: Record<keyof PersonaInput, [string, number]> = {
  name: ["Name", 60],
  summary: ["Summary", 200],
  goal: ["Goal", 400],
  pain_point: ["Pain point", 400],
};
const COLUMNS = "id, name, summary, goal, pain_point, is_active";

function clean(input: PersonaInput): PersonaInput | string {
  const out = {} as PersonaInput;
  for (const key of Object.keys(LIMITS) as (keyof PersonaInput)[]) {
    const [label, max] = LIMITS[key];
    const v = (input[key] ?? "").trim();
    if (!v) return `${label} is required.`;
    if (v.length > max) return `${label} must be ${max} characters or fewer.`;
    out[key] = v;
  }
  return out;
}

function friendly(message: string) {
  return /personas_name_key|duplicate key/.test(message) ? "A persona with that name already exists." : message;
}

// CREATE (no id) or UPDATE (id) a persona. Returns the saved row and, for an update, the row before.
export async function savePersona(id: number | null, input: PersonaInput): Promise<Result<{ persona: Persona; previous: Persona | null }>> {
  const { supabase } = await requireAdmin();
  const values = clean(input);
  if (typeof values === "string") return { ok: false, error: values };

  let previous: Persona | null = null;
  if (id !== null) {
    const { data, error } = await supabase.from("personas").select(COLUMNS).eq("id", id).single();
    if (error) return { ok: false, error: error.message };
    previous = data as Persona;
  }

  const query =
    id === null
      ? supabase.from("personas").insert(values).select(COLUMNS).single()
      : supabase.from("personas").update({ ...values, updated_at: new Date().toISOString() }).eq("id", id).select(COLUMNS).single();
  const { data, error } = await query;
  if (error) return { ok: false, error: friendly(error.message) };

  revalidatePath("/personas");
  revalidatePath("/prompt-chains");
  return { ok: true, data: { persona: data as Persona, previous } };
}

// Turn a persona on or off for guests without losing it.
export async function setPersonaActive(id: number, active: boolean): Promise<Result> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("personas").update({ is_active: active, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/personas");
  revalidatePath("/prompt-chains");
  return { ok: true, data: undefined };
}

// DELETE a persona that no drop has used. Used ones can only be turned off, so history keeps its label.
export async function deletePersona(id: number): Promise<Result<Persona>> {
  const { supabase } = await requireAdmin();
  const { count, error: countError } = await supabase.from("generation_requests").select("id", { count: "exact", head: true }).eq("persona_id", id);
  if (countError) return { ok: false, error: countError.message };
  if ((count ?? 0) > 0) return { ok: false, error: `Used in ${count} drops, so it can't be deleted. Turn it off instead.` };

  const { data, error } = await supabase.from("personas").delete().eq("id", id).select(COLUMNS).single();
  if (error) return { ok: false, error: error.message };
  revalidatePath("/personas");
  revalidatePath("/prompt-chains");
  return { ok: true, data: data as Persona };
}
