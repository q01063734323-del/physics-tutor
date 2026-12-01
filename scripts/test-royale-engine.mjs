import assert from 'node:assert/strict';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {createRequire}from'node:module';import ts from'typescript';
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'physics-royale-'));const require=createRequire(import.meta.url);
try{for(const name of ['config','engine','timeline']){let source=await fs.readFile(`src/lib/royale/${name}.ts`,'utf8');await fs.writeFile(path.join(dir,name+'.js'),ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText);}const {cards,starterDeck:cardIds,balance}=require(path.join(dir,'config.js'));const {createBattle,applyCommand,advanceBattle,replayBattle}=require(path.join(dir,'engine.js'));
 const state=createBattle(123);advanceBattle(state,400);assert.equal(state.energy,balance.startEnergy,'waiting never grants player energy');assert(state.botEnergy<balance.maxEnergy);assert.equal(applyCommand(state,{tick:400,kind:'reward',id:'wrong',amount:0}),false);assert(applyCommand(state,{tick:400,kind:'reward',id:'task1',amount:6}));assert.equal(state.energy,10);assert(!applyCommand(state,{tick:400,kind:'reward',id:'task1',amount:6}),'one task reward only once');
 const fresh=createBattle(123);assert(!applyCommand(fresh,{tick:0,kind:'deploy',card:'knight',x:110,y:100}),'reject enemy half');assert(!applyCommand(fresh,{tick:0,kind:'deploy',card:'knight',x:110,y:594}),'reject inside own tower');assert(applyCommand(fresh,{tick:0,kind:'deploy',card:'knight',x:110,y:440}));assert.equal(fresh.energy,1);assert(!fresh.hand.includes('knight'));assert(fresh.queue.includes('knight'));assert(!applyCommand(fresh,{tick:0,kind:'deploy',card:'giant',x:110,y:440}),'insufficient energy');
 advanceBattle(fresh,1400);assert(fresh.damage.player>0,'troops cross bridge and attack');for(const unit of fresh.units){assert(Number.isFinite(unit.x)&&Number.isFinite(unit.y));if(!cards[unit.card].flying&&unit.y>344&&unit.y<376)assert(balance.bridges.some(x=>Math.abs(unit.x-x)<balance.bridgeHalf+3),'ground troop crosses through a bridge');}
 const commands=[{tick:0,kind:'deploy',card:'knight',x:110,y:440},{tick:20,kind:'reward',id:'a',amount:4},{tick:20,kind:'deploy',card:'archers',x:110,y:470}];const replay=replayBattle(77,'professor',cardIds,{},commands,3600);const manual=createBattle(77,'professor');for(const command of commands){advanceBattle(manual,command.tick);assert(applyCommand(manual,command));}advanceBattle(manual,3600);assert.deepEqual(replay,manual,'replay equals live simulation');assert(replay.result);assert.throws(()=>replayBattle(77,'professor',cardIds,{},[...commands,{tick:1,kind:'reward',id:'late',amount:2}],3600));
 for(const difficulty of ['novice','physicist','professor']){const battle=createBattle(100,difficulty);advanceBattle(battle,3600);assert(battle.result);assert.equal(battle.energy,4);assert(battle.damage.bot>0,'bot makes actual attacks');assert(battle.towers.every(t=>t.hp>=0));}
 for(const card of ['knight','giant']){const behind=createBattle(89);behind.botNextAt=99999;behind.energy=10;if(card==='giant'){behind.hand=['giant','archers','knight','skeletons'];behind.queue=['dragon','mage','fireball','guardians'];}assert(applyCommand(behind,{tick:0,kind:'deploy',card,x:110,y:660}));advanceBattle(behind,300);assert(behind.units.some(u=>u.side==='player'&&u.y<575),'troop routes around own tower after deployment behind it');}
 const {resumeTiming}=require(path.join(dir,'timeline.js'));const clock={tick:100,savedAt:1000,focusRemaining:120,questionFocus:0,focusActive:false};assert.equal(resumeTiming(clock,.2,11000).tick,300,'background time advances the fight');const focused=resumeTiming({...clock,focusActive:true},.2,61000);assert.equal(focused.tick,740,'focus slows at most35 seconds, then normal time continues');assert.equal(focused.focusRemaining,85);assert.equal(focused.questionFocus,35);assert.equal(resumeTiming(clock,.2,1000000).tick,3600,'long background absence finishes the match');assert.equal(resumeTiming({...clock,forfeit:true},.2,61000).tick,100,'forfeit retry keeps original finish time');
 // A legal, unupgraded player can win through earned energy and ordinary deployments.
 const earnedWin=createBattle(3);for(let tick=0;tick<3600&&!earnedWin.result;tick+=20){advanceBattle(earnedWin,tick);if(tick%400===0)assert(applyCommand(earnedWin,{kind:'reward',tick,id:'solved-'+tick,amount:4}));const card=['giant','mage','archers','dragon','guardians','knight','skeletons','fireball'].find(id=>earnedWin.hand.includes(id)&&cards[id].cost<=earnedWin.energy);if(card)assert(applyCommand(earnedWin,{kind:'deploy',tick,card,x:110,y:card==='fireball'?126:415}));}advanceBattle(earnedWin,3600);assert.equal(earnedWin.result,'win','a legal answer-funded strategy wins without modifying tower or unit stats');
 // All sixteen cards use the same raw HP and damage as the unified collection.
 const {cardIds:allCards,cardCombatStats,levelScale,unifiedBattleVersion}=require(path.join(dir,'config.js'));
 for(const card of allCards){
  const deck=[card,...allCards.filter(id=>id!==card).slice(0,7)];
  for(const level of [1,5,10]){
   const game=createBattle(70,'novice',deck,{[card]:level},unifiedBattleVersion);
   assert(applyCommand(game,{tick:0,kind:'reward',id:'physics',amount:6}));
   assert(applyCommand(game,{tick:0,kind:'deploy',card,x:110,y:440}));
   const expected=cardCombatStats(card,level,unifiedBattleVersion);
   if(cards[card].count)assert(game.units.every(unit=>unit.maxHp===expected.hp&&unit.level===level));
   else assert.equal(game.projectiles[0].damage,expected.damage);
   assert.equal(expected.damage,cards[card].damage*(1+.02*(level-1)));
   assert.equal(game.energy,10-cards[card].cost);
  }
  for(let old=1;old<=5;old++)assert.equal(levelScale(old),levelScale(old*2-1,unifiedBattleVersion));
 }
 const unified=createBattle(77,'professor',cardIds,{knight:10},unifiedBattleVersion);
 for(const command of commands){advanceBattle(unified,command.tick);assert(applyCommand(unified,command));}
 advanceBattle(unified,3600);
 assert.deepEqual(replayBattle(77,'professor',cardIds,{knight:10},commands,3600,unifiedBattleVersion),unified);
 const won=createBattle(1);won.towers.find(t=>t.side==='bot'&&t.kind==='king').hp=0;advanceBattle(won,1);assert.equal(won.result,'win');const lost=createBattle(1);lost.towers.find(t=>t.side==='player'&&t.kind==='king').hp=0;advanceBattle(lost,1);assert.equal(lost.result,'loss');const draw=createBattle(1);draw.botNextAt=99999;advanceBattle(draw,3600);assert.equal(draw.result,'draw');
 console.log('Royale engine checks passed: zero player regeneration, bounded/idempotent rewards, legal placement, energy spending, eight-card rotation, bridge routing, real combat, three bots, deterministic replay, win/loss/draw.');
}finally{await fs.rm(dir,{recursive:true,force:true});}
