import { requireAdmin } from "@/lib/admin";
import { Shell } from "../shell";
import type { SavedStep } from "./actions";
import type { WorkspaceChain } from "./chain-workspace";
import { PromptChainsClient } from "./prompt-chains-client";
import type { PreviewData } from "./step-editor";

export const dynamic = "force-dynamic";

type Chain = { id: number; name: string; description: string | null; is_active: boolean; generation_requests: { count: number }[] };
type Step = SavedStep & { chain_id: number };
type Mix = { chain_id: number; weight: number };

// READ chains, steps and the mix; edit the mix and each chain's steps.
export default async function PromptChainsPage({ searchParams }: { searchParams: Promise<{ chain?: string }> }) {
  const { supabase, user } = await requireAdmin();
  const { chain } = await searchParams;
  const [cRes, sRes, mRes, tRes, eRes] = await Promise.all([
    // generation_requests(count): the database counts each chain's requests instead of sending every row.
    supabase.from("prompt_chains").select("id, name, description, is_active, generation_requests(count)").order("id"),
    supabase.from("prompt_chain_steps").select("id, chain_id, position, title, template").order("position"),
    supabase.from("prompt_chain_mix").select("chain_id, weight"),
    supabase.from("terms").select("term, definition").eq("is_active", true).order("term"),
    supabase.from("generation_examples").select("chain_id, scene, mood, caption").eq("is_active", true),
  ]);
  const chains = (cRes.data ?? []) as Chain[];
  const steps = (sRes.data ?? []) as Step[];
  const weights = new Map(((mRes.data ?? []) as Mix[]).map((m) => [m.chain_id, m.weight]));
  const used = new Map(chains.map((c) => [c.id, c.generation_requests[0]?.count ?? 0]));
  const total = chains.filter((c) => c.is_active).reduce((s, c) => s + (weights.get(c.id) ?? 0), 0);
  const error = cRes.error?.message ?? sRes.error?.message ?? mRes.error?.message;

  const workspace: WorkspaceChain[] = chains.map(({ generation_requests: _, ...c }) => ({
    ...c,
    share: c.is_active && total > 0 ? Math.round(((weights.get(c.id) ?? 0) / total) * 100) : 0,
    requests: used.get(c.id) ?? 0,
    steps: steps.filter((s) => s.chain_id === c.id).map(({ id, position, title, template }) => ({ id, position, title, template })),
  }));
  const preview: PreviewData = {
    terms: (tRes.data ?? []).map((t) => `- ${t.term}: ${t.definition}`).join("\n"),
    termList: (tRes.data ?? []).map((t) => ({ term: t.term as string, definition: t.definition as string })),
    examples: (eRes.data ?? []).map((e) => ({ chain_id: e.chain_id, line: `- Photo: ${e.scene} (${e.mood}) → "${e.caption}"` })),
  };
  const requested = Number(chain);

  return (
    <Shell
      email={user.email ?? ""}
      title="Prompt chains"
      wide
      lede="Each drop picks one active chain at random, weighted by the mix, and joins its steps into the prompt Claude gets."
    >
      {error && <p className="notice is-error">{error}</p>}

      <PromptChainsClient
        mixChains={chains.map((c) => ({ id: c.id, name: c.name, is_active: c.is_active, weight: weights.get(c.id) ?? 0, requests: used.get(c.id) ?? 0 }))}
        chains={workspace}
        initialId={chains.some((c) => c.id === requested) ? requested : null}
        preview={preview}
      />
    </Shell>
  );
}
