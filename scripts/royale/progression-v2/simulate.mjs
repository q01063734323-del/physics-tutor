import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import ts from 'typescript';

const temp = await mkdtemp(join(tmpdir(), 'royale-v2-simulation-'));
const require = createRequire(import.meta.url);
try {
  for (const name of ['config','engine']) {
    const source = await readFile(new URL('../../../src/lib/royale/' + name + '.ts', import.meta.url), 'utf8');
    const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
    await writeFile(join(temp, name + '.js'), outputText);
  }
  const { cardIds, cards, starterDeck, isSpell, balance, unifiedBattleVersion } = require(join(temp, 'config.js'));
  const { createBattle, advanceBattle, applyCommand, canPlace } = require(join(temp, 'engine.js'));
  const decks = {
    starter: starterDeck,
    air: ['dragon','frost','sentinel','spears','mage','meteor','rider','hunters'],
    defence: ['ballista','ember','knight','guardians','archers','fireball','giant','skeletons'],
  };
  const schedules = {
    none: { interval: 400, amount: 0 },
    scarce: { interval: 640, amount: 2 },
    steady: { interval: 440, amount: 4 },
    strong: { interval: 360, amount: 6 },
  };
  const modes = {
    legacy1: [balance.version, () => 1],
    legacy3: [balance.version, () => 3],
    legacy5: [balance.version, () => 5],
    legacyMixed: [balance.version, index => index % 5 + 1],
    unified1: [unifiedBattleVersion, () => 1],
    unified5: [unifiedBattleVersion, () => 5],
    unified9: [unifiedBattleVersion, () => 9],
    unified10: [unifiedBattleVersion, () => 10],
    unifiedMixed: [unifiedBattleVersion, index => (index * 2) % 10 + 1],
  };
  const strategies = ['push','pressure','counter'];
  const difficulties = ['novice','physicist','professor'];
  const tally = [];
  const cardDeployments = Object.fromEntries(cardIds.map(id => [id, 0]));
  const seedCount = 18;
  function play(game, strategy) {
    const threat = game.units.filter(u => u.side === 'bot' && u.y > 285).sort((a,b) => b.y - a.y)[0];
    const towers = game.towers.filter(t => t.side === 'bot' && t.hp > 0);
    const target = strategy === 'pressure' ? towers.sort((a,b) => a.hp - b.hp)[0] : towers.find(t => t.x === 110) || towers[0];
    if (!target) return;
    const lane = strategy === 'counter' && threat ? (threat.x < 210 ? 110 : 310) : target.x < 210 ? 110 : 310;
    const hand = game.hand.filter(id => cards[id].cost <= game.energy);
    const score = id => {
      const c = cards[id];
      if (strategy === 'pressure') return 9 - c.cost + (c.speed || 0) / 30 + (isSpell(id) && target.hp < 400 ? 6 : 0);
      if (strategy === 'counter') {
        return (threat ? (c.targets === 'all' && cards[threat.card].flying ? 8 : 0) +
          (c.building ? 6 : 0) + (c.slow ? 3 : 0) + c.damage / 80 : c.hp / 160) - c.cost / 4;
      }
      return c.hp / 180 + (game.units.some(u => u.side === 'player' && cards[u.card].hp >= 600) && c.range > 60 ? 5 : 0);
    };
    hand.sort((a,b) => score(b) - score(a));
    for (const id of hand) {
      const x = isSpell(id) ? target.x : lane;
      const y = isSpell(id) ? target.y : strategy === 'counter'&&threat ? 465 : 416;
      if (canPlace(game,id,x,y) && applyCommand(game,{tick:game.tick,kind:'deploy',card:id,x,y})) return;
    }
  }
  for (const [mode,[version,level]] of Object.entries(modes)) {
    for (const [deckName,deck] of Object.entries(decks)) for (const strategy of strategies) for (const difficulty of difficulties) {
      for (const [answers,{interval,amount}] of Object.entries(schedules)) {
        const row = {mode,deck:deckName,strategy,difficulty,answers,win:0,loss:0,draw:0,totalTicks:0};
        const levels = Object.fromEntries(deck.map((id,index) => [id,level(index)]));
        for (let seed=1; seed<=seedCount; seed++) {
          const game = createBattle(seed*7919,difficulty,deck,levels,version);
          for (let tick=0; tick<=balance.matchSeconds*20 && !game.result; tick+=20) {
            advanceBattle(game,tick);
            if (game.result) break;
            if (amount && tick%interval===0) assert(applyCommand(game,{tick,kind:'reward',id:'answer-'+tick,amount}));
            play(game,strategy);
          }
          assert(game.result);
          row[game.result]++;
          row.totalTicks += game.tick;
          for (const [id,count] of Object.entries(game.played)) cardDeployments[id] += count;
        }
        tally.push(row);
      }
    }
  }
  assert(Object.values(cardDeployments).every(count => count>0));
  const result = { seedCount, totals: tally.length*seedCount, decks, schedules, cardDeployments, tally };
  if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify(result,null,2));
  else console.log(JSON.stringify(result));
} finally {
  await rm(temp,{recursive:true,force:true});
}
