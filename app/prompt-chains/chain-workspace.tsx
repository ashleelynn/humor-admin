"use client";

import { useCallback, useState } from "react";
import type { SavedStep } from "./actions";
import { type PreviewData, StepEditor } from "./step-editor";

export type WorkspaceChain = {
  id: number;
  name: string;
  description: string | null;
  is_active: boolean;
  share: number;
  requests: number;
  steps: SavedStep[];
};

// Chain list on the left, the selected chain's editor on the right.
export function ChainWorkspace({ chains, initialId, preview }: { chains: WorkspaceChain[]; initialId: number | null; preview: PreviewData }) {
  const [selected, setSelected] = useState<number | null>(initialId ?? chains[0]?.id ?? null);
  const [dirty, setDirty] = useState(false);
  const onDirtyChange = useCallback((d: boolean) => setDirty(d), []);
  const chain = chains.find((c) => c.id === selected) ?? null;

  function pick(id: number) {
    if (id === selected) return;
    if (dirty && !window.confirm("You have unsaved step changes. Leave this chain and lose them?")) return;
    setSelected(id);
    setDirty(false);
    const url = new URL(window.location.href);
    url.searchParams.set("chain", String(id));
    window.history.replaceState(null, "", url);
  }

  if (chains.length === 0) return <p className="panel muted">No prompt chains yet.</p>;

  return (
    <div className="workspace">
      <nav className="chain-list" aria-label="Prompt chains">
        <p className="eyebrow">Chains</p>
        <ul>
          {chains.map((c) => (
            <li key={c.id}>
              <button type="button" className="chain-card" aria-current={c.id === selected ? "true" : undefined} onClick={() => pick(c.id)}>
                <span className="chain-card-name">
                  {c.name}
                  {c.id === selected && dirty && (
                    <span className="dot" title="Unsaved changes" aria-label="Unsaved changes" />
                  )}
                </span>
                <span className="chain-card-meta">
                  {c.is_active ? <span className="pill is-on">Active</span> : <span className="pill">Inactive</span>}
                  <span>{c.steps.length} steps</span>
                  <span>{c.is_active ? `${c.share}% of drops` : "Not in the mix"}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {chain && (
        <section className="panel editor-panel" aria-labelledby="editor-title">
          <div>
            <p className="eyebrow">
              Chain #{chain.id} · {chain.requests.toLocaleString()} requests so far
            </p>
            <h2 id="editor-title">{chain.name}</h2>
            {chain.description && <p className="muted">{chain.description}</p>}
          </div>
          <StepEditor
            key={chain.id}
            chainId={chain.id}
            chainName={chain.name}
            steps={chain.steps}
            preview={preview}
            onDirtyChange={onDirtyChange}
          />
        </section>
      )}
    </div>
  );
}
