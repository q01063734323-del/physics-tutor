import type { FrameId, TitleId } from './advancement';
export const chestTiers = ['silver', 'gold', 'magic', 'legendary'] as const;
export type ChestTier = typeof chestTiers[number];
export const chestArt = '/royale/chests/';
export const chestRules = {
  goldEvery: 10,
  masteryMinimum: 5,
  masteryPercent: 80,
} as const;

export const chestTypes = {
  silver: { name: 'Серебряный', condition: 'За подтверждённую победу', coins: 50, xp: 20 },
  gold: { name: 'Золотой', condition: 'За каждые 10 новых решённых задач', coins: 150, xp: 50 },
  magic: { name: 'Магический', condition: 'За освоение темы: 5 верных с первой попытки, точность от 80%', coins: 300, xp: 100 },
  legendary: { name: 'Легендарный', condition: 'За первое достижение новой лиги', coins: 500, xp: 250 },
} as const;
export type ChestEvent = {
  id: string;
  tier: ChestTier;
  source: { type: 'win' | 'tasks' | 'mastery' | 'league'; matchId: string; milestone: string };
  earnedAt: number;
  openedAt: number | null;
  reward: { coins: number; xp: number; points?: number; frame?: FrameId; title?: TitleId };
};
export type ChestInventory = {
  slots: Record<ChestTier, { count: number; next: string | null; cosmetics?: { frame?: FrameId; title?: TitleId } }>;
  solvedInBatch: number;
};
