"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";

export type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
export type StepDraft = { id: number | null; title: string; template: string };
export type SavedStep = { id: number; position: number; title: string; template: string };

// UPDATE the prompt chain mix: one weight per chain. Returns the weights as they were, for Undo.
export async function saveMix(weights: Record<number, number>): Promise<Result<Record<number, number>>> {
  const { supabase } = await requireAdmin();
  const entries = Object.entries(weights).map(([id, w]) => ({ chainId: Number(id), weight: Number(w) }));
  if (entries.some((e) => !Number.isInteger(e.weight) || e.weight < 0 || e.weight > 100)) {
    return { ok: false, error: "Weights must be whole numbers from 0 to 100." };
  }

  const { data: before, error: readError } = await supabase.from("prompt_chain_mix").select("chain_id, weight");
  if (readError) return { ok: false, error: readError.message };
  const previous = Object.fromEntries((before ?? []).map((m) => [m.chain_id as number, m.weight as number]));

  for (const e of entries) {
    if (previous[e.chainId] === e.weight) continue;
    const { error } = await supabase
      .from("prompt_chain_mix")
      .update({ weight: e.weight, updated_at: new Date().toISOString() })
      .eq("chain_id", e.chainId);
    if (error) return { ok: false, error: error.message };
  }

  revalidatePath("/prompt-chains");
  return { ok: true, data: previous };
}

// Edit, add, remove and reorder a chain's steps in one transaction (see save_chain_steps in
// supabase/chain-editor-personas.sql). Returns the saved steps and the previous ones, for Undo.
export async function saveChainSteps(
  chainId: number,
  steps: StepDraft[],
): Promise<Result<{ saved: SavedStep[]; previous: StepDraft[] }>> {
  const { supabase } = await requireAdmin();

  const problem = validateSteps(steps);
  if (problem) return { ok: false, error: problem };

  const payload = steps.map((s) => ({ id: s.id, title: s.title.trim(), template: s.template }));
  const { data: previous, error } = await supabase.rpc("save_chain_steps", { p_chain_id: chainId, p_steps: payload });
  if (error) return { ok: false, error: error.message };

  const { data: saved, error: readError } = await supabase
    .from("prompt_chain_steps")
    .select("id, position, title, template")
    .eq("chain_id", chainId)
    .order("position");
  if (readError) return { ok: false, error: readError.message };

  revalidatePath("/prompt-chains");
  return { ok: true, data: { saved: (saved ?? []) as SavedStep[], previous: (previous ?? []) as StepDraft[] } };
}

function validateSteps(steps: StepDraft[]) {
  if (steps.length === 0) return "A chain needs at least one step.";
  if (steps.length > 50) return "A chain can have at most 50 steps.";
  for (const [i, s] of steps.entries()) {
    const n = i + 1;
    if (!s.title.trim()) return `Step ${n} needs a title.`;
    if (s.title.trim().length > 80) return `Step ${n}'s title is over 80 characters.`;
    if (!s.template.trim()) return `Step ${n} needs prompt text.`;
    if (s.template.length > 2000) return `Step ${n}'s prompt is over 2,000 characters.`;
  }
  return null;
}
