import { theorySections, theoryStats, type StatementLabel, type TheoryProgress } from "@/lib/theory/theory-model";
import s from "./TheoryTrainer.module.css";

export function sectionName(name: string) {
  return name === theorySections[1] ? "МКТ и термодинамика" : name;
}
export function displayPercent(n: number | null) {
  return n === null ? "—" : n + "%";
}

export function TheoryAnalytics({ labels, progress, now }: { labels: StatementLabel[]; progress: TheoryProgress; now: number }) {
  const total = theoryStats(labels, progress, now);
  const mistakeCount = (id: string) => (progress.items[id]?.mistakes ?? 0) + (progress.examMisses?.[id] ?? 0);
  const errors = labels.filter(item => mistakeCount(item.id) > 0);
  const groupedErrors = new Map<string, number>();
  for (const item of errors) groupedErrors.set(item.mistake, (groupedErrors.get(item.mistake) ?? 0) + mistakeCount(item.id));
  const weak = [...groupedErrors].sort((a, b) => b[1] - a[1]).slice(0, 8);
  return <section className={s.panel}>
    <h2>Аналитика по №18</h2>
    <div className={s.metrics}>
      <div><b>{displayPercent(total.accuracy)}</b><span>Точность блица</span></div>
      <div><b>{total.studied}</b><span>Изучено из {labels.length}</span></div>
      <div><b>{total.mastered}</b><span>Освоено</span></div>
      <div><b>{total.due}</b><span>Пора повторить</span></div>
    </div>
    <p><strong>Формат ЕГЭ</strong> · {progress.exams} попыток · {progress.examCorrect} полностью верных · {progress.examPoints} из {progress.exams * 2} первичных баллов.</p>
    <div className={s.analyticsGrid}>
      <div><h3>Точность по темам</h3>{theorySections.map(section => {
        const part = labels.filter(item => item.section === section);
        const stats = theoryStats(part, progress, now);
        return <details className={s.fold} key={section}><summary>{sectionName(section)} <strong>{displayPercent(stats.accuracy)}</strong></summary>
          <ul>{[...new Set(part.map(item => item.topic))].map(topic => {
            const row = theoryStats(part.filter(item => item.topic === topic), progress, now);
            return <li key={topic}>{topic} · {displayPercent(row.accuracy)} ({row.studied} изучено)</li>;
          })}</ul>
        </details>;
      })}</div>
      <div>
        <h3>Частые ошибки</h3>
        {weak.length ? <ul>{weak.map(([concept, count]) => <li key={concept}>{concept} · {count}</li>)}</ul> : <p>Пока нет ошибок в истории.</p>}
        <h3>Динамика</h3>
        {progress.trend.length ? <ul className={s.timeline}>{progress.trend.slice(-14).reverse().map(day => <li key={day.day}>
          <time dateTime={day.day}>{day.day.split("-").slice(1).reverse().join(".")}</time>
          <span>Блиц {day.practiceCorrect}/{day.practice}</span><span>ЕГЭ {day.examPoints}/{day.exam * 2} б.</span>
        </li>)}</ul> : <p>Результаты появятся после первой тренировки.</p>}
      </div>
    </div>
    <p className={s.muted}>Блиц и формат ЕГЭ учитываются раздельно.</p>
  </section>;
}
