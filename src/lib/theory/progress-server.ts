import "server-only";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { PushError } from "../push/http";
import { applyTheoryResult, emptyTheoryProgress, type TheoryProgress, type TheoryResult } from "./theory-model";

const progressRef = (db: Firestore, uid: string) => db.doc("theoryProgress/" + uid);
export async function readTheoryProgress(db: Firestore, uid: string) {
  return (await progressRef(db, uid).get()).data() as TheoryProgress | undefined ?? emptyTheoryProgress;
}

// Returns the previous receipt on retries. The aggregate and the receipt are committed together.
export async function prepareTheoryWrite(db: Firestore, tx: Transaction, uid: string, operation: string, fingerprint: string, results: TheoryResult[]) {
  const aggregate = progressRef(db, uid);
  const receipt = aggregate.collection("attempts").doc(operation);
  const [stored, previous] = await Promise.all([tx.get(aggregate), tx.get(receipt)]);
  const progress = (stored.data() as TheoryProgress | undefined) ?? emptyTheoryProgress;
  if (previous.exists) {
    if (previous.get("fingerprint") !== fingerprint) throw new PushError("Ответ уже записан.", 409);
    return { progress, pending: false, commit: () => {} };
  }
  const now = Date.now();
  const next = results.reduce((aggregate, result) => applyTheoryResult(aggregate, result, now), progress);
  return {
    progress: next, pending: true,
    commit: () => {
      tx.set(aggregate, next);
      tx.create(receipt, { fingerprint, at: now, results: results.map(item => ({
        id: item.id, kind: item.kind, points: item.points, missed: item.statements.filter(s => !s.correct).map(s => s.id),
      })) });
    },
  };
}

export async function saveTheoryResult(db: Firestore, uid: string, operation: string, fingerprint: string, result: TheoryResult) {
  return db.runTransaction(async tx => {
    const update = await prepareTheoryWrite(db, tx, uid, operation, fingerprint, [result]);
    update.commit();
    return update.progress;
  });
}
