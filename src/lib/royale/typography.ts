export const battleTypography = {
 a: { family: 'Royale Marquee', label: 'A · Мультяшная классика', edge: '#201727', fill: '#fff8e9', depth: 1.05 },
} as const;

export type BattleTypography = keyof typeof battleTypography;
export const defaultBattleTypography: BattleTypography = 'a';
