import { cardIds, cardLevel, characterLevel, type CardId } from './config';
export { maxCharacterLevel } from './config';

export const upgradePoints = [10, 20, 35, 50, 70, 95, 100, 120, 145] as const;
const v1UpgradePoints = [10, 20, 35, 50, 70, 95, 125, 160, 200] as const;
export function advancementPrice(level: number, unified: boolean): number | undefined {
 return (unified ? upgradePoints : v1UpgradePoints)[level - 1];
}
export const pointsForChest = { silver: 5, gold: 15, magic: 30, legendary: 50 } as const;
export const frameArt = '/royale/progression/';
export const frames = {
  motion: { name: 'Кинематика', condition: 'Магический сундук за кинематику' },
  newton: { name: 'Динамика', condition: 'Магический сундук за динамику' },
  energy: { name: 'Законы сохранения', condition: 'Магический сундук за законы сохранения' },
  molecules: { name: 'Молекулярная физика', condition: 'Магический сундук за молекулярную физику' },
  heat: { name: 'Термодинамика', condition: 'Магический сундук за термодинамику' },
  electric: { name: 'Электродинамика', condition: 'Магический сундук за тему об электричестве или магнетизме' },
  light: { name: 'Оптика', condition: 'Магический сундук за оптику и электромагнитные волны' },
  quantum: { name: 'Квантовая физика', condition: 'Магический сундук за квантовую физику' },
  silver: { name: 'Серебряный чемпион', condition: 'Легендарный сундук лиги «Исследователь»' },
  gold: { name: 'Золотой чемпион', condition: 'Легендарный сундук лиги «Знаток физики» или «Мастер механики»' },
  master: { name: 'Магистр физики', condition: 'Легендарный сундук лиги «Магистр физики»' },
  legend: { name: 'Легенда Physics Royale', condition: 'Легендарный сундук высшей лиги' },
  oscillation: { name: 'Резонанс', condition: 'Магический сундук за механические колебания и волны' },
  method: { name: 'Лабораторный знак', condition: 'Магический сундук за методы познания или интегрированные задания' },
} as const;
export const titles = {
  young: { name: 'Юный физик', condition: 'Первый правильный ответ в Royale' },
  researcher: { name: 'Исследователь', condition: 'Легендарный сундук лиги «Исследователь»' },
  motion: { name: 'Повелитель движения', condition: 'Магический сундук за кинематику' },
  newton: { name: 'Мастер Ньютона', condition: 'Магический сундук за динамику' },
  energy: { name: 'Властелин энергии', condition: 'Магический сундук за законы сохранения' },
  impulse: { name: 'Хранитель импульса', condition: '20 разных решённых задач по законам сохранения' },
  gravity: { name: 'Покоритель гравитации', condition: 'Магический сундук за статику' },
  molecules: { name: 'Мастер молекул', condition: 'Магический сундук за молекулярную физику' },
  heat: { name: 'Повелитель тепла', condition: '10 разных решённых задач по термодинамике' },
  thermo: { name: 'Магистр термодинамики', condition: 'Магический сундук за термодинамику' },
  lightning: { name: 'Повелитель молний', condition: 'Магический сундук за электростатику' },
  electric: { name: 'Мастер электричества', condition: 'Магический сундук за постоянный ток' },
  magnetic: { name: 'Хранитель магнитного поля', condition: 'Магический сундук за магнитное поле или индукцию' },
  light: { name: 'Повелитель света', condition: 'Магический сундук за оптику и электромагнитные волны' },
  resonance: { name: 'Мастер колебаний', condition: 'Магический сундук за механические колебания и волны' },
  waves: { name: 'Покоритель волн', condition: '20 разных решённых задач по колебаниям и волнам' },
  quantum: { name: 'Квантовый гений', condition: 'Магический сундук за квантовую физику' },
  master: { name: 'Магистр физики', condition: 'Легендарный сундук лиги «Магистр физики»' },
  champion: { name: 'Чемпион Physics Royale', condition: 'Легендарный сундук лиги «Мастер механики»' },
  legend: { name: 'Легенда физики', condition: 'Легендарный сундук высшей лиги' },
  expert: { name: 'Знаток физики', condition: 'Легендарный сундук лиги «Знаток физики»' },
  laboratory: { name: 'Следопыт лаборатории', condition: 'Магический сундук за методы познания или интегрированные задания' },
  exact: { name: 'Точный расчёт', condition: 'Магический сундук за расчётные задачи' },
  first: { name: 'Первая победа', condition: 'Первый серебряный сундук за победу' },
} as const;

export type FrameId = keyof typeof frames;
export type TitleId = keyof typeof titles;
export type Advancement = {
  points: number; levels: Record<CardId, number>; frames: FrameId[]; titles: TitleId[];
  frame: FrameId | null; title: TitleId | null; unified?: true;
};
type Cosmetic = { frame?: FrameId; title?: TitleId };
type Inputs = Pick<Advancement, 'frames' | 'titles'>;
export function isFrame(value: unknown): value is FrameId { return typeof value === 'string' && Object.hasOwn(frames, value); }
export function isTitle(value: unknown): value is TitleId { return typeof value === 'string' && Object.hasOwn(titles, value); }

export function normalizeAdvancement(raw: Partial<Advancement> | undefined): Advancement {
  const levels = {} as Advancement['levels'];
  for (const id of cardIds) {
    levels[id] = characterLevel(raw?.levels?.[id]);
  }
  const unlocked = [...new Set(Array.isArray(raw?.frames) ? raw.frames.filter(isFrame) : [])];
  const earned = [...new Set(Array.isArray(raw?.titles) ? raw.titles.filter(isTitle) : [])];
  return { points: Number.isSafeInteger(raw?.points) && raw!.points! >= 0 ? raw!.points! : 0, levels,
    frames: unlocked, titles: earned, frame: raw?.frame && unlocked.includes(raw.frame) ? raw.frame : null,
    title: raw?.title && earned.includes(raw.title) ? raw.title : null, ...(raw?.unified === true ? { unified: true } : {}) };
}

export function mergeCharacterLevels(advancement: Advancement, legacyLevels: Partial<Record<CardId, number>>) {
 for (const id of cardIds) {
  const equivalent = 1 + (cardLevel(legacyLevels[id]) - 1) * 2;
  advancement.levels[id] = Math.max(advancement.levels[id], equivalent);
 }
 advancement.unified = true;
 return advancement;
}

const topics: Readonly<Record<string, Cosmetic>> = {
  'Кинематика': { frame: 'motion', title: 'motion' },
  'Относительное движение': { frame: 'motion', title: 'motion' },
  'Графики движения': { frame: 'motion', title: 'motion' },
  'Скорость по графику': { frame: 'motion', title: 'motion' },
  'Динамика': { frame: 'newton', title: 'newton' },
  'Второй закон Ньютона': { frame: 'newton', title: 'newton' },
  'Сила трения': { frame: 'newton', title: 'newton' },
  'Графики сил': { frame: 'newton', title: 'newton' },
  'Статика': { frame: 'newton', title: 'gravity' },
  'Законы сохранения': { frame: 'energy', title: 'energy' },
  'Молекулярная физика': { frame: 'molecules', title: 'molecules' },
  'Термодинамика': { frame: 'heat', title: 'thermo' },
  'Электростатика': { frame: 'electric', title: 'lightning' },
  'Постоянный ток': { frame: 'electric', title: 'electric' },
  'Магнитное поле': { frame: 'electric', title: 'magnetic' },
  'Электромагнитная индукция и колебания': { frame: 'electric', title: 'magnetic' },
  'Оптика и электромагнитные волны': { frame: 'light', title: 'light' },
  'Квантовая физика': { frame: 'quantum', title: 'quantum' },
  'Механические колебания и волны': { frame: 'oscillation', title: 'resonance' },
  'Расчётная задача с обоснованием': { frame: 'method', title: 'exact' },
};
const leagueCosmetics: Readonly<Record<string,Cosmetic>> = {
  'Исследователь': { frame: 'silver', title: 'researcher' },
  'Знаток физики': { frame: 'gold', title: 'expert' },
  'Мастер механики': { frame: 'gold', title: 'champion' },
  'Магистр физики': { frame: 'master', title: 'master' },
  'Легенда Physics Royale': { frame: 'legend', title: 'legend' },
};

export function chestCosmetics(source: { type: string; milestone: string }): Cosmetic {
  if (source.type === 'win') return { title: 'first' };
  if (source.type === 'mastery') return Object.hasOwn(topics, source.milestone) ? topics[source.milestone] : { frame: 'method', title: 'laboratory' };
  if (source.type === 'league' && Object.hasOwn(leagueCosmetics,source.milestone)) return leagueCosmetics[source.milestone];
  return {};
}

export function awardCosmetics(data: Inputs, reward: Cosmetic) {
  const frame = reward.frame && !data.frames.includes(reward.frame) ? reward.frame : undefined;
  const title = reward.title && !data.titles.includes(reward.title) ? reward.title : undefined;
  if (frame) data.frames.push(frame);
  if (title) data.titles.push(title);
  return { ...(frame ? { frame } : {}), ...(title ? { title } : {}) };
}
