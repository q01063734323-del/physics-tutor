import type { User } from "firebase/auth";
import type { StatementLabel, TheoryProgress } from "@/lib/theory/theory-model";

export type TheoryCatalog = { labels: StatementLabel[]; progress: TheoryProgress | null };

export async function theoryRequest<T>(user: User | null, query = "", body?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/api/theory" + query, {
    method: body ? "POST" : "GET",
    headers: {
      ...(user ? { authorization: "Bearer " + await user.getIdToken() } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined, cache: "no-store", signal,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Не удалось открыть тренировку.");
  return result;
}
