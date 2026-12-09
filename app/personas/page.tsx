import { requireAdmin } from "@/lib/admin";
import { Shell } from "../shell";
import type { Persona } from "./actions";
import { PersonaManager } from "./persona-manager";

export const dynamic = "force-dynamic";

// READ personas; create, edit, turn on/off and delete them.
export default async function PersonasPage() {
  const { supabase, user } = await requireAdmin();
  const [pRes, rRes] = await Promise.all([
    supabase.from("personas").select("id, name, summary, goal, pain_point, is_active").order("id"),
    supabase.from("generation_requests").select("persona_id").not("persona_id", "is", null),
  ]);
  const uses: Record<number, number> = {};
  for (const r of (rRes.data ?? []) as { persona_id: number }[]) uses[r.persona_id] = (uses[r.persona_id] ?? 0) + 1;

  return (
    <Shell
      email={user.email ?? ""}
      title="Personas"
      lede="The people the booth writes for. Guests pick one before a drop; its goal and pain point are woven into the prompt so the captions fit them."
    >
      {pRes.error && (
        <p className="notice is-error">
          {pRes.error.message}
          {(pRes.error.code === "42P01" || pRes.error.code === "PGRST205") && " Run supabase/chain-editor-personas.sql first."}
        </p>
      )}
      <PersonaManager initial={(pRes.data ?? []) as Persona[]} uses={uses} />
    </Shell>
  );
}
