"use client";
import { auth } from "../firebase";

const uploads = new WeakMap<File, Map<string, Promise<string>>>();

export function uploadHomeworkAttachment(file: File, assignmentId?: string) {
  const user = auth.currentUser;
  if (!user) throw new Error("Войдите в аккаунт.");
  let pending = uploads.get(file);
  if (!pending) {
    pending = new Map();
    uploads.set(file, pending);
  }
  const key = user.uid + ":" + (assignmentId || "");
  const existing = pending.get(key);
  if (existing) return existing;
  const upload = (async () => {
    const response = await fetch("/api/homework/attachment", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + await user.getIdToken(),
        "Content-Type": file.type,
        "X-Homework-Filename": encodeURIComponent(file.name),
        ...(assignmentId ? { "X-Homework-Assignment": assignmentId } : {}),
      },
      body: file, signal: AbortSignal.timeout(65_000),
    });
    if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || "Не удалось сохранить вложение.");
    if (auth.currentUser?.uid !== user.uid) throw new Error("Аккаунт изменился. Повторите вход.");
    return (await response.json()).fileUrl as string;
  })();
  pending.set(key, upload);
  void upload.catch(() => pending.delete(key));
  return upload;
}
