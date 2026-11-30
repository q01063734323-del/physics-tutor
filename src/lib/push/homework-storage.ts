import "server-only";
import { createHash } from "node:crypto";
import { PushError } from "./http";

function config() {
  const { CLOUDINARY_HOMEWORK_CLOUD, CLOUDINARY_HOMEWORK_KEY, CLOUDINARY_HOMEWORK_SECRET } = process.env;
  if (!CLOUDINARY_HOMEWORK_CLOUD || !/^[a-z0-9_-]+$/.test(CLOUDINARY_HOMEWORK_CLOUD) ||
    !CLOUDINARY_HOMEWORK_KEY || !CLOUDINARY_HOMEWORK_SECRET) {
    throw new PushError("Приватное хранилище вложений ещё не настроено.", 503);
  }
  return {
    endpoint: "https://api.cloudinary.com/v1_1/" + CLOUDINARY_HOMEWORK_CLOUD,
    key: CLOUDINARY_HOMEWORK_KEY, secret: CLOUDINARY_HOMEWORK_SECRET,
  };
}

function sign(fields: Record<string, string>, { key, secret }: ReturnType<typeof config>) {
  const values = { ...fields, timestamp: String(Math.floor(Date.now() / 1000)) };
  const canonical = Object.entries(values).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([name, value]) => name + "=" + value).join("&");
  return { ...values, api_key: key, signature: createHash("sha256").update(canonical + secret).digest("hex") };
}

export async function uploadHomeworkFile(file: Blob, publicId: string, signal: AbortSignal) {
  const settings = config();
  const form = new FormData();
  for (const [name, value] of Object.entries(sign({ public_id: publicId, type: "authenticated", overwrite: "false" }, settings))) {
    form.set(name, value);
  }
  form.set("file", file, publicId);
  const response = await fetch(settings.endpoint + "/raw/upload", {
    method: "POST", body: form, redirect: "error", cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(45_000)]),
  });
  if (!response.ok) throw new PushError("Не удалось сохранить вложение.", 502);
  const uploaded = await response.json();
  if (uploaded.public_id !== publicId || uploaded.resource_type !== "raw" || uploaded.type !== "authenticated" ||
    uploaded.bytes !== file.size || !/^[a-z0-9_-]{16,128}$/i.test(uploaded.asset_id ?? "")) {
    throw new PushError("Хранилище не подтвердило приватную загрузку.", 502);
  }
  return uploaded.asset_id as string;
}

export async function downloadHomeworkFile(assetId: string, signal: AbortSignal) {
  const settings = config();
  const query = new URLSearchParams(sign({
    asset_id: assetId,
    expires_at: String(Math.floor(Date.now() / 1000) + 60),
  }, settings));
  const response = await fetch(settings.endpoint + "/asset/download?" + query, {
    redirect: "error", cache: "no-store", signal: AbortSignal.any([signal, AbortSignal.timeout(45_000)]),
  });
  if (!response.ok || !response.body) throw new PushError("Не удалось загрузить вложение.", 502);
  return response.body;
}
