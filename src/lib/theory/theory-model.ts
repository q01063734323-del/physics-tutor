import type { PhysicsSection, TrainerQuestion } from "../trainer-bank";

export const theorySections = [
  "Механика", "Молекулярная физика и термодинамика", "Электродинамика", "Оптика", "Квантовая физика",
] as const satisfies readonly PhysicsSection[];

export type TheorySection = typeof theorySections[number];
export type TheoryMode = "exam" | "blitz" | "mistakes" | "mixed";
export type TheoryFocus = "all" | "weak" | "new" | "due";
export const theoryLengths = [10, 20, 30, 50, 0] as const;

export type Statement = {
  id: string;
  examNumber: number;
  section: TheorySection;
  topic: string;
  concept: string;
  text: string;
  truth: boolean;
  explanation: string;
  correction: string | null;
  formula: string | null;
  scope: string;
  difficulty: "basic" | "advanced";
  mistake: string;
  related: string[];
};
export type StatementLabel = Pick<Statement, "id" | "section" | "topic" | "concept" | "mistake">;
export type StatementPrompt = Omit<StatementLabel, "mistake"> & Pick<Statement, "text">;
export type StatementReview = StatementPrompt & Pick<Statement, "truth" | "explanation" | "correction" | "formula" | "scope" | "mistake"> & {
  correct: boolean;
};
export type TheoryCard = { id: string; kind: "statement"; statement: StatementPrompt }
  | { id: string; kind: "exam"; question: TrainerQuestion };
export type TheoryResult = {
  id: string;
  kind: TheoryCard["kind"];
  correct: boolean;
  points: number;
  maxPoints: number;
  key: string;
  statements: StatementReview[];
};
export type TheoryFilter = { sections: TheorySection[]; topics: string[]; mode: TheoryMode; focus: TheoryFocus; length: number };
export type ItemProgress = { attempts: number; correct: number; mistakes: number; streak: number; last: number; due: number };
export type Trend = { day: string; exam: number; examPoints: number; practice: number; practiceCorrect: number };
export type TheoryProgress = { items: Record<string, ItemProgress>; exams: number; examCorrect: number; examPoints: number; examMisses?: Record<string, number>; trend: Trend[] };
export const emptyTheoryProgress: TheoryProgress = { items: {}, exams: 0, examCorrect: 0, examPoints: 0, trend: [] };
export const initialTheoryFilter: TheoryFilter = { sections: [], topics: [], mode: "blitz", focus: "all", length: 10 };
export const repeatDays = [1, 3, 7, 14] as const;
const dayMs = 86_400_000;

export function learningState(row: ItemProgress | undefined, now: number): "new" | "learning" | "due" | "mastered" {
  if (!row) return "new";
  if (row.due <= now) return "due";
  return row.streak >= repeatDays.length ? "mastered" : "learning";
}
export function updateItem(previous: ItemProgress | undefined, correct: boolean, now: number): ItemProgress {
  // Immediate corrections remain visible in the history. They cannot skip a spaced interval.
  const advances = !previous || previous.due <= now;
  const streak = correct ? Math.min((previous?.streak ?? 0) + Number(advances), repeatDays.length) : 0;
  return {
    attempts: (previous?.attempts ?? 0) + 1,
    correct: (previous?.correct ?? 0) + Number(correct),
    mistakes: (previous?.mistakes ?? 0) + Number(!correct),
    streak,
    last: now,
    due: !correct ? now : advances ? now + repeatDays[streak - 1] * dayMs : previous.due,
  };
}
export function applyTheoryResult(progress: TheoryProgress, result: TheoryResult, now: number): TheoryProgress {
  const exam = result.kind === "exam";
  const items = { ...progress.items };
  if (!exam) for (const statement of result.statements) items[statement.id] = updateItem(items[statement.id], statement.correct, now);
  const examMisses = { ...progress.examMisses };
  if (exam) for (const statement of result.statements) if (!statement.correct) {
    examMisses[statement.id] = (examMisses[statement.id] ?? 0) + 1;
  }
  const day = new Date(now).toISOString().slice(0, 10);
  const prior = progress.trend.find(item => item.day === day);
  const updated = {
    day,
    exam: (prior?.exam ?? 0) + Number(exam),
    examPoints: (prior?.examPoints ?? 0) + (exam ? result.points : 0),
    practice: (prior?.practice ?? 0) + Number(!exam),
    practiceCorrect: (prior?.practiceCorrect ?? 0) + Number(!exam && result.correct),
  };
  return {
    items, examMisses, exams: progress.exams + Number(exam), examCorrect: progress.examCorrect + Number(exam && result.correct),
    examPoints: progress.examPoints + (exam ? result.points : 0),
    trend: [...progress.trend.filter(item => item.day !== day), updated].sort((a, b) => a.day.localeCompare(b.day)).slice(-30),
  };
}
export function theoryStats(labels: StatementLabel[], progress: TheoryProgress, now: number) {
  let studied = 0, mastered = 0, due = 0, attempts = 0, correct = 0;
  for (const label of labels) {
    const row = progress.items[label.id];
    if (!row) continue;
    studied++;
    attempts += row.attempts;
    correct += row.correct;
    const state = learningState(row, now);
    if (state === "mastered") mastered++;
    if (state === "due") due++;
  }
  return { studied, mastered, due, attempts, correct, accuracy: attempts ? Math.round(correct * 100 / attempts) : null };
}
export const statementPrefix = "th18_";
