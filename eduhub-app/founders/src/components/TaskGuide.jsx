import { useEffect, useState } from "react";
import { guideFor } from "../lib/taskGuide";
import { setTaskDone } from "../lib/staffData";
import "./TaskGuide.css";

// A new-app style walkthrough (22/12/2026). When someone clicks a task and lands on the family
// page, a card at the bottom says what to do, step by step. Steps that can take you somewhere
// (open the school's row, open the email already written) do it when you press the button.
// It plays by itself the first time for each kind of task, then sits as a "Show me how" button.
// A real task's last step ticks it off and goes back to the Tasks page.

const seenKey = (step) => "hh_guide_seen_" + step;
function alreadySeen(step) {
  try {
    return localStorage.getItem(seenKey(step)) === "1";
  } catch {
    return false;
  }
}
function markSeen(step) {
  try {
    localStorage.setItem(seenKey(step), "1");
  } catch {
    /* private window: it will just play again */
  }
}

export default function TaskGuide({ step, school, tab, taskId, onAction }) {
  const guide = guideFor(step);
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (guide && !alreadySeen(step)) {
      setI(0);
      setOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  if (!guide) return null;

  const stepObj = guide.steps[i];
  const last = i >= guide.steps.length - 1;

  function run(go) {
    if (go && onAction) onAction({ ...go, school, tab });
  }
  function close() {
    markSeen(step);
    setOpen(false);
    setI(0);
  }
  async function finishAndTick() {
    if (taskId) {
      setBusy(true);
      try {
        await setTaskDone(taskId, true);
        setDone(true);
        markSeen(step);
        setTimeout(() => window.location.assign("/staff/today"), 900);
        return;
      } catch {
        /* if it will not save, just close; they can tick it on the Tasks page */
      } finally {
        setBusy(false);
      }
    }
    close();
  }
  function primary() {
    if (stepObj.go) {
      run(stepObj.go);
      if (last) close();
      else setI(i + 1);
      return;
    }
    if (last) finishAndTick();
    else setI(i + 1);
  }
  const primaryLabel = stepObj.go ? stepObj.label || "Next" : last ? (taskId ? "Mark this done" : "Got it") : "Next";

  if (!open) {
    return (
      <button type="button" className="tg-fab" onClick={() => { setI(0); setOpen(true); }}>
        <span aria-hidden="true">？</span> Show me how
      </button>
    );
  }
  if (done) {
    return (
      <div className="tg-card tg-done" role="status">
        <div className="tg-done-tick" aria-hidden="true">✓</div>
        <div className="tg-done-text">Done. Taking you back to your tasks…</div>
      </div>
    );
  }

  return (
    <div className="tg-card" role="dialog" aria-label={guide.title}>
      <button type="button" className="tg-x" onClick={close} aria-label="Close the guide">✕</button>
      <div className="tg-head">{guide.title}</div>
      <div className="tg-step">
        <span className="tg-num">{i + 1}</span>
        <p className="tg-text">{stepObj.text}</p>
      </div>
      <div className="tg-dots" aria-hidden="true">
        {guide.steps.map((_, n) => (
          <span key={n} className={"tg-dot" + (n === i ? " is-on" : "")} />
        ))}
      </div>
      <div className="tg-foot">
        {i > 0 ? (
          <button type="button" className="tg-back" onClick={() => setI(i - 1)}>Back</button>
        ) : (
          <button type="button" className="tg-back" onClick={close}>Skip</button>
        )}
        <button type="button" className="tg-next" onClick={primary} disabled={busy}>{primaryLabel}</button>
      </div>
    </div>
  );
}
