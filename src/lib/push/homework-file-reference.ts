const prefix = "/api/homework/attachment?id=";

export function homeworkFileReference(id: string) {
  return prefix + id;
}

export function homeworkFileId(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.startsWith(prefix)) return;
  const id = value.slice(prefix.length);
  return /^[a-f0-9]{32}$/.test(id) ? id : undefined;
}
