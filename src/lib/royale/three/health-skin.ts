import type { Side } from '../config';

export type HealthVariant = 'A' | 'B' | 'C';
export type HealthPreview = { variant: HealthVariant; fontFamily: string };
type Track = 'unit' | 'guard' | 'king' | 'inline';
type Shape = 'squared' | 'cut' | 'rounded';

const profiles = {
 A: { shape: 'squared', lip: 1, unitHeight: 5, towerHeight: 6, unitLength: 1, badgeSize: 1, outline: 1.65 },
 B: { shape: 'cut', lip: 1.25, unitHeight: 6, towerHeight: 7, unitLength: 1, badgeSize: 1, outline: 1.5 },
 C: { shape: 'rounded', lip: 1, unitHeight: 4, towerHeight: 5, unitLength: -3, badgeSize: -1, outline: 1.35 },
} satisfies Record<HealthVariant, {
 shape: Shape; lip: number; unitHeight: number; towerHeight: number;
 unitLength: number; badgeSize: number; outline: number;
}>;

const palette = {
 player: { bright: '#68dbff', fill: '#149ee7', bottom: '#126ac3', edge: '#64a9d8', pocket: '#162b44', badge: '#156caf' },
 bot: { bright: '#ff999d', fill: '#f34f61', bottom: '#bd2444', edge: '#cb7181', pocket: '#451e2d', badge: '#b62843' },
};
const ink = '#111829';

function plate(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, shape: Shape) {
 ctx.beginPath();
 if (shape === 'cut') {
  const corner = Math.min(2.4, height * .32);
  ctx.moveTo(x + corner, y);
  ctx.lineTo(x + width - corner, y);
  ctx.lineTo(x + width, y + corner);
  ctx.lineTo(x + width, y + height - corner);
  ctx.lineTo(x + width - corner, y + height);
  ctx.lineTo(x + corner, y + height);
  ctx.lineTo(x, y + height - corner);
  ctx.lineTo(x, y + corner);
  ctx.closePath();
 } else {
  ctx.roundRect(x, y, width, height, shape === 'rounded' ? 1.55 : .8);
 }
 ctx.fill();
}

function bake(width: number, height: number, density: number, paint: (ctx: CanvasRenderingContext2D) => void) {
 const sprite = document.createElement('canvas');
 sprite.width = Math.ceil(width * density);
 sprite.height = Math.ceil(height * density);
 const ctx = sprite.getContext('2d')!;
 ctx.scale(sprite.width / width, sprite.height / height);
 paint(ctx);
 return sprite;
}

/** Bakes the frame and enamel once per size band. Each HP update only crops the enamel strip. */
export function createHealthSkin(ctx: CanvasRenderingContext2D, preview: HealthPreview, narrow: boolean, density: number) {
 const {variant, fontFamily} = preview;
 const style = profiles[variant];
 const badge = (narrow ? 12 : 14) + style.badgeSize;
 const guard = narrow ? 29 : 43;
 const king = narrow ? 35 : 51;
 const fontSize = narrow ? 9.5 : 11;
 const hpFont = `800 ${fontSize}px ${fontFamily}`;
 const levelFont = `800 ${variant === 'C' ? fontSize - .5 : fontSize}px ${fontFamily}`;
 const frameHeight = style.towerHeight - Number(narrow);
 const join = 1;
 const tracks = {
  unit: { width: (narrow ? 15 : 19) + style.unitLength, height: style.unitHeight },
  guard: { width: guard, height: frameHeight },
  king: { width: king, height: frameHeight },
  inline: { width: king, height: fontSize + 2.5 },
 };
 function chrome(side: Side) {
  const team = palette[side];
  function makeTrack(kind: Track) {
   const {width, height} = tracks[kind];
   const lip = kind === 'unit' ? 1 : style.lip;
   const innerWidth = width - 2 * lip, innerHeight = height - 2 * lip;
   const rail = bake(width, height + .6, density, c => {
    c.fillStyle = '#091221';
    plate(c, 0, .6, width, height, style.shape);
    c.fillStyle = variant === 'B' && kind !== 'unit' ? '#a48654' : variant === 'C' ? '#263149' : team.edge;
    plate(c, 0, 0, width, height, style.shape);
    c.fillStyle = variant === 'C' ? '#182235' : team.pocket;
    plate(c, lip, lip, innerWidth, innerHeight, style.shape);
   });
   const enamel = bake(innerWidth, innerHeight, density, c => {
    if (variant === 'B') {
     const finish = c.createLinearGradient(0, 0, 0, innerHeight);
     finish.addColorStop(0, team.bright);
     finish.addColorStop(.26, team.fill);
     finish.addColorStop(1, team.bottom);
     c.fillStyle = finish;
    } else {
     c.fillStyle = team.fill;
    }
    plate(c, 0, 0, innerWidth, innerHeight, style.shape);
    if (variant === 'A') {
     c.fillStyle = '#fff6';
     c.fillRect(.75, .15, innerWidth - 1.5, .85);
     c.fillStyle = '#190f3740';
     c.fillRect(.75, innerHeight - .65, innerWidth - 1.5, .65);
    }
   });
   return { rail, enamel, width, height, innerWidth, innerHeight, lip };
  }

  const tile = bake(badge, badge, density, c => {
   c.fillStyle = '#101827';
   plate(c, 0, 0, badge, badge, style.shape);
   c.fillStyle = variant === 'B' ? '#c1a06b' : team.edge;
   plate(c, .55, .4, badge - 1.1, badge - 1.1, style.shape);
   if (variant === 'B') {
    const enamel = c.createLinearGradient(0, 0, 0, badge);
    enamel.addColorStop(0, team.fill);
    enamel.addColorStop(.76, team.badge);
    enamel.addColorStop(1, team.pocket);
    c.fillStyle = enamel;
   } else {
    c.fillStyle = variant === 'C' ? team.pocket : team.badge;
   }
   plate(c, 1.25, 1.2, badge - 2.5, badge - 2.6, style.shape);
   if (variant !== 'C') {
    c.fillStyle = '#fff4';
    c.fillRect(2.4, 1.2, badge - 4.8, .75);
    c.fillStyle = '#070d264d';
    c.fillRect(1.7, badge - 2.5, badge - 3.4, 1.05);
   }
  });
  return { tile, unit: makeTrack('unit'), guard: makeTrack('guard'), king: makeTrack('king'), inline: makeTrack('inline') };
 }
 const teams = { player: chrome('player'), bot: chrome('bot') };

 return {
  // Separate labels have more air; a cramped king marker puts its number inside the track.
  clearance: frameHeight + fontSize + 2,
  draw(side: Side, kind: Track, label: string, fraction: number, x: number, bottom: number, width: number, safeTop: number) {
   const team = teams[side], track = team[kind], unit = kind === 'unit';
   const total = unit ? badge + track.width - join : track.width;
   const center = Math.max(total / 2 + 1, Math.min(width - total / 2 - 1, x));
   const left = center - total / 2;
   const baseline = Math.max(bottom, safeTop + (unit ? badge : kind === 'inline' ? track.height : frameHeight + fontSize + 2));
   const barX = unit ? left + badge - join : left;
   const barY = unit ? baseline - (badge + track.height) / 2 : baseline - track.height;
   ctx.drawImage(track.rail, barX, barY, track.width, track.height + .6);
   const length = Math.max(.65, track.innerWidth * fraction);
   ctx.drawImage(track.enamel, 0, 0, track.enamel.width * length / track.innerWidth, track.enamel.height,
    barX + track.lip, barY + track.lip, length, track.innerHeight);
   if (unit) ctx.drawImage(team.tile, left, baseline - badge, badge, badge);

   const inline = kind === 'inline';
   const labelX = unit ? left + badge / 2 : center;
   const labelY = unit ? baseline - badge / 2 : inline ? barY + track.height / 2 : barY - 1;
   const maxWidth = unit ? badge - 2 : track.width + (inline ? -3 : 8);
   ctx.font = unit ? levelFont : hpFont;
   ctx.textAlign = 'center';
   ctx.textBaseline = unit || inline ? 'middle' : 'bottom';
   ctx.lineJoin = 'round';
   ctx.lineWidth = style.outline;
   ctx.strokeStyle = ink;
   ctx.strokeText(label, labelX, labelY, maxWidth);
   ctx.fillStyle = '#fffcf3';
   ctx.fillText(label, labelX, labelY, maxWidth);
  },
 };
}
