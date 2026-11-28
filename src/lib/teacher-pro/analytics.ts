import "server-only";
import { summarizeAttempts, type LearningAttempt } from "@/lib/command-center/analytics";
import { trainerHistoryCatalog } from "@/lib/published-trainer-server";
import { PushError } from "@/lib/push/http";

export async function classAnalytics(db: FirebaseFirestore.Firestore, studentIds: string[]) {
  const groups = Array.from({ length: Math.ceil(studentIds.length / 30) }, (_, i) => studentIds.slice(i * 30, i * 30 + 30));
  const byStudent = new Map<string, LearningAttempt[]>();
  let records = 0;
  for (const ids of groups) {
    const rows = await db.collection("preparationAttempts").where("studentId", "in", ids).limit(2001 - records).get();
    records += rows.size;
    if (records > 2000) throw new PushError("Для сводки доступно до 2000 попыток. Откройте аналитику конкретного ученика.", 422);
    for (const row of rows.docs) {
      const studentId = row.get("studentId");
      if (!ids.includes(studentId)) continue;
      const attempts = byStudent.get(studentId) ?? [];
      attempts.push({ ...row.data(), id: row.id } as LearningAttempt);
      byStudent.set(studentId, attempts);
    }
  }
  return studentIds.map((studentId) => {
    const attempts = byStudent.get(studentId) ?? [];
    const catalog = trainerHistoryCatalog(attempts);
    const meta = new Map(catalog.map(task => [task.id, task]));
    const summary = summarizeAttempts(catalog, attempts, Date.now() - 365 * 86_400_000);
    return {
      studentId, mastery: summary.mastery,
      attempts: summary.attempts.map((attempt) => ({
        submittedAt: attempt.submittedAt, correct: attempt.correct === true,
        topics: meta.get(attempt.taskId)?.topics ?? [], number: meta.get(attempt.taskId)?.examNumber ?? null,
      })),
    };
  });
}
