import { Vector3, type Camera } from 'three';
import type { Tower, Unit } from '../engine';
import { createHealthSkin } from './health-skin';
import type { BattleTypography } from '../typography';

type DisplayedHealth = { fraction: number; frame: number };

/** One screen-space canvas for the whole arena. World anchors use the same camera as the models. */
export function createHealthOverlay(canvas: HTMLCanvasElement, camera: Camera, fontFamily: string, revised = false) {
 const ctx = canvas.getContext('2d');
 if (!ctx) throw Error('Canvas 2D недоступен для индикаторов арены.');
 const anchor = new Vector3();
 const health = new Map<number, DisplayedHealth>();
 let width = 1, height = 1, time = 0, blend = 1, frame = 0, topInset = 0;
 let typography: BattleTypography | undefined;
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
  if (!skin || entity.hp <= 0) return;
  anchor.set(x, y, z).project(camera);
  if (anchor.z < -1 || anchor.z > 1 || Math.abs(anchor.x) > 1 || Math.abs(anchor.y) > 1) return;
  const unit = 'level' in entity;
  const label = String(unit ? entity.level : entity.hp).replace('.', ',');
  const fraction = displayedFraction(entity);
  const screenX = (anchor.x + 1) * width / 2;
  const bottom = Math.min(height - 2, (1 - anchor.y) * height / 2 + (unit ? -1 : 2));
  const kind = unit ? 'unit' : bottom - skin.clearance < topInset ? 'inline' : entity.kind;
  skin.draw(entity.side, kind, label, fraction, screenX, bottom, width, topInset);
 }

 return {
  resize(w: number, h: number, dpr: number, safeTop = 0, compactFrame = false) {
   width = w;
   height = h;
   const compact = compactFrame || w <= 480;
   const scale = Math.min(dpr, 2);
   if (!skin || compact !== narrow || scale !== skinDensity) {
    skin = createHealthSkin(ctx, fontFamily, compact, scale, revised, typography);
    skinDensity = scale;
   }
   narrow = compact;
   topInset = Math.max(0, Math.min(height / 2, safeTop));
   const pixelWidth=Math.max(1,Math.round(width*scale));
   const pixelHeight=Math.max(1,Math.round(height*scale));
   if(canvas.width!==pixelWidth||canvas.height!==pixelHeight){
    canvas.width=pixelWidth;
    canvas.height=pixelHeight;
   }
   ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  },
  begin(now: number, reducedMotion: boolean, style?: BattleTypography) {
   if (style !== typography) {
    typography = style;
    skin?.setTypography(style);
   }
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
