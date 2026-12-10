// The database console: type "dev" on the launcher (Launcher.jsx). A simpler
// Supabase table editor for the two tables of the game, through the dev server
// (db-console.js, this Mac only):
//
//   left    the rows, with a filter (/ to jump there, ↑ ↓ to walk through them)
//   right   the row you picked: a control per column (a dropdown for a
//           category, sliders for 0…1, a colour picker, JSON checked as you
//           type), Save (⌘S), Revert, and for materials Duplicate and a live
//           preview of the texture
//   bottom  the log: everything you changed, each with Undo
//
// Tick rows (shift-click for a range, ⌘A for all) to hide, show or delete
// them together. Hide and Show work at once, without Save.
//
// Deleting asks twice. A material is better hidden than deleted: old houses
// keep showing it. Esc closes the console.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES } from "../config/categories";
import { fromRow } from "../config/materials";
import { FAMILIES } from "../textures/families";
import { swatchStyle } from "./swatch";

const CATEGORY_IDS = CATEGORIES.map((c) => c.id);
const FAMILY_IDS = Object.keys(FAMILIES).sort();

// The columns, in the order you'd edit them, with what each one means
// (the hints are the comments in archive/supabase/*.sql).
const TABLES = {
  materials: {
    key: "id",
    canAdd: true,
    label: (row) => row.name || row.id,
    search: (row) =>
      `${row.id} ${row.name} ${row.category} ${row.second_category ?? ""} ${row.family}`,
    blank: {
      id: "",
      name: "",
      hidden: false,
      category: "wood",
      second_category: null,
      family: "planks",
      color: "#b8946c",
      tile: 1,
      roughness: 0.6,
      metalness: 0,
      clearcoat: 0,
      bump: 0.5,
      through: false,
      params: {},
    },
    fields: [
      {
        name: "id",
        type: "text",
        fixed: true,
        hint: "Lowercase with dashes (douglas-fir). It can’t change later: saved houses use it.",
      },
      { name: "name", type: "text", hint: "The name on screen." },
      { name: "category", type: "select", options: CATEGORY_IDS },
      {
        name: "second_category",
        type: "select",
        options: CATEGORY_IDS,
        empty: "none",
        hint: "Optional: a second category it also belongs to.",
      },
      {
        name: "family",
        type: "select",
        options: FAMILY_IDS,
        hint: "Which texture is drawn.",
      },
      { name: "color", type: "color", hint: "Base colour." },
      {
        name: "tile",
        type: "number",
        min: 0.05,
        max: 6,
        step: 0.05,
        hint: "Metres one repeat of the texture covers. Bigger = larger pattern.",
      },
      {
        name: "roughness",
        type: "number",
        min: 0,
        max: 1,
        step: 0.01,
        hint: "0 = mirror, 1 = matte.",
      },
      {
        name: "metalness",
        type: "number",
        min: 0,
        max: 1,
        step: 0.01,
        hint: "1 for bare metal, 0 for everything else.",
      },
      {
        name: "clearcoat",
        type: "number",
        min: 0,
        max: 1,
        step: 0.01,
        hint: "A glossy layer on top (glaze, lacquer).",
      },
      {
        name: "bump",
        type: "number",
        min: 0,
        max: 2,
        step: 0.05,
        hint: "Relief. 0 = flat, 2 = deep.",
      },
      {
        name: "through",
        type: "toggle",
        hint: "For glass: you look through it.",
      },
      {
        name: "params",
        type: "json",
        hint: "Extra texture settings. Easiest: copy them from a material that looks like it.",
      },
    ],
  },
  houses: {
    key: "id",
    canAdd: false,
    label: (row) => `House ${row.number}`,
    search: (row) =>
      `${row.number} ${row.id} ${row.finished ? "finished" : ""} ${row.hidden ? "hidden" : ""}`,
    fields: [
      {
        name: "number",
        type: "text",
        fixed: true,
        hint: "Its link in the archive.",
      },
      { name: "id", type: "text", fixed: true },
      { name: "version", type: "text", fixed: true },
      { name: "started_at", type: "date", fixed: true },
      { name: "updated_at", type: "date", fixed: true },
      { name: "finished", type: "toggle", hint: "Every part filled in." },
      {
        name: "moves",
        type: "json",
        hint: "Which material went where, in order. The archive replays them.",
      },
    ],
  },
};

// Talking to db-console.js. Throws the server's own sentence.
async function api(path, method = "GET", body) {
  const res = await fetch(`/api/db${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(data.error ?? `The dev server said ${res.status}.`);
  return data;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const time = () =>
  new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
const short = (value) => {
  const text =
    typeof value === "object" && value !== null
      ? JSON.stringify(value)
      : String(value);
  return text.length > 28 ? `${text.slice(0, 27)}…` : text;
};
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const SHOW = [
  ["all", "All"],
  ["visible", "Visible"],
  ["hidden", "Hidden"],
];

// One change to the database: what the log keeps, and what undo replays.
//   { kind: 'patch', table, keys, changes } · { kind: 'delete', table, keys } · { kind: 'insert', table, rows }
const perform = (op) =>
  op.kind === "patch"
    ? api(`/${op.table}`, "PATCH", { keys: op.keys, changes: op.changes })
    : op.kind === "delete"
      ? api(`/${op.table}`, "DELETE", { keys: op.keys })
      : api(`/${op.table}`, "POST", op.rows);

// How to put `columns` of `rows` back: one patch per set of old values.
function restore(table, rows, columns) {
  const groups = new Map();
  for (const row of rows) {
    const changes = Object.fromEntries(columns.map((c) => [c, row[c]]));
    const id = JSON.stringify(changes);
    if (!groups.has(id))
      groups.set(id, { kind: "patch", table, keys: [], changes });
    groups.get(id).keys.push(row[TABLES[table].key]);
  }
  return [...groups.values()];
}

export function DbConsole({ onClose }) {
  const [tableName, setTableName] = useState("materials");
  const table = TABLES[tableName];
  const [rows, setRows] = useState({}); // table → rows
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [problem, setProblem] = useState(null);
  const [filter, setFilter] = useState("");
  const [show, setShow] = useState("all"); // all | visible | hidden
  const [selected, setSelected] = useState(null); // the row in the editor: a key, or 'new'
  const [draft, setDraft] = useState(null);
  const [checked, setChecked] = useState(() => new Set()); // the rows ticked for a bulk action
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState([]);
  const search = useRef(null);
  const logEnd = useRef(null);
  const anchor = useRef(null); // the last row ticked: shift-click ticks from there

  const say = useCallback(
    (line) =>
      setLog((l) => [
        ...l.slice(-80),
        { at: time(), id: Math.random(), ...line },
      ]),
    [],
  );

  // The rows of a table, fresh from Supabase. `live()`: still wanted.
  const fetchRows = useCallback(
    (name, live = () => true) =>
      api(`/${name}`).then(
        (data) => {
          if (!live()) return;
          setRows((r) => ({ ...r, [name]: data }));
          setStatus("ready");
          setProblem(null);
        },
        (e) => {
          if (!live()) return;
          setStatus("error");
          setProblem(e.message);
        },
      ),
    [],
  );
  const refresh = () => {
    setStatus("loading");
    fetchRows(tableName);
  };

  useEffect(() => {
    let live = true;
    fetchRows(tableName, () => live);
    return () => {
      live = false;
    };
  }, [fetchRows, tableName]);
  // The other table too, so its tab can show how many rows it has.
  useEffect(() => {
    let live = true;
    for (const name of Object.keys(TABLES))
      api(`/${name}`).then(
        (data) =>
          live && setRows((r) => (r[name] ? r : { ...r, [name]: data })),
        () => {},
      );
    return () => {
      live = false;
    };
  }, []);
  // Braces: scrollIntoView returns a Promise in newer browsers, and an effect
  // may only return a clean-up function.
  useEffect(() => {
    logEnd.current?.scrollIntoView({ block: "end" });
  }, [log]);

  const list = useMemo(() => rows[tableName] ?? [], [rows, tableName]);
  const hiddenCount = list.filter((row) => row.hidden).length;
  const counts = {
    all: list.length,
    visible: list.length - hiddenCount,
    hidden: hiddenCount,
  };
  const shown = useMemo(() => {
    const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
    return list.filter(
      (row) =>
        (show === "all" || (show === "hidden") === !!row.hidden) &&
        words.every((w) => table.search(row).toLowerCase().includes(w)),
    );
  }, [list, filter, show, table]);
  const keyOf = (row) => row[table.key];
  const original =
    selected === "new" ? null : list.find((row) => keyOf(row) === selected);
  const base = selected === "new" ? draft?.base : original;
  const changed = draft
    ? table.fields
        .filter((f) => !f.fixed && !same(draft.values[f.name], base?.[f.name]))
        .map((f) => f.name)
    : [];
  const invalid = draft ? Object.values(draft.bad).some(Boolean) : false;
  const isNew = selected === "new";
  // Ticked rows that are still there (a refresh may have taken some away).
  const ticked = list.filter((row) => checked.has(keyOf(row)));
  const allShownTicked =
    shown.length > 0 && shown.every((row) => checked.has(keyOf(row)));

  const open = (key) => {
    const row = list.find((r) => keyOf(r) === key);
    setSelected(key);
    setDraft(row ? { values: { ...row }, bad: {} } : null);
  };
  const close = () => {
    setSelected(null);
    setDraft(null);
  };
  const startNew = (from) => {
    const values = from
      ? { ...from, id: `${from.id}-copy`, name: `${from.name} copy` }
      : { ...table.blank };
    setSelected("new");
    setDraft({ values, bad: {}, base: { ...table.blank, id: "" } });
  };
  const switchTable = (name) => {
    if (name === tableName) return;
    setTableName(name);
    close();
    setFilter("");
    setShow("all");
    setChecked(new Set());
  };

  // Ticking: a click ticks one, shift-click everything from the last one ticked.
  const tick = (key, range) => {
    const from = shown.findIndex((row) => keyOf(row) === anchor.current);
    const at = shown.findIndex((row) => keyOf(row) === key);
    setChecked((was) => {
      const next = new Set(was);
      const on = !was.has(key);
      const span =
        range && from >= 0
          ? shown.slice(Math.min(at, from), Math.max(at, from) + 1)
          : [shown[at]];
      for (const row of span)
        on ? next.add(keyOf(row)) : next.delete(keyOf(row));
      return next;
    });
    anchor.current = key;
  };
  const tickAll = () =>
    setChecked(allShownTicked ? new Set() : new Set(shown.map(keyOf)));

  // The rows the server sent back, into the list (and the editor, untouched
  // fields only: what you were typing stays).
  const merge = (name, saved) => {
    const key = TABLES[name].key;
    setRows((r) => {
      const byKey = new Map(saved.map((row) => [row[key], row]));
      const all = (r[name] ?? []).map((row) => byKey.get(row[key]) ?? row);
      const added = saved.filter(
        (row) => !all.some((x) => x[key] === row[key]),
      );
      return { ...r, [name]: [...all, ...added] };
    });
    if (name === tableName && draft && !isNew) {
      const row = saved.find((x) => x[key] === selected);
      if (row)
        setDraft((d) => ({
          ...d,
          values: {
            ...row,
            ...Object.fromEntries(changed.map((c) => [c, d.values[c]])),
          },
        }));
    }
  };
  const drop = (name, keys) => {
    const key = TABLES[name].key;
    setRows((r) => ({
      ...r,
      [name]: (r[name] ?? []).filter((row) => !keys.includes(row[key])),
    }));
    setChecked((was) => new Set([...was].filter((k) => !keys.includes(k))));
    if (name === tableName && keys.includes(selected)) close();
  };
  const apply = async (op) => {
    const result = await perform(op);
    if (op.kind === "delete")
      drop(
        op.table,
        result.map((row) => row[TABLES[op.table].key]),
      );
    else merge(op.table, result);
    return result;
  };
  // Runs `work`, one thing at a time; what goes wrong ends up in the log.
  const guard = async (work) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } catch (e) {
      say({ verb: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    guard(async () => {
      if (!draft || invalid || (!isNew && !changed.length)) return;
      if (isNew) {
        const [row] = await apply({
          kind: "insert",
          table: tableName,
          rows: [draft.values],
        });
        setSelected(keyOf(row));
        setDraft({ values: { ...row }, bad: {} });
        say({
          verb: "add",
          table: tableName,
          text: table.label(row),
          undo: [{ kind: "delete", table: tableName, keys: [keyOf(row)] }],
        });
      } else {
        const before = original;
        const changes = Object.fromEntries(
          changed.map((c) => [c, draft.values[c]]),
        );
        const [row] = await perform({
          kind: "patch",
          table: tableName,
          keys: [selected],
          changes,
        });
        if (!row)
          throw new Error("That row isn’t there any more. Refresh the list.");
        setRows((r) => ({
          ...r,
          [tableName]: r[tableName].map((x) =>
            keyOf(x) === selected ? row : x,
          ),
        }));
        setDraft({ values: { ...row }, bad: {} });
        say({
          verb: "change",
          table: tableName,
          text: `${table.label(row)}: ${changed.map((c) => `${c} ${short(before[c])} → ${short(row[c])}`).join(" · ")}`,
          undo: restore(tableName, [before], changed),
        });
      }
    });

  // Hide or show these rows, at once (no Save needed).
  const setHidden = (targets, hidden) =>
    guard(async () => {
      const keys = targets.filter((row) => !!row.hidden !== hidden).map(keyOf);
      if (!keys.length) return;
      const before = targets.filter((row) => keys.includes(keyOf(row)));
      const saved = await apply({
        kind: "patch",
        table: tableName,
        keys,
        changes: { hidden },
      });
      say({
        verb: hidden ? "hide" : "show",
        table: tableName,
        text:
          saved.length === 1
            ? table.label(saved[0])
            : plural(saved.length, tableName.slice(0, -1)),
        undo: restore(tableName, before, ["hidden"]),
      });
    });

  const remove = (targets) =>
    guard(async () => {
      const gone = await apply({
        kind: "delete",
        table: tableName,
        keys: targets.map(keyOf),
      });
      // A house can come back, but not with its number: that one is gone.
      say({
        verb: "delete",
        table: tableName,
        text:
          gone.length === 1
            ? table.label(gone[0])
            : plural(gone.length, tableName.slice(0, -1)),
        undo:
          table.canAdd && gone.length
            ? [{ kind: "insert", table: tableName, rows: gone }]
            : null,
      });
    });

  const undo = (entry) =>
    guard(async () => {
      for (const op of entry.undo) await apply(op);
      setLog((l) =>
        l.map((x) => (x.id === entry.id ? { ...x, undone: true } : x)),
      );
      say({
        verb: "undo",
        table: entry.table,
        text: `${entry.verb} ${entry.text}`,
      });
    });

  // Keys: Esc closes (or leaves a field first), / searches, ↑ ↓ walk the rows,
  // ⌘S saves, ⌘A ticks every row in the list.
  const keys = useRef(null);
  const onKey = (e) => {
    const typing = e.target.closest?.("input, textarea, select");
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === "s") {
      e.preventDefault();
      save();
    } else if (e.key === "Escape") {
      if (typing) e.target.blur();
      else if (checked.size) setChecked(new Set());
      else onClose();
    } else if (typing) return;
    else if (mod && e.key.toLowerCase() === "a") {
      e.preventDefault();
      setChecked(new Set(shown.map(keyOf)));
    } else if (e.key === "/") {
      e.preventDefault();
      search.current?.focus();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const at = shown.findIndex((r) => keyOf(r) === selected);
      const next =
        shown[
          Math.max(
            0,
            Math.min(shown.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)),
          )
        ];
      if (next) open(keyOf(next));
    }
  };
  useEffect(() => {
    keys.current = onKey;
  });
  useEffect(() => {
    const on = (e) => keys.current?.(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const setValue = (name, value, bad = false) =>
    setDraft((d) => ({
      ...d,
      values: { ...d.values, [name]: value },
      bad: { ...d.bad, [name]: bad },
    }));
  const noun = tableName === "materials" ? "material" : "house";

  return (
    <div className="db" role="dialog" aria-label="Database" data-busy={busy}>
      <header className="db__top">
        <div className="db__brand">
          <strong>Database</strong>
          <span>
            <i className="db__status" data-status={status} aria-hidden="true" />
            {status === "error"
              ? "not connected"
              : status === "loading"
                ? "loading…"
                : "Supabase, live"}
          </span>
        </div>
        <nav className="db__tabs" aria-label="Tables">
          {Object.keys(TABLES).map((name) => (
            <button
              key={name}
              type="button"
              aria-current={name === tableName ? "page" : undefined}
              onClick={() => switchTable(name)}
            >
              {name[0].toUpperCase() + name.slice(1)}
              <small>{rows[name]?.length ?? "–"}</small>
            </button>
          ))}
        </nav>
        <div className="db__tools">
          <button
            type="button"
            className="db__ghost"
            onClick={refresh}
            title="Read the table again"
          >
            ↻ Refresh
          </button>
          <button type="button" className="db__ghost" onClick={onClose}>
            Close <kbd>esc</kbd>
          </button>
        </div>
      </header>

      <section className="db__list">
        <div className="db__find">
          <div className="db__search">
            <input
              ref={search}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={`Search ${tableName}…`}
              spellCheck={false}
              aria-label={`Search ${tableName}`}
            />
            {filter ? (
              <button
                type="button"
                className="db__clear"
                onClick={() => setFilter("")}
                aria-label="Clear the search"
              >
                ✕
              </button>
            ) : (
              <kbd aria-hidden="true">/</kbd>
            )}
          </div>
          {table.canAdd && (
            <button
              type="button"
              className="db__new"
              onClick={() => startNew()}
            >
              + New
            </button>
          )}
        </div>
        <div className="db__filters">
          <div className="db__chips" role="radiogroup" aria-label="Show">
            {SHOW.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={show === id}
                onClick={() => setShow(id)}
              >
                {label} <small>{counts[id]}</small>
              </button>
            ))}
          </div>
        </div>

        <label className="db__all">
          <input
            type="checkbox"
            checked={allShownTicked}
            ref={(el) =>
              el &&
              (el.indeterminate =
                !allShownTicked && shown.some((row) => checked.has(keyOf(row))))
            }
            onChange={tickAll}
            disabled={!shown.length}
          />
          {shown.length === list.length
            ? plural(list.length, noun)
            : `${shown.length} of ${list.length}`}
        </label>

        {status === "error" && <p className="db__problem">{problem}</p>}
        {status === "loading" && !rows[tableName] && (
          <p className="db__quiet db__pad">loading…</p>
        )}
        <ul>
          {shown.map((row) => {
            const key = keyOf(row);
            return (
              <li
                key={key}
                data-current={key === selected}
                data-checked={checked.has(key)}
                data-hidden={!!row.hidden}
              >
                <input
                  type="checkbox"
                  checked={checked.has(key)}
                  aria-label={`Select ${table.label(row)}`}
                  onChange={() => {}}
                  onClick={(e) => tick(key, e.shiftKey)}
                />
                <button
                  type="button"
                  onClick={(e) =>
                    e.metaKey || e.ctrlKey || e.shiftKey
                      ? tick(key, e.shiftKey)
                      : open(key)
                  }
                >
                  {tableName === "materials" ? (
                    <MaterialLine row={row} />
                  ) : (
                    <HouseLine row={row} />
                  )}
                </button>
              </li>
            );
          })}
          {status === "ready" && !shown.length && (
            <li className="db__quiet db__pad">
              {filter || show !== "all"
                ? "Nothing matches."
                : "This table is empty."}
            </li>
          )}
        </ul>

        {ticked.length > 0 && (
          <BulkBar
            key={tableName}
            count={ticked.length}
            noun={noun}
            canAdd={table.canAdd}
            busy={busy}
            onHide={() => setHidden(ticked, true)}
            onShow={() => setHidden(ticked, false)}
            onDelete={() => remove(ticked)}
            onClear={() => setChecked(new Set())}
          />
        )}
      </section>

      <section className="db__editor">
        {draft ? (
          <>
            <div className="db__head">
              {tableName === "materials" && <Preview values={draft.values} />}
              <div>
                <h2>
                  {isNew ? `New ${noun}` : table.label(draft.values)}
                  {!isNew && original?.hidden && (
                    <span className="db__flag">hidden</span>
                  )}
                </h2>
                <p className="db__quiet">
                  {isNew ? "Not saved yet" : selected}
                  {changed.length > 0 && !isNew && (
                    <span className="db__dirty">
                      {" "}
                      · {plural(changed.length, "unsaved change")}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <div className="db__fields">
              {table.fields.map((field) => (
                <Field
                  key={field.name}
                  field={field}
                  value={draft.values[field.name]}
                  locked={field.fixed && !isNew}
                  changed={!isNew && changed.includes(field.name)}
                  bad={draft.bad[field.name]}
                  onChange={(value, bad) => setValue(field.name, value, bad)}
                />
              ))}
            </div>
            <Actions
              key={`${tableName}/${selected}`}
              isNew={isNew}
              noun={noun}
              canAdd={table.canAdd}
              hidden={!!original?.hidden}
              busy={busy}
              canSave={!invalid && (isNew || changed.length > 0)}
              onSave={save}
              onRevert={() => (isNew ? close() : open(selected))}
              onHide={() => setHidden([original], !original.hidden)}
              onDuplicate={() => startNew(draft.values)}
              onDelete={() => remove([original])}
            />
          </>
        ) : (
          <div className="db__empty">
            <p>Pick a {noun} on the left to see and change it.</p>
            <p className="db__quiet">
              Tick several to hide, show or delete them together.
            </p>
            <p className="db__quiet db__keys">
              <kbd>/</kbd> search <kbd>↑</kbd>
              <kbd>↓</kbd> walk <kbd>shift</kbd> tick a range <kbd>⌘A</kbd> tick
              all <kbd>⌘S</kbd> save <kbd>esc</kbd> close
            </p>
          </div>
        )}
      </section>

      <footer className="db__log" aria-live="polite">
        {!log.length && (
          <p className="db__quiet">Changes show up here, each with undo.</p>
        )}
        {log.map((entry) => (
          <p key={entry.id} data-verb={entry.verb} data-undone={!!entry.undone}>
            <time>{entry.at}</time>
            <b>{entry.verb}</b>
            {entry.table && <span className="db__where">{entry.table}</span>}
            <span>{entry.text}</span>
            {entry.undo && !entry.undone && (
              <button
                type="button"
                className="db__ghost"
                onClick={() => undo(entry)}
                disabled={busy}
              >
                undo
              </button>
            )}
          </p>
        ))}
        <span ref={logEnd} />
      </footer>
    </div>
  );
}

// Under the list, while rows are ticked: what to do with all of them.
function BulkBar({
  count,
  noun,
  canAdd,
  busy,
  onHide,
  onShow,
  onDelete,
  onClear,
}) {
  const [asking, setAsking] = useState(false);
  const what = plural(count, noun);
  if (asking)
    return (
      <div className="db__bulk db__bulk--ask" role="group" aria-label="Confirm">
        <span>
          {canAdd
            ? `Delete ${what} for good? Hiding keeps old houses right.`
            : `Delete ${what} for good? Their numbers won’t come back.`}
        </span>
        <div>
          <button
            type="button"
            className="db__danger"
            disabled={busy}
            onClick={() => {
              setAsking(false);
              onDelete();
            }}
          >
            Delete {what}
          </button>
          <button
            type="button"
            className="db__ghost"
            onClick={() => setAsking(false)}
          >
            Cancel
          </button>
        </div>
      </div>
    );
  return (
    <div className="db__bulk" role="group" aria-label={`${what} selected`}>
      <span>
        <b>{count}</b> selected
      </span>
      <div>
        <button
          type="button"
          className="db__ghost"
          disabled={busy}
          onClick={onHide}
        >
          Hide
        </button>
        <button
          type="button"
          className="db__ghost"
          disabled={busy}
          onClick={onShow}
        >
          Show
        </button>
        <button
          type="button"
          className="db__ghost db__ghost--danger"
          disabled={busy}
          onClick={() => setAsking(true)}
        >
          Delete
        </button>
        <button
          type="button"
          className="db__clear"
          onClick={onClear}
          aria-label="Clear the selection"
        >
          ✕
        </button>
      </div>
    </div>
  );
}

function MaterialLine({ row }) {
  return (
    <>
      <span className="db__dot" style={{ background: row.color }} />
      <span className="db__name">{row.name}</span>
      <span className="db__meta">
        {row.category} · {row.family}
      </span>
      {row.hidden && <span className="db__flag">hidden</span>}
    </>
  );
}

function HouseLine({ row }) {
  const moves = Array.isArray(row.moves) ? row.moves.length : 0;
  return (
    <>
      <span className="db__num">#{row.number}</span>
      <span className="db__name">
        {moves === 1 ? "1 move" : `${moves} moves`}
      </span>
      <span className="db__meta">
        {new Date(row.updated_at).toLocaleString([], {
          dateStyle: "short",
          timeStyle: "short",
        })}
      </span>
      {row.finished && (
        <span className="db__flag db__flag--done">finished</span>
      )}
      {row.hidden && <span className="db__flag">hidden</span>}
    </>
  );
}

// The texture as the game draws it, from the values being edited.
function Preview({ values }) {
  const style = useMemo(() => {
    try {
      const key = JSON.stringify(values);
      return swatchStyle({ ...fromRow(values), id: `db-preview:${key}` }); // the swatch cache goes by id
    } catch {
      return { background: values.color };
    }
  }, [values]);
  return <span className="db__preview" style={style} />;
}

function Field({ field, value, locked, changed, bad, onChange }) {
  const id = `db-${field.name}`;
  let control;
  if (locked)
    control = (
      <output id={id}>
        {field.type === "date"
          ? new Date(value).toLocaleString()
          : String(value ?? "")}
      </output>
    );
  else if (field.type === "toggle")
    control = (
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={!!value}
        className="db__switch"
        onClick={() => onChange(!value)}
      >
        <i />
        {value ? "yes" : "no"}
      </button>
    );
  else if (field.type === "select")
    control = (
      <select
        id={id}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
      >
        {field.empty && <option value="">— {field.empty} —</option>}
        {field.options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    );
  else if (field.type === "color")
    control = (
      <span className="db__pair">
        <input
          type="color"
          value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"}
          onChange={(e) => onChange(e.target.value)}
          aria-label={`${field.name} picker`}
        />
        <input
          id={id}
          value={value ?? ""}
          onChange={(e) =>
            onChange(e.target.value, !/^#[0-9a-f]{6}$/i.test(e.target.value))
          }
          spellCheck={false}
        />
      </span>
    );
  else if (field.type === "number")
    control = (
      <span className="db__pair">
        <input
          type="range"
          min={field.min}
          max={field.max}
          step={field.step}
          value={value ?? 0}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={`${field.name} slider`}
        />
        <input
          id={id}
          type="number"
          min={field.min}
          step={field.step}
          value={value ?? ""}
          onChange={(e) =>
            onChange(
              e.target.value === "" ? null : Number(e.target.value),
              e.target.value === "",
            )
          }
        />
      </span>
    );
  else if (field.type === "json")
    control = <JsonInput id={id} value={value} onChange={onChange} />;
  else
    control = (
      <input
        id={id}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
      />
    );

  return (
    <div
      className="db__field"
      data-changed={changed}
      data-bad={!!bad}
      data-wide={field.type === "json"}
    >
      <label htmlFor={id}>
        {field.name}
        {changed && <i aria-label="changed"> •</i>}
      </label>
      {control}
      {field.hint && <small>{field.hint}</small>}
    </div>
  );
}

// JSON as text: it keeps your typing, and only passes it on once it parses.
function JsonInput({ id, value, onChange }) {
  const [text, setText] = useState(() => JSON.stringify(value, null, 2));
  const [error, setError] = useState(null);
  const [was, setWas] = useState(value);
  if (!same(value, was)) {
    setWas(value);
    try {
      if (!same(JSON.parse(text), value))
        setText(JSON.stringify(value, null, 2));
    } catch {
      setText(JSON.stringify(value, null, 2));
    }
  }
  return (
    <>
      <textarea
        id={id}
        value={text}
        spellCheck={false}
        rows={Math.min(14, Math.max(3, text.split("\n").length))}
        onChange={(e) => {
          setText(e.target.value);
          try {
            const parsed = JSON.parse(e.target.value);
            setError(null);
            setWas(parsed);
            onChange(parsed);
          } catch (err) {
            setError(err.message.replace(/^JSON\.parse: /, ""));
            onChange(value, true);
          }
        }}
      />
      {error && <small className="db__problem">not valid JSON: {error}</small>}
    </>
  );
}

function Actions({
  isNew,
  noun,
  canAdd,
  hidden,
  busy,
  canSave,
  onSave,
  onRevert,
  onHide,
  onDuplicate,
  onDelete,
}) {
  const [asking, setAsking] = useState(false);
  if (asking)
    return (
      <div className="db__actions db__actions--ask">
        <span>
          {canAdd
            ? `Delete this ${noun} for good? Hiding it keeps old houses right.`
            : `Delete this ${noun} for good? Its number won’t come back.`}
        </span>
        <button
          type="button"
          className="db__danger"
          disabled={busy}
          onClick={() => {
            setAsking(false);
            onDelete();
          }}
        >
          Yes, delete
        </button>
        {canAdd && (
          <button
            type="button"
            className="db__ghost"
            disabled={busy || hidden}
            onClick={() => {
              setAsking(false);
              onHide();
            }}
          >
            Hide it instead
          </button>
        )}
        <button
          type="button"
          className="db__ghost"
          onClick={() => setAsking(false)}
        >
          Cancel
        </button>
      </div>
    );
  return (
    <div className="db__actions">
      <button
        type="button"
        className="db__save"
        disabled={!canSave || busy}
        onClick={onSave}
      >
        {isNew ? `Add ${noun}` : "Save"} <kbd>⌘S</kbd>
      </button>
      <button type="button" className="db__ghost" onClick={onRevert}>
        {isNew ? "Cancel" : "Revert"}
      </button>
      {!isNew && (
        <>
          <span className="db__gap" />
          <button
            type="button"
            className="db__ghost"
            disabled={busy}
            onClick={onHide}
            title={
              hidden
                ? "Back in the game, right away"
                : "Out of the game, right away. Old houses keep showing it."
            }
          >
            {hidden ? "◉ Show" : "◌ Hide"}
          </button>
          {canAdd && (
            <button type="button" className="db__ghost" onClick={onDuplicate}>
              Duplicate
            </button>
          )}
          <button
            type="button"
            className="db__ghost db__ghost--danger"
            onClick={() => setAsking(true)}
          >
            Delete
          </button>
        </>
      )}
    </div>
  );
}
