import { notFound } from 'next/navigation';

export const metadata = { title: 'Лаборатория боевых эффектов · Physics Royale', robots: { index: false, follow: false } };

export default async function BattleEffectsPreviewPage() {
 if (process.env.ROYALE_BATTLE_EFFECTS_PREVIEW !== '1') notFound();
 const { BattleEffectsPreview } = await import('@/components/royale/battle-preview/BattleEffectsPreview');
 return <BattleEffectsPreview />;
}
