import {cards, cardIds, isSpell, type CardId} from '@/lib/royale/config';
import {createBattle, applyCommand, type Unit, type Tower} from '@/lib/royale/engine';
import type {BattleCue, BattleVoice, CuePhase} from '@/lib/royale/battle-cues';

export type PreviewTarget=CardId|`tower-${number}`;
export type PreviewAction=CuePhase|'idle'|'all'|'tour';
type Beat={time:number; phase:CuePhase};
type Origin={x:number;y:number};
const performanceBeats: Beat[]=[
 {time:.08,phase:'spawn'},{time:.51,phase:'move'},{time:1.04,phase:'attack'},
 {time:1.37,phase:'impact'},{time:1.73,phase:'hit'},{time:2.17,phase:'defeat'},
];
const spellBeats: Beat[]=[{time:.08,phase:'spawn'},{time:1.28,phase:'impact'}];
const towerBeats: Beat[]=[{time:.12,phase:'attack'},{time:.55,phase:'impact'},{time:1.03,phase:'hit'},{time:1.78,phase:'defeat'}];

export function createPreviewScene(emit:(cue:BattleCue)=>void,describe:(text:string)=>void){
 const battle=createBattle(17);
 let target:PreviewTarget='knight', action:Exclude<PreviewAction,'tour'>='idle', start=0, cursor=0, nextId=100, index=0, tour=false;
 let beats:Beat[]=[], unit:Unit|undefined,tower:Tower|undefined;
 const origin:Origin={x:170,y:449};
 const previous=new Map<number,Origin & {travelled:number}>();
 function reset(at:number, next:PreviewTarget,nextAction:Exclude<PreviewAction,'tour'>){
  target=next;action=nextAction;start=at;cursor=0;previous.clear();
  const original=createBattle(17);
  Object.assign(battle,original,{tick:Math.floor(at*20),nextId:nextId+40});
  const towerIndex=target.startsWith('tower-')?Number(target.slice(6)):-1;
  tower=battle.towers[towerIndex];
  unit=undefined;
  const card=tower?'knight':target as CardId;
  if(!tower){
   const deck=battle.hand.includes(card)?battle.hand:battle.queue.includes(card)?battle.queue:undefined;
   if(!deck)battle.hand[0]=card;
   battle.hand=[card,...battle.hand.filter(id=>id!==card)].slice(0,4);
   if(!isSpell(card)){
    const maxHp=cards[card].hp;
    unit={id:++nextId,card,side:'player',level:5,...origin,maxHp,hp:maxHp,attackAt:0,hitAt:-100,lane:110,facing:-Math.PI/2,
     lastAttack:-100,slowUntil:0,bornAt:nextAction==='all'||nextAction==='spawn'?battle.tick:battle.tick-40,chargeReady:Boolean(cards[card].charge),travelled:0};
    battle.units=[unit];
   }
  }
  beats=action==='all'?(tower?towerBeats:isSpell(card)?spellBeats:performanceBeats):action==='idle'?[]:[{time:.08,phase:action}];
  describe(tower ? (tower.kind==='king'?'Центральная башня':'Боковая башня')+' · '+(tower.side==='player'?'синие':'красные') : cards[card].name);
 }
 function apply(phase:CuePhase){
  const voice:BattleVoice=tower?tower.kind==='king'?'tower-king':'tower-guard':target as CardId;
  const x=tower?.x??unit?.x??110,y=tower?.y??unit?.y??126;
  emit({voice,phase,x,id:++nextId,owner:tower?.id??unit?.id});
  if(phase==='spawn'&&unit)unit.bornAt=battle.tick;
  if((phase==='spawn'||phase==='attack')&&!unit&&!tower){
   const card=target as CardId;
   battle.energy=10;
   applyCommand(battle,{kind:'deploy',card,tick:battle.tick,x,y});
  }
  if(phase==='attack'){
   if(unit)unit.lastAttack=battle.tick;
   if(tower)tower.attackAt=battle.tick+20;
  }
  if(phase==='impact'||phase==='hit'){
   const affected=phase==='impact'&&!unit&&!tower?battle.towers[3]:tower??unit;
   if(affected){affected.hp=affected.maxHp*.47;affected.hitAt=battle.tick;}
   battle.effects.push({id:nextId,x,y,side:'player',at:battle.tick,kind:phase==='impact'?'fire':'hit',source:voice});
  }
  if(phase==='defeat'){
   if(tower){tower.hp=0;tower.hitAt=battle.tick;}
   if(unit)battle.units=[];
   battle.effects.push({id:nextId,x,y,side:'bot',at:battle.tick,kind:'collapse',towerKind:tower?.kind,source:voice});
  }
 }
 return {
  play(at:number,next:PreviewTarget,nextAction:PreviewAction){
   tour=nextAction==='tour';
   index=0;
   reset(at,nextAction==='tour'?cardIds[0]:next,nextAction==='tour'?'all':nextAction);
  },
  frame(at:number){
   let elapsed=at-start;
   if(tour&&elapsed>2.9){
    index++;
    if(index>=cardIds.length+6){tour=false;describe('Показ завершён');}
    else reset(at,index<cardIds.length?cardIds[index]:`tower-${index-cardIds.length}`,'all');
    elapsed=at-start;
   }
   battle.tick=Math.floor(at*20);
   while(cursor<beats.length&&elapsed>=beats[cursor].time)apply(beats[cursor++].phase);
   previous.clear();
   if(unit&&battle.units.length){
    const t=action==='move'?Math.min(1,Math.max(0,elapsed-.10))
      :action==='all'?Math.min(.48,Math.max(0,elapsed-.53)):0;
    const before=Math.max(0,t-.05),dx=22,dy=-47;
    previous.set(unit.id,{x:origin.x+dx*before,y:origin.y+dy*before,travelled:before*52});
    unit.x=origin.x+dx*t;unit.y=origin.y+dy*t;unit.travelled=t*52;
    unit.facing=-1.05;
   }
   for(const projectile of battle.projectiles){
    const t=Math.max(0,Math.min(1,(battle.tick-projectile.start)/(projectile.end-projectile.start)));
    projectile.x=projectile.fromX+(projectile.toX-projectile.fromX)*t;
    projectile.y=projectile.fromY+(projectile.toY-projectile.fromY)*t;
   }
   battle.projectiles=battle.projectiles.filter(projectile=>projectile.end>battle.tick);
   if(battle.effects.length)battle.effects=battle.effects.filter(effect=>battle.tick-effect.at<20);
   return {battle,previous};
  },
 };
}
