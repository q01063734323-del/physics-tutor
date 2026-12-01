import 'server-only';

import type { Firestore } from 'firebase-admin/firestore';
import { availableCards, isCardId } from './config';
import { advancementPrice, awardCosmetics, isFrame, isTitle, mergeCharacterLevels, normalizeAdvancement, type TitleId } from './advancement';
import { normalizeProfile, type RoyaleProfile } from './progress';
import { publishedTrainerById } from '../published-trainer-server';

export function unifiedProgressionEnabled() { return process.env.ROYALE_PROGRESSION_V2 === 'true'; }
export function advancementEnabled() { return unifiedProgressionEnabled() || process.env.ROYALE_PROGRESSION_V1 === 'true'; }

export class AdvancementError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

const solvedMilestones: { topic: string; count: number; title: TitleId }[] = [
  { topic: 'Законы сохранения', count: 20, title: 'impulse' },
  { topic: 'Термодинамика', count: 10, title: 'heat' },
  { topic: 'Механические колебания и волны', count: 20, title: 'waves' },
];

export function advancementFor(profile: RoyaleProfile) {
  const data = normalizeAdvancement(profile.advancement);
  if (unifiedProgressionEnabled()) mergeCharacterLevels(data, profile.levels);
  if (profile.correct > 0) awardCosmetics(data, { title: 'young' });
  if (solvedMilestones.every(item => data.titles.includes(item.title))) return data;
  const counts = new Map<string, number>();
  for (const id of new Set(profile.solvedQuestionIds)) {
    for (const topic of new Set(publishedTrainerById.get(id)?.topics ?? [])) counts.set(topic, (counts.get(topic) ?? 0) + 1);
  }
  for (const item of solvedMilestones) {
    if ((counts.get(item.topic) ?? 0) >= item.count) awardCosmetics(data, { title: item.title });
  }
  return data;
}

export async function updateAdvancement(db: Firestore, uid: string, input: Record<string, unknown>) {
  const root = db.doc('royaleProfiles/' + uid);
  if (input.action === 'progression-style') {
    const { frame, title } = input;
    if ((frame !== undefined && frame !== null && !isFrame(frame)) || (title !== undefined && title !== null && !isTitle(title)) ||
        (frame === undefined && title === undefined)) throw new AdvancementError('Выберите рамку или титул.', 400);
    return db.runTransaction(async tx => {
      const profile = normalizeProfile((await tx.get(root)).data());
      const data = advancementFor(profile);
      if ((frame && !data.frames.includes(frame)) || (title && !data.titles.includes(title))) {
        throw new AdvancementError('Эта награда ещё не открыта.', 403);
      }
      if (frame !== undefined) data.frame = frame;
      if (title !== undefined) data.title = title;
      tx.set(root, { advancement: data }, { merge: true });
      return { profile: { ...profile, advancement: data } };
    });
  }

  const { card, expectedLevel, operationId } = input;
  if (!isCardId(card) || !Number.isInteger(expectedLevel) || typeof operationId !== 'string' ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(operationId)) {
    throw new AdvancementError('Проверьте параметры улучшения.', 400);
  }
  const op = root.collection('advancementOperations').doc(operationId);
  return db.runTransaction(async tx => {
    const [profileSnapshot, saved] = await Promise.all([tx.get(root), tx.get(op)]);
    const profile = normalizeProfile(profileSnapshot.data());
    const data = advancementFor(profile);
    if (saved.exists) {
      if (saved.get('card') !== card || saved.get('from') !== expectedLevel) throw new AdvancementError('Операция уже использована.', 409);
      return { profile: { ...profile, advancement: data }, replay: true };
    }
    const level = data.levels[card];
    if (!availableCards(profile.xp).includes(card)) throw new AdvancementError('Персонаж ещё закрыт.', 403);
    const price = advancementPrice(level, unifiedProgressionEnabled());
    if (price === undefined) throw new AdvancementError('Максимальный уровень.', 409);
    if (level !== expectedLevel) throw new AdvancementError('Уровень уже изменился. Обновите коллекцию.', 409);
    if (data.points < price) throw new AdvancementError('Недостаточно очков прокачки.', 409);
    data.points -= price;
    data.levels[card]++;
    tx.create(op, { card, from: level, to: data.levels[card], price, at: Date.now() });
    tx.set(root, { advancement: data }, { merge: true });
    return { profile: { ...profile, advancement: data }, replay: false };
  });
}
