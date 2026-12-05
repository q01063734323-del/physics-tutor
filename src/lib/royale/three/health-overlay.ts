import { Vector3, type Camera } from 'three';
import type { Tower, Unit } from '../engine';
import { createHealthSkin, type HealthPreview } from './health-skin';

const palette = {
 player: { fill: '#36aefa', badge: '#145784', rim: '#70bce3' },
 bot: { fill: '#f35369', badge: '#8a293f', rim: '#e48b93' },
};
const ink = '#141a2b';
type DisplayedHealth = { fraction: number; frame: number };

/** One screen-space canvas for the whole arena. World anchors use the same camera as the models. */
export function createHealthOverlay(canvas: HTMLCanvasElement, camera: Camera, preview?: HealthPreview) {
 const ctx = canvas.getContext('2d');
 if (!ctx) throw Error('Canvas 2D недоступен для индикаторов арены.');
 const anchor = new Vector3();
 const health = new Map<number, DisplayedHealth>();
 let width = 1, height = 1, time = 0, blend = 1, frame = 0, topInset = 0;
 let narrow = false, skin: ReturnType<typeof createHealthSkin> | undefined, skinDensity = 0;

 function displayedFraction(entity: Tower | Unit) {
  const target = Math.max(0, Math.min(1, entity.hp / entity.maxHp));
  let state = health.get(entity.id);
  if (!state) {
   state = { fraction: target, frame };
   health.set(entity.id, state);
  }
  state.frame = frame;
  const difference = target - state.fraction;
  state.fraction = Math.abs(difference) < .001 ? target : state.fraction + difference * blend;
  return state.fraction;
 }

 function draw(entity: Tower | Unit, x: number, y: number, z: number) {
  if (!ctx || entity.hp <= 0) return;
  anchor.set(x, y, z).project(camera);
  if (anchor.z < -1 || anchor.z > 1 || Math.abs(anchor.x) > 1 || Math.abs(anchor.y) > 1) return;
  const unit = 'level' in entity;
  const label = String(unit ? entity.level : entity.hp).replace('.', ',');
  const fraction = displayedFraction(entity);
  if (skin) {
   const x = (anchor.x + 1) * width / 2;
   const bottom = Math.min(height - 2, (1 - anchor.y) * height / 2 + (unit ? -1 : 2));
   const kind = unit ? 'unit' : bottom - skin.clearance < topInset ? 'inline' : entity.kind;
   skin.draw(entity.side, kind, label, fraction, x, bottom, width, topInset);
   return;
  }
  const badge = unit ? (narrow ? 13 : 16) : 0;
  const bar = unit ? (narrow ? 17 : 23) : entity.kind === 'king' ? (narrow ? 42 : 62) : (narrow ? 35 : 52);
  const anchorY = (1 - anchor.y) * height / 2 - 3;
  // On wide, shallow layouts the enemy king sits just below the scoreboard.
  const inlineHp = !unit && anchorY - 24 < topInset;
  const barHeight = unit ? 5 : inlineHp ? 12 : narrow ? 6 : 8;
  const total = badge + bar;
  const center = Math.max(total / 2 + 1, Math.min(width - total / 2 - 1, (anchor.x + 1) * width / 2));
  const baseline = Math.max(topInset + (unit ? badge + 2 : inlineHp ? barHeight + 2 : 23), Math.min(height - 2, anchorY));
  const left = center - total / 2;
  const barX = left + badge;
  const barY = unit ? baseline - (badge + barHeight) / 2 : baseline - barHeight;
  const team = palette[entity.side];

  ctx.fillStyle = ink;
  ctx.fillRect(barX, barY, bar, barHeight);
  ctx.fillStyle = '#30364a';
  ctx.fillRect(barX + 1, barY + 1, bar - 2, barHeight - 2);
  ctx.fillStyle = team.fill;
  ctx.fillRect(barX + 1, barY + 1, Math.max(.65, fraction * (bar - 2)), barHeight - 2);

  let labelX = center, labelY = inlineHp ? barY + barHeight / 2 + .5 : barY - 2;
  if (unit) {
   ctx.fillStyle = ink;
   ctx.fillRect(left, baseline - badge, badge, badge);
   ctx.fillStyle = team.badge;
   ctx.fillRect(left + 1, baseline - badge + 1, badge - 2, badge - 2);
   ctx.fillStyle = team.rim;
   ctx.fillRect(left + 1, baseline - badge + 1, badge - 2, 1);
   labelX = left + badge / 2;
   labelY = baseline - badge / 2 + .5;
  }
  ctx.font = `800 ${unit ? (narrow ? 10 : 12) : (inlineHp ? 11 : narrow ? 12 : 14)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = unit || inlineHp ? 'middle' : 'bottom';
  ctx.lineJoin = 'round';
  ctx.lineWidth = unit ? 2 : 3;
  ctx.strokeStyle = ink;
  ctx.strokeText(label, labelX, labelY);
  ctx.fillStyle = '#fff';
  ctx.fillText(label, labelX, labelY);
 }

 return {
  resize(w: number, h: number, dpr: number, safeTop = 0) {
   width = w;
   height = h;
   const compact = w <= 480;
   if (preview && (!skin || compact !== narrow || dpr !== skinDensity)) {
    skin = createHealthSkin(ctx, preview, compact, dpr);
    skinDensity = dpr;
   }
   narrow = compact;
   topInset = Math.max(0, Math.min(height / 2, safeTop));
   const scale = Math.min(dpr, 2);
   canvas.width = Math.max(1, Math.round(width * scale));
   canvas.height = Math.max(1, Math.round(height * scale));
   ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  },
  begin(now: number, reducedMotion: boolean) {
   blend = reducedMotion ? 1 : 1 - Math.exp(-Math.max(0, now - time) / 62);
   time = now;
   frame++;
   ctx.clearRect(0, 0, width, height);
  },
  draw,
  end() {
   for (const [id, state] of health) {
    if (state.frame !== frame) health.delete(id);
   }
  },
  dispose() {
   health.clear();
   canvas.width = 1;
   canvas.height = 1;
  },
 };
}
