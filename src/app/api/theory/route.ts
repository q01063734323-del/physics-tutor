import { preparationAccess } from "@/lib/command-center/access";
import { fail, input, PushError, reply } from "@/lib/push/http";
import { checkTheory, readTheoryFilter, theoryLabels, theoryPrompt, theoryQueue } from "@/lib/theory/theory-bank";
import { emptyTheoryProgress, type TheoryProgress } from "@/lib/theory/theory-model";
import { readTheoryProgress, saveTheoryResult } from "@/lib/theory/progress-server";

async function actor(request: Request, student?: string | null) {
  if (!student && !request.headers.has("authorization")) return null;
  return preparationAccess(request, student);
}
function guestProgress(value: unknown): TheoryProgress {
  const idList = (key: string) => new Set(
    value && typeof value === "object" && Array.isArray(Reflect.get(value, key))
      ? Reflect.get(value, key).slice(0, theoryLabels.length) : [],
  );
  const learned = idList("learned"), missed = idList("missed"), due = idList("due"), weak = idList("weak");
  const items = Object.fromEntries(theoryLabels.filter(item => learned.has(item.id)).map(({ id }) => [id, {
    attempts: 2, correct: weak.has(id) ? 1 : 2, mistakes: Number(missed.has(id)),
    streak: weak.has(id) ? 0 : 1, last: 0, due: due.has(id) ? 0 : Number.MAX_SAFE_INTEGER,
  }]));
  return { ...emptyTheoryProgress, items, examMisses: Object.fromEntries([...idList("examMisses")].filter(id => theoryLabels.some(item => item.id === id)).map(id => [id, 1])) };
}

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    if (params.get("view") === "card") {
      const card = theoryPrompt(params.get("id") ?? "");
      if (!card) throw new PushError("Карточка недоступна.", 404);
      return reply({ card });
    }
    const access = await actor(request, params.get("student"));
    const progress = access ? await readTheoryProgress(access.db, access.target) : null;
    return reply({ labels: theoryLabels, progress });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    const body = await input(request);
    const access = await actor(request);
    if (body.action === "start") {
      const filter = readTheoryFilter(body.filter);
      if (!filter) throw new PushError("Проверьте параметры тренировки.");
      const progress = access ? await readTheoryProgress(access.db, access.target) : guestProgress(body.guest);
      return reply({ queue: theoryQueue(filter, progress, Date.now()) });
    }
    if (body.action !== "answer" || typeof body.id !== "string" || typeof body.operation !== "string"
      || !/^[a-f0-9-]{36}$/.test(body.operation)) throw new PushError("Укажите ответ.");
    const result = checkTheory(body.id, body.choice);
    if (!result) throw new PushError("Проверьте формат ответа.");
    const progress = access ? await saveTheoryResult(access.db, access.user.uid,
      body.operation, JSON.stringify([body.id, body.choice]), result) : null;
    return reply({ result, progress });
  } catch (error) { return fail(error); }
}
