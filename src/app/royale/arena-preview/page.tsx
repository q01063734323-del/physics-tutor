import { notFound } from 'next/navigation';

export const metadata = { title: 'Арена «Обсерватория» · Physics Royale', robots: { index: false, follow: false } };

export default async function ArenaPreviewPage() {
  if (process.env.ROYALE_ARENA_PREVIEW !== '1') notFound();
  const { ArenaPreview } = await import('@/components/royale/arena-preview/ArenaPreview');
  return <ArenaPreview />;
}
