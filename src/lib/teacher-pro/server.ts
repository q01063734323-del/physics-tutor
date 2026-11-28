import "server-only";
import { preparationAccess } from "@/lib/command-center/access";
import { PushError } from "@/lib/push/http";
import { validId } from "@/lib/push/policy";
import { overlaps, paid, type Lesson, type Workspace } from "./model";

type Actor = Awaited<ReturnType<typeof preparationAccess>>;
const day = 86_400_000;
const requiredId = (id: unknown) => {
  if (!validId(id)) throw new PushError("Недопустимый идентификатор.");
  return id;
};
function string(value: unknown, max: number, required = false) {
  if (typeof value !== "string" || value.length > max || (required && !value.trim())) throw new PushError("Проверьте текст поля.");
  return value.trim();
}
function integer(value: unknown, min: number, max: number) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max) throw new PushError("Проверьте число или дату.");
  return value;
}
const millis = (value: unknown) => typeof value === "number" ? value : value && typeof value === "object" && "toMillis" in value && typeof value.toMillis === "function" ? Number(value.toMillis()) : 0;

export async function teacherActor(request: Request) {
  const actor = await preparationAccess(request);
  if (!actor.teacher) throw new PushError("Раздел доступен преподавателю.", 403);
  return actor;
}
const linkIsActive = (status: unknown) => status === undefined || status === "active";
const scope = (actor: Actor) => actor.db.doc("teacherPro/" + actor.user.uid);
async function roster(actor: Actor) {
  const snapshot = await actor.db.collection("teacherStudents").where("teacherId", "==", actor.user.uid).limit(501).get();
  if (snapshot.size > 500) throw new PushError("Список превышает лимит рабочего пространства.", 409);
  return [...new Map(snapshot.docs.filter(doc => validId(doc.get("studentId"))).map(doc => [doc.get("studentId") as string, linkIsActive(doc.get("status"))])).entries()];
}
async function ownStudent(actor: Actor, value: unknown) {
  const studentId = requiredId(value);
  const query = actor.db.collection("teacherStudents").where("teacherId", "==", actor.user.uid).where("studentId", "==", studentId);
  const links = await query.get();
  if (links.empty) throw new PushError("Ученик не связан с вашим кабинетом.", 403);
  return { studentId, query };
}

export async function workspace(actor: Actor, url: URL): Promise<Workspace> {
  const now = Date.now();
  const from = integer(Number(url.searchParams.get("from") ?? now - 31 * day), now - 3650 * day, now + 3650 * day);
  const to = integer(Number(url.searchParams.get("to") ?? now + 62 * day), from + 1, from + 370 * day);
  const students = await roster(actor);
  const root = scope(actor);
  const financeView = url.searchParams.get("view") === "finances";
  const [profiles, notes, lessons, submissions, assignments, work, summaries, finance] = await Promise.all([
    students.length ? actor.db.getAll(...students.map(([id]) => actor.db.doc("users/" + id))) : [],
    root.collection("students").limit(500).get(),
    root.collection("lessons").where("start", ">=", from).where("start", "<", to).orderBy("start").limit(601).get(),
    actor.db.collection("submissions").where("teacherId", "==", actor.user.uid).limit(501).get(),
    actor.db.collection("assignments").where("teacherId", "==", actor.user.uid).limit(501).get(),
    root.collection("work").limit(100).get(),
    students.length ? actor.db.getAll(...students.map(([id]) => actor.db.doc("preparationSummaries/" + id))) : [],
    financeView ? readFinance(root, from, to) : undefined,
  ]);
  if (lessons.size > 600 || submissions.size > 500 || assignments.size > 500) throw new PushError("Слишком много записей для текущего диапазона.", 409);
  const privateInfo = new Map(notes.docs.map(doc => [doc.id, doc.data()]));
  const byLink = new Map(students);
  return {
    students: profiles.filter(doc => doc.get("role") === "student").map(doc => ({
      id: doc.id, name: String(doc.get("displayName") || doc.get("email") || "Ученик"),
      active: byLink.get(doc.id) === true && doc.get("status") === "active",
      note: String(privateInfo.get(doc.id)?.note ?? ""), rate: Number(privateInfo.get(doc.id)?.rate ?? 0),
    })),
    lessons: lessons.docs.map(doc => doc.data() as Lesson),
    submissions: submissions.docs.map(doc => ({ id: doc.id, title: String(doc.get("assignment") ?? ""), studentId: String(doc.get("userId") ?? ""), status: String(doc.get("status") ?? ""), score: doc.get("score") ?? "", maxScore: typeof doc.get("maxScore")==="number"?doc.get("maxScore"):null, date: millis(doc.get("createdAt")) })),
    assignments: assignments.docs.map(doc => ({ id: doc.id, title: String(doc.get("title") ?? ""), status: String(doc.get("status") ?? ""), studentId: doc.get("assignedToId") ?? null, due: doc.get("dueDate") ?? null })),
    work: work.docs.map(doc => ({ id: doc.id, title: String(doc.get("title")), done: doc.get("done") === true })),
    summaries: summaries.filter(doc => doc.exists).map(doc => ({ id: doc.id, lastActivity: doc.get("lastActivity") ?? null })),
    finance, from, to,
  };
}

async function readFinance(root: FirebaseFirestore.DocumentReference, from: number, to: number) {
  const [payments, targets] = await Promise.all([
    root.collection("payments").where("at", ">=", from).where("at", "<", to).orderBy("at").limit(1001).get(),
    root.collection("targets").limit(500).get(),
  ]);
  if (payments.size > 1000) throw new PushError("Сузьте период финансового отчёта.", 409);
  return {
    payments: payments.docs.map(doc => doc.data() as NonNullable<Workspace["finance"]>["payments"][number]),
    targets: Object.fromEntries(targets.docs.map(doc => [doc.id, Number(doc.get("amount")) || 0])),
  };
}

export async function changeWorkspace(actor: Actor, body: Record<string, unknown>) {
  const root = scope(actor);
  if (body.action === "student") {
    const studentId = requiredId(body.studentId);
    await ownStudent(actor, studentId);
    await root.collection("students").doc(studentId).set({ note: string(body.note, 4000), rate: integer(body.rate, 0, 100_000_000) }, { merge: true });
    return { ok: true };
  }
  if (body.action === "work") {
    const id = requiredId(body.id);
    const ref = root.collection("work").doc(id);
    await actor.db.runTransaction(async tx => {
      const old = await tx.get(ref);
      if (old.exists) {
        if (typeof body.done !== "boolean") throw new PushError("Проверьте статус задачи.");
        tx.update(ref, { done: body.done });
      } else {
        const count = await tx.get(root.collection("work").limit(100));
        if (count.size >= 100) throw new PushError("Достигнут лимит списка дел.", 409);
        tx.create(ref, { title: string(body.title, 160, true), done: false });
      }
    });
    return { ok: true };
  }
  if (body.action === "target") {
    if (typeof body.month !== "string" || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(body.month)) throw new PushError("Выберите месяц.");
    await root.collection("targets").doc(body.month).set({ amount: integer(body.amount, 0, 100_000_000) });
    return { ok: true };
  }
  if (body.action === "payment") {
    const id = requiredId(body.id), operation = requiredId(body.operation);
    const amount = integer(body.amount, 1, 100_000_000);
    const ref = root.collection("lessons").doc(id);
    await actor.db.runTransaction(async tx => {
      const lesson = (await tx.get(ref)).data() as Lesson | undefined;
      if (!lesson || lesson.status !== "held") throw new PushError("Оплату можно внести для проведённого урока.", 409);
      const previous = lesson.payments.find(p => p.id === operation);
      if (previous) {
        if (previous.amount !== amount) throw new PushError("Операция уже записана с другой суммой.", 409);
        return;
      }
      if (lesson.payments.length >= 50 || paid(lesson) + amount > lesson.rate) throw new PushError("Сумма превышает остаток или достигнут лимит операций.", 409);
      const payment = { id: operation, amount, at: Date.now() };
      tx.create(root.collection("payments").doc(id+"_"+operation), { ...payment, topic: lesson.topic });
      tx.update(ref, { payments: [...lesson.payments, payment], revision: lesson.revision + 1 });
    });
    return { ok: true };
  }
  if (body.action !== "lesson") throw new PushError("Неизвестное действие.");
  const id = requiredId(body.id), { studentId, query: linkQuery } = await ownStudent(actor, body.studentId);
  const status = body.status;
  if (status !== "planned" && status !== "held" && status !== "cancelled") throw new PushError("Выберите статус урока.");
  const now = Date.now(), start = integer(body.start, now - 3650 * day, now + 3650 * day);
  if (status === "held" && start > now) throw new PushError("Будущий урок нельзя отметить проведённым.");
  const minutes = integer(body.minutes, 15, 360), rate = integer(body.rate, 0, 100_000_000);
  const repeat = integer(body.repeat ?? 1, 1, 12), revision = integer(body.revision ?? 0, 0, 100_000);
  if (repeat > 1 && (revision || status !== "planned")) throw new PushError("Повторение доступно при создании будущих уроков.");
  const starts = body.starts === undefined ? [start] : body.starts;
  if (!Array.isArray(starts) || starts.length !== repeat || starts[0] !== start) throw new PushError("Проверьте даты повторения.");
  const weekly = starts.map((value, index) => integer(value, start + index * 7 * day - 3_600_000, start + index * 7 * day + 3_600_000));
  const topic = string(body.topic, 160, true);
  const collection = root.collection("lessons");
  const newLessons: Lesson[] = Array.from({ length: repeat }, (_, index) => ({
    id: index ? id + "_" + index : id, topic, studentId, start: weekly[index], minutes, rate, status, payments: [], revision: revision + 1,
  }));
  await actor.db.runTransaction(async tx => {
    const [lock, previous, window, profile, links] = await Promise.all([
      tx.get(root), tx.get(collection.doc(id)),
      tx.get(collection.where("start", ">=", start - 6 * 60 * 60 * 1000).where("start", "<", newLessons.at(-1)!.start + 6 * 60 * 60 * 1000).limit(601)),
      tx.get(actor.db.doc("users/" + studentId)),
      tx.get(linkQuery),
    ]);
    const old = previous.data() as Lesson | undefined;
    if (old && old.revision === revision + 1 && old.studentId === studentId && old.topic === topic &&
        old.start === start && old.minutes === minutes && old.rate === rate && old.status === status) return;
    if ((old?.revision ?? 0) !== revision) throw new PushError("Урок уже изменился. Обновите расписание.", 409);
    if ((!links.docs.some(doc => linkIsActive(doc.get("status"))) || profile.get("status") !== "active" || profile.get("role") !== "student") && (!old || studentId !== old.studentId || status !== "cancelled")) throw new PushError("Выберите активного ученика.", 403);
    if (old?.payments.length && (old.rate !== rate || old.studentId !== studentId || status !== "held")) throw new PushError("Сначала разберите зарегистрированную оплату.", 409);
    if (window.size > 600 || (status !== "cancelled" && window.docs.some(doc => {
      const other = doc.data() as Lesson;
      return doc.id !== id && other.status !== "cancelled" && newLessons.some(lesson => overlaps(lesson, other));
    }))) throw new PushError("Выбранное время пересекается с другим уроком.", 409);
    tx.set(root, { scheduleRevision: (Number(lock.get("scheduleRevision")) || 0) + 1 }, { merge: true });
    newLessons.forEach(lesson => {
      if (lesson.id === id && old) tx.set(collection.doc(id), { ...lesson, payments: old.payments });
      else tx.create(collection.doc(lesson.id), lesson);
    });
  });
  return { ok: true };
}

export async function analyticsForTeacher(actor: Actor) {
  const students = (await roster(actor)).filter(([, active]) => active);
  if (!students.length) return [];
  const profiles = await actor.db.getAll(...students.map(([id]) => actor.db.doc("users/" + id)));
  const { classAnalytics } = await import("./analytics");
  return classAnalytics(actor.db, profiles.filter(doc => doc.get("role") === "student" && doc.get("status") === "active").map(doc => doc.id));
}
