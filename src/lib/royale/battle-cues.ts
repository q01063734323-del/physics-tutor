import { balance, type CardId } from './config';
import type { Battle, CombatVoice } from './engine';

export type CuePhase = 'spawn' | 'attack' | 'impact' | 'hit' | 'defeat' | 'move';
export type BattleVoice = CombatVoice;
export type BattleCue = { voice:BattleVoice; phase:CuePhase; x:number; id:number; owner?:number };

const strides: Partial<Record<CardId,number>> = {
 knight:49, giant:28, dragon:32, guardians:55, sentinel:31, rider:36, ember:39,
};

/** Reads fixed-tick events. A render, resume, or reflow cannot replay a consumed cue. */
export function battleCues(initial:Battle, emit:(cue:BattleCue)=>void, countdown:()=>void) {
 let lastTick=initial.tick;
 let lastEffect=initial.effects.at(-1)?.id??0;
 let lastSpell=initial.projectiles.at(-1)?.id??0;
 const steps=new Map<number,number>();
 let remaining=Math.ceil((balance.matchSeconds*20-initial.tick)/20);
 return (state:Battle) => {
  for(const p of state.projectiles){
   if(p.kind!=='comet'||p.id<=lastSpell)continue;
   lastSpell=p.id;
   if(p.start>=state.tick-1)emit({voice:p.end-p.start===24?'meteor':'fireball',phase:'spawn',x:p.toX,id:p.id});
  }
  for(const effect of state.effects){
   if(effect.id<=lastEffect)continue;
   lastEffect=effect.id;
   if(state.tick-effect.at>2)continue;
   const {card,source,target,x,id,towerKind,kind}=effect;
   const voice=card??(towerKind?(towerKind==='king'?'tower-king':'tower-guard'):undefined);
   if(kind==='fire'){
    if(card)emit({voice:card,phase:'impact',x,id,owner:target});
    continue;
   }
   if(source)emit({voice:source,phase:'impact',x,id});
   if(voice)emit({voice,phase:kind==='hit'?'hit':kind==='collapse'?'defeat':'spawn',x,id,owner:target});
  }
  if(state.tick<=lastTick)return;
  for(const unit of state.units){
   const {card,x,id}=unit;
   if(unit.lastAttack===state.tick)emit({voice:card,phase:'attack',x,id:id+state.tick,owner:id});
   const stride=strides[card];
   if(!stride||state.tick-unit.lastAttack<=8)continue;
   const step=Math.floor(unit.travelled/stride);
   // travelled is measured by the engine before any spacing push. Use its prior observed value
   // so slow movement and standing still cannot cause spurious footsteps.
   const previous=steps.get(id)??step;
   steps.set(id,step);
   if(step>previous)emit({voice:card,phase:'move',x,id:id+step,owner:id});
  }
  if(steps.size>128){
   const live=new Set(state.units.map(unit=>unit.id));
   for(const id of steps.keys())if(!live.has(id))steps.delete(id);
  }
  for(const tower of state.towers){
   if(tower.hp>0&&tower.attackAt===state.tick+Math.round(balance.tower.cooldownSeconds*1000/balance.tickMs)){
    emit({voice:tower.kind==='king'?'tower-king':'tower-guard',phase:'attack',x:tower.x,id:tower.id+state.tick,owner:tower.id});
   }
  }
  const time=Math.ceil((balance.matchSeconds*20-state.tick)/20);
  if(time<remaining&&time>0&&time<=5&&!state.result)countdown();
  remaining=time;
  lastTick=state.tick;
 };
}
