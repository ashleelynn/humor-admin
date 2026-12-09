"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { MOODS } from "@/lib/confessions";
import { CAPTIONS_PER_DROP } from "@/lib/photo-booth";
import { assemblePrompt, type PersonaContext, personaBlock, PLACEHOLDERS } from "@/lib/prompt-template";
import { useToast } from "../toast";
import { type SavedStep, saveChainSteps, type StepDraft } from "./actions";

type Row = StepDraft & { key: string };
export type PreviewData = {
  terms: string;
  examples: { chain_id: number | null; line: string }[];
  personas: (PersonaContext & { id: number })[];
};

let uid = 0;
const newKey = () => `k${++uid}`;
const toRows = (steps: { id: number | null; title: string; template: string }[]): Row[] =>
  steps.map((s) => ({ id: s.id, title: s.title, template: s.template, key: newKey() }));
const same = (a: Row[], b: Row[]) =>
  a.length === b.length && a.every((r, i) => r.id === b[i].id && r.title === b[i].title && r.template === b[i].template);

export function StepEditor({
  chainId,
  chainName,
  steps,
  preview,
  onDirtyChange,
}: {
  chainId: number;
  chainName: string;
  steps: SavedStep[];
  preview: PreviewData;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const toast = useToast();
  const [saved, setSaved] = useState<Row[]>(() => toRows(steps));
  const [draft, setDraft] = useState<Row[]>(saved);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);
  const [flashKeys, setFlashKeys] = useState<string[]>([]);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const dirty = !same(draft, saved);
  const changedCount = useMemo(() => countChanges(saved, draft), [saved, draft]);

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // ---------------------------------------------------------------- editing
  const update = (key: string, patch: Partial<StepDraft>) => setDraft((d) => d.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const remove = (key: string) => setDraft((d) => d.filter((r) => r.key !== key));
  const insertAfter = (index: number) => {
    const row: Row = { id: null, title: "", template: "", key: newKey() };
    setDraft((d) => [...d.slice(0, index + 1), row, ...d.slice(index + 1)]);
    setFocusKey(row.key);
  };
  const move = (from: number, to: number) =>
    setDraft((d) => {
      if (to < 0 || to >= d.length || from === to) return d;
      const next = [...d];
      const [row] = next.splice(from, 1);
      next.splice(to, 0, row);
      return next;
    });

  // ---------------------------------------------------------------- saving
  function save(rows: Row[], before: Row[]) {
    // Optimistic: treat the draft as saved now; if the server refuses, roll back and keep the typing.
    setSaved(rows);
    start(async () => {
      const res = await saveChainSteps(chainId, rows.map(({ id, title, template }) => ({ id, title, template })));
      if (!res.ok) {
        setSaved(before);
        setDraft(rows);
        toast({ kind: "error", text: "Steps not saved", detail: res.error });
        return;
      }
      const fresh = toRows(res.data.saved);
      setSaved(fresh);
      setDraft(fresh);
      setFlashKeys(fresh.filter((r, i) => !before[i] || before[i].title !== r.title || before[i].template !== r.template || before[i].id !== r.id).map((r) => r.key));
      setTimeout(() => setFlashKeys([]), 1600);
      const previous = res.data.previous;
      toast({
        kind: "success",
        text: `${chainName} saved`,
        detail: `${fresh.length} ${fresh.length === 1 ? "step" : "steps"}. The next drop that uses this chain gets the new prompt.`,
        undo: async () => {
          const back = await saveChainSteps(chainId, previous);
          if (!back.ok) throw new Error(back.error);
          const restored = toRows(back.data.saved);
          setSaved(restored);
          setDraft(restored);
        },
      });
    });
  }

  // ---------------------------------------------------------------- preview
  const [previewPersona, setPreviewPersona] = useState<number | "">(preview.personas[0]?.id ?? "");
  const persona = preview.personas.find((p) => p.id === previewPersona) ?? null;
  const assembled = assemblePrompt(
    draft.map((r) => r.template),
    {
      count: String(CAPTIONS_PER_DROP),
      moods: MOODS.map((m) => m.id).join(", "),
      theme: "Bodega cats",
      context: "my roommate's cat judging me from the fridge",
      terms: preview.terms,
      examples: preview.examples
        .filter((e) => e.chain_id === null || e.chain_id === chainId)
        .slice(0, 5)
        .map((e) => e.line)
        .join("\n"),
      persona: personaBlock(persona),
    },
  );

  return (
    <div className="editor">
      <div className="editor-bar">
        <p className={`small editor-status${dirty ? " is-dirty" : ""}`} aria-live="polite">
          {pending ? "Saving…" : dirty ? `Unsaved changes (${changedCount})` : "All changes saved"}
        </p>
        <div className="panel-actions">
          <button type="button" className="btn ghost small" onClick={() => setDraft(saved)} disabled={!dirty || pending}>
            Discard
          </button>
          <button type="button" className="btn small" onClick={() => save(draft, saved)} disabled={!dirty || pending}>
            {pending ? "Saving…" : "Save steps"}
          </button>
        </div>
      </div>

      <ol className="step-list">
        {draft.map((r, i) => (
          <li
            key={r.key}
            className={[
              "step-card",
              dragKey === r.key && "is-dragging",
              overKey === r.key && dragKey !== r.key && "is-over",
              flashKeys.includes(r.key) && "is-flash",
              r.id === null && "is-new",
            ]
              .filter(Boolean)
              .join(" ")}
            onDragOver={(e) => {
              if (!dragKey) return;
              e.preventDefault();
              setOverKey(r.key);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const from = draft.findIndex((x) => x.key === dragKey);
              if (from >= 0) move(from, i);
              setDragKey(null);
              setOverKey(null);
            }}
          >
            <div className="step-head">
              <span
                className="drag-handle"
                draggable
                onDragStart={(e) => {
                  setDragKey(r.key);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", r.key);
                }}
                onDragEnd={() => {
                  setDragKey(null);
                  setOverKey(null);
                }}
                title="Drag to reorder"
                aria-hidden
              >
                ⋮⋮
              </span>
              <span className="step-num">Step {i + 1}</span>
              {r.id === null && <span className="pill is-new">New</span>}
              <input
                className="field step-title-input"
                value={r.title}
                maxLength={80}
                placeholder="Step title, e.g. Voice"
                aria-label={`Step ${i + 1} title`}
                autoFocus={focusKey === r.key}
                onChange={(e) => update(r.key, { title: e.target.value })}
              />
              <div className="step-tools">
                <button type="button" className="icon-btn" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Move step ${i + 1} up`}>
                  ↑
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => move(i, i + 1)}
                  disabled={i === draft.length - 1}
                  aria-label={`Move step ${i + 1} down`}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="icon-btn is-danger"
                  onClick={() => remove(r.key)}
                  disabled={draft.length === 1}
                  aria-label={`Delete step ${i + 1}`}
                  title={draft.length === 1 ? "A chain needs at least one step" : "Delete step"}
                >
                  ✕
                </button>
              </div>
            </div>
            <textarea
              className="field step-template"
              value={r.template}
              maxLength={2000}
              rows={Math.min(14, Math.max(3, r.template.split("\n").length + 1))}
              placeholder="Prompt text. Use {{theme}}, {{persona}} and other placeholders."
              aria-label={`Step ${i + 1} prompt`}
              onChange={(e) => update(r.key, { template: e.target.value })}
            />
            <div className="step-foot">
              <span className="muted small">{r.template.length.toLocaleString()} / 2,000</span>
              <button type="button" className="link-btn small" onClick={() => insertAfter(i)}>
                + Insert step below
              </button>
            </div>
          </li>
        ))}
      </ol>
      <button type="button" className="btn ghost add-step" onClick={() => insertAfter(draft.length - 1)}>
        + Add step
      </button>

      <details className="help">
        <summary>Placeholders you can use</summary>
        <dl className="placeholder-list">
          {PLACEHOLDERS.map((p) => (
            <div key={p.key}>
              <dt>
                <code>{`{{${p.key}}}`}</code>
              </dt>
              <dd>{p.meaning}</dd>
            </div>
          ))}
        </dl>
        <p className="muted small">
          A step that uses an optional placeholder is skipped when that value is empty. If no step uses {"{{persona}}"}, the
          guest&apos;s persona is added at the top of the prompt.
        </p>
      </details>

      <section className="preview" aria-label="Prompt preview">
        <div className="panel-head">
          <div>
            <h3>What Claude gets</h3>
            <p className="muted small">Live preview of this draft with a sample photo. Updates as you type.</p>
          </div>
          <label className="preview-persona small">
            Preview as
            <select className="field select" value={previewPersona} onChange={(e) => setPreviewPersona(e.target.value ? Number(e.target.value) : "")}>
              <option value="">No persona</option>
              {preview.personas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <pre className="prompt">{assembled || "(Empty: add a step to see the prompt.)"}</pre>
      </section>
    </div>
  );
}

function countChanges(saved: Row[], draft: Row[]) {
  const byId = new Map(saved.filter((r) => r.id !== null).map((r) => [r.id, r]));
  let n = draft.filter((r) => r.id === null).length;
  n += saved.filter((r) => !draft.some((d) => d.id === r.id)).length;
  draft.forEach((r, i) => {
    const old = r.id === null ? undefined : byId.get(r.id);
    if (old && (old.title !== r.title || old.template !== r.template || saved.indexOf(old) !== i)) n++;
  });
  return n;
}
