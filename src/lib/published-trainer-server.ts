import "server-only";
import published from "../../data/trainer/physics-2026.json";
import dynamics from "../../data/trainer/dynamics-ege-2027.json";
import kinematicsTopics from "../../data/trainer/kinematics-existing-topics.json";
import conservation from "../../data/trainer/conservation-ege-2027.json";
import staticsHydrostatics from "../../data/trainer/statics-hydrostatics-ege-2027.json";
import oscillationsWaves from "../../data/trainer/oscillations-waves-ege-2027.json";
import thermalPhenomena from "../../data/trainer/thermal-phenomena-ege-2027-part1.json";
import molecularKineticTheory from "../../data/trainer/mkt-ege-2027-part1.json";
import quantumPhysics from "../../data/trainer/quantum-ege-2027-part1.json";
import electromagneticInduction from "../../data/trainer/electromagnetic-induction-ege-2027.json";
import magnetism from "../../data/trainer/magnetism-ege-2027-part1.json";
import electricCurrent from "../../data/trainer/electric-current-ege-2027-part1.json";
import optics from "../../data/trainer/optics-ege-2027-part1.json";
import lcCircuit from "../../data/trainer/lc-circuit-ege-2027-part1.json";
import { canPublishQuestion, type TrainerQuestion } from "./trainer-bank";
import { theoryExams } from "./theory/theory-bank";
import { publicTrainerQuestion } from "./trainer-public";
import legacyAttempts from "../../data/trainer/legacy-attempt-index.json";
import type { LearningAttempt, TaskMeta } from "./command-center/analytics";

const existingKinematicsTopics = new Map(Object.entries(kinematicsTopics));
const byId = new Map<string, TrainerQuestion>();
const questionBatches = [
  published.questions,
  dynamics.questions,
  conservation.questions,
  staticsHydrostatics.questions,
  oscillationsWaves.questions,
  thermalPhenomena.questions,
  molecularKineticTheory.questions,
  quantumPhysics.questions,
  electromagneticInduction.questions,
  magnetism.questions,
  electricCurrent.questions,
  optics.questions,
  lcCircuit.questions,
  theoryExams,
];
for (const question of questionBatches.flat() as TrainerQuestion[]) {
  if (byId.has(question.id) || !canPublishQuestion(question)) continue;
  const topics = existingKinematicsTopics.get(question.id);
  byId.set(question.id, topics ? { ...question, topics: [...new Set([...question.topics, ...topics])] } : question);
}

export const publishedTrainerQuestions = [...byId.values()];
// An additive bank update leaves existing task versions valid, including in active Royale matches.
export const publishedTrainerVersion = published.version;
export const publishedTrainerCatalog = publishedTrainerQuestions.map(publicTrainerQuestion);
export const publishedTrainerById = byId;

const historicalById = new Map(legacyAttempts.map((task): [string, TaskMeta] => [task.id, task]));

export function trainerHistoryCatalog(attempts: LearningAttempt[]): TaskMeta[] {
  const historical = new Map<string, TaskMeta>();
  for (const attempt of attempts) {
    const task = historicalById.get(attempt.taskId);
    if (task?.version === attempt.taskVersion) historical.set(task.id, task);
  }
  return [...publishedTrainerCatalog, ...historical.values()];
}
