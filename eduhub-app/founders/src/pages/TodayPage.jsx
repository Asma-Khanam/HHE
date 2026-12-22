import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getTodayData, getCurrentStaff, setTaskDone, listActionDone, markActionDone, unmarkActionDone, listFamilyActionRows, friendlyError } from "../lib/staffData";
import TaskPanel from "../components/TaskPanel";
import { computeFamilyActions, ACTION_HINT } from "../lib/familyActions";
import { taskPath, taskRow, taskState } from "../lib/taskLinks";
import { isOverdue, isDueToday, daysUntil } from "../lib/workflow";
import "./TodayPage.css";

// The Tasks page (was Today), kept as simple as it can be (22/12/2026).
// Three tabs: To do (one list), Calendar (the same tasks, day by day) and Fees to collect
// (application fees families still owe us). Nobody owns a task: when someone ticks one off it
// moves to "Done this week" with their name on it.

function payMoney(p) {
  if (p.amount === null || p.amount === undefined || p.amount === "") return "";
  return `${p.currency || "AED"} ${Number(p.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function payState(p) {
  return p.status === "submitted" ? "The family says they have paid. Check and confirm." : p.isOverdue ? "Overdue." : "Not paid yet.";
}

function firstNameOf(staff) {
  const name = staff?.full_name || staff?.email || "";
  return name.split(/[\s@]/)[0] || "there";
}
function longDate(d) {
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
}
function shortDate(iso) {
  return new Date(String(iso).slice(0, 10) + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
function doneWhen(iso) {
  return new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
const dubaiToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dubai" });
function addDays(iso, n) {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("en-CA");
}
const byDate = (x, y) => (x.due || "9999").localeCompare(y.due || "9999");
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const GROUPS = [
  { key: "late", label: "Late" },
  { key: "today", label: "Today" },
  { key: "tomorrow", label: "Tomorrow" },
  { key: "later", label: "Later" },
];
const TABS = [
  { key: "todo", label: "To do" },
  { key: "calendar", label: "Calendar" },
  { key: "fees", label: "Fees to collect" },
];

export default function TodayPage() {
  const [params, setParams] = useSearchParams();
  const view = TABS.some((t) => t.key === params.get("view")) ? params.get("view") : "todo";
  const [data, setData] = useState(null);
  const [me, setMe] = useState(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [actions, setActions] = useState({});
  const [doneMap, setDoneMap] = useState({}); // school steps ticked off, by key
  const [shortlistRows, setShortlistRows] = useState([]);
  const [noPlaces, setNoPlaces] = useState(new Set()); // "family|school" where no child has a place
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState("");

  function load() {
    getCurrentStaff().then(setMe).catch(() => {});
    getTodayData()
      .then(setData)
      .catch((err) => setError(friendlyError(err, "Couldn't load your tasks.")));
    listFamilyActionRows()
      .then(({ rows, suggestions, offers, childStatus = [], children = [] }) => {
        setShortlistRows(rows);
        setActions(computeFamilyActions(rows, suggestions, offers));
        // A school that has said "no places" for every child has nothing left to do.
        const kidsByFamily = {};
        children.forEach((c) => (kidsByFamily[c.family_id] = kidsByFamily[c.family_id] || []).push(c.id));
        const no = new Set(childStatus.filter((s) => s.availability_status === "no").map((s) => s.shortlist_id + "|" + s.child_id));
        const closed = new Set();
        rows.forEach((r) => {
          const kids = kidsByFamily[r.family_id] || [];
          if (kids.length && kids.every((k) => no.has(r.id + "|" + k))) closed.add(r.family_id + "|" + r.school_id);
        });
        setNoPlaces(closed);
      })
      .catch(() => {});
    listActionDone()
      .then((rows) => setDoneMap(Object.fromEntries(rows.map((r) => [r.action_key, r]))))
      .catch(() => {});
  }
  useEffect(load, []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  function pickTab(key) {
    setParams(key === "todo" ? {} : { view: key }, { replace: true });
  }

  // Tick or untick a real task. The login is recorded as who did it.
  async function handleToggleTask(task) {
    setBusyId(task.id);
    const wasDone = !!task.done_at;
    if (!wasDone) setToast(`Done. Marked as done by ${firstNameOf(me)}.`);
    setData((d) => ({
      ...d,
      tasks: d.tasks.map((t) =>
        t.id === task.id ? { ...t, done_at: wasDone ? null : new Date().toISOString(), done_by: wasDone ? null : me?.user_id || null } : t
      ),
    }));
    try {
      await setTaskDone(task.id, !wasDone);
    } catch (err) {
      setError(friendlyError(err, "Couldn't update that task."));
      setData((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === task.id ? task : t)) }));
    } finally {
      setBusyId(null);
    }
  }

  // Tick one of the live school steps (they have no row of their own, so addendum 155 keeps the tick).
  async function handleStepDone(item) {
    const key = item.id.slice(4);
    setBusyId(item.id);
    setToast(`Done. Marked as done by ${firstNameOf(me)}.`);
    setDoneMap((m) => ({
      ...m,
      [key]: { action_key: key, family_id: item.family_id, title: item.title, done_at: new Date().toISOString(), done_by: me?.user_id || null },
    }));
    try {
      await markActionDone({ key, familyId: item.family_id, title: item.title });
    } catch (err) {
      setError(friendlyError(err, "Couldn't mark that done. Has addendum 155 been run in Supabase?"));
      setDoneMap((m) => {
        const next = { ...m };
        delete next[key];
        return next;
      });
    } finally {
      setBusyId(null);
    }
  }
  async function handleStepUndo(row) {
    setBusyId("act:" + row.action_key);
    setDoneMap((m) => {
      const next = { ...m };
      delete next[row.action_key];
      return next;
    });
    try {
      await unmarkActionDone(row.action_key);
    } catch (err) {
      setError(friendlyError(err, "Couldn't undo that."));
      setDoneMap((m) => ({ ...m, [row.action_key]: row }));
    } finally {
      setBusyId(null);
    }
  }

  if (error && !data) {
    return (
      <div className="today-page">
        <div className="hh-form-banner hh-form-banner-error">{error}</div>
      </div>
    );
  }
  if (!data) return <div className="today-page">Loading…</div>;

  const staffById = Object.fromEntries((data.staff || []).map((x) => [x.user_id, x]));
  const whoName = (id) => (id ? firstNameOf(staffById[id]) : "someone");
  const familyChoices = data.families
    .map((f) => ({ id: f.id, name: data.familyNames[f.id] || "Unnamed family" }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const familyById = Object.fromEntries(data.families.map((f) => [f.id, f]));
  const today = dubaiToday();

  // Everything to do, as one kind of row: a task or a school step. (Payments have their own tab.)
  const items = [];
  data.tasks
    .filter((t) => !t.done_at)
    .filter((t) => !(t.link_school_id && noPlaces.has(t.family_id + "|" + t.link_school_id)))
    .forEach((t) =>
      items.push({
        id: t.id,
        kind: "task",
        title: t.title,
        state: taskState(t, taskRow(t, shortlistRows)),
        familyName: t.familyName,
        due: t.due_date ? String(t.due_date).slice(0, 10) : null,
        group: isOverdue(t.due_date) ? "late" : isDueToday(t.due_date) ? "today" : daysUntil(t.due_date) === 1 ? "tomorrow" : "later",
        path: taskPath(t),
        task: t,
      })
    );
  Object.entries(actions).forEach(([fid, list]) => {
    const f = familyById[fid];
    if (!f || f.archived_at || f.client_stage !== "live") return;
    list.forEach((a) => {
      if (doneMap[a.key] || noPlaces.has(fid + "|" + a.schoolId)) return;
      const q = new URLSearchParams({ tab: a.where || "visits" });
      if (a.schoolId) q.set("school", a.schoolId);
      if (a.step) q.set("step", a.step);
      items.push({
        id: "act:" + a.key,
        kind: "step",
        family_id: fid,
        title: a.label,
        state: ACTION_HINT[a.step] || "",
        familyName: data.familyNames[fid] || "Unknown family",
        due: a.dueDate ? String(a.dueDate).slice(0, 10) : null,
        group: a.isOverdue ? "late" : a.dueDate && daysUntil(a.dueDate) === 1 ? "tomorrow" : a.dueDate && daysUntil(a.dueDate) > 1 ? "later" : "today",
        path: `/staff/families/${fid}?${q.toString()}`,
      });
    });
  });
  items.sort(byDate);
  const lateCount = items.filter((i) => i.group === "late").length;

  // Application fees (and other payments) families still owe us, the family's own "I have paid" first.
  const fees = [...data.payments].sort(
    (a, b) => (b.status === "submitted" ? 1 : 0) - (a.status === "submitted" ? 1 : 0) || (b.isOverdue ? 1 : 0) - (a.isOverdue ? 1 : 0) || (a.due_date || "9999").localeCompare(b.due_date || "9999")
  );
  const feeTotals = {};
  fees.forEach((p) => {
    if (p.amount !== null && p.amount !== undefined && p.amount !== "") feeTotals[p.currency || "AED"] = (feeTotals[p.currency || "AED"] || 0) + Number(p.amount);
  });
  const feeTotalText = Object.entries(feeTotals)
    .map(([c, n]) => `${c} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
    .join(" + ");

  // Done in the last 7 days, newest first, with who did it.
  const since = Date.now() - WEEK_MS;
  const doneRows = [
    ...data.tasks.filter((t) => t.done_at).map((t) => ({ id: t.id, title: t.title, familyName: t.familyName, done_at: t.done_at, done_by: t.done_by, task: t })),
    ...Object.values(doneMap).map((r) => ({
      id: "act:" + r.action_key,
      title: r.title || "School step",
      familyName: data.familyNames[r.family_id] || "Unknown family",
      done_at: r.done_at,
      done_by: r.done_by,
      actionRow: r,
    })),
  ]
    .filter((d) => d.done_at && new Date(d.done_at).getTime() >= since)
    .sort((a, b) => String(b.done_at).localeCompare(String(a.done_at)))
    .slice(0, 20);

  const summary = items.length === 0 ? "Nothing to do. All clear." : `${items.length} thing${items.length === 1 ? "" : "s"} to do${lateCount ? `, ${lateCount} late` : ""}`;

  function dueText(it) {
    if (it.group === "late") return it.due ? `Was due ${shortDate(it.due)}` : "Late";
    if (it.due) return it.due === today ? "Due today" : `Due ${shortDate(it.due)}`;
    return it.kind === "step" ? "Needs doing now" : "No date";
  }

  function renderRow(it) {
    return (
      <li key={it.id} className="today-task">
        <button
          type="button"
          className="today-check"
          onClick={() => (it.kind === "task" ? handleToggleTask(it.task) : handleStepDone(it))}
          disabled={busyId === it.id}
          aria-label="Mark done"
          title="Mark done"
        />
        <Link to={it.path} className="today-task-text is-clickable">
          <div className="today-task-title">{it.title}</div>
          {it.state && <div className="today-task-state">{it.state}</div>}
          <div className="today-task-meta">
            <span className="today-task-family-name">{it.familyName}</span>
            {" · "}
            <span className={it.group === "late" ? "today-due-late" : ""}>{dueText(it)}</span>
          </div>
        </Link>
        <div className="today-task-actions">
          <Link to={it.path} className="today-open">
            Do this →
          </Link>
        </div>
      </li>
    );
  }

  function Group({ title, count, late, children }) {
    return (
      <div className="today-group">
        <h2 className={"today-group-title" + (late ? " is-late" : "")}>
          {title} <span className="today-group-count">{count}</span>
        </h2>
        {children}
      </div>
    );
  }

  // ---- Calendar tab: the same tasks, one day at a time for the next two weeks ----
  const dateOf = (it) => it.due || (it.kind === "step" && it.group !== "late" ? today : null);
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const lateItems = items.filter((i) => i.group === "late");
  const dayItems = (iso) => items.filter((i) => i.group !== "late" && dateOf(i) === iso);
  const beyond = items.filter((i) => i.group !== "late" && dateOf(i) && dateOf(i) > days[13]);
  const undated = items.filter((i) => i.group !== "late" && !dateOf(i));
  const dayLabel = (iso, i) => (i === 0 ? "Today" : i === 1 ? "Tomorrow" : new Date(iso + "T00:00:00").toLocaleDateString(undefined, { weekday: "long" })) + " · " + shortDate(iso);

  return (
    <div className="today-page">
      <div className="today-header">
        <div>
          <h1>Tasks</h1>
          <p className="today-subtitle">
            {summary} · {longDate(new Date())}
          </p>
        </div>
        <button type="button" className="today-add" onClick={() => setAdding(true)}>
          + Add a task
        </button>
      </div>

      <div className="today-tabs" role="tablist" aria-label="Tasks views">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={view === t.key} className={"today-tab" + (view === t.key ? " is-on" : "")} onClick={() => pickTab(t.key)}>
            {t.label}
            {t.key === "todo" && <span className="today-tab-count">{items.length}</span>}
            {t.key === "fees" && <span className="today-tab-count">{fees.length}</span>}
          </button>
        ))}
      </div>

      {error && <div className="hh-form-banner hh-form-banner-error">{error}</div>}
      {toast && (
        <div className="today-toast" role="status">
          ✓ {toast}
        </div>
      )}

      {view === "todo" && (
        <>
          <section className="today-card today-tasks">
            {items.length === 0 && <p className="today-clear">All clear. Nothing to do right now.</p>}
            {GROUPS.map((g) => {
              const rows = items.filter((i) => i.group === g.key);
              if (rows.length === 0) return null;
              return (
                <Group key={g.key} title={g.label} count={rows.length} late={g.key === "late"}>
                  <ul className="today-task-list">{rows.map(renderRow)}</ul>
                </Group>
              );
            })}
          </section>

          {doneRows.length > 0 && (
            <section className="today-card today-tasks">
              <Group title="Done this week" count={doneRows.length}>
                <ul className="today-task-list">
                  {doneRows.map((d) => (
                    <li key={d.id} className="today-task is-done">
                      <button
                        type="button"
                        className="today-check is-done"
                        onClick={() => (d.task ? handleToggleTask(d.task) : handleStepUndo(d.actionRow))}
                        disabled={busyId === d.id}
                        aria-label="Mark not done"
                        title="Click to undo"
                      >
                        ✓
                      </button>
                      <div className="today-task-text">
                        <div className="today-task-title">{d.title}</div>
                        <div className="today-task-meta">
                          <span className="today-task-family-name">{d.familyName}</span>
                          {" · "}
                          <span className="today-done-by">
                            Done by {whoName(d.done_by)} · {doneWhen(d.done_at)}
                          </span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </Group>
            </section>
          )}
        </>
      )}

      {view === "calendar" && (
        <section className="today-card today-tasks">
          {items.length === 0 && <p className="today-clear">All clear. Nothing to do right now.</p>}
          {lateItems.length > 0 && (
            <button type="button" className="today-late-strip" onClick={() => pickTab("todo")}>
              <strong>{lateItems.length} late</strong> and not on a day below. Open the To do tab to see them →
            </button>
          )}
          {days.map((iso, i) => {
            const rows = dayItems(iso);
            return rows.length === 0 ? (
              <div key={iso} className="today-day-empty">
                <strong>{dayLabel(iso, i)}</strong> <span>Nothing due</span>
              </div>
            ) : (
              <Group key={iso} title={dayLabel(iso, i)} count={rows.length}>
                <ul className="today-task-list">{rows.map(renderRow)}</ul>
              </Group>
            );
          })}
          {beyond.length > 0 && (
            <Group title="Later than that" count={beyond.length}>
              <ul className="today-task-list">{beyond.map(renderRow)}</ul>
            </Group>
          )}
          {undated.length > 0 && (
            <Group title="No date" count={undated.length}>
              <ul className="today-task-list">{undated.map(renderRow)}</ul>
            </Group>
          )}
        </section>
      )}

      {view === "fees" && (
        <section className="today-card today-tasks">
          <Group title="Fees families still owe us" count={fees.length}>
            {feeTotalText && <p className="today-fee-total">Total waiting to be paid: {feeTotalText}</p>}
            {fees.length === 0 && <p className="today-clear">Nothing owed right now.</p>}
            <ul className="today-task-list">
              {fees.map((p) => {
                const path = `/staff/families/${p.family_id}?tab=${p.kind === "fee" ? "applications" : "accounting"}${p.schoolId ? `&school=${p.schoolId}` : ""}`;
                return (
                  <li key={p.id} className="today-task">
                    <span className="today-check is-auto" aria-hidden="true" />
                    <Link to={path} className="today-task-text is-clickable">
                      <div className="today-task-title">{p.label}</div>
                      <div className="today-task-state">
                        {payMoney(p) ? `${payMoney(p)}. ` : ""}
                        {payState(p)}
                      </div>
                      <div className="today-task-meta">
                        <span className="today-task-family-name">{p.familyName}</span>
                        {" · "}
                        <span className={p.isOverdue ? "today-due-late" : ""}>{p.due_date ? `${p.isOverdue ? "Was due" : "Due"} ${shortDate(p.due_date)}` : "No due date"}</span>
                      </div>
                    </Link>
                    <div className="today-task-actions">
                      <Link to={path} className="today-open">
                        Do this →
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Group>
        </section>
      )}

      <div className="today-foot-links">
        <Link to="/staff/activity" className="today-link-btn">
          Activity ›
        </Link>
      </div>

      {adding && (
        <TaskPanel
          task={null}
          families={familyChoices}
          staff={data.staff || []}
          me={me}
          shortlistRows={shortlistRows}
          nameOf={whoName}
          onClose={() => setAdding(false)}
          onChanged={() => {}}
          onDone={() => {}}
          onCreated={(created) => {
            setData((d) => ({ ...d, tasks: [...d.tasks, { ...created, familyName: d.familyNames[created.family_id] || "Unknown family" }] }));
            setAdding(false);
            setToast("Task added.");
          }}
        />
      )}
    </div>
  );
}
