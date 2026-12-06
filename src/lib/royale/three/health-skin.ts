import type { Side } from '../config';
import { battleTypography, type BattleTypography } from '../typography';

type Track = 'unit' | 'guard' | 'king' | 'inline';

const palette = {
 player: { bright: '#56d8ff', fill: '#079ded', bottom: '#0a66c9', edge: '#58a8de', pocket: '#142943', badge: '#096bb7' },
 bot: { bright: '#ff8b93', fill: '#f73d56', bottom: '#c7193d', edge: '#d16a7d', pocket: '#43192a', badge: '#be1c3c' },
};
const refined = {
 player: { bright: '#86c3ff', fill: '#3e8cd3', bottom: '#2c5b95', edge: '#6395c4', pocket: '#162a3d', badge: '#24538a' },
 bot: { bright: '#f88779', fill: '#e74f4d', bottom: '#a82639', edge: '#c97469', pocket: '#43262a', badge: '#ad3437' },
};
const ink = '#111829';

function plate(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) {
 const corner = Math.min(2.4, height * .32);
 ctx.beginPath();
 ctx.moveTo(x + corner, y);
 ctx.lineTo(x + width - corner, y);
 ctx.lineTo(x + width, y + corner);
 ctx.lineTo(x + width, y + height - corner);
 ctx.lineTo(x + width - corner, y + height);
 ctx.lineTo(x + corner, y + height);
 ctx.lineTo(x, y + height - corner);
 ctx.lineTo(x, y + corner);
 ctx.closePath();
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
export function createHealthSkin(ctx: CanvasRenderingContext2D, fontFamily: string, narrow: boolean, density: number, revised = false, typography?: BattleTypography) {
 const badge = narrow ? 13 : 15;
 const guard = narrow ? 29 : 43;
 const king = narrow ? 35 : 51;
 const fontSize = revised ? narrow ? 10.5 : 12 : narrow ? 9.5 : 11;
 const legacyFont = `800 ${fontSize}px ${fontFamily}`;
 let design: (typeof battleTypography)[BattleTypography] | undefined;
 let font = legacyFont;

 function setTypography(style?: BattleTypography) {
  design = style ? battleTypography[style] : undefined;
  font = design ? `400 ${fontSize}px "${design.family}", sans-serif` : legacyFont;
 }
 setTypography(typography);
 const frameHeight = narrow ? 6 : 7;
 const join = 1;
 const tracks = {
  unit: { width: narrow ? 16 : 20, height: 6 },
  guard: { width: guard, height: frameHeight },
  king: { width: king, height: frameHeight },
  inline: { width: king, height: fontSize + 2.5 },
 };
 function chrome(side: Side) {
  const team = (revised?refined:palette)[side];
  function makeTrack(kind: Track) {
   const {width, height} = tracks[kind];
   const lip = kind === 'unit' ? 1 : 1.25;
   const innerWidth = width - 2 * lip, innerHeight = height - 2 * lip;
   const rail = bake(width, height + .6, density, c => {
    c.fillStyle = '#091221';
    plate(c, 0, .6, width, height);
    c.fillStyle = kind === 'unit' ? team.edge : revised?'#6c685b':'#a48654';
    plate(c, 0, 0, width, height);
    c.fillStyle = team.pocket;
    plate(c, lip, lip, innerWidth, innerHeight);
   });
   const enamel = bake(innerWidth, innerHeight, density, c => {
    const finish = c.createLinearGradient(0, 0, 0, innerHeight);
    finish.addColorStop(0, team.bright);
    finish.addColorStop(.26, team.fill);
    finish.addColorStop(1, team.bottom);
    c.fillStyle = finish;
    plate(c, 0, 0, innerWidth, innerHeight);
   });
   return { rail, enamel, width, height, innerWidth, innerHeight, lip };
  }

  const tile = bake(badge, badge, density, c => {
   c.fillStyle = '#101827';
   plate(c, 0, 0, badge, badge);
   c.fillStyle = revised?'#d2bd94':'#c1a06b';
   plate(c, .55, .4, badge - 1.1, badge - 1.1);
   const enamel = c.createLinearGradient(0, 0, 0, badge);
   enamel.addColorStop(0, team.fill);
   enamel.addColorStop(.76, team.badge);
   enamel.addColorStop(1, team.pocket);
   c.fillStyle = enamel;
   plate(c, 1.25, 1.2, badge - 2.5, badge - 2.6);
   c.fillStyle = '#fff4';
   c.fillRect(2.4, 1.2, badge - 4.8, .75);
   c.fillStyle = '#070d264d';
   c.fillRect(1.7, badge - 2.5, badge - 3.4, 1.05);
  });
  return { tile, unit: makeTrack('unit'), guard: makeTrack('guard'), king: makeTrack('king'), inline: makeTrack('inline') };
 }
 const teams = { player: chrome('player'), bot: chrome('bot') };

 return {
  setTypography,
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
   ctx.font = font;
   ctx.textAlign = 'center';
   ctx.textBaseline = unit || inline ? 'middle' : 'bottom';
   ctx.lineJoin = 'round';
   ctx.lineWidth = unit ? 1.5 : 2.2;
   ctx.strokeStyle = design?.edge ?? (unit ? ink : revised?'#20222a':'#090e19');
   if (design) ctx.strokeText(label, labelX, labelY + design.depth * (unit ? .64 : 1), maxWidth);
   ctx.strokeText(label, labelX, labelY, maxWidth);
   ctx.fillStyle = design?.fill ?? (unit ? '#fffcf3' : revised?'#fff7e8':'#fff');
   ctx.fillText(label, labelX, labelY, maxWidth);
  },
 };
}
