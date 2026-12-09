"use client";

import { useState, useTransition } from "react";
import { useToast } from "../toast";
import { saveMix } from "./actions";

export type MixChain = { id: number; name: string; is_active: boolean; weight: number; requests: number };

// Shares of drops each active chain gets with these weights, e.g. { 1: 60, 2: 40 }.
function shares(chains: MixChain[], weights: Record<number, number>) {
  const total = chains.filter((c) => c.is_active).reduce((s, c) => s + (weights[c.id] || 0), 0);
  return Object.fromEntries(
    chains.map((c) => [c.id, c.is_active && total > 0 ? Math.round(((weights[c.id] || 0) / total) * 100) : 0]),
  ) as Record<number, number>;
}

// One line saying what the next drop does, so a save visibly means something.
function effectLine(chains: MixChain[], weights: Record<number, number>) {
  const s = shares(chains, weights);
  const on = chains.filter((c) => s[c.id] > 0).sort((a, b) => s[b.id] - s[a.id]);
  if (on.length === 0) return "No chain is on, so drops use the built-in prompt.";
  return `Next drop: ${on.map((c) => `${s[c.id]}% ${c.name}`).join(", ")}`;
}

export function MixEditor({ chains }: { chains: MixChain[] }) {
  const toast = useToast();
  const initial = Object.fromEntries(chains.map((c) => [c.id, c.weight])) as Record<number, number>;
  const [saved, setSaved] = useState(initial);
  const [weights, setWeights] = useState(initial);
  const [flash, setFlash] = useState<number[]>([]);
  const [pending, start] = useTransition();

  const dirty = chains.some((c) => weights[c.id] !== saved[c.id]);
  const share = shares(chains, weights);
  const invalid = chains.some((c) => !Number.isInteger(weights[c.id]) || weights[c.id] < 0 || weights[c.id] > 100);

  function commit(next: Record<number, number>, prev: Record<number, number>, undoable: boolean) {
    const changed = chains.filter((c) => next[c.id] !== prev[c.id]).map((c) => c.id);
    // Optimistic: show the new weights as saved right away; roll back if the server says no.
    setSaved(next);
    setWeights(next);
    start(async () => {
      const res = await saveMix(next);
      if (!res.ok) {
        setSaved(prev);
        setWeights(prev);
        toast({ kind: "error", text: "Mix not saved", detail: res.error });
        return;
      }
      setFlash(changed);
      setTimeout(() => setFlash([]), 1600);
      if (!undoable) return;
      toast({
        kind: "success",
        text: "Mix saved",
        detail: effectLine(chains, next),
        undo: async () => {
          const back = await saveMix(res.data);
          if (!back.ok) throw new Error(back.error);
          const restored = { ...next, ...res.data };
          setSaved(restored);
          setWeights(restored);
        },
      });
    });
  }

  return (
    <form
      className="panel mix-panel"
      onSubmit={(e) => {
        e.preventDefault();
        if (!invalid && dirty) commit(weights, saved, true);
      }}
    >
      <div className="panel-head">
        <div>
          <h2>Prompt chain mix</h2>
          <p className="muted small">Weights are relative: 70 and 30 means about 70% and 30% of drops. 0 turns a chain off.</p>
        </div>
        <div className="panel-actions">
          {dirty && (
            <button type="button" className="btn ghost small" onClick={() => setWeights(saved)} disabled={pending}>
              Discard
            </button>
          )}
          <button className="btn small" type="submit" disabled={!dirty || invalid || pending}>
            {pending ? "Saving…" : dirty ? "Save mix" : "Saved"}
          </button>
        </div>
      </div>

      <ul className="mix-list">
        {chains.map((c) => (
          <li key={c.id} className={`mix-row${flash.includes(c.id) ? " is-flash" : ""}`}>
            <div className="mix-name">
              <span>{c.name}</span>
              {!c.is_active && <span className="pill">Inactive</span>}
              <span className="muted small">{c.requests.toLocaleString()} requests so far</span>
            </div>
            <label className="mix-weight">
              <span className="sr-only">Weight for {c.name}</span>
              <input
                className="field weight"
                type="number"
                min={0}
                max={100}
                value={Number.isNaN(weights[c.id]) ? "" : weights[c.id]}
                onChange={(e) => setWeights((w) => ({ ...w, [c.id]: e.target.value === "" ? NaN : Number(e.target.value) }))}
              />
            </label>
            <div className="mix-share" aria-label={`${share[c.id]}% of drops`}>
              <span className="mix-bar">
                <span style={{ width: `${share[c.id]}%` }} />
              </span>
              <b>{c.is_active ? `${share[c.id]}%` : "–"}</b>
            </div>
          </li>
        ))}
      </ul>
      <p className={`small effect-line${dirty ? " is-dirty" : ""}`} aria-live="polite">
        {dirty ? "Unsaved · " : ""}
        {effectLine(chains, weights)}
      </p>
      {invalid && <p className="small error-text">Weights must be whole numbers from 0 to 100.</p>}
    </form>
  );
}
