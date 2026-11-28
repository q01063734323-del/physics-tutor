export type Payment = { id: string; amount: number; at: number };
export type Lesson = {
  id: string;
  studentId: string;
  topic: string;
  start: number;
  minutes: number;
  status: "planned" | "held" | "cancelled";
  rate: number;
  payments: Payment[];
  revision: number;
};

export type Student = { id: string; name: string; active: boolean; note: string; rate: number };
export type SubmissionSummary = { id: string; title: string; studentId: string; status: string; date: number; score: string | number; maxScore: number | null };
export type Workspace = {
  students: Student[];
  lessons: Lesson[];
  submissions: SubmissionSummary[];
  assignments: { id: string; title: string; status: string; studentId: string | null; due: string | null }[];
  work: { id: string; title: string; done: boolean }[];
  summaries: { id: string; lastActivity: string | null }[];
  finance?: { payments: (Payment & { topic: string })[]; targets: Record<string, number> };
  from: number;
  to: number;
};

export const lessonLabels = { planned: "Запланирован", held: "Проведён", cancelled: "Отменён" } as const;
export const lessonEnd = (lesson: Pick<Lesson, "start" | "minutes">) => lesson.start + lesson.minutes * 60_000;
export function overlaps(a: Pick<Lesson, "start" | "minutes">, b: Pick<Lesson, "start" | "minutes">) {
  return a.start < lessonEnd(b) && b.start < lessonEnd(a);
}
export const paid = (lesson: Lesson) => lesson.payments.reduce((sum, payment) => sum + payment.amount, 0);
export const money = (kopecks: number) => new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB" }).format(kopecks / 100);
export function parseMoney(value: string) {
  if (!/^\d{1,7}(?:[.,]\d{1,2})?$/.test(value.trim())) return null;
  const [rubles, kopecks = ""] = value.trim().split(/[.,]/);
  return Number(rubles) * 100 + Number(kopecks.padEnd(2, "0"));
}

export type ClassAnalytics = {
  studentId: string;
  mastery: "insufficient" | "stable" | "developing" | "needs-practice";
  attempts: { submittedAt: string; correct: boolean; topics: string[]; number: number | null }[];
}[];
