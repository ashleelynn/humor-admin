"use client";

import { useState, useTransition } from "react";
import { useToast } from "../toast";
import { deletePersona, type Persona, type PersonaInput, savePersona, setPersonaActive } from "./actions";

const EMPTY: PersonaInput = { name: "", summary: "", goal: "", pain_point: "" };

export function PersonaManager({ initial, uses }: { initial: Persona[]; uses: Record<number, number> }) {
  const toast = useToast();
  const [personas, setPersonas] = useState(initial);
  const [editing, setEditing] = useState<number | "new" | null>(initial.length === 0 ? "new" : null);
  const [flash, setFlash] = useState<number | null>(null);
  const [pending, start] = useTransition();

  const replace = (p: Persona) => setPersonas((all) => (all.some((x) => x.id === p.id) ? all.map((x) => (x.id === p.id ? p : x)) : [...all, p]));
  const pulse = (id: number) => {
    setFlash(id);
    setTimeout(() => setFlash(null), 1600);
  };

  function save(id: number | null, input: PersonaInput, done: () => void) {
    start(async () => {
      const res = await savePersona(id, input);
      if (!res.ok) {
        toast({ kind: "error", text: id === null ? "Persona not added" : "Persona not saved", detail: res.error });
        return;
      }
      const { persona, previous } = res.data;
      replace(persona);
      pulse(persona.id);
      done();
      toast({
        kind: "success",
        text: id === null ? `${persona.name} added` : `${persona.name} saved`,
        detail: persona.is_active ? "Guests can pick this persona in the booth now." : "Turned off, so guests won't see it.",
        undo: async () => {
          if (previous) {
            const back = await savePersona(persona.id, previous);
            if (!back.ok) throw new Error(back.error);
            replace(back.data.persona);
          } else {
            const back = await deletePersona(persona.id);
            if (!back.ok) throw new Error(back.error);
            setPersonas((all) => all.filter((x) => x.id !== persona.id));
          }
        },
      });
    });
  }

  function toggle(p: Persona) {
    const next = !p.is_active;
    replace({ ...p, is_active: next }); // optimistic
    start(async () => {
      const res = await setPersonaActive(p.id, next);
      if (!res.ok) {
        replace(p);
        toast({ kind: "error", text: "Couldn't change it", detail: res.error });
        return;
      }
      toast({
        kind: "success",
        text: next ? `${p.name} is on` : `${p.name} is off`,
        detail: next ? "Guests can pick it in the booth." : "Guests won't see it. Past drops keep their label.",
        undo: async () => {
          const back = await setPersonaActive(p.id, p.is_active);
          if (!back.ok) throw new Error(back.error);
          replace(p);
        },
      });
    });
  }

  function remove(p: Persona) {
    if (!window.confirm(`Delete ${p.name}? You can undo for a few seconds afterwards.`)) return;
    setPersonas((all) => all.filter((x) => x.id !== p.id)); // optimistic
    start(async () => {
      const res = await deletePersona(p.id);
      if (!res.ok) {
        replace(p);
        toast({ kind: "error", text: "Not deleted", detail: res.error });
        return;
      }
      toast({
        kind: "success",
        text: `${p.name} deleted`,
        undo: async () => {
          const back = await savePersona(null, p);
          if (!back.ok) throw new Error(back.error);
          if (!p.is_active) await setPersonaActive(back.data.persona.id, false);
          replace({ ...back.data.persona, is_active: p.is_active });
        },
      });
    });
  }

  const active = personas.filter((p) => p.is_active).length;

  return (
    <>
      <div className="row count-line">
        <p className="muted small">
          {personas.length} {personas.length === 1 ? "persona" : "personas"} · {active} shown to guests
        </p>
        {editing !== "new" && (
          <button type="button" className="btn small" onClick={() => setEditing("new")}>
            + New persona
          </button>
        )}
      </div>

      {editing === "new" && (
        <section className="panel" aria-label="New persona">
          <h2>New persona</h2>
          <PersonaForm initial={EMPTY} submit="Add persona" pending={pending} onCancel={() => setEditing(null)} onSave={(v) => save(null, v, () => setEditing(null))} />
        </section>
      )}

      <ul className="persona-grid">
        {personas.map((p) =>
          editing === p.id ? (
            <li key={p.id} className="persona-card">
              <PersonaForm initial={p} submit="Save persona" pending={pending} onCancel={() => setEditing(null)} onSave={(v) => save(p.id, v, () => setEditing(null))} />
            </li>
          ) : (
            <li key={p.id} className={`persona-card${p.is_active ? "" : " is-off"}${flash === p.id ? " is-flash" : ""}`}>
              <div className="persona-top">
                <span className="persona-avatar" aria-hidden>
                  {p.name.trim()[0]?.toUpperCase()}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p className="persona-name">{p.name}</p>
                  <p className="muted small">{p.summary}</p>
                </div>
              </div>
              <dl className="persona-facts">
                <div>
                  <dt>Goal</dt>
                  <dd>{p.goal}</dd>
                </div>
                <div>
                  <dt>Pain point</dt>
                  <dd>{p.pain_point}</dd>
                </div>
              </dl>
              <div className="persona-foot">
                <label className="switch">
                  <input type="checkbox" checked={p.is_active} onChange={() => toggle(p)} disabled={pending} />
                  {p.is_active ? "Shown to guests" : "Hidden"}
                </label>
                <span className="muted small">{(uses[p.id] ?? 0).toLocaleString()} drops</span>
                <div className="panel-actions">
                  <button type="button" className="btn ghost small" onClick={() => setEditing(p.id)}>
                    Edit
                  </button>
                  <button type="button" className="btn danger small" onClick={() => remove(p)} disabled={pending}>
                    Delete
                  </button>
                </div>
              </div>
            </li>
          ),
        )}
      </ul>
    </>
  );
}

function PersonaForm({
  initial,
  submit,
  pending,
  onSave,
  onCancel,
}: {
  initial: PersonaInput;
  submit: string;
  pending: boolean;
  onSave: (v: PersonaInput) => void;
  onCancel: () => void;
}) {
  const [v, setV] = useState<PersonaInput>({ name: initial.name, summary: initial.summary, goal: initial.goal, pain_point: initial.pain_point });
  const set = (key: keyof PersonaInput) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [key]: e.target.value }));

  return (
    <form
      className="persona-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(v);
      }}
    >
      <label>
        Name
        <input className="field" value={v.name} onChange={set("name")} maxLength={60} required placeholder="Maya, the deadline survivor" />
      </label>
      <span className="counter">{v.name.length}/60</span>
      <label>
        Summary
        <input className="field" value={v.summary} onChange={set("summary")} maxLength={200} required placeholder="Grad student, 26, just submitted a thesis chapter at 3am." />
      </label>
      <span className="counter">{v.summary.length}/200</span>
      <div className="guest-preview" aria-label="What guests see">
        <span className="eyebrow">Guests see</span>
        <strong>{v.name || "Name"}</strong>
        <span className="muted small">{v.summary || "Summary"}</span>
      </div>
      <label>
        Goal <span className="muted small">(admin only, shapes the prompt)</span>
        <textarea className="field" rows={2} value={v.goal} onChange={set("goal")} maxLength={400} required placeholder="What they want from the booth" />
      </label>
      <label>
        Pain point <span className="muted small">(admin only, shapes the prompt)</span>
        <textarea className="field" rows={2} value={v.pain_point} onChange={set("pain_point")} maxLength={400} required placeholder="What frustrates them today" />
      </label>
      <div className="panel-actions">
        <button className="btn small" type="submit" disabled={pending}>
          {pending ? "Saving…" : submit}
        </button>
        <button className="btn ghost small" type="button" onClick={onCancel} disabled={pending}>
          Cancel
        </button>
      </div>
    </form>
  );
}
