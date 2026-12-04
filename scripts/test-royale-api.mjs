import assert from'node:assert/strict';import fs from'node:fs/promises';import os from'node:os';import path from'node:path';import{createRequire}from'node:module';import ts from'typescript';
const folder=await fs.mkdtemp(path.join(os.tmpdir(),'royale-api-')),require=createRequire(import.meta.url),originalNow=Date.now;let now=Date.now();Date.now=()=>now;
try{
 const names={'theory-bank':'src/lib/theory/theory-bank.ts','theory-model':'src/lib/theory/theory-model.ts','theory-score':'src/lib/theory/theory-score.ts','http':'src/lib/push/http.ts','config':'src/lib/royale/config.ts','engine':'src/lib/royale/engine.ts','tasks':'src/lib/royale/tasks.ts','progress':'src/lib/royale/progress.ts','leagues':'src/lib/royale/leagues.ts','learning':'src/lib/royale/learning.ts','analytics':'src/lib/command-center/analytics.ts','server':'src/lib/royale/server.ts','advancement':'src/lib/royale/advancement.ts','advancement-server':'src/lib/royale/advancement-server.ts','chest-ledger':'src/lib/royale/chest-ledger.ts','chests':'src/lib/royale/chests.ts','route':'src/app/api/royale/route.ts','access':'src/lib/command-center/access.ts','trainer':'src/lib/trainer-bank.ts','public':'src/lib/trainer-public.ts','grading':'src/lib/grading.ts','bank':'src/lib/published-trainer-server.ts'};
 const aliases={'firebase-admin':'admin','trainer-bank':'trainer','trainer-public':'public','published-trainer-server':'bank'};
 for(const [name,file]of Object.entries(names)){let source=(await fs.readFile(file,'utf8')).replace(/import ['"]server-only['"];?/g,'');source=source.replace(/(?<!['"])\bfrom\s*(['"])([^'"]+)\1/g,(_,quote,module)=>`from ${quote}${module.startsWith('node:')?module:module.endsWith('.json')?path.resolve(path.dirname(file),module):'./'+(aliases[path.basename(module)]||path.basename(module))}${quote}`);await fs.writeFile(path.join(folder,name+'.js'),ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText);}
 await fs.writeFile(path.join(folder,'admin.js'),`
 const records=new Map([['users/alice',{role:'student',status:'active'}],['users/bob',{role:'student',status:'active'}],['teacherStudents/one',{teacherId:'teacher',studentId:'alice',status:'active'}]]);exports.records=records;
 function snap(key){const data=records.get(key);return{id:key.split('/').at(-1),ref:ref(key),exists:records.has(key),data:()=>data?structuredClone(data):undefined,get:k=>data?.[k]};}
 function ref(key){return{key,get:async()=>snap(key),set:async(v,o)=>records.set(key,{...(o?.merge?records.get(key):{}),...structuredClone(v)}),collection:n=>collection(key+'/'+n)};}
 function collection(name){const filters=[];let cap=Infinity;return{where(k,op,v){filters.push([k,op,v]);return this;},limit(v){cap=v;return this;},doc:id=>ref(name+'/'+id),async get(){const docs=[...records.keys()].filter(key=>key.startsWith(name+'/')&&key.split('/').length===name.split('/').length+1&&filters.every(([k,,v])=>records.get(key)?.[k]===v)).slice(0,cap).map(snap);return{docs,empty:!docs.length,size:docs.length};}};}
 const db={doc:ref,collection,async runTransaction(fn){const ops=[];const result=await fn({async get(r){if(ops.length)throw Error('Firestore read after write');return snap(r.key);},set(r,v,o){ops.push(()=>records.set(r.key,{...(o?.merge?records.get(r.key):{}),...structuredClone(v)}));},create(r,v){if(records.has(r.key))throw Error('Already exists');ops.push(()=>records.set(r.key,structuredClone(v)));},update(r,v){ops.push(()=>records.set(r.key,{...records.get(r.key),...structuredClone(v)}));},delete(r){ops.push(()=>records.delete(r.key));}});ops.forEach(op=>op());return result;}};
 exports.getFirebaseAdmin=()=>({adminDb:db,adminAuth:{verifyIdToken:async token=>['teacher','alice','bob'].includes(token)?{uid:token,email:token==='teacher'?'e.galkin07@mail.ru':token+'@example.test'}:null}});
 `);
 const bankPath=path.join(folder,'bank.js');
 const api=require(path.join(folder,'route.js')),db=require(path.join(folder,'admin.js')).records,bank=require(bankPath),engine=require(path.join(folder,'engine.js'));
 assert.equal(bank.publishedTrainerQuestions.length,1970);
 const req=(method='GET',user=null,body=null,query='')=>new Request('https://example.test/api/royale'+query,{method,headers:{Origin:'https://example.test',...(user?{Authorization:'Bearer '+user}:{}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 async function call(user,body,status=200){const response=await api.POST(req('POST',user,body));assert.equal(response.status,status,await response.clone().text());return response.json();}
 const catalog=await(await api.GET(req('GET',null,null,'?view=catalog'))).json();assert.equal(catalog.questions.length,1871);assert(catalog.questions.every(q=>q.solution===null&&q.answer.type!=='manual'&&(q.answer.expected===''||q.answer.expected.length===0)));
 const dynamics=catalog.questions.filter(q=>q.id.startsWith('dyn_'));assert.equal(dynamics.length,16);assert.deepEqual([2,5,6].map(number=>dynamics.filter(q=>q.examNumber===number&&q.topics.includes('Динамика')).length),[0,8,8]);
 const kinematics=catalog.questions.filter(q=>q.id.startsWith('kin_'));
 assert.equal(kinematics.length,0);
 assert(catalog.questions.some(q=>q.topics.includes('Движение по окружности')));
 const conservation=catalog.questions.filter(q=>q.id.startsWith('cons_'));
 assert.deepEqual([3,5,6].map(number=>conservation.filter(q=>q.examNumber===number&&q.topics.includes('Законы сохранения')).length),[25,9,9]);
 const staticsHydrostatics = catalog.questions.filter(q => q.id.startsWith('sh_'));
 assert.deepEqual([4, 5, 6].map(number => staticsHydrostatics.filter(q => q.examNumber === number).length), [20, 12, 11]);
 assert.equal(staticsHydrostatics.filter(q => q.topics.includes('Статика')).length, 15);
 assert.equal(staticsHydrostatics.filter(q => q.topics.includes('Гидростатика')).length, 28);
 const oscillationsWaves = catalog.questions.filter(q => q.id.startsWith('ow_'));
 assert.deepEqual([4, 5, 6].map(number => oscillationsWaves.filter(q => q.examNumber === number).length), [20, 5, 7]);
 assert.equal(oscillationsWaves.filter(q => q.topics.includes('Механические колебания')).length, 24);
 assert.equal(oscillationsWaves.filter(q => q.topics.includes('Механические волны')).length, 8);
 const thermalPhenomena = catalog.questions.filter(q => q.id.startsWith('th_') && q.topics.includes('Тепловые явления'));
 assert.deepEqual([8, 9, 10].map(number => thermalPhenomena.filter(q => q.examNumber === number).length), [5, 5, 3]);
 const molecularKineticTheory = catalog.questions.filter(q => q.id.startsWith('mkt_') && q.topics.includes('Молекулярно-кинетическая теория'));
 assert.deepEqual([7, 9, 10].map(number => molecularKineticTheory.filter(q => q.examNumber === number).length), [21, 9, 8]);
 const quantumPhysics = catalog.questions.filter(q => q.id.startsWith('qnt_') && q.section === 'Квантовая физика');
 assert.deepEqual([16, 17].map(number => quantumPhysics.filter(q => q.examNumber === number).length), [24, 23]);
 const electromagneticInduction = catalog.questions.filter(q => q.id.startsWith('ind_') && q.section === 'Электродинамика');
 assert.deepEqual([12, 14, 15].map(number => electromagneticInduction.filter(q => q.examNumber === number).length), [14, 7, 2]);
 const magnetism = catalog.questions.filter(q => q.id.startsWith('mag_') && q.section === 'Электродинамика');
 assert.deepEqual([12, 14, 15].map(number => magnetism.filter(q => q.examNumber === number).length), [7, 2, 7]);
 const electricCurrent = catalog.questions.filter(q => q.id.startsWith('dc_') && q.section === 'Электродинамика');
 assert.deepEqual([11, 14, 15].map(number => electricCurrent.filter(q => q.examNumber === number).length), [21, 7, 9]);
 const optics = catalog.questions.filter(q => q.id.startsWith('opt_') && q.section === 'Электродинамика');
 assert.deepEqual([13, 14, 15].map(number => optics.filter(q => q.examNumber === number).length), [14, 4, 11]);
 const lcCircuit = catalog.questions.filter(q => q.id.startsWith('lc_') && q.section === 'Электродинамика');
 assert.deepEqual([13, 14, 15].map(number => lcCircuit.filter(q => q.examNumber === number).length), [11, 5, 7]);
 assert.equal(catalog.questions.filter(q => q.id.startsWith('ege18_')).length,150);
 assert(!catalog.questions.some(q => q.id.startsWith('th18_')));
 assert.equal((await api.GET(req())).status,401);await call('alice',{action:'teacher-balance',rewards:{easy:6,medium:6,hard:6},focusScale:.2},403);
 const first=await call('alice',{action:'start',difficulty:'physicist',arena:'academy',xp:999999});const id=first.match.id;await call('alice',{action:'start'},409);await call('bob',{action:'question',matchId:id,tick:0},403);
 const active=await(await api.GET(req('GET','alice',null,'?view=active'))).json();assert.equal(active.active.id,id);assert.equal(active.active.settings,undefined);
 const issued=await call('alice',{action:'question',matchId:id,tier:'easy',tick:0});const q=bank.publishedTrainerById.get(issued.question.id),wrong=q.answer.expected==='0'?'1':'0';const mistake=await call('alice',{action:'answer',matchId:id,challengeId:issued.challengeId,tick:0,answer:wrong});assert.equal(mistake.result.correct,false);assert.equal(mistake.receipt.amount,0);
 const repeatedWrong=await call('alice',{action:'answer',matchId:id,challengeId:issued.challengeId,tick:0,answer:wrong});assert.deepEqual(repeatedWrong.receipt,mistake.receipt);await call('alice',{action:'answer',matchId:id,challengeId:issued.challengeId,tick:0,answer:q.answer.expected},409);
 const second=await call('alice',{action:'question',matchId:id,tier:'easy',tick:0});assert.notEqual(second.question.id,q.id);const answer=bank.publishedTrainerById.get(second.question.id).answer.expected;now+=60000;const solved=await call('alice',{action:'answer',matchId:id,challengeId:second.challengeId,tick:0,answer});assert.equal(solved.result.correct,true);assert(solved.receipt.minTick>=600,'receipt cannot be backdated to tick zero after sixty seconds');
 now+=5000;assert.deepEqual((await call('alice',{action:'answer',matchId:id,challengeId:second.challengeId,tick:0,answer})).receipt,solved.receipt,'retries keep original receipt time');
 await call('alice',{action:'finish',matchId:id,endTick:600,forfeit:true,commands:[{kind:'reward',tick:0,id:solved.receipt.id,amount:solved.receipt.amount}]},403);
 const third=await call('alice',{action:'question',matchId:id,tier:'easy',tick:0});assert(third.syncTick>=solved.receipt.minTick);
 const forfeited=await call('alice',{action:'finish',matchId:id,endTick:600,forfeit:true,commands:[],win:true,xp:99999});assert.equal(forfeited.outcome,'loss');assert.equal(forfeited.profile.xp,0);assert.equal(forfeited.profile.coins,0);assert.equal(forfeited.rewarded,false);
 const again=await call('alice',{action:'finish',matchId:id,endTick:600,forfeit:true,commands:[]});assert.equal(again.profile.matches,1);assert.deepEqual(again.profile.history.at(-1).learning,forfeited.profile.history.at(-1).learning);assert.equal(again.profile.history.at(-1).learning.energy,0);assert.deepEqual(again.profile.history.at(-1).learning.missedIds,[q.id]);await call('alice',{action:'finish',matchId:id,endTick:601,forfeit:true,commands:[]},409);
 const previousBank=await call('alice',{action:'start'});
 db.set('royaleMatches/'+previousBank.match.id,{...db.get('royaleMatches/'+previousBank.match.id),bankVersion:'previous-release'});
 assert.equal((await (await api.GET(req('GET','alice',null,'?view=active'))).json()).active,null);
 const currentBank=await call('alice',{action:'start'});
 assert.notEqual(currentBank.match.id,previousBank.match.id);
 assert.equal(db.get('royaleMatches/'+previousBank.match.id).bankVersion,'previous-release');
 await call('alice',{action:'question',matchId:currentBank.match.id,examNumber:6.5,tick:0},400);
 const filtered=await call('alice',{action:'question',matchId:currentBank.match.id,examNumber:6,section:'Механика',topic:'Связь физических величин и формул',tick:0});
 assert.equal(filtered.question.examNumber,6);assert.match(filtered.question.id,/^dyn_e6_0[78]$/);
 await call('alice',{action:'abandon',matchId:currentBank.match.id});
 const stale=await call('alice',{action:'start'});db.set('royaleMatches/'+stale.match.id,{...db.get('royaleMatches/'+stale.match.id),version:999});await call('bob',{action:'abandon',matchId:stale.match.id},403);await call('alice',{action:'abandon',matchId:stale.match.id});assert(!db.has('royaleActive/alice'));
 const game=await call('alice',{action:'start',difficulty:'novice'}),challenge=await call('alice',{action:'question',matchId:game.match.id,tier:'easy',tick:0});now+=10000;const solution=bank.publishedTrainerById.get(challenge.question.id).answer.expected;const graded=await call('alice',{action:'answer',matchId:game.match.id,challengeId:challenge.challengeId,answer:solution,tick:200});const commands=[{kind:'reward',tick:200,id:graded.receipt.id,amount:graded.receipt.amount},{kind:'deploy',tick:200,card:'knight',x:110,y:440}];now+=190000;
 const expected=engine.replayBattle(game.match.seed,game.match.difficulty,game.match.deck,game.match.levels,commands,3600).result;
 const completed=await call('alice',{action:'finish',matchId:game.match.id,commands,endTick:3600,claimedOutcome:'win',coins:999999});assert.equal(completed.outcome,expected);assert(completed.rewarded);assert(completed.profile.coins<=25&&completed.profile.coins>=8);const xp=completed.profile.xp;assert.equal((await call('alice',{action:'finish',matchId:game.match.id,commands,endTick:3600})).profile.xp,xp);
 await call('alice',{action:'upgrade',card:'knight',coins:99999},400);await call('alice',{action:'deck',deck:Array(8).fill('knight')},400);
 const beforeUpgrade=db.get('royaleProfiles/alice');db.set('royaleProfiles/alice',{...beforeUpgrade,coins:100});const upgradeId=crypto.randomUUID();const upgraded=await call('alice',{action:'upgrade',card:'knight',operationId:upgradeId});assert.equal(upgraded.profile.levels.knight,2);assert.equal(upgraded.profile.coins,60);const repeatUpgrade=await call('alice',{action:'upgrade',card:'knight',operationId:upgradeId});assert.equal(repeatUpgrade.profile.levels.knight,2);assert.equal(repeatUpgrade.profile.coins,60);await call('alice',{action:'upgrade',card:'archers',operationId:upgradeId},409);
 assert.equal(completed.profile.history.at(-1).xp,xp);assert.equal(completed.profile.history.at(-1).learning.energy,graded.receipt.amount);assert(completed.profile.solvedQuestionIds.includes(challenge.question.id));
 await call('alice',{action:'deck',deck:['meteor','archers','giant','skeletons','dragon','mage','fireball','guardians']},400);
 await call('alice',{action:'upgrade',card:'meteor',operationId:crypto.randomUUID()},400);
 const newGame=await call('alice',{action:'start'});const unseen=await call('alice',{action:'question',matchId:newGame.match.id,tick:0,newOnly:true,section:'Механика'});assert.notEqual(unseen.question.id,challenge.question.id);assert.equal(unseen.question.section,'Механика');await call('alice',{action:'abandon',matchId:newGame.match.id});
 const topic=catalog.topics[0];await call('teacher',{action:'teacher-student',studentId:'bob',topics:[topic],difficulty:'novice'},403);await call('teacher',{action:'teacher-student',studentId:'alice',topics:[topic],difficulty:'novice'});await call('teacher',{action:'teacher-question',questionId:q.id,enabled:false,tier:'hard'});assert(db.get('royaleSettings/global').disabled.includes(q.id));await call('teacher',{action:'teacher-balance',rewards:{easy:0,medium:4,hard:6},focusScale:.2},400);
 const other=await api.GET(req('GET','bob',null,'?student=alice'));assert.equal(other.status,403);
 const item=bank.publishedTrainerCatalog.find(entry=>entry.topics.length);
 db.set('preparationAttempts/learner-a',{id:'a',studentId:'alice',taskId:item.id,taskVersion:item.version,submittedAt:new Date(originalNow()-1000).toISOString(),evaluationStatus:'evaluated',correct:true,answer:'private',source:'server'});
 db.set('preparationAttempts/learner-b',{id:'b',studentId:'bob',taskId:item.id,taskVersion:item.version,submittedAt:new Date(originalNow()-500).toISOString(),evaluationStatus:'evaluated',correct:false,answer:'private',source:'server'});
 assert.equal((await api.GET(req('GET',null,null,'?view=learning'))).status,401);
 const learning=async(user,query='')=>(await api.GET(req('GET',user,null,'?view=learning'+query))).json();
 const aliceLearning=await learning('alice'),bobLearning=await learning('bob','&student=alice');
 assert.deepEqual([aliceLearning.attempts,aliceLearning.solved,aliceLearning.accuracy],[1,1,100]);
 assert.deepEqual([bobLearning.attempts,bobLearning.solved,bobLearning.accuracy],[1,0,0]);
 assert(!JSON.stringify(aliceLearning).includes('private'));

 const priorSwitch=process.env.ROYALE_CHESTS_ENABLED;
 try {
  delete process.env.ROYALE_CHESTS_ENABLED;
  assert.deepEqual(await (await api.GET(req('GET','alice',null,'?view=chests'))).json(),{enabled:false});
  await call('alice',{action:'chest-open',chestId:'silver-1'},404);
  process.env.ROYALE_CHESTS_ENABLED='true';
  assert.equal((await api.GET(req('GET',null,null,'?view=chests'))).status,401);
  assert.equal((await api.GET(req('GET','alice',null,'?view=chests'))).status,200);
  await call('alice',{action:'chest-open',chestId:'silver-1',coins:1000000},404);
  await call('alice',{action:'chest-open',chestId:'silver-1/another-user'},400);
  const {earnMatchChests}=require(path.join(folder,'chest-ledger.js'));
  const {normalizeProfile}=require(path.join(folder,'progress.js'));
  const store=require(path.join(folder,'admin.js')).getFirebaseAdmin().adminDb;
  const before=normalizeProfile(db.get('royaleProfiles/alice'));
  const sameTopic=Array.from({length:10},(_,i)=>({questionId:'new-'+i,correct:true,topics:['Механика']}));
  const after={...before,trophies:300};
  await store.runTransaction(tx=>earnMatchChests(store,tx,'alice','test-win',before,after,true,sameTopic,['Механика'],now));
  const readChests=async(user)=>(await (await api.GET(req('GET',user,null,'?view=chests'))).json()).inventory;
  assert.deepEqual(Object.values((await readChests('alice')).slots).map(slot=>slot.count),[1,1,1,1]);
  assert.deepEqual(Object.values((await readChests('bob')).slots).map(slot=>slot.count),[0,0,0,0]);
  await call('bob',{action:'chest-open',chestId:'silver-1'},404);
  for(const [tier,coins,xp] of [['silver',50,20],['gold',150,50],['magic',300,100],['legendary',500,250]]){
   const snapshot=db.get('royaleProfiles/alice');
   const claim=await call('alice',{action:'chest-open',chestId:tier+'-1',coins:999999,xp:999999});
   assert.equal(claim.profile.coins,snapshot.coins+coins);
   assert.equal(claim.profile.xp,snapshot.xp+xp);
   assert.equal(claim.inventory.slots[tier].count,0);
   now+=5000;
   const retry=await call('alice',{action:'chest-open',chestId:tier+'-1'});
   assert.equal(retry.replay,true);
   assert.deepEqual(retry.event,claim.event);
   assert.deepEqual(retry.profile,claim.profile);
  }
  await store.runTransaction(tx=>earnMatchChests(store,tx,'alice','league-reentry',before,after,false,sameTopic,['Механика'],now));
  assert.deepEqual(Object.values((await readChests('alice')).slots).map(slot=>slot.count),[0,0,0,0]);
  const wrongFirst=Array.from({length:7},(_,i)=>({questionId:'wrong-first-'+i,correct:i>=2,topics:['Оптика']}));
  await store.runTransaction(tx=>earnMatchChests(store,tx,'bob','test-accuracy',normalizeProfile(undefined),normalizeProfile(undefined),false,wrongFirst,['Оптика'],now));
  await store.runTransaction(tx=>earnMatchChests(store,tx,'bob','retry-wrong',normalizeProfile(undefined),normalizeProfile(undefined),false,wrongFirst.map(a=>({...a,correct:true})),['Оптика'],now));
  assert.equal((await readChests('bob')).slots.magic.count,0);
 }finally{
  if(priorSwitch===undefined)delete process.env.ROYALE_CHESTS_ENABLED;else process.env.ROYALE_CHESTS_ENABLED=priorSwitch;
 }

 const savedProgressionSwitch=process.env.ROYALE_PROGRESSION_V1;
 const savedChestsSwitch=process.env.ROYALE_CHESTS_ENABLED;
 try {
  delete process.env.ROYALE_PROGRESSION_V1;
  await call('alice',{action:'progression-upgrade',card:'knight',expectedLevel:1,operationId:crypto.randomUUID()},404);
  process.env.ROYALE_PROGRESSION_V1='true';
  process.env.ROYALE_CHESTS_ENABLED='true';
  const userProfile=async(user)=>(await (await api.GET(req('GET',user))).json()).profile;
  const before=await userProfile('alice');
  assert.equal(before.advancement.levels.knight,1);
  assert.equal(before.advancement.points,0);
  await call('alice',{action:'progression-upgrade',card:'knight',expectedLevel:1,operationId:crypto.randomUUID(),price:0},409);
  await call('alice',{action:'progression-style',frame:'legend',title:'legend'},403);
  const event={id:'legendary-2',tier:'legendary',source:{type:'league',milestone:'Легенда Physics Royale',matchId:'synthetic'},earnedAt:now,openedAt:null,reward:{coins:500,xp:250}};
  db.set('royaleChestLedgers/alice/events/legendary-2',event);
  const ledger=db.get('royaleChestLedgers/alice');
  db.set('royaleChestLedgers/alice',{...ledger,earned:{...ledger.earned,legendary:2}});
  const receipt=await call('alice',{action:'chest-open',chestId:event.id,points:10000});
  assert.deepEqual(receipt.event.reward,{coins:500,xp:250,points:50,frame:'legend',title:'legend'});
  assert.equal(receipt.profile.advancement.points,50);
  assert.equal((await call('alice',{action:'chest-open',chestId:event.id})).profile.advancement.points,50);
  assert.equal((await call('alice',{action:'chest-open',chestId:'legendary-1'})).event.reward.points,undefined);
  await call('bob',{action:'progression-style',frame:'legend'},403);
  const styled=await call('alice',{action:'progression-style',frame:'legend',title:'legend'});
  assert.equal(styled.profile.advancement.frame,'legend');
  assert.equal((await userProfile('alice')).advancement.title,'legend');
  const op={action:'progression-upgrade',card:'knight',expectedLevel:1,operationId:crypto.randomUUID()};
  const upgraded=await call('alice',op);
  assert.equal(upgraded.profile.advancement.levels.knight,2);
  assert.equal(upgraded.profile.advancement.points,40);
  assert.equal(upgraded.profile.levels.knight,before.levels.knight);
  assert.equal(upgraded.profile.coins,styled.profile.coins);
  assert.equal((await call('alice',op)).replay,true);
  await call('alice',{...op,operationId:crypto.randomUUID()},409);
  await call('alice',{...op,card:'archers'},409);
  const maxed={...upgraded.profile.advancement,levels:{...upgraded.profile.advancement.levels,knight:10}};
  db.set('royaleProfiles/alice',{...upgraded.profile,advancement:maxed});
  await call('alice',{...op,expectedLevel:10,operationId:crypto.randomUUID()},409);
  console.log('Progression API: legacy compatibility, one-time points, cosmetic ownership, server-defined price, capped levels and unchanged battle levels.');
 } finally {
  if(savedProgressionSwitch===undefined)delete process.env.ROYALE_PROGRESSION_V1;else process.env.ROYALE_PROGRESSION_V1=savedProgressionSwitch;
  if(savedChestsSwitch===undefined)delete process.env.ROYALE_CHESTS_ENABLED;else process.env.ROYALE_CHESTS_ENABLED=savedChestsSwitch;
 }
 const v2Flag=process.env.ROYALE_PROGRESSION_V2;
 try {
  delete process.env.ROYALE_PROGRESSION_V2;
  const legacy=await call('alice',{action:'start'});
  assert.equal(legacy.match.version,2);
  const oldProfile=db.get('royaleProfiles/alice');
  db.set('royaleProfiles/alice',{...oldProfile,levels:{...oldProfile.levels,knight:5,archers:2},advancement:{points:150,levels:{knight:7,archers:7},frames:['gold'],titles:['expert'],frame:'gold',title:'expert'}});
  process.env.ROYALE_PROGRESSION_V2='true';
  const read=async()=>await (await api.GET(req('GET','alice'))).json();
  const active=(await (await api.GET(req('GET','alice',null,'?view=active'))).json()).active;
  assert.equal(active.version,2);
  await call('alice',{action:'abandon',matchId:legacy.match.id});
  const profile=(await read()).profile;
  assert.deepEqual([profile.advancement.levels.knight,profile.advancement.levels.archers],[9,7]);
  assert.equal(profile.advancement.points,150);
  assert.equal(profile.advancement.frame,'gold');
  await call('alice',{action:'upgrade',card:'knight',operationId:crypto.randomUUID()},409);
  const upgraded=await call('alice',{action:'progression-upgrade',card:'knight',expectedLevel:9,operationId:crypto.randomUUID(),price:1,level:600});
  assert.equal(upgraded.profile.advancement.points,5);
  assert.equal(upgraded.profile.advancement.levels.knight,10);
  assert.equal(upgraded.profile.coins,profile.coins);
  const live=await call('alice',{action:'start',levels:{knight:500},version:2});
  assert.equal(live.match.version,3);
  assert.deepEqual(live.match.levels,upgraded.profile.advancement.levels);
  await call('bob',{action:'finish',matchId:live.match.id,commands:[],endTick:0,forfeit:true},403);
  const stored=db.get('royaleProfiles/alice');
  assert.equal(stored.levels.knight,5);
  assert.equal(stored.advancement.unified,true);
  await call('alice',{action:'abandon',matchId:live.match.id});
  await call('alice',{action:'start'});
  assert.deepEqual(db.get('royaleProfiles/alice'),stored);
  await call('alice',{action:'progression-upgrade',card:'knight',expectedLevel:10,operationId:crypto.randomUUID()},409);
  console.log('Unified progression: legacy match version retained, mixed ranks, V2 server price and max level, snapshot isolation and idempotent migration.');
 } finally {
  if(v2Flag===undefined)delete process.env.ROYALE_PROGRESSION_V2;else process.env.ROYALE_PROGRESSION_V2=v2Flag;
 }
 console.log('Royale API checks passed: real 1871-task production catalog, concealed answer keys, role/owner boundaries, server grading, no reward on wrong/repeated answers, receipt chronology and retries, replay-derived outcomes, no forfeit farming, idempotent awards, stale active-match recovery, upgrade/deck constraints, teacher settings and student isolation. Firebase I/O mocked.');
}finally{Date.now=originalNow;await fs.rm(folder,{recursive:true,force:true});}
