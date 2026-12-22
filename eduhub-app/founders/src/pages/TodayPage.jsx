import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getTodayData, getCurrentStaff, setTaskDone, listActionDone, markActionDone, unmarkActionDone, listFamilyActionRows, friendlyError } from "../lib/staffData";
import TaskPanel from "../components/TaskPanel";
import { computeFamilyActions, ACTION_HINT } from "../lib/familyActions";
import { taskPath, taskRow, taskState } from "../lib/taskLinks";
import { isOverdue, isDueToday } from "../lib/workflow";
import "./TodayPage.css";

// Today, kept as simple as it can be (22/12/2026): ONE list of things to do, nobody owns a task,
// and when someone ticks one off it moves to "Done this week" with their name on it.

function payMoney(p) {
  if (p.amount === null || p.amount === undefined || p.amount === "") return "";
  return `${p.currency || "AED"} ${Number(p.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function payState(p) {
  const what = p.status === "submitted" ? "The family says they have paid. Check and confirm." : p.isOverdue ? "Overdue." : "Not paid yet.";
  const m = payMoney(p);
  return m ? `${m}. ${what}` : what;
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}
function firstNameOf(staff) {
  const name = staff?.full_name || staff?.email || "";
  return name.split(/[\s@]/)[0] || "there";
}
function longDate(d) {
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
}
function shortDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
function doneWhen(iso) {
  return new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
const byDate = (x, y) => (x.due || "9999").localeCompare(y.due || "9999");
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const GROUPS = [
  { key: "late", label: "Late" },
  { key: "today", label: "Today" },
  { key: "later", label: "Later" },
];

export default function TodayPage() {
  const [data, setData] = useState(null);
  const [me, setMe] = useState(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [actions, setActions] = useState({});
  const [doneMap, setDoneMap] = useState({}); // school steps ticked off, by key
  const [shortlistRows, setShortlistRows] = useState([]);
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState("");

  function load() {
    getCurrentStaff().then(setMe).catch(() => {});
    getTodayData()
      .then(setData)
      .catch((err) => setError(friendlyError(err, "Couldn't load your dashboard.")));
    listFamilyActionRows()
      .then(({ rows, suggestions, offers }) => {
        setShortlistRows(rows);
        setActions(computeFamilyActions(rows, suggestions, offers));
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

  // Everything to do, as one kind of row: a task, a school step, or a payment.
  const items = [];
  data.tasks
    .filter((t) => !t.done_at)
    .forEach((t) =>
      items.push({
        id: t.id,
        kind: "task",
        title: t.title,
        state: taskState(t, taskRow(t, shortlistRows)),
        familyName: t.familyName,
        due: t.due_date || null,
        group: isOverdue(t.due_date) ? "late" : isDueToday(t.due_date) ? "today" : "later",
        path: taskPath(t),
        task: t,
      })
    );
  Object.entries(actions).forEach(([fid, list]) => {
    const f = familyById[fid];
    if (!f || f.archived_at || f.client_stage !== "live") return;
    list.forEach((a) => {
      if (doneMap[a.key]) return;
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
        due: a.dueDate || null,
        group: a.isOverdue ? "late" : "today",
        path: `/staff/families/${fid}?${q.toString()}`,
      });
    });
  });
  data.payments.forEach((p) =>
    items.push({
      id: "pay:" + p.id,
      kind: "payment",
      title: p.label,
      state: payState(p),
      familyName: p.familyName,
      due: p.due_date || null,
      group: p.isOverdue ? "late" : isDueToday(p.due_date) ? "today" : "later",
      path: `/staff/families/${p.family_id}?tab=${p.kind === "fee" ? "applications" : "accounting"}${p.schoolId ? `&school=${p.schoolId}` : ""}`,
    })
  );
  items.sort(byDate);
  const lateCount = items.filter((i) => i.group === "late").length;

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
    if (it.due) return isDueToday(it.due) ? "Due today" : `Due ${shortDate(it.due)}`;
    return it.kind === "step" ? "Needs doing now" : "No date";
  }

  return (
    <div className="today-page">
      <div className="today-header">
        <div>
          <h1>
            {greeting()}, {firstNameOf(me)}
          </h1>
          <p className="today-subtitle">
            {summary} · {longDate(new Date())}
          </p>
        </div>
        <button type="button" className="today-add" onClick={() => setAdding(true)}>
          + Add a task
        </button>
      </div>

      {error && <div className="hh-form-banner hh-form-banner-error">{error}</div>}
      {toast && (
        <div className="today-toast" role="status">
          ✓ {toast}
        </div>
      )}

      <section className="today-card today-tasks">
        {items.length === 0 && <p className="today-clear">All clear. Nothing to do right now.</p>}
        {GROUPS.map((g) => {
          const rows = items.filter((i) => i.group === g.key);
          if (rows.length === 0) return null;
          return (
            <div key={g.key} className="today-group">
              <h2 className={"today-group-title" + (g.key === "late" ? " is-late" : "")}>
                {g.label} <span className="today-group-count">{rows.length}</span>
              </h2>
              <ul className="today-task-list">
                {rows.map((it) => (
                  <li key={it.id} className="today-task">
                    {it.kind === "payment" ? (
                      <span className="today-check is-auto" aria-hidden="true" />
                    ) : (
                      <button
                        type="button"
                        className="today-check"
                        onClick={() => (it.kind === "task" ? handleToggleTask(it.task) : handleStepDone(it))}
                        disabled={busyId === it.id}
                        aria-label="Mark done"
                        title="Mark done"
                      />
                    )}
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
                ))}
              </ul>
            </div>
          );
        })}
      </section>

      {doneRows.length > 0 && (
        <section className="today-card today-tasks">
          <div className="today-group">
            <h2 className="today-group-title">
              Done this week <span className="today-group-count">{doneRows.length}</span>
            </h2>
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
          </div>
        </section>
      )}

      <div className="today-foot-links">
        <Link to="/staff/calendar" className="today-link-btn">
          Calendar ›
        </Link>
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
