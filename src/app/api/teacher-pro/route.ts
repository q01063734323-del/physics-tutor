import { fail, input, reply } from "@/lib/push/http";
import { analyticsForTeacher, changeWorkspace, teacherActor, workspace } from "@/lib/teacher-pro/server";

export async function GET(request: Request) {
  try {
    const actor = await teacherActor(request), url = new URL(request.url);
    if (url.searchParams.get("view") === "analytics") return reply({ students: await analyticsForTeacher(actor) });
    return reply(await workspace(actor, url));
  }
  catch (error) { return fail(error); }
}
export async function POST(request: Request) {
  try { return reply(await changeWorkspace(await teacherActor(request), await input(request))); }
  catch (error) { return fail(error); }
}
