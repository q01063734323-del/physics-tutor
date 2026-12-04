import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { publishedTrainerById } from "@/lib/published-trainer-server";
import { checkTheory, statementAssignmentQuestion } from "@/lib/theory/theory-bank";
import { statementPrefix, type TheoryResult } from "@/lib/theory/theory-model";
import { prepareTheoryWrite } from "@/lib/theory/progress-server";
import { type TrainerQuestion } from "@/lib/trainer-bank";
import { checkPublishedAnswer, publicTrainerQuestion } from "@/lib/trainer-public";
import { canReadAssignment } from "@/lib/push/homework";
import { cancelled, dueTime, validId } from "@/lib/push/policy";
import { PushError } from "@/lib/push/http";
import type { preparationAccess } from "@/lib/command-center/access";

type Actor = Awaited<ReturnType<typeof preparationAccess>>;
export function assignmentQuestions(value: unknown) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 20 || new Set(value).size !== value.length) throw new PushError("Выберите от 1 до 20 разных задач.");
  return value.map(id => {
    const question = typeof id === "string" ? publishedTrainerById.get(id) : undefined;
    if (!question) throw new PushError("Одна из задач больше недоступна.");
    return question;
  });
}
function storedQuestions(value: unknown) {
  if (!Array.isArray(value) || !value.length || value.length > 50) throw new PushError("В работе нет задач.", 404);
  return value.map(({ id, version }) => {
    const q = typeof id === "string" ? publishedTrainerById.get(id) ?? statementAssignmentQuestion(id) : undefined;
    if (!q || q.version !== version) throw new PushError("Версия задачи изменилась. Попросите преподавателя обновить работу.", 409);
    return q;
  });
}
function visible(question: TrainerQuestion) {
  // The verified condition crop is used only when transcription isn't available.
  const item = publicTrainerQuestion(question);
  return question.prompt.trim() ? item : { ...item, assets: [...item.assets, ...question.assets.filter(asset => asset.role === "condition")] };
}
async function load(actor: Actor, id: unknown) {
  if (!validId(id)) throw new PushError("Нет задания.");
  const ref = actor.db.doc("assignments/" + id);
  const row = (await ref.get()).data();
  if (!row || !await canReadAssignment(actor, row)) throw new PushError("Задание недоступно.", 404);
  return { ref, row, questions: storedQuestions(row.trainerTasks) };
}
export async function readStructured(actor: Actor, id: unknown) {
  const { ref, row, questions } = await load(actor, id);
  const latest = actor.teacher ? null : (await actor.db.doc(`submissions/tpro_${ref.id}_${actor.user.uid}`).get()).data() ?? null;
  return {
    questions: questions.map(visible),
    result: latest ? { status: latest.status, score: latest.score, maxScore: latest.maxScore, answers: latest.trainerAnswers, comment: latest.comment } : null,
    solutions: latest && row.revealTrainerSolutions && latest.status === "Проверено"
      ? questions.map(q => checkPublishedAnswer(q, String(latest.trainerAnswers?.find((answer: {id:string}) => answer.id===q.id)?.text ?? ""))) : [],
    closed: cancelled(row.status) || (dueTime(row.dueDate) || Infinity) < Date.now(),
  };
}
export async function submitStructured(actor: Actor, body: Record<string, unknown>) {
  if (actor.teacher) throw new PushError("Выполнение доступно ученику.", 403);
  const { ref, questions } = await load(actor, body.id);
  if (!Array.isArray(body.answers) || body.answers.length !== questions.length) throw new PushError("Ответьте на все задачи.");
  const inputs = body.answers;
  const theoryResults: TheoryResult[] = [];
  const trainerAnswers = questions.map((q, i) => {
    const text = inputs[i];
    if (typeof text !== "string" || !text.trim() || text.length > 1000) throw new PushError("Ответ должен содержать от 1 до 1000 символов.");
    const entered = text.trim();
    const statement = q.id.startsWith(statementPrefix);
    if (statement && !["0", "1"].includes(entered)) throw new PushError("Для каждого утверждения выберите «Верно» или «Неверно».");
    const theory = statement ? checkTheory(q.id, entered === "1") : q.examNumber === 18
      ? checkTheory(q.id, entered.replace(/[\s,;]/g, "")) : undefined;
    if (theory) theoryResults.push(theory);
    const grade = checkPublishedAnswer(q, entered);
    const correct = theory?.correct ?? grade.correct;
    return { id: q.id, text: entered, correct, points: theory?.points ?? grade.points ?? Number(correct), maxPoints: theory?.maxPoints ?? grade.maxPoints ?? 1 };
  });
  const manual = trainerAnswers.some(answer => answer.correct === null);
  const target = actor.db.doc(`submissions/tpro_${ref.id}_${actor.user.uid}`);
  await actor.db.runTransaction(async tx => {
    const [assignment, old] = await Promise.all([tx.get(ref), tx.get(target)]);
    const data = assignment.data();
    if (!data || cancelled(data.status) || (dueTime(data.dueDate) || Infinity) < Date.now() ||
        (data.audience !== "class" && data.assignedToId !== actor.user.uid) ||
        !Array.isArray(data.trainerTasks) || data.trainerTasks.length !== questions.length ||
        !questions.every((q, index) => data.trainerTasks[index]?.id === q.id && data.trainerTasks[index]?.version === q.version)) {
      throw new PushError("Работа закрыта или изменилась.", 409);
    }
    const link = await tx.get(actor.db.collection("teacherStudents").where("teacherId", "==", data.teacherId).where("studentId", "==", actor.user.uid));
    if (!link.docs.some(doc => [undefined, "active"].includes(doc.get("status")))) throw new PushError("Задание недоступно.", 403);
    if (old.exists && old.get("status") !== "Возвращено на доработку") throw new PushError("Ответы уже отправлены.", 409);
    const update = theoryResults.length ? await prepareTheoryWrite(actor.db, tx, actor.user.uid,
      ref.id + "-" + (Number(old.get("reviewRevision")) || 0), JSON.stringify(trainerAnswers.map(a => a.text)), theoryResults) : null;
    update?.commit();
    if (old.exists) tx.set(target.collection("revisions").doc(String(Number(old.get("reviewRevision")) || 0)), old.data()!);
    tx.set(target, { assignmentId: ref.id, assignment: data.title, teacherId: data.teacherId, userId: actor.user.uid, user: actor.user.email ?? "",
      status: manual ? "На проверке" : "Проверено", score: manual ? "" : trainerAnswers.reduce((sum, row) => sum + row.points, 0), maxScore: trainerAnswers.reduce((sum, row) => sum + row.maxPoints, 0),
      trainerAnswers, comment: "", createdAt: FieldValue.serverTimestamp(),
      reviewedBy: null, reviewRevision: Number(old.get("reviewRevision")) || 0 });
  });
  return { ok: true };
}
