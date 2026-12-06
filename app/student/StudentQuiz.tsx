"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { StudentQuestion, StudentTopic } from "./student-bank";

type Mark = "y" | "p" | "n";
type Progress = Record<string, { n: number; y: number; last: Mark; t: number }>;
type Card = StudentQuestion & { topicId: string; topicName: string };
type Mode = "setup" | "test" | "done" | "list";
type Types = { s: boolean; e: boolean; c: boolean };

const PROGRESS_KEY = "stp-selftest-progress-v1";
const SETTINGS_KEY = "stp-selftest-settings-v1";
const COUNTS = [10, 20, 30, 0];
const TYPE_LABEL: Record<StudentQuestion["k"], string> = { s: "Quick recall", e: "Explain", c: "Fill the gap" };

const read = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private browsing: progress just isn't kept */
  }
};
function shuffle<T>(items: T[]): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const yearLabel = (year: number, course: string) => (year <= 10 ? `Year ${year} Science` : `Year ${year} ${course}`);

export default function StudentQuiz({ topics }: { topics: StudentTopic[] }) {
  // The year buttons follow the bank, so switching senior years on in student-bank.ts brings them straight back.
  const YEARS = useMemo(() => [...new Set(topics.map((t) => t.year))].sort((a, b) => a - b), [topics]);
  const yearRange = YEARS.length ? `Years ${YEARS[0]}–${YEARS[YEARS.length - 1]}` : "";
  const [year, setYear] = useState<number | null>(null);
  const [course, setCourse] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [focusPick, setFocusPick] = useState<Record<string, string[]>>({});
  const [count, setCount] = useState(10);
  const [types, setTypes] = useState<Types>({ s: true, e: true, c: true });
  const [prioritise, setPrioritise] = useState(true);
  const [progress, setProgress] = useState<Progress>({});
  const [mode, setMode] = useState<Mode>("setup");
  const [deck, setDeck] = useState<Card[]>([]);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [attempt, setAttempt] = useState("");
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [showAll, setShowAll] = useState(false);
  const [note, setNote] = useState("");
  const revealRef = useRef<HTMLButtonElement>(null);
  const topRef = useRef<HTMLDivElement>(null);

  // Restore progress and the last selection; a shared link (?year=9&course=…&topics=…) wins over the saved one.
  useEffect(() => {
    // localStorage only exists in the browser, so saved state is restored after the static page hydrates.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setProgress(read<Progress>(PROGRESS_KEY, {}));
    const saved = read<{ year?: number; course?: string; picked?: string[]; count?: number; types?: Types; prioritise?: boolean }>(SETTINGS_KEY, {});
    const params = new URLSearchParams(window.location.search);
    const qYear = Number(params.get("year"));
    const qTopics = (params.get("topics") || "").split(",").filter((id) => topics.some((t) => t.id === id));
    const y = YEARS.includes(qYear) ? qYear : qTopics.length ? topics.find((t) => t.id === qTopics[0])!.year : saved.year;
    if (y && YEARS.includes(y)) {
      const courses = [...new Set(topics.filter((t) => t.year === y).map((t) => t.course))];
      const qCourse = params.get("course");
      const c = qTopics.length ? topics.find((t) => t.id === qTopics[0])!.course : qCourse && courses.includes(qCourse) ? qCourse : saved.course && courses.includes(saved.course) && saved.year === y ? saved.course : courses.length === 1 ? courses[0] : null;
      setYear(y);
      setCourse(c);
      const fromSaved = saved.year === y && saved.course === c ? (saved.picked ?? []) : [];
      setPicked((qTopics.length ? qTopics : fromSaved).filter((id) => topics.some((t) => t.id === id && t.year === y && t.course === c)));
    }
    if (saved.count !== undefined && COUNTS.includes(saved.count)) setCount(saved.count);
    if (saved.types) setTypes(saved.types);
    if (saved.prioritise !== undefined) setPrioritise(saved.prioritise);
  }, [topics, YEARS]);

  useEffect(() => {
    if (year) write(SETTINGS_KEY, { year, course, picked, count, types, prioritise });
  }, [year, course, picked, count, types, prioritise]);

  const courses = useMemo(() => (year ? [...new Set(topics.filter((t) => t.year === year).map((t) => t.course))] : []), [topics, year]);
  const visible = useMemo(() => topics.filter((t) => t.year === year && t.course === course), [topics, year, course]);
  const chosen = useMemo(() => visible.filter((t) => picked.includes(t.id)), [visible, picked]);

  const pool = useMemo<Card[]>(() => chosen.flatMap((t) => {
    const fs = focusPick[t.id];
    return t.qs
      .filter((q) => types[q.k] && (!fs || !fs.length || (q.f && fs.includes(q.f))))
      .map((q) => ({ ...q, topicId: t.id, topicName: t.name }));
  }), [chosen, focusPick, types]);

  const mastery = (t: StudentTopic) => {
    const done = t.qs.filter((q) => progress[q.id]?.last === "y").length;
    const tried = t.qs.filter((q) => progress[q.id]).length;
    return { done, tried, pct: Math.round((100 * done) / t.qs.length) };
  };

  function chooseYear(y: number) {
    setYear(y);
    const cs = [...new Set(topics.filter((t) => t.year === y).map((t) => t.course))];
    setCourse(cs.length === 1 ? cs[0] : course && cs.includes(course) ? course : null);
    setPicked([]);
    setFocusPick({});
  }
  function chooseCourse(c: string) {
    setCourse(c);
    setPicked([]);
    setFocusPick({});
  }
  const toggleTopic = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  function toggleFocus(topicId: string, focusId: string) {
    setFocusPick((all) => {
      const cur = all[topicId] ?? [];
      return { ...all, [topicId]: cur.includes(focusId) ? cur.filter((x) => x !== focusId) : [...cur, focusId] };
    });
  }

  function start(cards: Card[]) {
    setDeck(cards);
    setIdx(0);
    setMarks({});
    setRevealed(false);
    setAttempt("");
    setMode("test");
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  function buildDeck() {
    let ordered: Card[];
    if (prioritise) {
      // Missed questions first, then part-right, then new ones, then those already known (longest ago first).
      const rank = (c: Card) => {
        const p = progress[c.id];
        if (!p) return 2;
        return p.last === "n" ? 0 : p.last === "p" ? 1 : 3;
      };
      ordered = shuffle(pool).sort((a, b) => rank(a) - rank(b) || (rank(a) === 3 ? (progress[a.id]?.t ?? 0) - (progress[b.id]?.t ?? 0) : 0));
    } else ordered = shuffle(pool);
    const take = count === 0 ? ordered : ordered.slice(0, count);
    start(shuffle(take));
  }

  const card = deck[idx];
  function reveal() {
    setRevealed(true);
  }
  function mark(m: Mark) {
    if (!card) return;
    const nextMarks = { ...marks, [card.id]: m };
    setMarks(nextMarks);
    setProgress((old) => {
      const prev = old[card.id];
      const next = { ...old, [card.id]: { n: (prev?.n ?? 0) + 1, y: (prev?.y ?? 0) + (m === "y" ? 1 : 0), last: m, t: Date.now() } };
      write(PROGRESS_KEY, next);
      return next;
    });
    if (idx + 1 >= deck.length) {
      setMode("done");
      requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } else {
      setIdx(idx + 1);
      setRevealed(false);
      setAttempt("");
    }
  }

  useEffect(() => {
    if (mode !== "test") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) {
        if (e.key === "Enter" && !revealed) { e.preventDefault(); reveal(); }
        return;
      }
      if ((e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      if (!revealed && (e.key === " " || e.key === "Enter")) { e.preventDefault(); reveal(); }
      else if (revealed && e.key === "1") mark("y");
      else if (revealed && e.key === "2") mark("p");
      else if (revealed && e.key === "3") mark("n");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (mode === "test" && revealed) document.querySelector<HTMLButtonElement>(".sq-mark-y")?.focus();
  }, [mode, revealed, idx]);

  function copyLink() {
    const url = new URL(window.location.href);
    url.search = "";
    if (year) url.searchParams.set("year", String(year));
    if (course && courses.length > 1) url.searchParams.set("course", course);
    if (picked.length) url.searchParams.set("topics", picked.join(","));
    navigator.clipboard?.writeText(url.toString()).then(() => flash("Link copied. Share it with your class."), () => flash(url.toString()));
  }
  function flash(msg: string) {
    setNote(msg);
    window.setTimeout(() => setNote(""), 3000);
  }
  function resetProgress() {
    if (!window.confirm("Clear your saved results for every topic on this device?")) return;
    setProgress({});
    write(PROGRESS_KEY, {});
    flash("Your saved results have been cleared.");
  }

  const header = (
    <header className="sq-top">
      <div className="sq-wrap sq-top-inner">
        <a className="sq-brand" href="./" onClick={(e) => { e.preventDefault(); setMode("setup"); }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- static export, images are unoptimised */}
          <img src="../stpeters-crest.webp" alt="" width={40} height={40} />
          <span><strong>Science Self-Test</strong><small>St Peter&apos;s · {yearRange}</small></span>
        </a>
        <a className="sq-home" href="https://stp-science.github.io/stp-junior-science-homepage/">Student homepage</a>
      </div>
    </header>
  );

  /* ------------------------------ test ------------------------------ */
  if (mode === "test" && card) {
    const topic = topics.find((t) => t.id === card.topicId);
    const focus = topic?.focuses?.find((f) => f.id === card.f);
    const prev = progress[card.id];
    return (
      <div className="sq">
        {header}
        <main className="sq-wrap" ref={topRef}>
          <div className="sq-testbar">
            <button className="sq-link" onClick={() => setMode(Object.keys(marks).length ? "done" : "setup")}>← {Object.keys(marks).length ? "Finish now" : "Back"}</button>
            <span>Question {idx + 1} of {deck.length}</span>
          </div>
          <div className="sq-bar" role="progressbar" aria-valuemin={0} aria-valuemax={deck.length} aria-valuenow={idx}><span style={{ width: `${(100 * idx) / deck.length}%` }} /></div>
          <article className="sq-card" aria-live="polite">
            <div className="sq-card-meta">
              <span className={`sq-type sq-type-${card.k}`}>{TYPE_LABEL[card.k]}</span>
              <span>{card.topicName}{focus ? ` · LF${focus.n}` : ""}</span>
              {prev && <span className={`sq-prev sq-prev-${prev.last}`}>Last time: {prev.last === "y" ? "got it" : prev.last === "p" ? "partly" : "not yet"}</span>}
            </div>
            <h1 className="sq-question">{card.k === "c" ? card.q.split("________").map((part, i, arr) => (
              <span key={i}>{part}{i < arr.length - 1 && <span className="sq-gap">{revealed ? card.a : "?"}</span>}</span>
            )) : card.q}</h1>
            <label className="sq-attempt">
              <span>Your answer <small>(optional, only you see this)</small></span>
              <textarea value={attempt} onChange={(e) => setAttempt(e.target.value)} rows={card.k === "e" ? 4 : 2} placeholder={card.k === "e" ? "Write your explanation from memory…" : "Type or say your answer…"} readOnly={revealed} />
            </label>
            {!revealed ? (
              <button ref={revealRef} className="sq-btn sq-primary sq-reveal" onClick={reveal}>Show answer <kbd>Space</kbd></button>
            ) : (
              <>
                <div className="sq-answer">
                  <div className="sq-label">Answer</div>
                  <p>{card.a}</p>
                </div>
                <p className="sq-ask">How did you do?</p>
                <div className="sq-marks">
                  <button className="sq-mark sq-mark-y" onClick={() => mark("y")}>✓ Got it <kbd>1</kbd></button>
                  <button className="sq-mark sq-mark-p" onClick={() => mark("p")}>≈ Partly <kbd>2</kbd></button>
                  <button className="sq-mark sq-mark-n" onClick={() => mark("n")}>✗ Not yet <kbd>3</kbd></button>
                </div>
              </>
            )}
          </article>
          <p className="sq-tip">Try to answer before you look. Getting it wrong first and then checking still helps you remember.</p>
        </main>
      </div>
    );
  }

  /* ------------------------------ done ------------------------------ */
  if (mode === "done") {
    const answered = deck.filter((c) => marks[c.id]);
    const y = answered.filter((c) => marks[c.id] === "y").length;
    const p = answered.filter((c) => marks[c.id] === "p").length;
    const n = answered.filter((c) => marks[c.id] === "n").length;
    const missed = answered.filter((c) => marks[c.id] !== "y");
    const byTopic = [...new Set(answered.map((c) => c.topicId))].map((id) => {
      const list = answered.filter((c) => c.topicId === id);
      return { id, name: list[0].topicName, total: list.length, got: list.filter((c) => marks[c.id] === "y").length };
    });
    const pct = answered.length ? Math.round((100 * (y + p / 2)) / answered.length) : 0;
    return (
      <div className="sq">
        {header}
        <main className="sq-wrap" ref={topRef}>
          <section className="sq-panel sq-result">
            <div className="sq-score" style={{ ["--pct" as string]: `${pct}%` }}><b>{y}</b><span>of {answered.length}</span></div>
            <div>
              <div className="sq-label">{yearLabel(year ?? 0, course ?? "")}</div>
              <h1>{answered.length === 0 ? "No questions answered" : pct >= 85 ? "Excellent recall!" : pct >= 60 ? "Good work. Keep going." : "Good effort. Practise the ones you missed."}</h1>
              <div className="sq-tally"><span className="y">✓ {y} got it</span><span className="p">≈ {p} partly</span><span className="n">✗ {n} not yet</span></div>
            </div>
          </section>
          <div className="sq-actions">
            {missed.length > 0 && <button className="sq-btn sq-primary" onClick={() => start(shuffle(missed))}>Retry the {missed.length} I missed</button>}
            <button className="sq-btn" onClick={buildDeck} disabled={!pool.length}>New quiz, same topics</button>
            <button className="sq-btn" onClick={() => setMode("setup")}>Change topics</button>
            {missed.length > 0 && <button className="sq-btn" onClick={() => window.print()}>Print my missed questions</button>}
          </div>
          {byTopic.length > 1 && (
            <section className="sq-panel">
              <h2>By topic</h2>
              {byTopic.map((t) => (
                <div className="sq-topicbar" key={t.id}><span>{t.name}</span><span className="sq-mini"><i style={{ width: `${(100 * t.got) / t.total}%` }} /></span><b>{t.got}/{t.total}</b></div>
              ))}
            </section>
          )}
          {missed.length > 0 && (
            <section className="sq-panel sq-print">
              <h2>Questions to go over</h2>
              <p className="sq-muted sq-noprint">Read these again, then cover the answer and try once more. They will come up first in your next quiz.</p>
              <ol className="sq-review">
                {missed.map((c) => (
                  <li key={c.id}>
                    <span className={`sq-dot ${marks[c.id]}`} aria-label={marks[c.id] === "p" ? "Partly" : "Not yet"} />
                    <div><p className="q">{c.k === "c" ? c.q.replace("________", "____") : c.q}</p><p className="a">{c.a}</p><small>{c.topicName}</small></div>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </main>
      </div>
    );
  }

  /* ------------------------------ list ------------------------------ */
  if (mode === "list") {
    return (
      <div className="sq">
        {header}
        <main className="sq-wrap" ref={topRef}>
          <div className="sq-testbar sq-noprint">
            <button className="sq-link" onClick={() => setMode("setup")}>← Back</button>
            <div className="sq-actions" style={{ margin: 0 }}>
              <button className="sq-btn" onClick={() => setShowAll((v) => !v)}>{showAll ? "Hide all answers" : "Show all answers"}</button>
              <button className="sq-btn" onClick={() => window.print()}>Print</button>
            </div>
          </div>
          <h1 className="sq-h1">Revision questions</h1>
          <p className="sq-muted sq-noprint">Cover the answer, say or write yours, then tap the question to check.</p>
          {chosen.map((t) => {
            const qs = pool.filter((c) => c.topicId === t.id);
            const groups = t.focuses?.length ? t.focuses.map((f) => ({ key: f.id, title: `Learning Focus ${f.n}: ${f.t}`, qs: qs.filter((q) => q.f === f.id) })).filter((g) => g.qs.length) : [{ key: t.id, title: "", qs }];
            return (
              <section className="sq-panel sq-print" key={t.id}>
                <h2>{t.name}{t.std && <small> {t.std}</small>}</h2>
                {groups.map((g) => (
                  <div key={g.key}>
                    {g.title && <h3 className="sq-focus-h">{g.title}</h3>}
                    <ol className="sq-list">
                      {g.qs.map((c) => (
                        <li key={c.id}>
                          <details open={showAll}>
                            <summary>{c.k === "c" ? c.q.replace("________", "____") : c.q}</summary>
                            <p>{c.a}</p>
                          </details>
                        </li>
                      ))}
                    </ol>
                  </div>
                ))}
              </section>
            );
          })}
        </main>
      </div>
    );
  }

  /* ------------------------------ setup ------------------------------ */
  const typeCounts = chosen.reduce((acc, t) => { for (const q of t.qs) acc[q.k] += 1; return acc; }, { s: 0, e: 0, c: 0 } as Record<StudentQuestion["k"], number>);
  return (
    <div className="sq">
      {header}
      <main className="sq-wrap" ref={topRef}>
        <section className="sq-intro">
          <p className="sq-eyebrow">Retrieval practice · Homework</p>
          <h1>Test yourself</h1>
          <p>Pick your year and the topics you have learned. Answer each question from memory, then check the answer and be honest about how you did. Questions you miss come back first next time.</p>
        </section>

        <section className="sq-panel">
          <h2><span className="sq-step">1</span> Your year</h2>
          <div className="sq-chips" role="group" aria-label="Year group">
            {YEARS.map((y) => <button key={y} className="sq-chip" aria-pressed={year === y} onClick={() => chooseYear(y)}>Year {y}</button>)}
          </div>
          {year && courses.length > 1 && (
            <>
              <h3 className="sq-sub">Course</h3>
              <div className="sq-chips" role="group" aria-label="Course">
                {courses.map((c) => <button key={c} className="sq-chip" aria-pressed={course === c} onClick={() => chooseCourse(c)}>{c}</button>)}
              </div>
            </>
          )}
        </section>

        {year && course && (
          <section className="sq-panel">
            <div className="sq-panel-head">
              <h2><span className="sq-step">2</span> Topics</h2>
              <div className="sq-actions" style={{ margin: 0 }}>
                <button className="sq-link" onClick={() => setPicked(visible.map((t) => t.id))}>Select all</button>
                {picked.length > 0 && <button className="sq-link" onClick={() => { setPicked([]); setFocusPick({}); }}>Clear</button>}
              </div>
            </div>
            <p className="sq-muted">Choose topics you have already been taught. Mixing a few topics together helps you remember more.</p>
            <ul className="sq-topics">
              {visible.map((t) => {
                const m = mastery(t);
                const on = picked.includes(t.id);
                return (
                  <li key={t.id} className={on ? "on" : ""}>
                    <label className="sq-topic">
                      <input type="checkbox" checked={on} onChange={() => toggleTopic(t.id)} />
                      <span className="sq-topic-name">{t.name}{t.opt && <em className="sq-tag">If time allows</em>}{t.std && <small>{t.std}</small>}</span>
                      <span className="sq-topic-meta" title={`${m.done} of ${t.qs.length} questions answered correctly last time`}>
                        {m.tried > 0 && <span className="sq-mini"><i style={{ width: `${m.pct}%` }} /></span>}
                        <span>{m.tried > 0 ? `${m.pct}% known` : `${t.qs.length} questions`}</span>
                      </span>
                    </label>
                    {on && t.focuses && t.focuses.length > 1 && (
                      <div className="sq-focuses">
                        <span>Learning Focus:</span>
                        <button className="sq-fchip" aria-pressed={!(focusPick[t.id]?.length)} onClick={() => setFocusPick((a) => ({ ...a, [t.id]: [] }))}>All</button>
                        {t.focuses.map((f) => (
                          <button key={f.id} className="sq-fchip" title={f.t} aria-pressed={!!focusPick[t.id]?.includes(f.id)} onClick={() => toggleFocus(t.id, f.id)}>LF{f.n}</button>
                        ))}
                        {focusPick[t.id]?.length ? <small>{t.focuses.filter((f) => focusPick[t.id].includes(f.id)).map((f) => f.t).join(" · ")}</small> : null}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {year && course && (
          <section className="sq-panel">
            <h2><span className="sq-step">3</span> Your quiz</h2>
            <div className="sq-options">
              <div>
                <h3 className="sq-sub">How many questions?</h3>
                <div className="sq-chips" role="group" aria-label="Number of questions">
                  {COUNTS.map((c) => <button key={c} className="sq-chip" aria-pressed={count === c} onClick={() => setCount(c)}>{c === 0 ? "All" : c}</button>)}
                </div>
              </div>
              <div>
                <h3 className="sq-sub">Question types</h3>
                <div className="sq-checks">
                  {(["s", "e", "c"] as const).filter((k) => k !== "c" || year <= 10).map((k) => (
                    <label key={k}><input type="checkbox" checked={types[k]} onChange={() => setTypes((t) => ({ ...t, [k]: !t[k] }))} /> {TYPE_LABEL[k]}{picked.length > 0 && <small> ({typeCounts[k]})</small>}</label>
                  ))}
                </div>
              </div>
              <label className="sq-switch"><input type="checkbox" checked={prioritise} onChange={() => setPrioritise((v) => !v)} /> <span><b>Focus on what I got wrong before</b><small>Missed and new questions come first.</small></span></label>
            </div>
            <div className="sq-go">
              <button className="sq-btn sq-primary sq-big" disabled={!pool.length} onClick={buildDeck}>
                Start self-test{pool.length ? ` (${count === 0 ? pool.length : Math.min(count, pool.length)} questions)` : ""}
              </button>
              <button className="sq-btn" disabled={!pool.length} onClick={() => { setShowAll(false); setMode("list"); }}>See questions and answers</button>
              {picked.length > 0 && <button className="sq-link" onClick={copyLink}>Copy a link to these topics</button>}
            </div>
            {!picked.length && <p className="sq-muted">Choose at least one topic above.</p>}
            {picked.length > 0 && !pool.length && <p className="sq-muted">No questions match. Tick another question type or Learning Focus.</p>}
          </section>
        )}

        <footer className="sq-foot">
          <span>Your results are saved on this device only. Nobody else can see them.</span>
          {Object.keys(progress).length > 0 && <button className="sq-link" onClick={resetProgress}>Clear my results</button>}
        </footer>
        {note && <div className="sq-toast" role="status">{note}</div>}
      </main>
    </div>
  );
}
