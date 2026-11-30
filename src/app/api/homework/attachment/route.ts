import { randomBytes } from "node:crypto";
import { preparationAccess } from "@/lib/command-center/access";
import { MAX_UPLOAD_BYTES, validateUpload } from "@/lib/file-validation";
import { canReadAssignment } from "@/lib/push/homework";
import { homeworkFileReference } from "@/lib/push/homework-file-reference";
import { downloadHomeworkFile, uploadHomeworkFile } from "@/lib/push/homework-storage";
import { fail, privateHeaders, PushError, reply } from "@/lib/push/http";
import { cancelled, validId } from "@/lib/push/policy";

async function uploadBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new PushError("Выберите файл.");
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > MAX_UPLOAD_BYTES) {
      await reader.cancel();
      throw new PushError("Максимальный размер файла — 10 МБ.", 413);
    }
    chunks.push(new Uint8Array(chunk.value));
  }
  return new Blob(chunks);
}

async function matchesFileType(file: Blob, type: string) {
  const head = Buffer.from(await file.slice(0, 12).arrayBuffer());
  switch (type) {
    case "application/pdf": return head.subarray(0, 5).toString("ascii") === "%PDF-";
    case "image/jpeg": return head.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"));
    case "image/png": return head.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"));
    case "image/webp": return head.subarray(0, 4).toString("ascii") === "RIFF" && head.subarray(8, 12).toString("ascii") === "WEBP";
    case "application/msword": return head.subarray(0, 8).equals(Buffer.from("d0cf11e0a1b11ae1", "hex"));
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document": return head.subarray(0, 4).equals(Buffer.from("504b0304", "hex"));
    default: return false;
  }
}

export async function POST(request: Request) {
  try {
    const actor = await preparationAccess(request);
    if (request.headers.get("sec-fetch-site") === "cross-site") throw new PushError("Запрос отклонён.", 403);
    const assignmentId = request.headers.get("x-homework-assignment");
    if (actor.teacher ? assignmentId !== null : !validId(assignmentId)) throw new PushError("Проверьте задание.");
    if (assignmentId) {
      const assignment = (await actor.db.doc(`assignments/${assignmentId}`).get()).data();
      if (!assignment || !await canReadAssignment(actor, assignment) || cancelled(assignment.status) ||
        (Array.isArray(assignment.trainerTasks) && assignment.trainerTasks.length)) {
        throw new PushError("Работа недоступна.", 403);
      }
    }

    let name: string;
    try { name = decodeURIComponent(request.headers.get("x-homework-filename") || ""); }
    catch { throw new PushError("Недопустимое имя файла."); }
    if (name.length > 250 || /[\u0000-\u001f\u007f/\\]/.test(name)) throw new PushError("Недопустимое имя файла.");
    const type = request.headers.get("content-type") || "";
    if (Number(request.headers.get("content-length")) > MAX_UPLOAD_BYTES) throw new PushError("Максимальный размер файла — 10 МБ.", 413);
    const file = await uploadBody(request);
    const problem = validateUpload({ name, type, size: file.size });
    if (problem) throw new PushError(problem);
    if (!await matchesFileType(file, type)) throw new PushError("Содержимое файла не соответствует заявленному формату.");

    const id = randomBytes(16).toString("hex");
    const extension = name.split(".").pop()!.toLowerCase();
    const assetId = await uploadHomeworkFile(file, `homework-${id}.${extension}`, request.signal);
    await actor.db.doc(`homeworkAttachments/${id}`).create({
      assetId, name, type, size: file.size, ownerId: actor.user.uid, assignmentId, createdAt: Date.now(),
    });
    return reply({ fileUrl: homeworkFileReference(id) });
  } catch (error) { return fail(error); }
}

export async function GET(request: Request) {
  try {
    const actor = await preparationAccess(request);
    const id = new URL(request.url).searchParams.get("id");
    if (!id || !/^[a-f0-9]{32}$/.test(id)) throw new PushError("Вложение недоступно.", 404);
    const attachment = (await actor.db.doc(`homeworkAttachments/${id}`).get()).data();
    if (!attachment || !validId(attachment.assignmentId)) throw new PushError("Вложение недоступно.", 404);
    const assignment = (await actor.db.doc(`assignments/${attachment.assignmentId}`).get()).data();
    if (!assignment || !await canReadAssignment(actor, assignment)) throw new PushError("Вложение недоступно.", 404);

    const { submissionId, ownerId } = attachment;
    if (submissionId) {
      if (!validId(submissionId) || (!actor.teacher && ownerId !== actor.user.uid)) throw new PushError("Вложение недоступно.", 404);
      const work = (await actor.db.doc(`submissions/${submissionId}`).get()).data();
      if (!work || work.fileUrl !== homeworkFileReference(id) || work.userId !== ownerId ||
        work.assignmentId !== attachment.assignmentId || work.teacherId !== assignment.teacherId) {
        throw new PushError("Вложение недоступно.", 404);
      }
    } else if (assignment.teacherId !== ownerId || assignment.attachmentId !== id) {
      throw new PushError("Вложение недоступно.", 404);
    }
    const body = await downloadHomeworkFile(attachment.assetId, request.signal);
    const name = encodeURIComponent(attachment.name).replace(/['()*]/g, c => "%" + c.charCodeAt(0).toString(16));
    return new Response(body, { headers: {
      ...privateHeaders, "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename*=UTF-8''${name}`,
      "Referrer-Policy": "no-referrer",
    } });
  } catch (error) { return fail(error); }
}
