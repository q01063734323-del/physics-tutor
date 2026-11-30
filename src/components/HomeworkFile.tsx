"use client";
import { useState, type ReactNode } from "react";
import { auth } from "@/lib/firebase";
import { homeworkFileId } from "@/lib/push/homework-file-reference";

export function HomeworkFile({ url, className, children }: { url: string; className?: string; children: ReactNode }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!homeworkFileId(url)) {
    if (!/^https:\/\//i.test(url)) return null;
    return <a href={url} className={className} target="_blank" rel="noreferrer">{children}</a>;
  }
  return <><button className={className} type="button" disabled={busy} onClick={async () => {
    setBusy(true);
    setError("");
    try {
      const user = auth.currentUser;
      if (!user) throw new Error("Войдите в аккаунт.");
      const response = await fetch(url, {
        headers: { Authorization: "Bearer " + await user.getIdToken() }, cache: "no-store",
        signal: AbortSignal.timeout(55_000),
      });
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || "Вложение недоступно.");
      const filename = response.headers.get("content-disposition")?.split("filename*=UTF-8''")[1];
      const blob = await response.blob();
      if (auth.currentUser?.uid !== user.uid) throw new Error("Аккаунт изменился. Повторите вход.");
      const anchor = document.createElement("a");
      anchor.href = URL.createObjectURL(blob);
      anchor.download = filename ? decodeURIComponent(filename) : "Вложение";
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(anchor.href), 60_000);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Вложение недоступно.");
    } finally {
      setBusy(false);
    }
  }}>{children}</button>{error && <span role="alert">{error}</span>}</>;
}
