import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import ts from "typescript";

const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "published-trainer-test-"));
try {
  await fs.mkdir(path.join(temporary, "theory"));
  for (const name of ["grading", "trainer-bank", "trainer-public", "theory/theory-score"]) {
    const source = await fs.readFile(new URL(`../src/lib/${name}.ts`, import.meta.url), "utf8");
    await fs.writeFile(path.join(temporary, `${name}.js`), ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText);
  }
  const require = createRequire(import.meta.url);
  const { canPublishQuestion, filterTrainerQuestions, initialTrainerFilters, mergeTrainerQuestions, validateTrainerQuestion } = require(path.join(temporary, "trainer-bank.js"));
  const { publicTrainerQuestion, checkPublishedAnswer, trainerOriginAllowed } = require(path.join(temporary, "trainer-public.js"));
  const publicUrl = "https://physics-tutor-6ytz.onrender.com";
  const internalUrl = "http://0.0.0.0:10000/api/trainer";
  assert.equal(trainerOriginAllowed(publicUrl, internalUrl, publicUrl), true, "Render proxy must accept its public site");
  assert.equal(trainerOriginAllowed("http://localhost:3218", "http://localhost:3218/api/trainer", publicUrl), true);
  assert.equal(trainerOriginAllowed("http://127.0.0.1:3223", "http://localhost:3223/api/royale", publicUrl), true);
  assert.equal(trainerOriginAllowed("http://localhost:3223", "http://127.0.0.1:3223/api/royale", publicUrl), true);
  for (const origin of ["http://localhost:3224", "https://localhost:3223", "http://localhost.evil:3223", "http://192.168.1.5:3223"]) assert.equal(trainerOriginAllowed(origin, "http://localhost:3223/api/royale", publicUrl), false);
  assert.equal(trainerOriginAllowed(null, internalUrl, publicUrl), true);
  for (const origin of ["https://example.com", "https://physics-tutor-6ytz.onrender.com.evil.example", "http://physics-tutor-6ytz.onrender.com", "null"]) assert.equal(trainerOriginAllowed(origin, internalUrl, publicUrl), false);
  assert.equal(trainerOriginAllowed("https://example.com", internalUrl, "invalid"), false);
  const bank = JSON.parse(await fs.readFile(new URL("../data/trainer/physics-2026.json", import.meta.url), "utf8"));
  const assets = JSON.parse(await fs.readFile(new URL("../data/trainer/assets.json", import.meta.url), "utf8"));
  assert.equal(bank.questions.length, 1460);
  assert.equal(bank.excluded, 21);
  assert.equal(new Set(bank.questions.map(q => q.id)).size, 1460);
  const referenced = new Set();
  for (const question of bank.questions) {
    assert(canPublishQuestion(question));
    assert.deepEqual(validateTrainerQuestion(question), []);
    assert.equal(question.searchText, undefined, "do not export unreviewed OCR columns");
    const visible = publicTrainerQuestion(question);
    assert.equal(visible.solution, null);
    assert.equal(visible.searchText, undefined);
    assert(visible.assets.every(asset => !["solution", "answer", "condition"].includes(asset.role)));
    assert(!visible.answer || (visible.answer.type === "manual" ? visible.answer.expected === undefined : Array.isArray(visible.answer.expected) ? visible.answer.expected.length === 0 : visible.answer.expected === ""));
    if (question.answer.type !== "manual") {
      const expected = question.answer.type === "numeric" ? question.answer.expected : question.answer.expected.join(";");
      const result = checkPublishedAnswer(question, expected);
      assert.equal(result.correct, true, question.id);
      assert.deepEqual(result.answer, question.answer);
      assert(result.assets.every(asset => asset.role === "solution"));
    }
    for (const asset of question.assets) {
      assert.match(asset.url, /^\/trainer-assets\/physics-2026\/(crop|asset)-[a-f0-9]+\.webp$/);
      referenced.add(path.basename(asset.url));
    }
  }
  assert.equal(referenced.size, assets.assets.length);
  for (const asset of assets.assets) {
    assert(referenced.has(asset.file));
    const bytes = await fs.readFile(new URL(`../public/trainer-assets/physics-2026/${asset.file}`, import.meta.url));
    assert.equal(bytes.subarray(8, 12).toString(), "WEBP");
    assert.equal(createHash("sha256").update(bytes).digest("hex"), asset.sha256);
  }

  const { questions: dynamics } = JSON.parse(await fs.readFile(new URL("../data/trainer/dynamics-ege-2027.json", import.meta.url), "utf8"));
  const imported = mergeTrainerQuestions(bank.questions, dynamics);
  assert.deepEqual([imported.added, imported.updated, imported.questions.length], [16, 0, 1476]);
  assert.deepEqual(imported.errors, []);
  const repeated = mergeTrainerQuestions(imported.questions, dynamics);
  assert.deepEqual([repeated.added, repeated.updated, repeated.unchanged], [0, 0, 16]);
  assert.deepEqual(repeated.questions, imported.questions);
  assert.equal(new Set(imported.questions.map(question => question.id)).size, 1476);

  for (const [number, count] of [[2, 0], [5, 8], [6, 8]]) {
    const byNumber = filterTrainerQuestions(dynamics, { ...initialTrainerFilters, number });
    assert.equal(byNumber.length, count);
    assert.deepEqual(filterTrainerQuestions(byNumber, {
      ...initialTrainerFilters, mode: "topics", section: "Механика", topic: "Динамика",
    }), byNumber);
  }
  for (const question of dynamics) {
    assert(canPublishQuestion(question));
    assert.deepEqual(validateTrainerQuestion(question), []);
    assert(question.solution.trim());
    assert(question.topics.length >= 2);
    assert(question.presentation);
    const visible = publicTrainerQuestion(question);
    assert.equal(visible.solution, null);
    assert.deepEqual(visible.presentation, question.presentation);
    const answer = question.answer;
    const correct = value => checkPublishedAnswer(question, value).correct;
    if (answer.type === "numeric") {
      assert.equal(correct(answer.expected.replace(".", ",")), true, question.id);
      assert.equal(correct(String(Number(answer.expected) + 1)), false, question.id);
      assert.equal(visible.answer.expected, "");
    } else {
      assert.deepEqual(visible.answer.expected, []);
      assert.equal(correct(answer.expected.join("")), true, question.id);
      assert.equal(correct("9" + answer.expected.join("")), false, question.id);
      if (answer.type === "multi_select") {
        assert.equal(question.presentation.options.length, 5);
        assert.equal(new Set(answer.expected).size, 2);
        assert.equal(correct(answer.expected.slice().reverse().join(" ")), true, question.id);
        assert.equal(correct(String(answer.expected[0]).repeat(2)), false, question.id);
      } else {
        assert(answer.compact);
        assert.equal(answer.expected.length, 2);
        const reverse = answer.expected.slice().reverse().join("");
        assert.equal(correct(reverse), answer.expected.join("") === reverse, question.id);
      }
    }
    const table = question.presentation.table;
    if (table) assert(table.rows.every(row => row.length === table.headings.length));
    for (const asset of question.assets) {
      const bytes = await fs.readFile(new URL(`../public${asset.url}`, import.meta.url));
      assert.equal(bytes.subarray(8, 12).toString(), "WEBP");
    }
  }
  const kinematicsTags = JSON.parse(await fs.readFile(new URL("../data/trainer/kinematics-existing-topics.json", import.meta.url), "utf8"));
  for (const [id, tags] of Object.entries(kinematicsTags)) {
    assert(bank.questions.some(question => question.id === id));
    assert(tags.length > 0 && tags.every(tag => typeof tag === "string" && tag.length > 0));
  }
  const { questions: conservation } = JSON.parse(await fs.readFile(new URL("../data/trainer/conservation-ege-2027.json", import.meta.url), "utf8"));
  const conservationBank = mergeTrainerQuestions(imported.questions, conservation);
  assert.deepEqual(conservationBank.errors, []);
  assert.deepEqual([conservationBank.added, conservationBank.updated, conservationBank.questions.length], [43, 0, 1519]);
  const repeatConservation = mergeTrainerQuestions(conservationBank.questions, conservation);
  assert.deepEqual([repeatConservation.added, repeatConservation.updated, repeatConservation.unchanged], [0, 0, 43]);
  assert.deepEqual(repeatConservation.questions, conservationBank.questions);
  for (const [number, count] of [[3, 25], [5, 9], [6, 9]]) {
    const byNumber = filterTrainerQuestions(conservation, { ...initialTrainerFilters, number });
    assert.equal(byNumber.length, count);
    assert.deepEqual(filterTrainerQuestions(byNumber, {
      ...initialTrainerFilters, mode: "topics", section: "Механика", topic: "Законы сохранения",
    }), byNumber);
  }
  for (const q of conservation) {
    assert(canPublishQuestion(q));
    assert.equal(q.origin, "original");
    assert(q.solution.trim());
    const answer = q.answer;
    const visible = publicTrainerQuestion(q);
    assert.equal(visible.solution, null);
    assert.deepEqual(visible.answer.expected, answer.type === "numeric" ? "" : []);
    const key = answer.type === "numeric" ? answer.expected.replace(".", ",") : answer.expected.join("");
    assert.equal(checkPublishedAnswer(q, key).correct, true, q.id);
    assert.equal(checkPublishedAnswer(q, "999").correct, false, q.id);
    if (answer.type === "multi_select") {
      assert.equal(q.presentation.options.length, 5);
      assert([2, 3].includes(answer.expected.length));
      assert.equal(checkPublishedAnswer(q, answer.expected.slice().reverse().join(" ")).correct, true, q.id);
      assert.equal(checkPublishedAnswer(q, key[0].repeat(2)).correct, false, q.id);
    } else if (answer.type === "sequence") {
      assert(answer.compact);
      const reverse = answer.expected.slice().reverse().join("");
      assert.equal(checkPublishedAnswer(q, reverse).correct, reverse === key, q.id);
    }
    const table = q.presentation.table;
    if (table) assert(table.rows.every(row => row.length === table.headings.length));
    for (const asset of q.assets) {
      assert.match(asset.url, /^\/trainer-assets\/conservation-ege-2027\/cons_\d{4}(?:-[a-z]+)?\.svg$/);
      const svg = await fs.readFile(new URL(`../public${asset.url}`, import.meta.url), "utf8");
      assert.match(svg, /^<svg [^>]+viewBox=/);
      assert(!/<(?:script|image|foreignObject)\b|\bhref=/i.test(svg));
    }
  }
  console.log("Conservation checks passed: 43 unique original tasks, all three formats and graders, SVG assets, hidden answers, and repeat-import safety.");
  const { questions: staticsHydrostatics } = JSON.parse(await fs.readFile(new URL("../data/trainer/statics-hydrostatics-ege-2027.json", import.meta.url), "utf8"));
  const staticsBank = mergeTrainerQuestions(conservationBank.questions, staticsHydrostatics);
  assert.deepEqual(staticsBank.errors, []);
  assert.deepEqual([staticsBank.added, staticsBank.updated, staticsBank.questions.length], [43, 0, 1562]);
  const repeatStatics = mergeTrainerQuestions(staticsBank.questions, staticsHydrostatics);
  assert.deepEqual([repeatStatics.added, repeatStatics.updated, repeatStatics.unchanged], [0, 0, 43]);
  assert.deepEqual(repeatStatics.questions, staticsBank.questions);
  for (const [topic, counts] of [["Статика", [11, 2, 2]], ["Гидростатика", [9, 10, 9]]]) {
    const filtered = filterTrainerQuestions(staticsHydrostatics, {
      ...initialTrainerFilters, mode: "topics", section: "Механика", topic,
    });
    assert.deepEqual([4, 5, 6].map(number => filtered.filter(question => question.examNumber === number).length), counts);
  }
  for (const question of staticsHydrostatics) {
    assert(canPublishQuestion(question));
    assert.equal(question.origin, "original");
    assert(question.solution.trim());
    const { answer } = question;
    const visible = publicTrainerQuestion(question);
    assert.equal(visible.solution, null);
    assert.deepEqual(visible.answer.expected, answer.type === "numeric" ? "" : []);
    const key = answer.type === "numeric" ? answer.expected.replace(".", ",") : answer.expected.join("");
    assert.equal(checkPublishedAnswer(question, key).correct, true, question.id);
    assert.equal(checkPublishedAnswer(question, "999").correct, false, question.id);
    if (answer.type === "multi_select") {
      assert.equal(question.presentation.options.length, 5);
      assert([2, 3].includes(answer.expected.length));
      assert.equal(checkPublishedAnswer(question, answer.expected.slice().reverse().join(" ")).correct, true, question.id);
    } else if (answer.type === "sequence") {
      const reverse = answer.expected.slice().reverse().join("");
      assert(answer.compact);
      assert.equal(checkPublishedAnswer(question, reverse).correct, reverse === key, question.id);
    }
    for (const asset of question.assets) {
      assert.match(asset.url, /^\/trainer-assets\/statics-hydrostatics-ege-2027\/sh_\d{4}\.svg$/);
      const svg = await fs.readFile(new URL(`../public${asset.url}`, import.meta.url), "utf8");
      assert.match(svg, /^<svg [^>]+viewBox=/);
      assert(!/<(?:script|image|foreignObject)\b|\bhref=/i.test(svg));
    }
  }
  console.log("Statics and hydrostatics checks passed: both topics, 43 original problems, repeat-import safety, grading, hidden keys, and SVG.");
  const { questions: oscillationsWaves } = JSON.parse(await fs.readFile(new URL("../data/trainer/oscillations-waves-ege-2027.json", import.meta.url), "utf8"));
  const oscillationsBank = mergeTrainerQuestions(staticsBank.questions, oscillationsWaves);
  assert.deepEqual(oscillationsBank.errors, []);
  assert.deepEqual([oscillationsBank.added, oscillationsBank.updated, oscillationsBank.questions.length], [32, 0, 1594]);
  const repeatOscillations = mergeTrainerQuestions(oscillationsBank.questions, oscillationsWaves);
  assert.deepEqual([repeatOscillations.added, repeatOscillations.updated, repeatOscillations.unchanged], [0, 0, 32]);
  assert.deepEqual(repeatOscillations.questions, oscillationsBank.questions);
  for (const [topic, counts] of [["Механические колебания", [13, 5, 6]], ["Механические волны", [7, 0, 1]]]) {
    const filtered = filterTrainerQuestions(oscillationsWaves, {
      ...initialTrainerFilters, mode: "topics", section: "Механика", topic,
    });
    assert.deepEqual([4, 5, 6].map(number => filtered.filter(question => question.examNumber === number).length), counts);
  }
  for (const question of oscillationsWaves) {
    assert(canPublishQuestion(question));
    assert.equal(question.origin, "original");
    assert(question.solution.trim());
    const { answer } = question;
    const visible = publicTrainerQuestion(question);
    assert.equal(visible.solution, null);
    assert.deepEqual(visible.answer.expected, answer.type === "numeric" ? "" : []);
    const key = answer.type === "numeric" ? answer.expected.replace(".", ",") : answer.expected.join("");
    assert.equal(checkPublishedAnswer(question, key).correct, true, question.id);
    assert.equal(checkPublishedAnswer(question, "999").correct, false, question.id);
    if (answer.type === "multi_select") {
      assert.equal(question.presentation.options.length, 5);
      assert([2, 3].includes(answer.expected.length));
      assert.equal(checkPublishedAnswer(question, answer.expected.slice().reverse().join(" ")).correct, true, question.id);
    } else if (answer.type === "sequence") {
      const reverse = answer.expected.slice().reverse().join("");
      assert(answer.compact);
      assert.equal(checkPublishedAnswer(question, reverse).correct, reverse === key, question.id);
    }
    for (const asset of question.assets) {
      assert.match(asset.url, /^\/trainer-assets\/oscillations-waves-ege-2027\/ow_\d{4}(?:-[ab])?\.svg$/);
      const svg = await fs.readFile(new URL(`../public${asset.url}`, import.meta.url), "utf8");
      assert.match(svg, /^<svg [^>]+viewBox=/);
      assert(!/<(?:script|image|foreignObject)\b|\bhref=/i.test(svg));
    }
  }
  console.log("Oscillations and waves checks passed: both topics, 32 original problems, repeat-import safety, grading, hidden keys, and SVG.");
  const { questions: thermalPhenomena } = JSON.parse(await fs.readFile(new URL("../data/trainer/thermal-phenomena-ege-2027-part1.json", import.meta.url), "utf8"));
  const thermalBank = mergeTrainerQuestions(oscillationsBank.questions, thermalPhenomena);
  assert.deepEqual(thermalBank.errors, []);
  assert.deepEqual([thermalBank.added, thermalBank.updated, thermalBank.questions.length], [13, 0, 1607]);
  const repeatThermal = mergeTrainerQuestions(thermalBank.questions, thermalPhenomena);
  assert.deepEqual([repeatThermal.added, repeatThermal.updated, repeatThermal.unchanged], [0, 0, 13]);
  assert.deepEqual(repeatThermal.questions, thermalBank.questions);

  const thermalTopic = filterTrainerQuestions(thermalPhenomena, {
    ...initialTrainerFilters, mode: "topics", section: "Молекулярная физика и термодинамика", topic: "Тепловые явления",
  });
  assert.deepEqual([8, 9, 10].map(number => thermalTopic.filter(question => question.examNumber === number).length), [5, 5, 3]);
  for (const question of thermalTopic) {
    assert(canPublishQuestion(question));
    assert.equal(question.origin, "original");
    assert(question.solution.trim());
    const { answer } = question;
    const visible = publicTrainerQuestion(question);
    assert.equal(visible.solution, null);
    assert.deepEqual(visible.answer.expected, answer.type === "numeric" ? "" : []);
    const key = answer.type === "numeric" ? answer.expected.replace(".", ",") : answer.expected.join("");
    assert.equal(checkPublishedAnswer(question, key).correct, true, question.id);
    assert.equal(checkPublishedAnswer(question, "999").correct, false, question.id);
    if (answer.type === "multi_select") {
      assert.equal(question.presentation.options.length, 5);
      assert([2, 3].includes(answer.expected.length));
      assert.equal(checkPublishedAnswer(question, answer.expected.slice().reverse().join(" ")).correct, true, question.id);
    } else if (answer.type === "sequence") {
      assert(answer.compact);
      const reverse = answer.expected.slice().reverse().join("");
      assert.equal(checkPublishedAnswer(question, reverse).correct, reverse === key, question.id);
    }
    for (const asset of question.assets) {
      assert.match(asset.url, /^\/trainer-assets\/thermal-phenomena-ege-2027-part1\/th_\d{4}\.svg$/);
      const svg = await fs.readFile(new URL(`../public${asset.url}`, import.meta.url), "utf8");
      assert.match(svg, /^<svg [^>]+viewBox=/);
      assert(!/<(?:script|image|foreignObject)\b|\bhref=/i.test(svg));
    }
  }
  console.log("Thermal phenomena checks passed: 13 original problems, repeat-import safety, three graders, hidden keys, and SVG.");
  const { questions: molecularKineticTheory } = JSON.parse(await fs.readFile(new URL("../data/trainer/mkt-ege-2027-part1.json", import.meta.url), "utf8"));
  const mktBank = mergeTrainerQuestions(thermalBank.questions, molecularKineticTheory);
  assert.deepEqual(mktBank.errors, []);
  assert.deepEqual([mktBank.added, mktBank.updated, mktBank.questions.length], [38, 0, 1645]);
  const repeatMkt = mergeTrainerQuestions(mktBank.questions, molecularKineticTheory);
  assert.deepEqual([repeatMkt.added, repeatMkt.updated, repeatMkt.unchanged], [0, 0, 38]);
  assert.deepEqual(repeatMkt.questions, mktBank.questions);

  const mktTopic = filterTrainerQuestions(molecularKineticTheory, {
    ...initialTrainerFilters, mode: "topics", section: "Молекулярная физика и термодинамика", topic: "Молекулярно-кинетическая теория",
  });
  assert.deepEqual([7, 9, 10].map(number => mktTopic.filter(question => question.examNumber === number).length), [21, 9, 8]);
  for (const question of mktTopic) {
    assert(canPublishQuestion(question));
    assert.equal(question.origin, "original");
    assert(question.solution.trim());
    const { answer } = question;
    const visible = publicTrainerQuestion(question);
    assert.equal(visible.solution, null);
    assert.deepEqual(visible.answer.expected, answer.type === "numeric" ? "" : []);
    const key = answer.type === "numeric" ? answer.expected.replace(".", ",") : answer.expected.join("");
    assert.equal(checkPublishedAnswer(question, key).correct, true, question.id);
    assert.equal(checkPublishedAnswer(question, "999").correct, false, question.id);
    if (answer.type === "multi_select") {
      assert.equal(question.presentation.options.length, 5);
      assert([2, 3].includes(answer.expected.length));
      assert.equal(checkPublishedAnswer(question, String(answer.expected[0]).repeat(answer.expected.length)).correct, false, question.id);
      assert.equal(checkPublishedAnswer(question, answer.expected.slice().reverse().join(" ")).correct, true, question.id);
    } else if (answer.type === "sequence") {
      assert(answer.compact);
      const reverse = answer.expected.slice().reverse().join("");
      assert.equal(checkPublishedAnswer(question, reverse).correct, reverse === key, question.id);
    }
    for (const asset of question.assets) {
      assert.match(asset.url, /^\/trainer-assets\/mkt-ege-2027-part1\/mkt_\d{4}\.svg$/);
      const svg = await fs.readFile(new URL(`../public${asset.url}`, import.meta.url), "utf8");
      assert.match(svg, /^<svg [^>]+viewBox=/);
      assert(!/<(?:script|image|foreignObject)\b|\bhref=/i.test(svg));
    }
  }
  console.log("MKT checks passed: 38 original problems, repeat-import safety, three graders, hidden keys, and SVG.");
  const { questions: quantumPhysics } = JSON.parse(await fs.readFile(new URL("../data/trainer/quantum-ege-2027-part1.json", import.meta.url), "utf8"));
  const quantumBank = mergeTrainerQuestions(mktBank.questions, quantumPhysics);
  assert.deepEqual(quantumBank.errors, []);
  assert.deepEqual([quantumBank.added, quantumBank.updated, quantumBank.questions.length], [47, 0, 1692]);
  const repeatQuantum = mergeTrainerQuestions(quantumBank.questions, quantumPhysics);
  assert.deepEqual([repeatQuantum.added, repeatQuantum.updated, repeatQuantum.unchanged], [0, 0, 47]);
  assert.deepEqual(repeatQuantum.questions, quantumBank.questions);

  const quantumTopic = filterTrainerQuestions(quantumPhysics, {
    ...initialTrainerFilters, mode: "topics", section: "Квантовая физика", topic: "Физика атомного ядра",
  });
  assert(quantumTopic.length > 0);
  assert.deepEqual([16, 17].map(number => quantumPhysics.filter(question => question.examNumber === number).length), [24, 23]);
  for (const question of quantumPhysics) {
    assert(canPublishQuestion(question));
    assert.equal(question.origin, "original");
    assert(question.solution.trim());
    const { answer } = question;
    const visible = publicTrainerQuestion(question);
    assert.equal(visible.solution, null);
    assert.deepEqual(visible.answer.expected, answer.type === "numeric" ? "" : []);
    const key = answer.type === "numeric" ? answer.expected.replace(".", ",") : answer.expected.join("");
    assert.equal(checkPublishedAnswer(question, key).correct, true, question.id);
    assert.equal(checkPublishedAnswer(question, "999").correct, false, question.id);
    if (answer.type === "numeric") {
      assert.equal(checkPublishedAnswer(question, answer.expected).correct, true, question.id);
    } else {
      const reverse = answer.expected.slice().reverse().join("");
      assert(answer.compact);
      assert.equal(checkPublishedAnswer(question, reverse).correct, reverse === key, question.id);
      if (key.startsWith("0")) {
        assert.equal(checkPublishedAnswer(question, key.slice(1)).correct, false, question.id);
      }
    }
    for (const asset of question.assets) {
      assert.match(asset.url, /^\/trainer-assets\/quantum-ege-2027-part1\/qnt_\d{4}\.svg$/);
      const svg = await fs.readFile(new URL(`../public${asset.url}`, import.meta.url), "utf8");
      assert.match(svg, /^<svg [^>]+viewBox=/);
      assert(!/<(?:script|image|foreignObject)\b|\bhref=/i.test(svg));
    }
  }
  console.log("Quantum physics checks passed: 47 original problems, repeat-import safety, decimal notation, leading zeros, ordered sequences, and SVG.");
  const { questions: induction } = JSON.parse(await fs.readFile(new URL("../data/trainer/electromagnetic-induction-ege-2027.json", import.meta.url), "utf8"));
  const inductionBank = mergeTrainerQuestions(quantumBank.questions, induction);
  assert.deepEqual(inductionBank.errors, []);
  assert.deepEqual([inductionBank.added, inductionBank.updated, inductionBank.questions.length], [23, 0, 1715]);
  const repeatInduction = mergeTrainerQuestions(inductionBank.questions, induction);
  assert.deepEqual([repeatInduction.added, repeatInduction.updated, repeatInduction.unchanged], [0, 0, 23]);
  assert.deepEqual(repeatInduction.questions, inductionBank.questions);
  assert.deepEqual([12, 14, 15].map(number => induction.filter(question => question.examNumber === number).length), [14, 7, 2]);

  const inductionTopic = filterTrainerQuestions(inductionBank.questions, {
    ...initialTrainerFilters, mode: "topics", section: "Электродинамика", topic: "Электромагнитная индукция и самоиндукция",
  });
  assert.deepEqual(inductionTopic.map(question => question.id), induction.map(question => question.id));

  for (const question of induction) {
    assert(canPublishQuestion(question));
    assert.equal(question.origin, "original");
    assert(question.solution.trim());
    const { answer } = question;
    const visible = publicTrainerQuestion(question);
    assert.equal(visible.solution, null);
    assert.deepEqual(visible.answer.expected, answer.type === "numeric" ? "" : []);
    if (answer.type === "numeric") {
      assert.equal(checkPublishedAnswer(question, answer.expected).correct, true, question.id);
      assert.equal(checkPublishedAnswer(question, answer.expected.replace(".", ",")).correct, true, question.id);
      assert.equal(checkPublishedAnswer(question, String(Number(answer.expected) + 1)).correct, false, question.id);
    } else {
      const key = answer.expected.join("");
      const reverse = answer.expected.slice().reverse().join("");
      assert.equal(checkPublishedAnswer(question, key).correct, true, question.id);
      assert.equal(checkPublishedAnswer(question, reverse).correct, answer.type === "multi_select", question.id);
      assert.equal(checkPublishedAnswer(question, key.slice(1)).correct, false, question.id);
      if (answer.type === "multi_select") {
        assert.equal(question.presentation.options.length, 5);
        assert([2, 3].includes(answer.expected.length));
        assert.equal(checkPublishedAnswer(question, key + key[0]).correct, false, question.id);
      }
    }
    for (const asset of question.assets) {
      assert.match(asset.url, /^\/trainer-assets\/electromagnetic-induction-ege-2027\/ind_\d{4}(?:-scheme)?\.svg$/);
      const svg = await fs.readFile(new URL(`../public${asset.url}`, import.meta.url), "utf8");
      assert.match(svg, /^<svg [^>]+viewBox=/);
      assert(!/<(?:script|image|foreignObject)\b|\bhref=/i.test(svg));
    }
  }
  console.log("Electromagnetic induction checks passed: 23 original problems, repeat-import safety, decimal notation, unordered selections, ordered pairs, and SVG.");
  const { questions: magnetism } = JSON.parse(await fs.readFile(new URL("../data/trainer/magnetism-ege-2027-part1.json", import.meta.url), "utf8"));
  const magnetismBank = mergeTrainerQuestions(inductionBank.questions, magnetism);
  assert.deepEqual(magnetismBank.errors, []);
  assert.deepEqual([magnetismBank.added, magnetismBank.updated, magnetismBank.questions.length], [16, 0, 1731]);
  const repeatMagnetism = mergeTrainerQuestions(magnetismBank.questions, magnetism);
  assert.deepEqual([repeatMagnetism.added, repeatMagnetism.updated, repeatMagnetism.unchanged], [0, 0, 16]);
  assert.deepEqual(repeatMagnetism.questions, magnetismBank.questions);
  assert.deepEqual([12, 14, 15].map(number => magnetism.filter(question => question.examNumber === number).length), [7, 2, 7]);

  const magnetismTopic = filterTrainerQuestions(magnetismBank.questions, {
    ...initialTrainerFilters, mode: "topics", section: "Электродинамика", topic: "Магнетизм",
  });
  assert.deepEqual(magnetismTopic.map(question => question.id), magnetism.map(question => question.id));

  for (const question of magnetism) {
    assert(canPublishQuestion(question));
    assert.equal(question.origin, "original");
    assert(question.solution.trim());
    const { answer } = question;
    const visible = publicTrainerQuestion(question);
    assert.equal(visible.solution, null);
    assert.deepEqual(visible.answer.expected, answer.type === "numeric" ? "" : []);
    if (answer.type === "numeric") {
      assert.equal(checkPublishedAnswer(question, answer.expected).correct, true, question.id);
      assert.equal(checkPublishedAnswer(question, answer.expected.replace(".", ",")).correct, true, question.id);
      assert.equal(checkPublishedAnswer(question, String(Number(answer.expected) + 1)).correct, false, question.id);
    } else {
      const key = answer.expected.join("");
      const reverse = answer.expected.slice().reverse().join("");
      assert.equal(checkPublishedAnswer(question, key).correct, true, question.id);
      assert.equal(checkPublishedAnswer(question, reverse).correct, answer.type === "multi_select" || reverse === key, question.id);
      assert.equal(checkPublishedAnswer(question, key.slice(1)).correct, false, question.id);
      if (answer.type === "sequence" && reverse === key) {
        assert.equal(checkPublishedAnswer(question, "12").correct, false, question.id);
      }
      if (answer.type === "multi_select") {
        assert.equal(question.presentation.options.length, 5);
        assert([2, 3].includes(answer.expected.length));
        assert.equal(checkPublishedAnswer(question, key + key[0]).correct, false, question.id);
      }
    }
    for (const asset of question.assets) {
      assert.match(asset.url, /^\/trainer-assets\/magnetism-ege-2027-part1\/mag_\d{4}(?:-options)?\.svg$/);
      const svg = await fs.readFile(new URL(`../public${asset.url}`, import.meta.url), "utf8");
      assert.match(svg, /^<svg [^>]+viewBox=/);
      assert(!/<(?:script|image|foreignObject)\b|\bhref=/i.test(svg));
    }
  }
  console.log("Magnetism checks passed: 16 original problems, repeat-import safety, decimal notation, unordered selections, ordered pairs, and SVG.");
  const { questions: electricCurrent } = JSON.parse(await fs.readFile(new URL("../data/trainer/electric-current-ege-2027-part1.json", import.meta.url), "utf8"));
  const electricCurrentBank = mergeTrainerQuestions(magnetismBank.questions, electricCurrent);
  assert.deepEqual(electricCurrentBank.errors, []);
  assert.deepEqual([electricCurrentBank.added, electricCurrentBank.updated, electricCurrentBank.questions.length], [37, 0, 1768]);
  const repeatElectricCurrent = mergeTrainerQuestions(electricCurrentBank.questions, electricCurrent);
  assert.deepEqual([repeatElectricCurrent.added, repeatElectricCurrent.updated, repeatElectricCurrent.unchanged], [0, 0, 37]);
  assert.deepEqual(repeatElectricCurrent.questions, electricCurrentBank.questions);
  assert.deepEqual([11, 14, 15].map(number => electricCurrent.filter(question => question.examNumber === number).length), [21, 7, 9]);

  const electricCurrentTopic = filterTrainerQuestions(electricCurrentBank.questions, {
    ...initialTrainerFilters, mode: "topics", section: "Электродинамика", topic: "Постоянный ток", query: "dc_",
  });
  assert.deepEqual(electricCurrentTopic.map(question => question.id), electricCurrent.map(question => question.id));

  for (const question of electricCurrent) {
    assert(canPublishQuestion(question));
    assert.equal(question.origin, "original");
    assert(question.solution.trim());
    const { answer } = question;
    const visible = publicTrainerQuestion(question);
    assert.equal(visible.solution, null);
    assert.deepEqual(visible.answer.expected, answer.type === "numeric" ? "" : []);
    if (answer.type === "numeric") {
      assert.equal(checkPublishedAnswer(question, answer.expected).correct, true, question.id);
      assert.equal(checkPublishedAnswer(question, answer.expected.replace(".", ",")).correct, true, question.id);
      assert.equal(checkPublishedAnswer(question, String(Number(answer.expected) + 1)).correct, false, question.id);
    } else {
      const key = answer.expected.join("");
      const reverse = answer.expected.slice().reverse().join("");
      assert.equal(checkPublishedAnswer(question, key).correct, true, question.id);
      assert.equal(checkPublishedAnswer(question, reverse).correct, answer.type === "multi_select" || reverse === key, question.id);
      assert.equal(checkPublishedAnswer(question, key.slice(1)).correct, false, question.id);
      if (answer.type === "sequence" && reverse === key) {
        assert.equal(checkPublishedAnswer(question, "12").correct, false, question.id);
      }
      if (answer.type === "multi_select") {
        assert.equal(question.presentation.options.length, 5);
        assert([2, 3].includes(answer.expected.length));
        assert.equal(checkPublishedAnswer(question, key + key[0]).correct, false, question.id);
      }
    }
    for (const asset of question.assets) {
      assert.match(asset.url, /^\/trainer-assets\/electric-current-ege-2027-part1\/dc_\d{4}(?:-power|-current)?\.svg$/);
      const svg = await fs.readFile(new URL(`../public${asset.url}`, import.meta.url), "utf8");
      assert.match(svg, /^<svg [^>]+viewBox=/);
      assert(!/<(?:script|image|foreignObject)\b|\bhref=/i.test(svg));
    }
  }
  console.log("Electric current checks passed: 37 original problems, repeat-import safety, decimal notation, unordered selections, ordered pairs, and SVG.");
  const { questions: optics } = JSON.parse(await fs.readFile(new URL("../data/trainer/optics-ege-2027-part1.json", import.meta.url), "utf8"));
  const opticsBank = mergeTrainerQuestions(electricCurrentBank.questions, optics);
  assert.deepEqual(opticsBank.errors, []);
  assert.deepEqual([opticsBank.added, opticsBank.updated, opticsBank.questions.length], [29, 0, 1797]);
  const repeatOptics = mergeTrainerQuestions(opticsBank.questions, optics);
  assert.deepEqual([repeatOptics.added, repeatOptics.updated, repeatOptics.unchanged], [0, 0, 29]);
  assert.deepEqual(repeatOptics.questions, opticsBank.questions);
  assert.deepEqual([13, 14, 15].map(number => optics.filter(question => question.examNumber === number).length), [14, 4, 11]);

  const opticsTopic = filterTrainerQuestions(opticsBank.questions, {
    ...initialTrainerFilters, mode: "topics", section: "Электродинамика", topic: "Оптика",
  });
  assert.deepEqual(opticsTopic.map(question => question.id), optics.map(question => question.id));

  for (const question of optics) {
    assert(canPublishQuestion(question));
    assert.equal(question.origin, "original");
    assert(question.solution.trim());
    const { answer } = question;
    const visible = publicTrainerQuestion(question);
    assert.equal(visible.solution, null);
    assert.deepEqual(visible.answer.expected, answer.type === "numeric" ? "" : []);
    if (answer.type === "numeric") {
      assert.equal(checkPublishedAnswer(question, answer.expected).correct, true, question.id);
      assert.equal(checkPublishedAnswer(question, answer.expected.replace(".", ",")).correct, true, question.id);
      assert.equal(checkPublishedAnswer(question, String(Number(answer.expected) + 1)).correct, false, question.id);
    } else {
      const key = answer.expected.join("");
      const reverse = answer.expected.slice().reverse().join("");
      assert.equal(checkPublishedAnswer(question, key).correct, true, question.id);
      assert.equal(checkPublishedAnswer(question, reverse).correct, answer.type === "multi_select" || reverse === key, question.id);
      assert.equal(checkPublishedAnswer(question, key.slice(1)).correct, false, question.id);
      if (answer.type === "sequence" && reverse === key) {
        assert.equal(checkPublishedAnswer(question, "12").correct, false, question.id);
      }
      if (answer.type === "multi_select") {
        assert.equal(question.presentation.options.length, 5);
        assert([2, 3].includes(answer.expected.length));
        assert.equal(checkPublishedAnswer(question, key + key[0]).correct, false, question.id);
      }
    }
    for (const asset of question.assets) {
      assert.match(asset.url, /^\/trainer-assets\/optics-ege-2027-part1\/opt_\d{4}\.svg$/);
      const svg = await fs.readFile(new URL(`../public${asset.url}`, import.meta.url), "utf8");
      assert.match(svg, /^<svg [^>]+viewBox=/);
      assert(!/<(?:script|image|foreignObject)\b|\bhref=/i.test(svg));
    }
  }
  console.log("Optics checks passed: 29 original problems, repeat-import safety, decimal notation, unordered selections, ordered pairs, and SVG.");
  const { questions: lcCircuit } = JSON.parse(await fs.readFile(new URL("../data/trainer/lc-circuit-ege-2027-part1.json", import.meta.url), "utf8"));
  const lcCircuitBank = mergeTrainerQuestions(opticsBank.questions, lcCircuit);
  assert.deepEqual(lcCircuitBank.errors, []);
  assert.deepEqual([lcCircuitBank.added, lcCircuitBank.updated, lcCircuitBank.questions.length], [23, 0, 1820]);
  const repeatLcCircuit = mergeTrainerQuestions(lcCircuitBank.questions, lcCircuit);
  assert.deepEqual([repeatLcCircuit.added, repeatLcCircuit.updated, repeatLcCircuit.unchanged], [0, 0, 23]);
  assert.deepEqual(repeatLcCircuit.questions, lcCircuitBank.questions);
  assert.deepEqual([13, 14, 15].map(number => lcCircuit.filter(question => question.examNumber === number).length), [11, 5, 7]);

  const lcCircuitTopic = filterTrainerQuestions(lcCircuitBank.questions, {
    ...initialTrainerFilters, mode: "topics", section: "Электродинамика", topic: "Электромагнитные колебания",
  });
  assert.deepEqual(lcCircuitTopic.map(question => question.id), lcCircuit.map(question => question.id));

  for (const question of lcCircuit) {
    assert(canPublishQuestion(question));
    assert.equal(question.origin, "original");
    assert(question.solution.trim());
    const { answer } = question;
    const visible = publicTrainerQuestion(question);
    assert.equal(visible.solution, null);
    assert.deepEqual(visible.answer.expected, answer.type === "numeric" ? "" : []);
    if (answer.type === "numeric") {
      assert.equal(checkPublishedAnswer(question, answer.expected).correct, true, question.id);
      assert.equal(checkPublishedAnswer(question, answer.expected.replace(".", ",")).correct, true, question.id);
      assert.equal(checkPublishedAnswer(question, String(Number(answer.expected) + 1)).correct, false, question.id);
    } else {
      const key = answer.expected.join("");
      const reverse = answer.expected.slice().reverse().join("");
      assert.equal(checkPublishedAnswer(question, key).correct, true, question.id);
      assert.equal(checkPublishedAnswer(question, reverse).correct, answer.type === "multi_select" || reverse === key, question.id);
      assert.equal(checkPublishedAnswer(question, key.slice(1)).correct, false, question.id);
      if (answer.type === "sequence" && reverse === key) {
        assert.equal(checkPublishedAnswer(question, "99").correct, false, question.id);
      }
      if (answer.type === "multi_select") {
        assert.equal(question.presentation.options.length, 5);
        assert([2, 3].includes(answer.expected.length));
        assert.equal(checkPublishedAnswer(question, key + key[0]).correct, false, question.id);
      }
    }
    for (const asset of question.assets) {
      assert.match(asset.url, /^\/trainer-assets\/lc-circuit-ege-2027-part1\/lc_\d{4}(?:-[a-z]+)?\.svg$/);
      const svg = await fs.readFile(new URL(`../public${asset.url}`, import.meta.url), "utf8");
      assert.match(svg, /^<svg [^>]+viewBox=/);
      assert(!/<(?:script|image|foreignObject)\b|\bhref=/i.test(svg));
    }
  }
  console.log("LC circuit checks passed: 23 original problems, repeat-import safety, decimal notation, unordered selections, ordered pairs, and SVG.");
  console.log("Dynamics checks passed: 16 original tasks, idempotent append, filters, hidden keys, numeric answers, unordered selections and ordered pairs.");
  console.log(`published trainer checks passed: 1460 unique approved records, 21 excluded, ${referenced.size} verified images; no keys or solutions in the catalog; all automatic answer keys accepted`);
} finally { await fs.rm(temporary, { recursive: true, force: true }); }
