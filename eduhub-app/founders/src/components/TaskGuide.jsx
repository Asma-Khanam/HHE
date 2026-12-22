import { useEffect, useRef, useState } from "react";
import { guideFor } from "../lib/taskGuide";
import { setTaskDone } from "../lib/staffData";
import "./TaskGuide.css";

// A small, fixed coach card (22/12/2026). It walks the consultant through a task with Back / Next.
// On an email task, Next opens the email already written (the family page renders it); they check it
// and press Send, and the task ticks off by itself. The highlight ring is best effort and never
// moves the card, so the card is always readable at the bottom and the flow never breaks.

const seenKey = (step) => "hh_guide_seen_" + step;
const seen = (step) => {
  try { return localStorage.getItem(seenKey(step)) === "1"; } catch { return false; }
};
const markSeen = (step) => {
  try { localStorage.setItem(seenKey(step), "1"); } catch { /* private window */ }
};

export default function TaskGuide({ step, school, tab, taskId, onAction }) {
  const guide = guideFor(step);
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const timer = useRef(null);

  useEffect(() => {
    if (guide && !seen(step)) { setI(0); setOpen(true); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const steps = guide ? guide.steps : [];
  const stepObj = steps[i];

  // On each step: open the tab it needs, then try (best effort) to ring the element.
  useEffect(() => {
    if (!open || !stepObj) return undefined;
    setRect(null);
    if (stepObj.go && onAction) onAction({ ...stepObj.go, school, tab });
    const sel = stepObj.highlight ? stepObj.highlight.replace("{school}", school || "") : null;
    if (!sel) return undefined;
    let tries = 0;
    const find = () => {
      const el = document.querySelector(sel);
      if (!el) return false;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
      return true;
    };
    timer.current = setInterval(() => {
      tries += 1;
      if (find() || tries > 25) clearInterval(timer.current);
    }, 120);
    const onMove = () => {
      const el = document.querySelector(sel);
      if (el) {
        const r = el.getBoundingClientRect();
        setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
      }
    };
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      clearInterval(timer.current);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, i, step]);

  if (!guide) return null;
  const last = i >= steps.length - 1;

  function close() { markSeen(step); setOpen(false); setI(0); setRect(null); }

  function onPrimary() {
    // The email step: open the ready-made email and step aside.
    if (stepObj.opensEmail) {
      if (onAction) onAction({ type: "enquiryDraft", school, tab });
      close();
      return;
    }
    if (!last) { setI(i + 1); return; }
    // Last step with a real task: tick it off and go back to Tasks.
    if (taskId) {
      setBusy(true);
      setTaskDone(taskId, true)
        .then(() => {
          setDone(true);
          markSeen(step);
          setTimeout(() => window.location.assign("/staff/today"), 900);
        })
        .catch(() => { setBusy(false); close(); });
      return;
    }
    close();
  }

  const label = stepObj.opensEmail ? "Open the email" : last ? (taskId ? "Mark done" : "Done") : "Next";

  if (!open) {
    return (
      <button type="button" className="tg-fab" onClick={() => { setI(0); setOpen(true); }}>
        <span aria-hidden="true">？</span> Show me how
      </button>
    );
  }
  if (done) {
    return <div className="tg-tip tg-done" role="status"><span aria-hidden="true">✓</span> Done. Back to your tasks…</div>;
  }

  return (
    <>
      {rect && <div className="tg-ring" style={{ top: rect.top - 6, left: rect.left - 6, width: rect.width + 12, height: rect.height + 12 }} aria-hidden="true" />}
      <div className="tg-tip" role="dialog" aria-label={guide.title}>
        <div className="tg-tip-head">
          <span className="tg-tip-title">{guide.title}</span>
          <button type="button" className="tg-x" onClick={close} aria-label="Close">✕</button>
        </div>
        <p className="tg-tip-text">{stepObj.text}</p>
        <div className="tg-tip-foot">
          <span className="tg-step-of">{i + 1} of {steps.length}</span>
          <div className="tg-btns">
            {i > 0 ? (
              <button type="button" className="tg-back" onClick={() => setI(i - 1)}>Back</button>
            ) : (
              <button type="button" className="tg-back" onClick={close}>Skip</button>
            )}
            <button type="button" className="tg-next" onClick={onPrimary} disabled={busy}>{label}</button>
          </div>
        </div>
      </div>
    </>
  );
}
