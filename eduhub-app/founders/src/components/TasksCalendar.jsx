import { useState } from "react";

// A small month calendar for the Tasks page (22/12/2026). Click a day to show only
// that day's tasks; click it again (or "Show everything") to clear. A gold dot marks
// days that have something to do. Read only, brand colours, big enough to tap.

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const iso = (d) => d.toLocaleDateString("en-CA");

function monthGrid(base) {
  const first = new Date(base.getFullYear(), base.getMonth(), 1);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7)); // back to Monday
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

export default function TasksCalendar({ dueDates, counts = {}, selected, onSelect, today }) {
  const [month, setMonth] = useState(() => {
    const d = today ? new Date(today + "T00:00:00") : new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const days = monthGrid(month);
  const title = month.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const step = (n) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  return (
    <div className="tcal">
      <div className="tcal-head">
        <button type="button" className="tcal-nav" onClick={() => step(-1)} aria-label="Previous month">‹</button>
        <strong>{title}</strong>
        <button type="button" className="tcal-nav" onClick={() => step(1)} aria-label="Next month">›</button>
      </div>
      <div className="tcal-grid tcal-weekdays" aria-hidden="true">
        {WEEK.map((w) => (
          <span key={w} className="tcal-wd">{w}</span>
        ))}
      </div>
      <div className="tcal-grid">
        {days.map((d) => {
          const key = iso(d);
          const inMonth = d.getMonth() === month.getMonth();
          const has = dueDates.has(key);
          const isToday = key === today;
          const isSel = key === selected;
          return (
            <button
              key={key}
              type="button"
              className={
                "tcal-day" +
                (inMonth ? "" : " is-out") +
                (isToday ? " is-today" : "") +
                (isSel ? " is-sel" : "")
              }
              onClick={() => onSelect(isSel ? null : key)}
              aria-pressed={isSel}
              aria-label={d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }) + (has ? `, ${counts[key] || ""} to do` : "")}
            >
              <span className="tcal-num">{d.getDate()}</span>
              {has && <span className="tcal-dot" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      {selected && (
        <button type="button" className="tcal-clear" onClick={() => onSelect(null)}>
          Show everything
        </button>
      )}
    </div>
  );
}
