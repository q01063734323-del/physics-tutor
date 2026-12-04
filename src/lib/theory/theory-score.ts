export function scoreTheoryExam(key: readonly number[], input: string): 0 | 1 | 2 {
  const normalized = input.trim().replace(/[\s,;]/g, "");
  if (!/^[1-5]+$/.test(normalized)) return 0;
  const entered = [...normalized].map(Number);
  const unique = new Set(entered);
  if (unique.size !== entered.length) return 0;
  const missing = key.filter(item => !unique.has(item)).length;
  const extra = entered.filter(item => !key.includes(item)).length;
  const differences = Math.max(missing, extra);
  return differences === 0 ? 2 : differences === 1 ? 1 : 0;
}
