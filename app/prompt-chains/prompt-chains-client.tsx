"use client";

import { useCallback, useState } from "react";
import { ChainWorkspace, type WorkspaceChain } from "./chain-workspace";
import { type MixChain, MixEditor } from "./mix-editor";
import type { PreviewData } from "./step-editor";

// Holds which chain is open, so the mix panel's "New chain" can open the chain it just made.
export function PromptChainsClient({
  mixChains,
  chains,
  initialId,
  preview,
}: {
  mixChains: MixChain[];
  chains: WorkspaceChain[];
  initialId: number | null;
  preview: PreviewData;
}) {
  const [selected, setSelected] = useState<number | null>(initialId ?? chains[0]?.id ?? null);
  const [dirty, setDirty] = useState(false);
  const onDirtyChange = useCallback((d: boolean) => setDirty(d), []);

  // Returns false if the admin chose to keep unsaved step edits instead.
  const select = useCallback(
    (id: number, { force = false } = {}) => {
      if (id === selected) return true;
      if (!force && dirty && !window.confirm("You have unsaved step changes. Leave this chain and lose them?")) return false;
      setSelected(id);
      setDirty(false);
      const url = new URL(window.location.href);
      url.searchParams.set("chain", String(id));
      window.history.replaceState(null, "", url);
      return true;
    },
    [selected, dirty],
  );

  return (
    <>
      <MixEditor chains={mixChains} allChains={chains} hasUnsavedSteps={dirty} onCreated={(id) => select(id, { force: true })} />
      <ChainWorkspace
        chains={chains}
        selected={selected}
        dirty={dirty}
        onSelect={(id) => select(id)}
        onDirtyChange={onDirtyChange}
        preview={preview}
      />
    </>
  );
}
