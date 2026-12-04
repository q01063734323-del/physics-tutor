import "server-only";
import statementData from "../../../data/theory/ege18-statements.json";
import examData from "../../../data/theory/ege18-exams.json";
import type { TrainerQuestion } from "../trainer-bank";
import { PushError } from "../push/http";
import { scoreTheoryExam } from "./theory-score";
import { publicTrainerQuestion } from "../trainer-public";
import { learningState, theorySections, type Statement, type StatementLabel, type StatementPrompt, type TheoryFilter, type TheoryProgress, type TheoryResult } from "./theory-model";

export const statements = statementData as Statement[];
const byStatement = new Map(statements.map(item => [item.id, item]));
const byExam = new Map(examData.map(item => [item.id, item]));
const version = "ege18-theory-1";

function sourceQuestion(id: string): TrainerQuestion {
  return {
    id, version, exam: "ЕГЭ", examNumber: 18, examYear: 2027, origin: "original", section: "Механика", topics: [],
    mapping: { status: "confirmed", evidence: "ЕГЭ-2027, задание №18, спецификация ФИПИ." },
    difficulty: "basic", prompt: "", assets: [], answer: null, solution: null,
    source: { id: "ege18-theory-original", title: "Авторский банк теории ЕГЭ №18", taskLabel: id, pdfPage: null, answerPage: null },
    rights: { status: "approved", note: "Оригинальные утверждения, формулировки и объяснения для Physics Tutor." },
    review: { status: "verified", conditionComplete: true, answerCheckedAgainstSource: true, figuresChecked: true, mathChecked: true, issues: [] },
  };
}

function explanation(item: Statement) {
  return [item.explanation, item.correction && "Исправление. " + item.correction,
    item.formula && "Формула. $" + item.formula + "$", "Применимость. " + item.scope + "."].filter(Boolean).join(" ");
}

export const theoryExams = examData.map(recipe => {
  const choices = recipe.statements.map(id => byStatement.get(id)!);
  const mixed = recipe.group === "mixed";
  return {
    ...sourceQuestion(recipe.id),
    section: mixed ? theorySections[(Number(recipe.id.slice(-3)) - 1) % theorySections.length] : choices[0].section,
    topics: [...new Set([mixed ? "Смешанная теория ЕГЭ №18" : "Теория ЕГЭ №18", ...choices.map(item => item.topic)])],
    prompt: "Выберите все верные утверждения о физических явлениях, величинах и законах. Запишите их номера.",
    presentation: { options: choices.map(item => item.text) },
    answer: { type: "multi_select", expected: choices.flatMap((item, index) => item.truth ? [index + 1] : []) },
    solution: choices.map((item, index) => (index + 1) + ". " + (item.truth ? "Верно. " : "Неверно. ") + explanation(item)).join("\n\n"),
  } satisfies TrainerQuestion;
});
const questions = new Map(theoryExams.map(question => [question.id, question]));

export function statementAssignmentQuestion(id: string): TrainerQuestion | undefined {
  const item = byStatement.get(id);
  if (!item) return;
  return {
    ...sourceQuestion(id), examNumber: null, mapping: { status: "unmapped", evidence: "Утверждение для блица" },
    section: item.section, topics: [item.topic], difficulty: item.difficulty, prompt: item.text,
    answer: { type: "numeric", expected: item.truth ? "1" : "0" },
    solution: (item.truth ? "Верно. " : "Неверно. ") + explanation(item),
  };
}
export function statementLabel({ id, section, topic, concept, mistake }: Statement): StatementLabel {
  return { id, section, topic, concept, mistake };
}
function statementPrompt({ id, section, topic, concept, text }: Statement): StatementPrompt {
  return { id, section, topic, concept, text };
}
export const theoryLabels = statements.map(statementLabel);
const topics = new Set(statements.map(item => item.topic));

export function readTheoryFilter(value: unknown): TheoryFilter | undefined {
  if (!value || typeof value !== "object") return;
  const { sections, topics: selected, mode, focus, length } = value as TheoryFilter;
  if (!Array.isArray(sections) || sections.length > theorySections.length || !sections.every(section => theorySections.includes(section))) return;
  if (!Array.isArray(selected) || selected.length > topics.size || !selected.every(topic => topics.has(topic))) return;
  if (!["exam", "blitz", "mistakes", "mixed"].includes(mode) || !["all", "weak", "new", "due"].includes(focus)
    || !Number.isInteger(length) || length < 0 || length > 50) return;
  return { sections, topics: selected, mode, focus, length };
}
const shuffled = <T>(items: readonly T[], random: () => number) => items.map(value => ({ value, rank: random() })).sort((a, b) => a.rank - b.rank).map(item => item.value);

export function theoryQueue(filter: TheoryFilter, progress: TheoryProgress, now: number, random = Math.random) {
  const filters = (item: Statement) => (!filter.sections.length || filter.sections.includes(item.section))
    && (!filter.topics.length || filter.topics.includes(item.topic));
  if (filter.mode === "exam") {
    const selected = examData.filter(recipe => {
      const items = recipe.statements.map(id => byStatement.get(id)!);
      return filter.sections.length > 1 || !filter.sections.length
        ? items.some(filters)
        : recipe.group !== "mixed" && items.every(item => filter.sections.includes(item.section)) && items.some(filters);
    });
    return shuffled(selected, random).slice(0, filter.length || selected.length).map(item => item.id);
  }
  let pool = shuffled(statements.filter(filters), random);
  if (filter.focus === "new") pool = pool.filter(item => !progress.items[item.id]);
  if (filter.focus === "due") pool = pool.filter(item => learningState(progress.items[item.id], now) === "due");
  const needsWork = new Set(statements.filter(item => {
    const row = progress.items[item.id];
    return row ? row.streak === 0 || row.correct / row.attempts < 0.7 : Boolean(progress.examMisses?.[item.id]);
  }).map(item => item.concept));
  if (filter.mode === "mistakes" || filter.focus === "weak") {
    pool = pool.filter(item => needsWork.has(item.concept));
    const pastErrors = (id: string) => (progress.items[id]?.mistakes ?? 0) + (progress.examMisses?.[id] ?? 0);
    pool.sort((a, b) => pastErrors(b.id) - pastErrors(a.id));
  }
  const picked: Statement[] = [];
  while (pool.length && picked.length < (filter.length || statements.length)) {
    const last = picked.at(-1);
    const index = pool.findIndex(item => item.concept !== last?.concept
      && (filter.mode !== "mixed" || item.section !== last?.section));
    const alternate = index < 0 ? pool.findIndex(item => item.concept !== last?.concept) : index;
    picked.push(pool.splice(Math.max(alternate, 0), 1)[0]);
  }
  return picked.map(item => item.id);
}

export function theoryPrompt(id: string) {
  const item = byStatement.get(id);
  if (item) return { id, kind: "statement" as const, statement: statementPrompt(item) };
  const question = questions.get(id);
  if (question) return { id, kind: "exam" as const, question: publicTrainerQuestion(question) };
}

export function checkTheory(id: string, input: unknown): TheoryResult | undefined {
  const review = ({ related: _related, difficulty: _difficulty, examNumber: _number, ...item }: Statement, correct: boolean) => {
    void _related; void _difficulty; void _number;
    return { ...item, correct };
  };
  const item = byStatement.get(id);
  if (item && typeof input === "boolean") {
    const correct = item.truth === input;
    return { id, kind: "statement", correct, points: Number(correct), maxPoints: 1, key: item.truth ? "Верно" : "Неверно", statements: [review(item, correct)] };
  }
  const recipe = byExam.get(id);
  if (recipe && typeof input === "string" && /^[1-5]{1,5}$/.test(input)) {
    const items = recipe.statements.map(key => byStatement.get(key)!);
    const key = items.flatMap((entry, index) => entry.truth ? [index + 1] : []);
    const points = scoreTheoryExam(key, input);
    return {
      id, kind: "exam", correct: points === 2, points, maxPoints: 2, key: key.join(""),
      statements: items.map((entry, index) => review(entry, input.includes(String(index + 1)) === entry.truth)),
    };
  }
}

export function theoryHomework(value: unknown): TrainerQuestion[] {
  const filter = readTheoryFilter(value);
  if (!filter || filter.mode !== "blitz" || filter.focus !== "all" || !Number.isInteger(filter.length)
    || filter.length < 1 || filter.length > 50) throw new PushError("Проверьте параметры блица.");
  const pool = statements.filter(item => (!filter.sections.length || filter.sections.includes(item.section))
    && (!filter.topics.length || filter.topics.includes(item.topic)));
  if (pool.length < filter.length) throw new PushError("В выбранных темах только " + pool.length + " утверждений. Уменьшите объём или добавьте темы.");
  return shuffled(pool, Math.random).slice(0, filter.length).map(item => statementAssignmentQuestion(item.id)!);
}
