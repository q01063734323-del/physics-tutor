"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { MathText } from "@/components/MathText";
import { TrainerExamContent } from "@/components/TrainerExamContent";
import {
  applyTheoryResult, emptyTheoryProgress, initialTheoryFilter, theoryLengths, theorySections, theoryStats,
  type TheoryCard, type TheoryFilter, type TheoryMode, type TheoryProgress, type TheoryResult, type TheorySection,
} from "@/lib/theory/theory-model";
import { theoryRequest, type TheoryCatalog } from "./shared";
import { displayPercent, sectionName, TheoryAnalytics } from "./TheoryAnalytics";
import s from "./TheoryTrainer.module.css";

const modes: [TheoryMode, string][] = [["exam", "Формат ЕГЭ"], ["blitz", "Верно / Неверно"], ["mistakes", "Работа над ошибками"], ["mixed", "Смешанная тренировка"]];
const symbols = ["orbit", "thermal", "bolt", "lens", "atom", "grid"] as const;
type IconName = typeof symbols[number];
function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, React.ReactNode> = {
    orbit: <><circle cx="12" cy="12" r="8"/><path d="M4.6 15.1c4.3-7.5 9.5-10.6 14.8-6.2"/><circle cx="16.5" cy="6" r="2" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/></>,
    thermal: <><path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0Zm2 2v-6"/><path d="M16 7h3m-3 3h2"/></>,
    bolt: <path d="M14 2 5 13h6l-1 9 9-12h-6l1-8Z"/>,
    lens: <><path d="M12 3C6 7 6 17 12 21c6-4 6-14 0-18ZM2 9h6m-6 6h6m8-6 6 3-6 3"/><path d="M2 12h20" strokeDasharray="2 2"/></>,
    atom: <><ellipse cx="12" cy="12" rx="9" ry="3.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(-60 12 12)"/><circle cx="12" cy="12" r="1" fill="currentColor"/></>,
    grid: <path d="M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z"/>,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

const guestKey = "physics-tutor:theory18:guest";
function loadGuest(): TheoryProgress {
  try {
    const data = JSON.parse(localStorage.getItem(guestKey) ?? "null");
    return data?.items && typeof data.exams === "number" && Array.isArray(data.trend) ? data : emptyTheoryProgress;
  } catch { return emptyTheoryProgress; }
}
function guestHints(progress: TheoryProgress, now: number) {
  const rows = Object.entries(progress.items);
  return {
    examMisses: Object.keys(progress.examMisses ?? {}), learned: rows.map(([id]) => id), missed: rows.filter(([, row]) => row.mistakes).map(([id]) => id),
    due: rows.filter(([, row]) => row.due <= now).map(([id]) => id),
    weak: rows.filter(([, row]) => row.streak === 0 || row.correct / row.attempts < 0.7).map(([id]) => id),
  };
}
type Log = { result: TheoryResult; first: boolean };
type Session = { queue: string[]; cursor: number; steps: Log[]; ended: boolean; scheduled: string[] };
type Pending = { id: string; operation: string; choice: boolean | string };

export default function TheoryTrainer() {
  const [identity, setIdentity] = useState<{ user: User | null; student: string | null }>();
  useEffect(() => onAuthStateChanged(auth, user => setIdentity({ user, student: new URLSearchParams(location.search).get("student") })), []);
  return identity
    ? <TheoryWorkspace key={(identity.user?.uid ?? "guest") + ":" + (identity.student ?? "self")} {...identity} />
    : <main className={s.shell}><p role="status">Загружаем тренажёр…</p></main>;
}

function TheoryWorkspace({ user, student }: { user: User | null; student: string | null }) {
  const [catalog, setCatalog] = useState<TheoryCatalog>();
  const [progress, setProgress] = useState<TheoryProgress>(emptyTheoryProgress);
  const [filter, setFilter] = useState<TheoryFilter>(initialTheoryFilter);
  const [analytics, setAnalytics] = useState(Boolean(student));
  const [session, setSession] = useState<Session>();
  const [card, setCard] = useState<TheoryCard>();
  const [selected, setSelected] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<TheoryResult>();
  const [pending, setPending] = useState<Pending>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [localWarning, setLocalWarning] = useState("");
  const [reload, setReload] = useState(0);
  const [now, setNow] = useState(0);
  const practice = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const control = new AbortController();
    theoryRequest<TheoryCatalog>(user, student ? "?student=" + encodeURIComponent(student) : "", undefined, control.signal).then(result => {
      if (control.signal.aborted) return;
      setCatalog(result);
      setProgress(result.progress ?? loadGuest());
      setNow(Date.now());
    }).catch(cause => { if (!control.signal.aborted) setError(cause.message); });
    return () => control.abort();
  }, [user, student, reload]);

  const labels = catalog?.labels ?? [];
  const activeSection = filter.sections.length === 1 ? filter.sections[0] : null;
  const availableTopics = [...new Set(labels.filter(item => !filter.sections.length || filter.sections.includes(item.section)).map(item => item.topic))];
  const id = session && !session.ended ? session.queue[session.cursor] : undefined;
  useEffect(() => {
    if (!id) return;
    const control = new AbortController();
    theoryRequest<{ card: TheoryCard }>(null, "?view=card&id=" + encodeURIComponent(id), undefined, control.signal)
      .then(result => { if (!control.signal.aborted) setCard(result.card); })
      .catch(cause => { if (!control.signal.aborted) setError(cause.message); });
    return () => control.abort();
  }, [id, reload]);

  function chooseSection(sections: TheorySection[]) {
    setFilter(current => ({ ...current, sections, topics: [] }));
    setAnalytics(false);
  }
  async function start(mode: TheoryMode = filter.mode) {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const current = { ...filter, mode };
      setFilter(current);
      const data = await theoryRequest<{ queue: string[] }>(user, "", { action: "start", filter: current, guest: user ? undefined : guestHints(progress, Date.now()) });
      if (!data.queue.length) {
        setError(mode === "mistakes" ? "В выбранных темах пока нет ошибок для повторения." : "В выбранных темах нет карточек для этого режима.");
        return;
      }
      setCard(undefined); setFeedback(undefined); setPending(undefined); setSelected([]);
      setSession({ queue: data.queue, cursor: 0, steps: [], ended: false, scheduled: [] });
      setAnalytics(false);
      requestAnimationFrame(() => practice.current?.focus());
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  async function answer(choice: Pending["choice"], retry = pending) {
    if (!id || busy || feedback || !session) return;
    const submission = retry ?? { id, choice, operation: crypto.randomUUID() };
    setBusy(true); setError(""); setPending(submission);
    try {
      const { result, progress: remote } = await theoryRequest<{ result: TheoryResult; progress: TheoryProgress | null }>(user, "", { action: "answer", ...submission });
      const time = Date.now();
      const next = remote ?? applyTheoryResult(progress, result, time);
      if (!user) try { localStorage.setItem(guestKey, JSON.stringify(next)); }
      catch { setLocalWarning("Браузер заблокировал сохранение гостевого прогресса."); }
      setProgress(next); setNow(time);
      const first = result.kind === "statement" && !progress.items[id];
      setSession(current => current && ({ ...current, steps: [...current.steps, { result, first }] }));
      setFeedback(result); setPending(undefined);
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  function advance() {
    if (!session || !feedback) return;
    const queue = [...session.queue], scheduled = [...session.scheduled];
    const remaining = queue.length - 1 - session.cursor;
    if (feedback.kind === "statement" && !feedback.correct && remaining >= 2 && !scheduled.includes(feedback.id) && scheduled.length < 5) {
      queue.splice(session.cursor + Math.min(4, remaining + 1), 0, feedback.id);
      scheduled.push(feedback.id);
    }
    const cursor = session.cursor + 1;
    setCard(undefined); setFeedback(undefined); setSelected([]); setError("");
    setSession({ ...session, queue, scheduled, cursor, ended: cursor >= queue.length });
    requestAnimationFrame(() => practice.current?.focus());
  }
  function leave() {
    setSession(undefined); setCard(undefined); setFeedback(undefined); setError(""); setPending(undefined); setSelected([]);
  }

  return <main className={s.shell}>
    <header className={s.nav}>
      <Link href="/trainer">← Тренажёр ЕГЭ</Link><span>PHYSICS TUTOR</span>
      <Link href={student ? "/preparation?student=" + encodeURIComponent(student) : user ? "/preparation" : "/#login"}>{student ? "Профиль ученика" : user ? "Моя подготовка" : "Войти"}</Link>
    </header>
    <div className={s.layout}>
      <div className={s.hero}>
        <div><div className={s.kicker}>ЕГЭ ПО ФИЗИКЕ <span>№18</span></div>
          <h1>{student ? "Прогресс ученика по теории" : "Тренажёр утверждений"}</h1>
          <p>Законы физики, экзаменационные задания и повторение ошибок.</p>
        </div>
        {!student && <button className={s.secondary} onClick={() => { leave(); setAnalytics(!analytics); }}>{analytics ? "К выбору тренировки" : "Мой прогресс"}</button>}
      </div>
      {error && <div className={s.error} role="alert">{error} {pending
        ? <button className={s.secondary} disabled={busy} onClick={() => void answer(pending.choice, pending)}>Повторить отправку</button>
        : (!catalog || (id && !card)) && <button className={s.secondary} onClick={() => { setError(""); setReload(value => value + 1); }}>Повторить загрузку</button>}</div>}
      {localWarning && <p role="status">{localWarning}</p>}
      {!catalog && !error && <p role="status">Загружаем темы…</p>}
      {catalog && analytics && <TheoryAnalytics labels={labels} progress={progress} now={now}/>}
      {catalog && !analytics && !session && <>
        <section className={s.topics} aria-label="Разделы физики">
          {[...theorySections, null].map((section, index) => {
            const group = section ? labels.filter(item => item.section === section) : labels;
            const stats = theoryStats(group, progress, now);
            return <article className={s.tile} data-selected={section === activeSection && (section !== null || !filter.sections.length)} key={section ?? "all"}>
              <div className={s.tileHead}><span className={s.icon}><Icon name={symbols[index]} /></span><span>{group.length} утверждений</span></div>
              <h2>{section ? sectionName(section) : "Все разделы"}</h2>
              <div className={s.tileStats}><span>Изучено {stats.studied} из {group.length}</span><span>{displayPercent(stats.accuracy)}</span></div>
              <progress max={group.length} value={stats.mastered} aria-label={"Освоено: " + stats.mastered}/>
              <button className={s.secondary} onClick={() => { chooseSection(section ? [section] : []); document.getElementById("theory-setup")?.focus(); }}>Выбрать темы<span aria-hidden="true">→</span></button>
            </article>;
          })}
        </section>
        <section className={s.panel} id="theory-setup" tabIndex={-1}>
          <h2>Настройка тренировки</h2>
          <div className={s.segment} aria-label="Режим тренировки">{modes.map(([value, name]) =>
            <button type="button" className={s.secondary} aria-pressed={filter.mode === value} onClick={() => setFilter({ ...filter, mode: value, focus: "all" })} key={value}>{name}</button>)}</div>
          <details className={s.fold} open={Boolean(filter.sections.length) || undefined}><summary>Разделы и подтемы</summary>
            {(filter.mode === "mixed" || !activeSection) && <fieldset className={s.checks}><legend>Разделы</legend>
              {theorySections.map(section => <label key={section}><input type="checkbox" checked={filter.sections.includes(section)}
                onChange={event => chooseSection(event.target.checked ? [...filter.sections, section] : filter.sections.filter(entry => entry !== section))}/>{sectionName(section)}</label>)}
            </fieldset>}
            <fieldset className={s.checks}><legend>Подтемы {filter.topics.length ? "· выбрано " + filter.topics.length : "· все"}</legend>
              {availableTopics.map(topic => <label key={topic}><input type="checkbox" checked={filter.topics.includes(topic)}
                onChange={event => setFilter({ ...filter, topics: event.target.checked ? [...filter.topics, topic] : filter.topics.filter(entry => entry !== topic) })}/>{topic}</label>)}
            </fieldset>
          </details>
          <div className={s.controls}>
            <label>Длина<select value={filter.length} onChange={event => setFilter({ ...filter, length: Number(event.target.value) })}>
              {theoryLengths.map(length => <option key={length} value={length}>{length || "Свободная тренировка"}</option>)}</select></label>
            {filter.mode !== "exam" && <label>Подборка<select value={filter.focus} onChange={event => setFilter({ ...filter, focus: event.target.value as TheoryFilter["focus"] })}>
              <option value="all">Случайная подборка</option><option value="weak">Слабые темы</option>
              <option value="new">Ещё не изучено</option><option value="due">Пора повторить</option></select></label>}
            <button className={s.primary} disabled={busy} onClick={() => void start()}>Начать тренировку</button>
          </div>
        </section>
      </>}
      {session && !session.ended && <div className={s.practice} tabIndex={-1} ref={practice}>
        <div className={s.practiceNav}>
          <span>{modes.find(([mode]) => mode === filter.mode)?.[1]} · {session.cursor + 1} из {session.queue.length}</span>
          <button className={s.secondary} disabled={busy || Boolean(pending)} onClick={() => setSession({ ...session, ended: true })}>Завершить</button>
        </div>
        {!card && !error && <p role="status">Загружаем карточку…</p>}
        {card?.kind === "statement" && <section className={s.panel}>
          <p className={s.eyebrow}>{sectionName(card.statement.section)} · {card.statement.topic}</p>
          <h2 className={s.claim}><MathText text={card.statement.text}/></h2>
          {!feedback && <div className={s.binary}>{[true, false].map(choice => <button key={String(choice)} className={s.neutral} disabled={busy || Boolean(pending)} onClick={() => void answer(choice)}>{choice ? "Верно" : "Неверно"}</button>)}</div>}
        </section>}
        {card?.kind === "exam" && <section className={s.panel}>
          <TrainerExamContent question={card.question} hideOptions={!feedback}/>
          {!feedback && <fieldset className={s.examOptions}><legend>Номера верных утверждений</legend>
            {card.question.presentation?.options?.map((option, index) => <label key={option}><input type="checkbox" disabled={busy || Boolean(pending)}
              checked={selected.includes(index + 1)} onChange={event => setSelected(event.target.checked ? [...selected, index + 1] : selected.filter(value => value !== index + 1))}/>
              <b>{index + 1}</b><MathText text={option}/></label>)}
            <button className={s.primary} disabled={!selected.length || busy || Boolean(pending)} onClick={() => void answer(selected.slice().sort().join(""))}>Проверить ответ</button>
          </fieldset>}
        </section>}
        {feedback && <section className={s.panel}>
          <h2 className={feedback.correct ? s.good : s.bad} role="status">{feedback.correct ? "✓ Верно" : feedback.points ? "◐ Частично верно" : "× Есть ошибка"} · {feedback.points}/{feedback.maxPoints}</h2>
          <p><strong>Правильный ответ</strong> · {feedback.key}</p>
          {feedback.statements.map((item, index) => <div className={s.explanation} key={item.id}>
            <strong>{feedback.kind === "exam" ? index + 1 + ". " : ""}{item.truth ? "Утверждение верно" : "Утверждение неверно"} · {item.correct ? "✓ Твой ответ совпал" : "× " + item.topic}</strong>
            <p><MathText text={item.explanation}/></p>
            {item.correction && <p><b>Корректная формулировка.</b> <MathText text={item.correction}/></p>}
            {item.formula && <p><MathText text={"$" + item.formula + "$"}/></p>}
            <small>Применимость · {item.scope}</small>
          </div>)}
          <button className={s.primary} onClick={advance}>{session.cursor + 1 >= session.queue.length ? "Посмотреть итог" : feedback.kind === "exam" ? "Следующее задание" : "Следующее утверждение"}</button>
        </section>}
      </div>}
      {session?.ended && <SessionSummary session={session} filter={filter} onRepeat={() => void start("mistakes")} onNew={() => void start()} onTopics={() => { leave(); chooseSection([]); }}/>}
    </div>
  </main>;
}

function SessionSummary({ session, filter, onRepeat, onNew, onTopics }: { session: Session; filter: TheoryFilter; onRepeat: () => void; onNew: () => void; onTopics: () => void }) {
  const steps = session.steps;
  const total = steps.length, correct = steps.filter(item => item.result.correct).length;
  const points = steps.reduce((sum, item) => sum + item.result.points, 0);
  const missed = steps.flatMap(item => item.result.statements.filter(statement => !statement.correct));
  const stats = new Map<string, { correct: number; count: number }>();
  for (const { result } of steps) for (const item of result.statements) for (const label of [sectionName(item.section), item.topic]) {
    const row = stats.get(label) ?? { correct: 0, count: 0 };
    row.correct += Number(item.correct); row.count++; stats.set(label, row);
  }
  const learning = steps.filter(step => step.first).length;
  const percent = total ? Math.round(correct * 100 / total) : 0;
  const next = [...stats].filter(([key, row]) => !theorySections.some(section => sectionName(section) === key) && row.correct < row.count)
    .sort((a, b) => a[1].correct / a[1].count - b[1].correct / b[1].count)[0]?.[0];
  return <section className={s.panel}>
    <h2>Итог тренировки</h2>
    <div className={s.metrics}>
      <div><b>{total}</b><span>{filter.mode === "exam" ? "Заданий решено" : "Утверждений пройдено"}</span></div>
      <div><b>{correct}</b><span>Полностью верно</span></div>
      <div><b>{total-correct}</b><span>С ошибками</span></div>
      <div><b>{percent}%</b><span>Точность</span></div>
    </div>
    <p>{filter.mode === "exam" ? "Первичные баллы · " + points + " из " + 2 * total : "Новых изученных утверждений · " + learning}</p>
    <p>{next ? "Начни повторение с подтемы «" + next + "»." : total ? "Попробуй новую подтему или смешанную тренировку." : "В этой тренировке пока нет ответов."}</p>
    {!!stats.size && <details className={s.fold}><summary>Результаты по разделам и подтемам</summary>
      <ul>{[...stats].map(([key, row]) => <li key={key}>{key} · {row.correct}/{row.count}</li>)}</ul></details>}
    {!!missed.length && <details className={s.fold}><summary>Ошибки · {missed.length}</summary><ul>{[...new Map(missed.map(item => [item.id, item])).values()].map(item => <li key={item.id}><b>{item.topic}.</b> <MathText text={item.correction ?? item.text}/></li>)}</ul></details>}
    <div className={s.segment}>
      <button className={s.primary} disabled={!missed.length} onClick={onRepeat}>Повторить ошибки</button>
      <button className={s.secondary} onClick={onNew}>Новая тренировка</button>
      <button className={s.secondary} onClick={onTopics}>Выбрать другую тему</button>
      <Link className={s.secondary} href="/trainer">Вернуться к тренажёру ЕГЭ</Link>
    </div>
  </section>;
}
