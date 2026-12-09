"use client";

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
export function ChainWorkspace({
  chains,
  selected,
  dirty,
  onSelect,
  onDirtyChange,
  preview,
}: {
  chains: WorkspaceChain[];
  selected: number | null;
  dirty: boolean;
  onSelect: (id: number) => void;
  onDirtyChange: (dirty: boolean) => void;
  preview: PreviewData;
}) {
  const chain = chains.find((c) => c.id === selected) ?? chains[0] ?? null;

  if (chains.length === 0) return <p className="panel muted">No prompt chains yet. Add one with “New chain” above.</p>;

  return (
    <div className="workspace">
      <nav className="chain-list" aria-label="Prompt chains">
        <p className="eyebrow">Chains</p>
        <ul>
          {chains.map((c) => (
            <li key={c.id}>
              <button type="button" className="chain-card" aria-current={c.id === chain?.id ? "true" : undefined} onClick={() => onSelect(c.id)}>
                <span className="chain-card-name">
                  {c.name}
                  {c.id === chain?.id && dirty && <span className="dot" title="Unsaved changes" aria-label="Unsaved changes" />}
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
          <StepEditor key={chain.id} chainId={chain.id} chainName={chain.name} steps={chain.steps} preview={preview} onDirtyChange={onDirtyChange} />
        </section>
      )}
    </div>
  );
}
