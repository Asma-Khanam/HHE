import { useEffect, useRef, useState } from "react";
import { guideFor } from "../lib/taskGuide";
import { setTaskDone } from "../lib/staffData";
import "./TaskGuide.css";

// A small coach mark (22/12/2026). It rings the real thing on the page and walks the consultant
// through it with Back / Next, moving the page itself as they go (opens the row, opens the email).
// Plays by itself the first time for each kind of task; after that it's a little "Show me how" button.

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

  // On each step: open what it needs, then find and ring the element.
  useEffect(() => {
    if (!open || !stepObj) return undefined;
    setRect(null);
    if (stepObj.go && onAction) onAction({ ...stepObj.go, school, tab });
    const sel = stepObj.selector ? stepObj.selector.replace("{school}", school || "") : null;
    if (!sel) return undefined;
    let tries = 0;
    const measure = () => {
      const el = document.querySelector(sel);
      if (!el) return false;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
      return true;
    };
    timer.current = setInterval(() => {
      tries += 1;
      if (measure() || tries > 25) clearInterval(timer.current);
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
  async function finish() {
    if (taskId) {
      setBusy(true);
      try {
        await setTaskDone(taskId, true);
        setDone(true);
        markSeen(step);
        setTimeout(() => window.location.assign("/staff/today"), 900);
        return;
      } catch { /* fall through to close */ } finally { setBusy(false); }
    }
    close();
  }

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

  // Place the little card under the ringed element, or above if it's low on screen; else bottom-right.
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1000;
  let tipStyle = { top: 18, left: "50%", transform: "translateX(-50%)" };
  if (rect) {
    const below = rect.top + rect.height + 150 < vh;
    const top = below ? rect.top + rect.height + 12 : Math.max(12, rect.top - 150);
    const left = Math.min(Math.max(12, rect.left), vw - 312);
    tipStyle = { top, left };
  }

  return (
    <>
      {rect && <div className="tg-ring" style={{ top: rect.top - 6, left: rect.left - 6, width: rect.width + 12, height: rect.height + 12 }} aria-hidden="true" />}
      <div className="tg-tip" style={tipStyle} role="dialog" aria-label={guide.title}>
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
            {last ? (
              <button type="button" className="tg-next" onClick={finish} disabled={busy}>{taskId ? "Mark done" : "Done"}</button>
            ) : (
              <button type="button" className="tg-next" onClick={() => setI(i + 1)}>Next</button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
