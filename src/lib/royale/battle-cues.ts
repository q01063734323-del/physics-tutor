import { balance, type CardId } from './config';
import type { Battle } from './engine';

type Timbre = 'steel' | 'wood' | 'stone' | 'wind' | 'crystal' | 'fire' | 'electric';
export const signatures: Record<CardId, readonly [Timbre, number, number]> = {
 knight: ['steel', 265, 1], archers: ['wood', 530, .73], giant: ['stone', 105, 1.22],
 skeletons: ['wood', 850, .68], dragon: ['wind', 155, 1.1], mage: ['electric', 360, 1],
 fireball: ['fire', 175, 1], guardians: ['steel', 173, 1.07], spears: ['wind', 760, .75],
 sentinel: ['steel', 118, 1.26], rider: ['wood', 185, 1.17], frost: ['crystal', 690, 1.17],
 ember: ['fire', 560, .78], ballista: ['wood', 124, 1.35], meteor: ['stone', 70, 1.47],
 hunters: ['crystal', 420, .78],
};

export type CuePhase = 'spawn' | 'attack' | 'impact' | 'defeat' | 'move';
export type BattleVoice = CardId | 'tower' | 'contact';
export type BattleCue = { voice: BattleVoice; phase: CuePhase; x: number; id: number };

/** Observes the timeline without changing replay, commands, or combat state. */
export function battleCues(initial: Battle, emit: (cue: BattleCue) => void, countdown: () => void) {
 let lastTick = initial.tick;
 let lastEffect = initial.effects.at(-1)?.id ?? 0;
 let lastSpell = initial.projectiles.at(-1)?.id ?? 0;
 const travelling = new Map<number, number>();
 let count = Math.ceil((balance.matchSeconds * 20 - initial.tick) / 20);
 function spell(card: 'fireball' | 'meteor', x: number, phase: CuePhase, id: number) {
  emit({voice:card,phase,x,id});
 }
 return (state: Battle) => {
  for (const p of state.projectiles) {
   if (p.kind !== 'comet') continue;
   const card = p.end - p.start === 24 ? 'meteor' : 'fireball';
   if (p.id > lastSpell) {
    lastSpell = p.id;
    if (p.start >= state.tick - 1) spell(card,p.toX,'spawn',p.id);
   }
  }
  for (const effect of state.effects) {
   if (effect.id <= lastEffect) continue;
   lastEffect = effect.id;
   if (state.tick - effect.at > 2 || (effect.kind === 'fire' && !effect.card)) continue;
   emit({voice: effect.card ?? (effect.kind==='collapse'?'tower':'contact'),
    phase:effect.kind==='collapse'?'defeat':effect.kind==='spawn'?'spawn':'impact',x:effect.x,id:effect.id});
  }
  if (state.tick <= lastTick) return;
  for (const unit of state.units) {
   const {card, x, id} = unit;
   if (unit.lastAttack === state.tick) emit({voice:card,phase:'attack',x,id});
   if (card!=='dragon' && card!=='rider' && card!=='ember') continue;
   const stride = Math.floor(unit.travelled / (card==='rider' ? 43 : 32));
   const previous = travelling.get(id) ?? 0;
   travelling.set(id,stride);
   if (stride > previous && state.tick - unit.lastAttack > 8) emit({voice:card,phase:'move',x,id});
  }
  for(const id of travelling.keys()){
   if(!state.units.some(unit=>unit.id===id))travelling.delete(id);
  }
  for (const tower of state.towers) {
   if (tower.hp > 0 && tower.attackAt === state.tick + Math.round(balance.tower.cooldownSeconds * 1000 / balance.tickMs)) {
    emit({voice:'tower',phase:'attack',x:tower.x,id:tower.id});
   }
  }
  const remaining = Math.ceil((balance.matchSeconds * 20 - state.tick) / 20);
  if (remaining < count && remaining > 0 && remaining <= 5 && !state.result) countdown();
  count = remaining;
  lastTick = state.tick;
 };
}
