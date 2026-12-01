import 'server-only';
import { awardCosmetics, chestCosmetics, pointsForChest } from './advancement';
import { advancementEnabled, advancementFor } from './advancement-server';

import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { chestRules, chestTiers, chestTypes, type ChestEvent, type ChestInventory, type ChestTier } from './chests';
import { leagueProgress, leagues } from './leagues';
import { normalizeProfile, type RoyaleProfile, type VerifiedAnswer } from './progress';

type Counts = Record<ChestTier, number>;
type Topic = { name: string; attempts: number; correct: number; awarded: boolean };
type Ledger = { earned: Counts; opened: Counts; solved: number; highestLeague: number; topics: Topic[]; previouslySolved: string[] };
type QuestionMarker = { correct: boolean; masterySeen: boolean };

export function chestsEnabled() {
  return process.env.ROYALE_CHESTS_ENABLED === 'true';
}

export class ChestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

const ledgerPath = (uid: string) => 'royaleChestLedgers/' + uid;
const chestId = (tier: ChestTier, index: number) => tier + '-' + index;
const emptyCounts = (): Counts => ({ silver: 0, gold: 0, magic: 0, legendary: 0 });

function highestKnownLeague(profile: RoyaleProfile) {
  let trophies = profile.trophies, highest = trophies;
  for (const match of [...profile.history].reverse()) {
    trophies = Math.max(0, trophies - match.trophies);
    highest = Math.max(highest, trophies);
  }
  return leagueProgress(highest).index;
}

function readLedger(data: FirebaseFirestore.DocumentData | undefined, previous?: RoyaleProfile): Ledger {
  return data as Ledger | undefined ?? {
    earned: emptyCounts(), opened: emptyCounts(), solved: 0,
    highestLeague: previous ? highestKnownLeague(previous) : 0, topics: [], previouslySolved: previous?.solvedQuestionIds ?? [],
  };
}

function inventory(ledger: Ledger): ChestInventory {
  const slots = {} as ChestInventory['slots'];
  for (const tier of chestTiers) {
    const count = ledger.earned[tier] - ledger.opened[tier];
    slots[tier] = { count, next: count ? chestId(tier, ledger.opened[tier] + 1) : null };
  }
  return { slots, solvedInBatch: ledger.solved % chestRules.goldEvery };
}

export async function chestInventory(db: Firestore, uid: string) {
  const snapshot = await db.doc(ledgerPath(uid)).get();
  const result = inventory(readLedger(snapshot.data()));
  if (!advancementEnabled()) return result;
  await Promise.all(chestTiers.map(async tier => {
    const slot = result.slots[tier];
    if (!slot.next) return;
    const event = (await db.doc(ledgerPath(uid)).collection('events').doc(slot.next).get()).data() as ChestEvent | undefined;
    if (event) slot.cosmetics = chestCosmetics(event.source);
  }));
  return result;
}

export async function earnMatchChests(
  db: Firestore, tx: Transaction, uid: string, matchId: string,
  previous: RoyaleProfile, next: RoyaleProfile, won: boolean,
  answers: VerifiedAnswer[], knownTopics: readonly string[], now: number,
) {
  const root = db.doc(ledgerPath(uid));
  const distinct = new Map<string, VerifiedAnswer>();
  for (const answer of answers) if (answer.questionId && !distinct.has(answer.questionId)) distinct.set(answer.questionId, answer);
  const questions = [...distinct].map(([id, answer]) => ({ id, answer, ref: root.collection('questions').doc(encodeURIComponent(id)) }));
  const [snapshot, markers] = await Promise.all([tx.get(root), Promise.all(questions.map(question => tx.get(question.ref)))]);
  const ledger = readLedger(snapshot.data(), previous);
  const oldSolved = new Set(ledger.previouslySolved);
  ledger.highestLeague = Math.max(ledger.highestLeague, highestKnownLeague(previous));
  const events: ChestEvent[] = [];
  function earn(tier: ChestTier, type: ChestEvent['source']['type'], milestone: string) {
    const id = chestId(tier, ++ledger.earned[tier]);
    const { coins, xp } = chestTypes[tier];
    events.push({ id, tier, source: { type, matchId, milestone }, earnedAt: now, openedAt: null, reward: { coins, xp } });
  }
  if (won) earn('silver', 'win', matchId);
  const touched = new Set<Topic>();
  for (const [index, { id, answer, ref }] of questions.entries()) {
    const marker = markers[index].data() as QuestionMarker | undefined;
    if (!marker?.correct && !oldSolved.has(id) && answer.correct) {
      ledger.solved++;
      if (ledger.solved % chestRules.goldEvery === 0) earn('gold', 'tasks', String(ledger.solved));
    }
    if (!marker?.masterySeen && !oldSolved.has(id)) {
      for (const name of new Set(answer.topics)) {
        if (!knownTopics.includes(name)) continue;
        // A sparse map is avoided so topic names are never interpreted as field paths.
        const entry = ledger.topics.find(topic => topic.name === name);
        const topic = entry ?? { name, attempts: 0, correct: 0, awarded: false };
        if (!entry) ledger.topics.push(topic);
        topic.attempts++;
        if (answer.correct) topic.correct++;
        touched.add(topic);
      }
    }
    const nextMarker = { correct: Boolean(marker?.correct || oldSolved.has(id) || answer.correct), masterySeen: true };
    if (marker?.correct !== nextMarker.correct || !marker?.masterySeen) tx.set(ref, nextMarker);
  }
  for (const topic of ledger.topics) {
    if (!touched.has(topic) || topic.awarded || topic.correct < chestRules.masteryMinimum ||
        topic.correct * 100 < topic.attempts * chestRules.masteryPercent) continue;
    topic.awarded = true;
    earn('magic', 'mastery', topic.name);
  }
  const reached = leagueProgress(next.trophies).index;
  for (let index = ledger.highestLeague + 1; index <= reached; index++) earn('legendary', 'league', leagues[index].name);
  ledger.highestLeague = Math.max(ledger.highestLeague, reached);
  for (const event of events) tx.create(root.collection('events').doc(event.id), event);
  tx.set(root, ledger);
}

export async function openChest(db: Firestore, uid: string, id: unknown) {
  if (typeof id !== 'string' || !/^(silver|gold|magic|legendary)-[1-9]\d{0,14}$/.test(id)) {
    throw new ChestError('Неизвестный сундук.', 400);
  }
  const root = db.doc(ledgerPath(uid));
  const ref = root.collection('events').doc(id);
  const profileRef = db.doc('royaleProfiles/' + uid);
  return db.runTransaction(async tx => {
    const [eventSnapshot, ledgerSnapshot, profileSnapshot] = await Promise.all([tx.get(ref), tx.get(root), tx.get(profileRef)]);
    const event = eventSnapshot.data() as ChestEvent | undefined;
    if (!event) throw new ChestError('Сундук не найден.', 404);
    const ledger = readLedger(ledgerSnapshot.data());
    const profile = normalizeProfile(profileSnapshot.data());
    if (event.openedAt !== null) {
      if (advancementEnabled()) profile.advancement = advancementFor(profile);
      return { event, inventory: inventory(ledger), profile, replay: true };
    }
    if (id !== chestId(event.tier, ledger.opened[event.tier] + 1)) throw new ChestError('Сначала откройте следующий сундук из панели.', 409);
    const opened = { ...event, openedAt: Date.now(), reward: { ...event.reward } };
    if (advancementEnabled()) {
      const data = advancementFor(profile);
      const points = pointsForChest[event.tier];
      data.points += points;
      opened.reward = { ...opened.reward, points, ...awardCosmetics(data, chestCosmetics(event.source)) };
      profile.advancement = data;
    }
    profile.coins += event.reward.coins;
    profile.xp += event.reward.xp;
    ledger.opened[event.tier]++;
    tx.update(ref, { openedAt: opened.openedAt, reward: opened.reward });
    tx.set(profileRef, { coins: profile.coins, xp: profile.xp, ...(profile.advancement ? { advancement: profile.advancement } : {}) }, { merge: true });
    tx.set(root, ledger);
    return { event: opened, inventory: inventory(ledger), profile, replay: false };
  });
}
