import { preparationAccess } from "@/lib/command-center/access";
import { fail, input, reply } from "@/lib/push/http";
import { readStructured, submitStructured } from "@/lib/teacher-pro/assignment";
export async function GET(request: Request) {
  try { return reply(await readStructured(await preparationAccess(request), new URL(request.url).searchParams.get("id"))); }
  catch (error) { return fail(error); }
}
export async function POST(request: Request) {
  try { return reply(await submitStructured(await preparationAccess(request), await input(request))); }
  catch (error) { return fail(error); }
}
