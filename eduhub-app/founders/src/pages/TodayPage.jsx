import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getTodayData, getCurrentStaff, setTaskDone, listActionDone, markActionDone, unmarkActionDone, listFamilyActionRows, friendlyError } from "../lib/staffData";
import TaskPanel from "../components/TaskPanel";
import TasksCalendar from "../components/TasksCalendar";
import { computeFamilyActions, ACTION_HINT } from "../lib/familyActions";
import { taskPath, taskRow, taskState } from "../lib/taskLinks";
import { isOverdue, isDueToday, daysUntil } from "../lib/workflow";
import "./TodayPage.css";

// The Tasks page (22/12/2026). A month calendar pinned on the left filters everything to a day.
// Four views: Board (columns at a glance), Timeline (day by day across), List (one plain list)
// and Fees (application fees families owe us). Nobody owns a task: ticking one off records who did it.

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

const COLUMNS = [
  { key: "late", label: "Late", tone: "late" },
  { key: "today", label: "Today" },
  { key: "tomorrow", label: "Tomorrow" },
  { key: "later", label: "Later" },
];
const LIST_GROUPS = COLUMNS;
const TABS = [
  { key: "board", label: "Board" },
  { key: "timeline", label: "Timeline" },
  { key: "list", label: "List" },
  { key: "fees", label: "Fees to collect" },
];

export default function TodayPage() {
  const [params, setParams] = useSearchParams();
  const view = TABS.some((t) => t.key === params.get("view")) ? params.get("view") : "board";
  const [data, setData] = useState(null);
  const [me, setMe] = useState(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [actions, setActions] = useState({});
  const [doneMap, setDoneMap] = useState({});
  const [shortlistRows, setShortlistRows] = useState([]);
  const [noPlaces, setNoPlaces] = useState(new Set());
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState("");
  const [day, setDay] = useState(null); // calendar filter: an ISO date or null

  function load() {
    getCurrentStaff().then(setMe).catch(() => {});
    getTodayData()
      .then(setData)
      .catch((err) => setError(friendlyError(err, "Couldn't load your tasks.")));
    listFamilyActionRows()
      .then(({ rows, suggestions, offers, childStatus = [], children = [] }) => {
        setShortlistRows(rows);
        setActions(computeFamilyActions(rows, suggestions, offers));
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
    setParams(key === "board" ? {} : { view: key }, { replace: true });
  }

  async function handleToggleTask(task) {
    setBusyId(task.id);
    const wasDone = !!task.done_at;
    if (!wasDone) setToast(`Done. Marked as done by ${firstNameOf(me)}.`);
    setData((d) => ({
      ...d,
      tasks: d.tasks.map((t) => (t.id === task.id ? { ...t, done_at: wasDone ? null : new Date().toISOString(), done_by: wasDone ? null : me?.user_id || null } : t)),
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
  async function handleStepDone(item) {
    const key = item.id.slice(4);
    setBusyId(item.id);
    setToast(`Done. Marked as done by ${firstNameOf(me)}.`);
    setDoneMap((m) => ({ ...m, [key]: { action_key: key, family_id: item.family_id, title: item.title, done_at: new Date().toISOString(), done_by: me?.user_id || null } }));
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
  const familyChoices = data.families.map((f) => ({ id: f.id, name: data.familyNames[f.id] || "Unnamed family" })).sort((a, b) => a.name.localeCompare(b.name));
  const familyById = Object.fromEntries(data.families.map((f) => [f.id, f]));
  const today = dubaiToday();

  // Everything to do, as one kind of row: a task or a school step.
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

  // Dates that have something to do, for the calendar dots. A late item (no future date)
  // is pinned on today so it still shows up on the calendar.
  const dueDates = new Set();
  const dayCounts = {};
  items.forEach((i) => {
    const d = i.group === "late" ? today : i.due || null;
    if (d) {
      dueDates.add(d);
      dayCounts[d] = (dayCounts[d] || 0) + 1;
    }
  });

  // The calendar filter: when a day is picked, everything narrows to it (late shows under Today).
  const dayMatches = (i) => (i.group === "late" ? today : i.due) === day;
  const shownItems = day ? items.filter(dayMatches) : items;
  const lateCount = items.filter((i) => i.group === "late").length;

  const fees = [...data.payments].sort(
    (a, b) => (b.status === "submitted" ? 1 : 0) - (a.status === "submitted" ? 1 : 0) || (b.isOverdue ? 1 : 0) - (a.isOverdue ? 1 : 0) || (a.due_date || "9999").localeCompare(b.due_date || "9999")
  );
  const feeTotals = {};
  fees.forEach((p) => {
    if (p.amount !== null && p.amount !== undefined && p.amount !== "") feeTotals[p.currency || "AED"] = (feeTotals[p.currency || "AED"] || 0) + Number(p.amount);
  });
  const feeTotalText = Object.entries(feeTotals).map(([c, n]) => `${c} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`).join(" + ");

  const since = Date.now() - WEEK_MS;
  const doneRows = [
    ...data.tasks.filter((t) => t.done_at).map((t) => ({ id: t.id, title: t.title, familyName: t.familyName, done_at: t.done_at, done_by: t.done_by, task: t })),
    ...Object.values(doneMap).map((r) => ({ id: "act:" + r.action_key, title: r.title || "School step", familyName: data.familyNames[r.family_id] || "Unknown family", done_at: r.done_at, done_by: r.done_by, actionRow: r })),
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

  function Tick({ it }) {
    return (
      <button type="button" className="today-check" onClick={() => (it.kind === "task" ? handleToggleTask(it.task) : handleStepDone(it))} disabled={busyId === it.id} aria-label="Mark done" title="Mark done" />
    );
  }

  // A full row, used by the List view.
  function renderRow(it) {
    return (
      <li key={it.id} className="today-task">
        <Tick it={it} />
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
          <Link to={it.path} className="today-open">Do this →</Link>
        </div>
      </li>
    );
  }

  // A compact card, used by the Board and Timeline.
  function renderCard(it) {
    return (
      <div key={it.id} className="tk-card">
        <div className="tk-card-top">
          <Tick it={it} />
          <Link to={it.path} className="tk-card-title">{it.title}</Link>
        </div>
        <div className="tk-card-meta">
          <span className="today-task-family-name">{it.familyName}</span>
          {" · "}
          <span className={it.group === "late" ? "today-due-late" : ""}>{dueText(it)}</span>
        </div>
        <Link to={it.path} className="today-open tk-card-do">Do this →</Link>
      </div>
    );
  }

  const days14 = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const timelineLate = items.filter((i) => i.group === "late");
  const timelineOf = (iso) => items.filter((i) => i.group !== "late" && i.due === iso);
  const timelineBeyond = items.filter((i) => i.group !== "late" && ((i.due && i.due > days14[13]) || !i.due));

  return (
    <div className="today-page tasks-page">
      <div className="today-header">
        <div>
          <h1>Tasks</h1>
          <p className="today-subtitle">{summary} · {longDate(new Date())}</p>
        </div>
        <button type="button" className="today-add" onClick={() => setAdding(true)}>+ Add a task</button>
      </div>

      {error && <div className="hh-form-banner hh-form-banner-error">{error}</div>}
      {toast && <div className="today-toast" role="status">✓ {toast}</div>}

      <div className="tasks-shell">
        <aside className="tasks-side">
          <TasksCalendar dueDates={dueDates} counts={dayCounts} selected={day} onSelect={setDay} today={today} />
          <div className="tasks-side-links">
            <Link to="/staff/calendar" className="today-link-btn">Calendar page ›</Link>
            <Link to="/staff/activity" className="today-link-btn">Activity ›</Link>
          </div>
        </aside>

        <div className="tasks-main">
          <div className="today-tabs" role="tablist" aria-label="Tasks views">
            {TABS.map((t) => (
              <button key={t.key} type="button" role="tab" aria-selected={view === t.key} className={"today-tab" + (view === t.key ? " is-on" : "")} onClick={() => pickTab(t.key)}>
                {t.label}
                {t.key === "board" && <span className="today-tab-count">{items.length}</span>}
                {t.key === "fees" && <span className="today-tab-count">{fees.length}</span>}
              </button>
            ))}
          </div>

          {day && view !== "fees" && (
            <div className="tasks-day-note">
              Showing <strong>{longDate(new Date(day + "T00:00:00"))}</strong>
              <button type="button" onClick={() => setDay(null)}>Show everything ×</button>
            </div>
          )}

          {view === "board" && (
            <div className="tk-board">
              {COLUMNS.map((col) => {
                const cards = shownItems.filter((i) => i.group === col.key);
                return (
                  <div key={col.key} className={"tk-col" + (col.tone === "late" ? " is-late" : "")}>
                    <div className="tk-col-head">{col.label} <span className="tk-col-count">{cards.length}</span></div>
                    <div className="tk-col-body">
                      {cards.length === 0 ? <p className="tk-col-empty">Nothing</p> : cards.map(renderCard)}
                    </div>
                  </div>
                );
              })}
              {!day && (
                <div className="tk-col is-done">
                  <div className="tk-col-head">Done this week <span className="tk-col-count">{doneRows.length}</span></div>
                  <div className="tk-col-body">
                    {doneRows.length === 0 ? (
                      <p className="tk-col-empty">Nothing yet</p>
                    ) : (
                      doneRows.map((d) => (
                        <div key={d.id} className="tk-card is-done">
                          <div className="tk-card-top">
                            <button type="button" className="today-check is-done" onClick={() => (d.task ? handleToggleTask(d.task) : handleStepUndo(d.actionRow))} disabled={busyId === d.id} aria-label="Mark not done" title="Click to undo">✓</button>
                            <span className="tk-card-title">{d.title}</span>
                          </div>
                          <div className="tk-card-meta">
                            <span className="today-task-family-name">{d.familyName}</span>
                            {" · "}
                            <span className="today-done-by">By {whoName(d.done_by)}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {view === "timeline" && (
            <div className="tk-timeline">
              {timelineLate.length > 0 && (
                <div className="tk-tl-col is-late">
                  <div className="tk-tl-head">
                    <span className="tk-tl-wd">Overdue</span>
                    <span className="tk-tl-late-n">{timelineLate.length}</span>
                  </div>
                  <div className="tk-col-body">{timelineLate.map(renderCard)}</div>
                </div>
              )}
              {days14.map((iso) => {
                const d = new Date(iso + "T00:00:00");
                const cards = timelineOf(iso);
                const isToday = iso === today;
                return (
                  <div key={iso} className={"tk-tl-col" + (isToday ? " is-today" : "") + (iso === day ? " is-sel" : "")}>
                    <div className="tk-tl-head">
                      <span className="tk-tl-wd">{d.toLocaleDateString(undefined, { weekday: "short" })}</span>
                      <span className={"tk-tl-date" + (isToday ? " is-today" : "")}>{d.getDate()}</span>
                    </div>
                    <div className="tk-col-body">{cards.length === 0 ? <p className="tk-tl-empty" aria-hidden="true" /> : cards.map(renderCard)}</div>
                  </div>
                );
              })}
              {timelineBeyond.length > 0 && (
                <div className="tk-tl-col">
                  <div className="tk-tl-head">
                    <span className="tk-tl-wd">Later</span>
                    <span className="tk-tl-late-n">{timelineBeyond.length}</span>
                  </div>
                  <div className="tk-col-body">{timelineBeyond.map(renderCard)}</div>
                </div>
              )}
            </div>
          )}

          {view === "list" && (
            <>
              <section className="today-card today-tasks">
                {shownItems.length === 0 && <p className="today-clear">All clear. Nothing to do right now.</p>}
                {LIST_GROUPS.map((g) => {
                  const rows = shownItems.filter((i) => i.group === g.key);
                  if (rows.length === 0) return null;
                  return (
                    <div key={g.key} className="today-group">
                      <h2 className={"today-group-title" + (g.tone === "late" ? " is-late" : "")}>{g.label} <span className="today-group-count">{rows.length}</span></h2>
                      <ul className="today-task-list">{rows.map(renderRow)}</ul>
                    </div>
                  );
                })}
              </section>
              {!day && doneRows.length > 0 && (
                <section className="today-card today-tasks">
                  <div className="today-group">
                    <h2 className="today-group-title">Done this week <span className="today-group-count">{doneRows.length}</span></h2>
                    <ul className="today-task-list">
                      {doneRows.map((d) => (
                        <li key={d.id} className="today-task is-done">
                          <button type="button" className="today-check is-done" onClick={() => (d.task ? handleToggleTask(d.task) : handleStepUndo(d.actionRow))} disabled={busyId === d.id} aria-label="Mark not done" title="Click to undo">✓</button>
                          <div className="today-task-text">
                            <div className="today-task-title">{d.title}</div>
                            <div className="today-task-meta">
                              <span className="today-task-family-name">{d.familyName}</span>
                              {" · "}
                              <span className="today-done-by">Done by {whoName(d.done_by)} · {doneWhen(d.done_at)}</span>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>
              )}
            </>
          )}

          {view === "fees" && (
            <section className="today-card today-tasks">
              <div className="today-group">
                <h2 className="today-group-title">Fees families still owe us <span className="today-group-count">{fees.length}</span></h2>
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
                          <div className="today-task-state">{payMoney(p) ? `${payMoney(p)}. ` : ""}{payState(p)}</div>
                          <div className="today-task-meta">
                            <span className="today-task-family-name">{p.familyName}</span>
                            {" · "}
                            <span className={p.isOverdue ? "today-due-late" : ""}>{p.due_date ? `${p.isOverdue ? "Was due" : "Due"} ${shortDate(p.due_date)}` : "No due date"}</span>
                          </div>
                        </Link>
                        <div className="today-task-actions">
                          <Link to={path} className="today-open">Do this →</Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>
          )}
        </div>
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
