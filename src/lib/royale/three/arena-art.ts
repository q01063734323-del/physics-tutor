import type { MeshStandardMaterial } from 'three';

export const arenaLooks = [
  ['v3', 'Обсерватория V3'],
  ['royal', 'A · Royal Cartoon'],
  ['fantasy', 'B · Fantasy Premium'],
  ['deluxe', 'C · Observatory Deluxe'],
] as const;

export type ArenaArtStyle = typeof arenaLooks[number][0];
export const defaultArenaArt: ArenaArtStyle = 'fantasy';

type Paint = { color: number; roughness?: number; metalness?: number; emissive?: number; emission?: number };
type ArtDirection = {
  sun: number;
  sky: number;
  ground: number;
  key: number;
  fill: number;
  fog: number;
  exposure: number;
  materials: Record<string, Paint>;
};

export const artDirection: Record<Exclude<ArenaArtStyle, 'v3'>, ArtDirection> = {
  royal: {
    sun: 0xffe6bd, sky: 0xcadfff, ground: 0x7b88ae, key: 3.05, fill: 1.05, fog: 0x87a5e0, exposure: 1.04,
    materials: {
      Limestone: { color: 0xfff2d8 }, Meadow: { color: 0xdfefb2 },
      Gold: { color: 0xffedb5, roughness: .32, metalness: .21 },
      Astronomy: { color: 0xffe2a6, roughness: .42, metalness: .19 },
      Optics: { color: 0xffe8a9, roughness: .35 },
      'Team Blue': { color: 0x8bc4ff, roughness: .28 }, 'Team Red': { color: 0xffc7b9, roughness: .30 },
      Banners: { color: 0xffe8cb }, Foliage: { color: 0xd8e3b0 }, Slate: { color: 0xe7d9d4 },
      Flowers: { color: 0xffd0b4 }, Walnut: { color: 0xffeed9 },
      Canal: { color: 0x8ac5ff, roughness: .34, emissive: 0x0c5c8d, emission: .10 },
      'Canal Foam': { color: 0xd3f1ff },
    },
  },
  fantasy: {
    sun: 0xffce8a, sky: 0xbcf3ef, ground: 0x67877c, key: 2.85, fill: 1.29, fog: 0x84b9b8, exposure: 1.02,
    materials: {
      Limestone: { color: 0xffe5b6 }, Meadow: { color: 0xdbffdd },
      Gold: { color: 0xe4c590, roughness: .52, metalness: .12 },
      Astronomy: { color: 0xc0ad7b, roughness: .48, metalness: .19 },
      Optics: { color: 0xb7ffe0, roughness: .43, emissive: 0x318e65, emission: .16 },
      'Team Blue': { color: 0x5ca8ac, roughness: .47, emissive: 0x078374, emission: .26 },
      'Team Red': { color: 0xeaa383, roughness: .47, emissive: 0xbf5842, emission: .13 },
      Banners: { color: 0xffdfd4 }, Foliage: { color: 0xcfffe1 }, Slate: { color: 0xcfe8b7 },
      Flowers: { color: 0xffdfff, emissive: 0xbd4d83, emission: .14 },
      Walnut: { color: 0xffc89f },
      Canal: { color: 0xaaffbc, roughness: .30, emissive: 0x007c63, emission: .35 },
      'Canal Foam': { color: 0xb9ffd8, emissive: 0x4ab79a, emission: .29 },
    },
  },
  deluxe: {
    sun: 0xffe6cb, sky: 0xd3e7ff, ground: 0x666dbe, key: 2.89, fill: 1.17, fog: 0x879bdc, exposure: 1.035,
    materials: {
      Limestone: { color: 0xece9ff }, Meadow: { color: 0xceefd9 },
      Gold: { color: 0xffd67e, roughness: .33, metalness: .30, emissive: 0xac631b, emission: .07 },
      Astronomy: { color: 0xfff0a8, roughness: .28, metalness: .28, emissive: 0xf9a52a, emission: .15 },
      Optics: { color: 0x8fe5ff, roughness: .24, emissive: 0x3eaffe, emission: .27 },
      'Team Blue': { color: 0xb3ceff, roughness: .28, emissive: 0x353178, emission: .073 },
      'Team Red': { color: 0xffb7d1, roughness: .34, emissive: 0x95295b, emission: .065 },
      Banners: { color: 0xdfe5ff }, Foliage: { color: 0xd7e9f2 }, Slate: { color: 0xc2cef3 },
      Flowers: { color: 0xf7deff }, Walnut: { color: 0xf4dfd2 },
      Canal: { color: 0xa7caff, roughness: .27, emissive: 0x2357af, emission: .28 },
      'Canal Foam': { color: 0xc3ebff, emissive: 0x6773ea, emission: .33 },
    },
  },
};

export function applyArenaMaterials(materials: Iterable<MeshStandardMaterial>, style: Exclude<ArenaArtStyle, 'v3'>) {
  const palette = artDirection[style].materials;
  for (const material of materials) {
    const key = material.name.split(' · ', 1)[0].split('.')[0];
    const paint = palette[key];
    if (!paint) continue;
    material.color.setHex(paint.color);
    if (paint.roughness !== undefined) material.roughness = paint.roughness;
    if (paint.metalness !== undefined) material.metalness = paint.metalness;
    material.emissive.setHex(paint.emissive ?? 0);
    material.emissiveIntensity = paint.emission ?? 0;
  }
}
