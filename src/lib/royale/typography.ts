export const battleTypography = {
 a: { family: 'Royale Marquee', label: 'A · Мультяшная классика', edge: '#201727', fill: '#fff8e9', depth: 1.05 },
 b: { family: 'Royale Boulder', label: 'B · Массивные формы', edge: '#191622', fill: '#fffdf5', depth: .85 },
 c: { family: 'Royale Relief', label: 'C · Объёмный рельеф', edge: '#241a2a', fill: '#fff2d6', depth: 1.65 },
} as const;

export type BattleTypography = keyof typeof battleTypography;
export const defaultBattleTypography: BattleTypography = 'a';
