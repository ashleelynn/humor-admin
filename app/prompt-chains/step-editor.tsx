"use client";

import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { MOODS } from "@/lib/confessions";
import { CAPTIONS_PER_DROP } from "@/lib/photo-booth";
import { assemblePrompt, PLACEHOLDERS } from "@/lib/prompt-template";
import { FIXED_NOTES, OPTIONAL_PLACEHOLDERS, type Sample, SAMPLE_VALUES } from "@/lib/sample-values";
import { useToast } from "../toast";
import { type SavedStep, saveChainSteps, type StepDraft } from "./actions";

type Row = StepDraft & { key: string };
export type PreviewData = {
  terms: string;
  // The active words on the Terms page, one by one, for the {{terms}} dropdown.
  termList: { term: string; definition: string }[];
  examples: { chain_id: number | null; line: string }[];
};

let uid = 0;
const newKey = () => `k${++uid}`;
const toRows = (steps: { id: number | null; title: string; template: string }[]): Row[] =>
  steps.map((s) => ({ id: s.id, title: s.title, template: s.template, key: newKey() }));
const MAX_TEMPLATE = 2000;
// The text just before the caret when someone is partway through typing a placeholder, e.g. "{{th".
const PARTIAL = /\{\{(\w*)$/;
type Suggest = { key: string; start: number; query: string; index: number };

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

  // ---------------------------------------------------------------- sample values
  // What the preview fills each placeholder with. Each chip's dropdown changes these; nothing is saved.
  const realExamples = preview.examples
    .filter((e) => e.chain_id === null || e.chain_id === chainId)
    .slice(0, 5)
    .map((e) => e.line)
    .join("\n");
  const [sampleValues, setSampleValues] = useState<Record<string, string>>(() => ({
    // Not placeholders admins can pick: count is always 3 (older steps may still say {{count}}),
    // and moods are always all five because the guest picks the mood by picking a caption.
    count: String(CAPTIONS_PER_DROP),
    moods: MOODS.map((m) => m.id).join(", "),
    theme: "Bodega cats",
    context: "my roommate's cat judging me from the fridge",
    terms: preview.terms,
    examples: realExamples,
  }));
  const sampleOptions = (key: string): Sample[] => [
    // {{terms}} only offers what's on the Terms page: all of it (what real drops get), or one word at a time.
    ...(key === "terms" && preview.termList.length
      ? [
          { group: "Terms page", label: `All ${preview.termList.length} active terms (what drops use)`, value: preview.terms },
          ...preview.termList.map((t) => ({ group: "Terms page", label: `${t.term}: ${t.definition}`, value: `- ${t.term}: ${t.definition}` })),
        ]
      : []),
    ...(key === "examples" && realExamples ? [{ label: "Your saved examples", value: realExamples }] : []),
    ...(SAMPLE_VALUES[key] ?? []),
    ...(OPTIONAL_PLACEHOLDERS.includes(key) ? [{ label: "Empty (this step gets skipped)", value: "" }] : []),
  ];

  // Which chip's dropdown is open. Closes on Escape or a click anywhere outside it.
  const [menu, setMenu] = useState<{ rowKey: string; ph: string; shift: number } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  // ---------------------------------------------------------------- placeholders
  // Each step has its own row of placeholder chips, and typing "{{" opens a short list to pick from.
  const areas = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const carets = useRef<Record<string, number>>({});
  const [suggest, setSuggest] = useState<Suggest | null>(null);
  const matches = suggest ? PLACEHOLDERS.filter((p) => p.key.startsWith(suggest.query)) : [];

  function insertInto(rowKey: string, text: string, from: number, to: number) {
    const row = draft.find((x) => x.key === rowKey);
    if (!row) return;
    const next = row.template.slice(0, from) + text + row.template.slice(to);
    if (next.length > MAX_TEMPLATE) return;
    update(rowKey, { template: next });
    const caret = from + text.length;
    carets.current[rowKey] = caret;
    setSuggest(null);
    requestAnimationFrame(() => {
      const el = areas.current[rowKey];
      if (!el) return;
      el.focus();
      el.setSelectionRange(caret, caret);
    });
  }

  // From a chip: at the caret if the step has been clicked into, otherwise at the end.
  function insertPlaceholder(rowKey: string, placeholder: string) {
    const row = draft.find((x) => x.key === rowKey);
    if (!row) return;
    const at = Math.min(carets.current[rowKey] ?? row.template.length, row.template.length);
    insertInto(rowKey, `{{${placeholder}}}`, at, at);
  }

  // From the typing list: replaces the "{{th" already typed.
  function pickSuggestion(rowKey: string, placeholder: string) {
    if (!suggest || suggest.key !== rowKey) return;
    const end = carets.current[rowKey] ?? suggest.start;
    insertInto(rowKey, `{{${placeholder}}}`, suggest.start, end);
  }

  function trackTyping(rowKey: string, el: HTMLTextAreaElement) {
    const caret = el.selectionStart ?? el.value.length;
    carets.current[rowKey] = caret;
    const m = PARTIAL.exec(el.value.slice(0, caret));
    const query = m?.[1].toLowerCase() ?? "";
    setSuggest(
      m && PLACEHOLDERS.some((p) => p.key.startsWith(query))
        ? { key: rowKey, start: caret - m[0].length, query, index: 0 }
        : null,
    );
  }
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
  const assembled = assemblePrompt(
    draft.map((r) => r.template),
    sampleValues,
  );

  return (
    <div className="editor">
      <div className="editor-bar">
        <p className={`small editor-status${dirty ? " is-dirty" : ""}`} aria-live="polite">
          {pending ? "Saving…" : dirty ? `Unsaved changes (${changedCount})` : "✓ All changes saved"}
        </p>
        {/* Like the mix panel: the buttons only show when there is something to save. */}
        {(dirty || pending) && (
          <div className="panel-actions">
            <button type="button" className="btn ghost small" onClick={() => setDraft(saved)} disabled={pending}>
              Discard
            </button>
            <button type="button" className="btn small" onClick={() => save(draft, saved)} disabled={pending}>
              {pending ? "Saving…" : "Save steps"}
            </button>
          </div>
        )}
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
              ref={(el) => {
                areas.current[r.key] = el;
              }}
              className="field step-template"
              value={r.template}
              maxLength={MAX_TEMPLATE}
              rows={Math.min(14, Math.max(3, r.template.split("\n").length + 1))}
              placeholder="Prompt text. Type {{ or click a placeholder below to add one."
              aria-label={`Step ${i + 1} prompt`}
              aria-autocomplete="list"
              aria-expanded={suggest?.key === r.key && matches.length > 0}
              onChange={(e) => {
                update(r.key, { template: e.target.value });
                trackTyping(r.key, e.target);
              }}
              onSelect={(e) => {
                carets.current[r.key] = e.currentTarget.selectionStart ?? r.template.length;
              }}
              onBlur={() => setSuggest((s) => (s?.key === r.key ? null : s))}
              onKeyDown={(e) => {
                if (!suggest || suggest.key !== r.key || matches.length === 0) return;
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  const step = e.key === "ArrowDown" ? 1 : -1;
                  setSuggest({ ...suggest, index: (suggest.index + step + matches.length) % matches.length });
                } else if (e.key === "Enter" || e.key === "Tab") {
                  e.preventDefault();
                  pickSuggestion(r.key, matches[Math.min(suggest.index, matches.length - 1)].key);
                } else if (e.key === "Escape") {
                  setSuggest(null);
                }
              }}
            />
            {suggest?.key === r.key && matches.length > 0 && (
              <ul className="ph-suggest" role="listbox" aria-label="Placeholders">
                {matches.map((p, idx) => (
                  <li key={p.key}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={idx === suggest.index}
                      className={idx === suggest.index ? "is-active" : undefined}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pickSuggestion(r.key, p.key)}
                    >
                      <code>{`{{${p.key}}}`}</code>
                      <span>{p.meaning}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="ph-chips" role="group" aria-label={`Placeholders for step ${i + 1}`}>
              <span className="ph-chips-label">Placeholders:</span>
              {PLACEHOLDERS.map((p) => {
                const used = r.template.includes(`{{${p.key}}}`);
                const empty = used && !sampleValues[p.key];
                const open = menu?.rowKey === r.key && menu.ph === p.key;
                const current = sampleValues[p.key];
                return (
                  <div key={p.key} className="ph-chip-wrap" ref={open ? menuRef : undefined}>
                    <button
                      type="button"
                      className={["ph-chip", used && "is-used", empty && "is-empty", open && "is-open"].filter(Boolean).join(" ")}
                      aria-haspopup="menu"
                      aria-expanded={open}
                      title={`${p.meaning}. ${
                        empty
                          ? "In this step, but empty right now, so the step is skipped."
                          : used
                            ? "In this step and filled in when it runs."
                            : "Not in this step yet."
                      }`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        // Start the menu under the chip, but slide it left or right so it stays on screen.
                        const left = e.currentTarget.getBoundingClientRect().left;
                        const width = Math.min(340, window.innerWidth * 0.8);
                        const fits = Math.max(8, Math.min(left, window.innerWidth - width - 8));
                        setMenu(open ? null : { rowKey: r.key, ph: p.key, shift: fits - left });
                      }}
                    >
                      {used && <span aria-hidden="true">{empty ? "○ " : "✓ "}</span>}
                      {`{{${p.key}}}`}
                      <span className="ph-caret" aria-hidden="true">▾</span>
                    </button>
                    {open && (
                      <div className="ph-menu" style={{ left: menu.shift }} role="menu" aria-label={`{{${p.key}}} options`}>
                        <p className="ph-menu-meaning">{p.meaning}</p>
                        <button
                          type="button"
                          role="menuitem"
                          className="ph-menu-insert"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setMenu(null);
                            insertPlaceholder(r.key, p.key);
                          }}
                        >
                          + Insert <code>{`{{${p.key}}}`}</code> at the cursor
                        </button>
                        {FIXED_NOTES[p.key] ? (
                          <p className="ph-menu-fixed">
                            <span className="ph-menu-label">Set by Babble</span>
                            {FIXED_NOTES[p.key]}
                          </p>
                        ) : (
                          <>
                            <p className="ph-menu-label">Preview with</p>
                            <ul>
                              {sampleOptions(p.key).map((o, n, all) => {
                                const picked = o.value === current;
                                const heading = o.group && o.group !== all[n - 1]?.group ? o.group : null;
                                return (
                                  <li key={o.label}>
                                    {heading && <span className="ph-menu-group">{heading}</span>}
                                    <button
                                      type="button"
                                      role="menuitemradio"
                                      aria-checked={picked}
                                      className={picked ? "is-picked" : undefined}
                                      title={o.value || "Empty"}
                                      onMouseDown={(e) => e.preventDefault()}
                                      onClick={() => {
                                        setSampleValues((v) => ({ ...v, [p.key]: o.value }));
                                        setMenu(null);
                                      }}
                                    >
                                      <span className="ph-check" aria-hidden="true">{picked ? "✓" : ""}</span>
                                      {o.label}
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {/\{\{\w+\}\}/.test(r.template) && (
              <div className="ph-reads" aria-live="polite">
                <span className="ph-reads-label">Reads as</span>
                {skippedFor(r.template, sampleValues) ? (
                  <p className="ph-reads-text is-skipped">
                    Skipped in this preview: <code>{`{{${skippedFor(r.template, sampleValues)}}}`}</code> is empty.
                  </p>
                ) : (
                  <p className="ph-reads-text">{fillHighlighted(r.template, sampleValues)}</p>
                )}
              </div>
            )}
            <div className="step-foot">
              <span className="muted small">{r.template.length.toLocaleString()} / {MAX_TEMPLATE.toLocaleString()}</span>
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
          A step that uses an optional placeholder is skipped when that value is empty. Each step shows its placeholders
          underneath: ✓ means it's filled in when the step runs, ○ means it's empty right now. Open a chip ▾ to
          insert it or to preview the prompt with NYC and Columbia sample values.
        </p>
      </details>

      <section className="preview" aria-label="Prompt preview">
        <div>
          <h3>What Claude gets</h3>
          <p className="muted small">
            Live preview of this draft with a sample photo. Updates as you type. To try other values, open any
            placeholder chip ▾. Previewing with theme <strong>{sampleValues.theme || "(empty)"}</strong>.
          </p>
        </div>
        <pre className="prompt">
          {assembled
            ? draft
                .filter((row) => !skippedFor(row.template, sampleValues))
                .map((row, n) => (
                  <Fragment key={row.key}>
                    {n > 0 && "\n\n"}
                    {fillHighlighted(row.template, sampleValues)}
                  </Fragment>
                ))
            : "(Empty: add a step to see the prompt.)"}
        </pre>
      </section>
    </div>
  );
}

// A step's text with each placeholder swapped for its sample value, the value highlighted.
function fillHighlighted(template: string, values: Record<string, string>): ReactNode[] {
  return template.split(/(\{\{\w+\}\})/g).map((part, i) => {
    const m = /^\{\{(\w+)\}\}$/.exec(part);
    if (!m) return <Fragment key={i}>{part}</Fragment>;
    const value = values[m[1]];
    if (value === undefined) return <Fragment key={i}>{part}</Fragment>;
    return (
      <mark key={i} className={value ? "ph-fill" : "ph-fill is-empty"} title={`{{${m[1]}}}`}>
        {value || `(no ${m[1]})`}
      </mark>
    );
  });
}

// Same rule as assemblePrompt: a step that needs an optional value that's empty is left out.
const skippedFor = (template: string, values: Record<string, string>) =>
  OPTIONAL_PLACEHOLDERS.find((key) => template.includes(`{{${key}}}`) && !values[key]);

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
