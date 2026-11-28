import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { PDFDocument } from "pdf-lib";

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const dbHost = process.env.FIRESTORE_EMULATOR_HOST;
const testOrigin = process.env.TEACHER_PRO_TEST_ORIGIN ?? "http://127.0.0.1:3260";
if (projectId !== "demo-teacher-pro" || ![authHost, dbHost].every(host => /^127\.0\.0\.1:\d+$/.test(host ?? "")) ||
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(testOrigin)) throw Error("Use the isolated Teacher Pro emulators.");
const localKey=JSON.parse(readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_PATH, "utf8"));
assert.equal(localKey.project_id,projectId);
const app = initializeApp({ projectId, credential:cert({projectId,clientEmail:localKey.client_email,privateKey:localKey.private_key}) });
const auth = getAuth(app);
const db = getFirestore(app);
const teacherEmail = /studioTeacherEmail = "([^"]+)"/.exec(readFileSync("src/lib/studio-teacher.ts", "utf8"))[1];
const password = "Local-" + randomUUID();
const unique = Date.now().toString(36);
const newStudent = { email: `lesson-${unique}@example.test`, displayName: "Ученик QA" };
const outsideStudent = { email: `outside-${unique}@example.test`, displayName: "Внешний ученик QA" };
const teacher = await auth.getUserByEmail(teacherEmail).catch(() => auth.createUser({ email: teacherEmail, password, displayName: "Преподаватель QA" }));
await auth.updateUser(teacher.uid, { password });
await db.doc("users/" + teacher.uid).set({ email: teacherEmail, displayName: "Преподаватель QA", role: "teacher", status: "active" });
const outsider = await auth.createUser({ ...outsideStudent, password });
await db.doc("users/" + outsider.uid).set({ ...outsideStudent, role: "student", status: "active" });
const otherTeacher = await auth.createUser({ email: `teacher-${unique}@example.test`, password });
await db.doc("users/" + otherTeacher.uid).set({ role: "teacher", status: "active" });

async function signIn(email) {
  const res = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-local-key`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  assert.equal(res.status, 200, "Firebase emulator email sign-in");
  return (await res.json()).idToken;
}
let teacherToken = await signIn(teacherEmail);
const outsiderToken = await signIn(outsideStudent.email);
const otherTeacherToken = await signIn(otherTeacher.email);
async function api(path, token, payload, expected = 200, rawHeaders) {
  const headers = { ...(token ? { Authorization: "Bearer " + token } : {}), ...(rawHeaders ?? (payload ? { "Content-Type": "application/json" } : {})) };
  const res = await fetch(testOrigin + path, { method: payload ? "POST" : "GET", headers, body: rawHeaders ? payload : payload ? JSON.stringify(payload) : undefined });
  const data = res.headers.get("content-type")?.includes("application/json") ? await res.json() : new Uint8Array(await res.arrayBuffer());
  assert.equal(res.status, expected, `${path.split("?")[0]} ${data.error ?? ""}`);
  return data;
}
const workspace = "/api/teacher-pro";
const homework = "/api/homework";
await api(workspace, undefined, undefined, 401);
await api(workspace, outsiderToken, undefined, 403);
await api(workspace, otherTeacherToken, undefined, 403);
await api(workspace, teacherToken, { action: "student", studentId: outsider.uid, note: "?", rate: 0 }, 403);

const invite = await api("/api/invitations", teacherToken, newStudent, 201);
const student = await api("/api/invitations/accept", undefined, { token: invite.invitePath.split("/").at(-1), password }, 201);
const studentToken = await signIn(newStudent.email);
await api(workspace, studentToken, undefined, 403);
const secretNote = "Синтетическая заметка";
await api(workspace, teacherToken, { action: "student", studentId: student.uid, note: secretNote, rate: 150000 });
assert.equal((await api(workspace, teacherToken)).students.find(x => x.id === student.uid)?.rate, 150000);
assert.equal((await api(workspace, teacherToken)).students.some(x => x.id === outsider.uid), false);

const date = Date.now();
const existingLessons=(await api(workspace,teacherToken)).lessons;
const hour=3600000;
const start=Array.from({length:168},(_,index)=>date-(index+2)*hour).find(candidate=>!existingLessons.some(other=>other.status!=="cancelled"&&candidate<other.start+other.minutes*60000&&other.start<candidate+45*60000));
assert.ok(start,"Free slot for fixture");
const future=Array.from({length:168},(_,index)=>date+(index+2)*hour).find(candidate=>!existingLessons.some(other=>other.status!=="cancelled"&&candidate<other.start+other.minutes*60000&&other.start<candidate+45*60000));
await api(workspace,teacherToken,{action:"lesson",id:randomUUID(),topic:"Подготовка к уроку QA",studentId:student.uid,start:future,minutes:45,status:"planned",rate:150000});
const lesson = { action: "lesson", id: randomUUID(), topic: "Закон сохранения импульса", studentId: student.uid, start, minutes: 45, status: "planned", rate: 150000 };
await api(workspace, teacherToken, lesson);
await api(workspace, teacherToken, { ...lesson, id: randomUUID() }, 409);
await api(workspace, teacherToken, { ...lesson, status: "held", revision: 1 });
const payment = { action: "payment", id: lesson.id, amount: 75000, operation: randomUUID() };
await Promise.all([api(workspace, teacherToken, payment), api(workspace, teacherToken, payment)]);
await api(workspace, teacherToken, { ...payment, amount: 80000, operation: randomUUID() }, 409);
await api(workspace, outsiderToken, payment, 403);
const finance = await api(workspace + `?view=finances&from=${date-86400000}&to=${date+86400000}`, teacherToken);
assert.equal(finance.finance.payments.filter(p => p.id === payment.operation).length, 1);

const publicCatalog = await api("/api/trainer");
const originalBank=JSON.parse(readFileSync("data/trainer/physics-2026.json","utf8"));
const automatic = new Set(originalBank.questions.filter(q=>q.answer?.type==="numeric").map(q=>q.id));
const question=publicCatalog.questions.find(q=>automatic.has(q.id));
assert.ok(question, "Published numerical task");
const task = { title: "Домашняя работа QA", description: "Повторить решение по теме.", assignedToId: student.uid, trainerTasks: [question.id], revealTrainerSolutions: true };
const created = await api(homework, teacherToken, { action: "create", requestId: randomUUID(), assignment: task });
const assignmentUrl = workspace + "/assignment?id=" + created.id;
await api(assignmentUrl, outsiderToken, undefined, 404);
const assignment = await api(assignmentUrl, studentToken);
assert.equal(assignment.questions[0].id, question.id);
assert.equal(assignment.solutions.length, 0);
await api(workspace + "/assignment", studentToken, { id: created.id, answers: ["-99999"] });
await api(workspace + "/assignment", studentToken, { id: created.id, answers: ["-99999"] }, 409);
const checked = await api(assignmentUrl, studentToken);
assert.equal(checked.result.status, "Проверено");
assert.equal(checked.result.score, 0);
assert.equal(checked.solutions.length, 1);
const work = await api(homework + "?assignment=" + created.id, teacherToken);
assert.equal(work.submissions.length, 1);
await api(homework, teacherToken, { action: "review", submissionId: work.submissions[0].id, status: "Возвращено на доработку", score: "", comment: "Пересчитайте ответ." });
await api(workspace + "/assignment", studentToken, { id: created.id, answers: ["1"] });
assert.equal((await api(assignmentUrl, studentToken)).result.status, "Проверено");
await api("/api/preparation", studentToken, { attemptId: randomUUID(), taskId: question.id, version: question.version, answer: "42" });
const prep = await api("/api/preparation?student=" + student.uid, teacherToken);
assert.ok(prep.summary.attemptsCount);
const grouped=await api(workspace+"?view=analytics",teacherToken);
assert.equal(grouped.students.find(x=>x.studentId===student.uid)?.attempts.length,1);
assert.equal(grouped.students.some(x=>x.studentId===outsider.uid),false);
await api("/api/preparation?student=" + student.uid, outsiderToken, undefined, 403);

await db.doc("royaleProfiles/" + student.uid).set({
  trophies: 180, history: [{ id: "match-qa", at: date, arena: "qa", difficulty: "training", outcome: "win", correct: 1, attempts: 2, crowns: 2, xp: 5, coins: 7, trophies: 8, forfeit: false, learning: { missedIds: [question.id] } }],
});
const royale = await api("/api/royale?student=" + student.uid, teacherToken);
assert.deepEqual(royale.profile.history[0].learning.missedIds, [question.id]);
await api("/api/royale?student=" + student.uid, outsiderToken, undefined, 403);

const pdf = await PDFDocument.create();
pdf.addPage([800, 450]).drawText("Workshop QA", { x: 45, y: 360, size: 30 });
const material = await api("/api/library", teacherToken, await pdf.save(), 200, { "Content-Type": "application/pdf", "x-file-name": `lesson-${unique}.pdf` });
const file = "/api/library?file=" + material.document.id;
await api(file, outsiderToken, undefined, 403);
assert.equal((await api(file, teacherToken)).slice(0, 5).toString(), new Uint8Array([37, 80, 68, 70, 45]).toString());
await api("/api/library", teacherToken, { action: "trash", documentId: material.document.id });
await api(file, teacherToken, undefined, 404);
await api("/api/library", teacherToken, { action: "restore", documentId: material.document.id });
await api(file, teacherToken);
await api("/api/library", teacherToken, { action: "favorite", documentId: material.document.id, favorite: true });
const library = await api("/api/library", teacherToken);
assert.equal(library.documents.find(x => x.id === material.document.id)?.favorite, true);

const folder = "QA материалы";
await api("/api/library", teacherToken, {action:"folder",name:folder});
const parent=(await api("/api/library", teacherToken)).folders.find(item=>item.name===folder);
await api("/api/library", teacherToken, {action:"folder",name:"Подпапка QA",parentId:parent.id});
assert.ok((await api("/api/library",teacherToken)).folders.some(item=>item.parentId===parent.id));
const pptxMime="application/vnd.openxmlformats-officedocument.presentationml.presentation";
const zipped = execFileSync("python3", ["-c", `import io,sys,zipfile
s = io.BytesIO()
with zipfile.ZipFile(s, 'w', zipfile.ZIP_DEFLATED) as p:
    p.writestr('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/></Types>')
    p.writestr('_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>')
    p.writestr('ppt/presentation.xml', '<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>')
sys.stdout.buffer.write(s.getvalue())`]);
const pptx=await api("/api/library",teacherToken,zipped,200,{"Content-Type":pptxMime,"x-file-name":`slides-${unique}.pptx`,"x-folder-id":parent.id});
assert.equal(pptx.document.format,"pptx");
assert.deepEqual(Buffer.from(await api("/api/library?file="+pptx.document.id,teacherToken)),zipped);
await api("/api/library?file="+pptx.document.id,studentToken,undefined,403);
await api("/api/library",teacherToken,Buffer.from("Invalid archive"),400,{"Content-Type":pptxMime,"x-file-name":"bad.pptx"});

const room=await api("/api/classroom",teacherToken,{action:"create",studentId:student.uid});
assert.ok(room.roomId);
const roomHeaders={"Content-Type":"application/json","x-classroom-room":room.roomId};
await api("/api/library",teacherToken,JSON.stringify({action:"start",documentId:material.document.id}),200,roomHeaders);
const presentation=await api("/api/library?view=session",studentToken,undefined,200,roomHeaders);
assert.equal(presentation.document.id,material.document.id);
await api("/api/library?view=session",outsiderToken,undefined,403,roomHeaders);
const privateRead = await fetch(`http://${dbHost}/v1/projects/${projectId}/databases/(default)/documents/teacherPro/${teacher.uid}/students/${student.uid}`, { headers: { Authorization: "Bearer " + studentToken } });
assert.equal(privateRead.status, 403, "Firestore denies direct reads of private notes");
teacherToken = await signIn(teacherEmail);
assert.equal((await api(workspace, teacherToken)).students.find(x => x.id === student.uid)?.note, secretNote);
if (process.env.TEACHER_PRO_QA_ACCOUNTS) writeFileSync(process.env.TEACHER_PRO_QA_ACCOUNTS, JSON.stringify({teacherEmail,studentEmail:newStudent.email,password,studentId:student.uid,materialId:material.document.id,assignmentId:created.id}), { mode: 0o600 });
console.log("Teacher Pro emulator checks passed: invitation, sign-ins, assigned work, automatic grading, solutions, returned work, analytics, Royale read, schedule conflicts, idempotent payments, PDF, PPTX round-trip, nested folders, trash, favorites, classroom presentation access, cross-account authorization and direct Firestore rules.");
