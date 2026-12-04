import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import ts from "typescript";
import katex from "katex";

const root = mkdtempSync(join(tmpdir(), "theory18-"));
const files = [
  "src/lib/theory/theory-bank.ts", "src/lib/theory/theory-model.ts", "src/lib/theory/theory-score.ts",
  "src/lib/push/http.ts", "src/lib/trainer-bank.ts", "src/lib/trainer-public.ts", "src/lib/grading.ts",
];
try {
  for (const file of files) {
    const source = readFileSync(file, "utf8").replace(/import "server-only";\n/, "")
      .replace(/from ["']([^"']+)["']/g, (_, name) => 'from "' + (name.endsWith(".json") ? resolve(dirname(file), name) : "./" + basename(name)) + '"');
    writeFileSync(join(root, basename(file, ".ts") + ".cjs"),
      ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } })
        .outputText.replace(/require\("(\.\/[^"]+)"\)/g, 'require("$1.cjs")'));
  }
  const load = createRequire(import.meta.url);
  const { statements, theoryExams, theoryPrompt, checkTheory, theoryQueue, theoryHomework } = load(join(root, "theory-bank.cjs"));
  const { emptyTheoryProgress, applyTheoryResult, initialTheoryFilter, learningState, repeatDays, updateItem, theorySections } = load(join(root, "theory-model.cjs"));
  const { scoreTheoryExam } = load(join(root, "theory-score.cjs"));
  const { checkPublishedAnswer } = load(join(root, "trainer-public.cjs"));
  const recipes = JSON.parse(await readFile("data/theory/ege18-exams.json", "utf8"));
  const byId = new Map(statements.map(row => [row.id, row]));
  assert.equal(byId.size, 268);
  assert.equal(new Set(statements.map(row => row.text.toLocaleLowerCase("ru"))).size, statements.length);
  assert.equal(theoryExams.length, 150);
  assert.equal(new Set(recipes.map(row => [...row.statements].sort().join(","))).size, 150);
  assert.equal(new Set(recipes.flatMap(row => row.statements)).size, statements.length);
  assert.deepEqual(theorySections.map(section => statements.filter(row => row.section === section).length), [62, 56, 70, 38, 42]);
  const positions = new Set();
  for (const recipe of recipes) {
    const q = theoryExams.find(question => question.id === recipe.id);
    assert.equal(q.presentation.options.length, 5);
    assert.equal(new Set(recipe.statements.map(id => byId.get(id).concept)).size, 5);
    if (recipe.group === "mixed") assert.equal(new Set(recipe.statements.map(id => byId.get(id).section)).size, 5);
    const key = q.answer.expected.join("");
    positions.add(key);
    assert([2, 3].includes(key.length));
    assert.deepEqual(theoryPrompt(q.id).question.answer.expected, []);
    assert.equal(theoryPrompt(q.id).question.solution, null);
    assert.equal(checkTheory(q.id, [...key].reverse().join("")).points, 2);
    assert.equal(checkTheory(q.id, key.slice(1)).points, 1);
    assert.equal(checkPublishedAnswer(q, key.slice(1)).points, 1);
    assert.equal(checkTheory(q.id, "11").points, 0);
  }
  assert.equal(positions.size, 20);
  assert.equal(scoreTheoryExam([1, 2, 3], "124"), 1);
  assert.equal(scoreTheoryExam([1, 2, 3], "1245"), 0);
  assert.equal(scoreTheoryExam([1, 2, 3], "3 2 1"), 2);
  assert.equal(scoreTheoryExam([1, 2], "125"), 1);
  for (const statement of statements) {
    assert.equal(statement.examNumber, 18);
    assert(statement.explanation && statement.scope && statement.concept && statement.mistake);
    assert.equal(Boolean(statement.correction), !statement.truth);
    assert(statement.related.every(id => byId.get(id)?.concept === statement.concept));
    assert.equal(theoryPrompt(statement.id).statement.truth, undefined);
    assert.equal(theoryPrompt(statement.id).statement.explanation, undefined);
    assert.equal(checkTheory(statement.id, statement.truth).correct, true);
    assert.equal(checkTheory(statement.id, !statement.truth).correct, false);
    if (statement.formula) katex.renderToString(statement.formula, { strict: "error", throwOnError: true });
  }
  const now = 1760000000000;
  let row = updateItem(undefined, false, now);
  assert.equal(learningState(row, now), "due");
  let time = now;
  for (const [index, days] of repeatDays.entries()) {
    row = updateItem(row, true, time);
    assert.equal(row.due, time + days * 86_400_000);
    assert.equal(updateItem(row, true, time + 1).streak, index + 1);
    time = row.due;
  }
  assert.equal(learningState(row, time - 1), "mastered");
  assert.equal(learningState(row, time), "due");
  const sample = statements[0];
  const failed = applyTheoryResult(emptyTheoryProgress, checkTheory(sample.id, !sample.truth), now);
  const queued = theoryQueue({ ...initialTheoryFilter, mode: "mistakes" }, failed, now, () => .5);
  assert.deepEqual(queued, [sample.id, ...sample.related]);
  assert.equal(theoryQueue({ ...initialTheoryFilter, topics: [sample.topic] }, failed, now).length, 2);
  assert.equal(theoryQueue({ ...initialTheoryFilter, focus: "new", topics: [sample.topic] }, failed, now).length, 1);
  const mix = theoryQueue({ ...initialTheoryFilter, mode: "mixed", length: 20 }, failed, now);
  for (let i = 1; i < mix.length; i++) assert.notEqual(byId.get(mix[i]).section, byId.get(mix[i - 1]).section);
  const exam = theoryExams[0];
  const examProgress = applyTheoryResult(emptyTheoryProgress, checkTheory(exam.id, "1"), now);
  assert.deepEqual(examProgress.items, {});
  assert(Object.keys(examProgress.examMisses).length > 0);
  assert.equal(examProgress.exams, 1);
  assert.equal(examProgress.trend[0].practice, 0);
  assert.equal(theoryHomework({ ...initialTheoryFilter, sections: [theorySections[2]], length: 50 }).length, 50);
  assert.throws(() => theoryHomework({ ...initialTheoryFilter, topics: [sample.topic], length: 50 }), /только 2 утверждений/);
  console.log("Theory №18: 268 statements, 134 topics, 150 unique exams, all 20 key patterns, KaTeX, FIPI scale, no premature keys, spaced review, filtering, mistakes, mixing, and homework selection.");
} finally {
  rmSync(root, { force: true, recursive: true });
}
