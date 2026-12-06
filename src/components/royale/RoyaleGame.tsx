'use client';
import {battleCues} from '@/lib/royale/battle-cues';
import{useCallback,useEffect,useLayoutEffect,useRef,useState,type PointerEvent,type ButtonHTMLAttributes}from'react';import type{User}from'firebase/auth';
import{resumeTiming}from'@/lib/royale/timeline';
import{balance,cards,arenas,characterLevel,unifiedBattleVersion,type CardId,type RoyaleSettings,type Tier}from'@/lib/royale/config';import{createBattle,applyCommand,advanceBattle,replayBattle,canPlace,stepBattle,type GameCommand}from'@/lib/royale/engine';
import{royaleRequest}from'@/lib/royale/client';import{normalizeProfile,rewardMatch,type RoyaleProfile,type VerifiedAnswer}from'@/lib/royale/progress';import{updateLocalRecord,writeLocalRecord}from'@/lib/blitz/storage';import type{BattleView}from'@/lib/royale/presentation';import type{RoyaleSound}from'@/lib/royale/sound';import type{TrainerCheckResult}from'@/lib/trainer-public';
import type{GameTask,IssuedTask,MatchDescriptor,SavedRun}from'./types';import s from'./Royale.module.css';import{FrameMeter,arenaQuality,initialAutoQuality,stepDownQuality}from'@/lib/royale/quality';import{PreferenceFields,type Preferences}from'./RoyalePreferences';
import {CardArtwork} from './CardArtwork';
import {BattleDeck,BattleHeader} from './BattleHud';
import v from './ObservatoryHud.module.css';
import typeStyle from './RoyaleTypography.module.css';
import {defaultBattleTypography} from '@/lib/royale/typography';
import { BattleIcon } from './RoyaleBattleIcon';
import { RoyaleTaskPanel } from './RoyaleTaskPanel';
import { BattleEnergyBurst } from './BattleEnergyBurst';
import b from './RoyaleBattle.module.css';
import {KingdomResult} from './KingdomResult';
import {KingdomDialog} from './KingdomDialog';
import k from './Kingdom.module.css';
import {learningRecap,type LearningRecap} from '@/lib/royale/learning';
type Finish={profile:RoyaleProfile;outcome:'win'|'loss'|'draw';rewarded:boolean};
type Props={audio:RoyaleSound;preferences:Preferences;updatePreferences:(patch:Partial<Preferences>)=>void;user:User|null;match:MatchDescriptor;draft:SavedRun|null;catalog:GameTask[];settings:RoyaleSettings;profile:RoyaleProfile;storageKey:string;profileKey:string;onProfile:(profile:RoyaleProfile)=>void;onReturn:(tab?:'stats'|'progress')=>void;onRematch:()=>void;onDeck:()=>void};
function bootBattle(match:MatchDescriptor,draft:SavedRun|null,targetTick=0){const state=draft?replayBattle(match.seed,match.difficulty,match.deck,match.levels,draft.commands,draft.tick,match.version):createBattle(match.seed,match.difficulty,match.deck,match.levels,match.version);if(draft?.forfeit)state.result='loss';if(!state.result&&targetTick>state.tick)advanceBattle(state,targetTick);return state;}
export function RoyaleGame({audio,preferences,updatePreferences,user,match,draft,catalog,settings,profile,storageKey,profileKey,onProfile,onReturn,onRematch,onDeck}:Props){
 const paused=useRef(false);
 const drag=useRef<{id:number;card:CardId;x:number;y:number;started:boolean}|null>(null);
 const dragGhost=useRef<HTMLDivElement>(null), suppressClick=useRef(false);
 const [dragging,setDragging]=useState<{card:CardId;x:number;y:number}|null>(null);

 const [viewLoading,setViewLoading]=useState<number|null>(null),[placementPending,setPlacementPending]=useState(false);
 const [graphicsFailure,setGraphicsFailure]=useState(false),[viewRevision,setViewRevision]=useState(0);
 const viewRef=useRef<BattleView|null>(null);
 const autoQuality=useRef<'high'|'medium'|'low'>('high');
 const [timing]=useState(()=>draft?resumeTiming(draft,match.focusScale,Date.now()):{tick:0,focusRemaining:balance.focusBudgetSeconds,questionFocus:0});
 const battleRef=useRef<ReturnType<typeof createBattle>|null>(null);if(battleRef.current===null)battleRef.current=bootBattle(match,draft,timing.tick);
 const arenaFeedback=useRef<{energy:number}|undefined>(undefined),pendingArenaFeedback=useRef<{energy:number}|undefined>(undefined);
 const commands=useRef<GameCommand[]>(draft?.commands||[]),used=useRef<string[]>(draft?.used||[]),answers=useRef<VerifiedAnswer[]>(draft?.answers||[]),focusRemaining=useRef(timing.focusRemaining),questionFocus=useRef(timing.questionFocus),focusActive=useRef(false),taskRef=useRef<IssuedTask|null>(draft?.task||null),feedbackRef=useRef<TrainerCheckResult|null>(draft?.feedback||null),typedRef=useRef(draft?.typedAnswer||''),selectedRef=useRef<CardId|null>(null),pendingStorage=useRef<Promise<unknown>>(Promise.resolve()),forfeit=useRef(Boolean(draft?.forfeit)),finishedOnce=useRef(false),committed=useRef(false),alive=useRef(false),cursor=useRef({x:110,y:450}),canvas=useRef<HTMLCanvasElement>(null),healthCanvas=useRef<HTMLCanvasElement>(null),playFrame=useRef<HTMLDivElement>(null),scoreboard=useRef<HTMLDivElement>(null),persist=useRef<()=>void>(()=>undefined);
 const preferencesRef=useRef(preferences);useEffect(()=>{preferencesRef.current=preferences;},[preferences]);
 const [audioOpen,setAudioOpen]=useState(false),[performanceStats,setPerformanceStats]=useState({fps:0,frameMs:0,renderMs:0,low:false,calls:0,triangles:0,geometries:0,textures:0});
 const [hud,setHud]=useState(()=>{const state=bootBattle(match,draft,timing.tick);return{tick:state.tick,energy:state.energy,hand:[...state.hand],result:state.result,slow:false,focus:timing.focusRemaining,questionFocus:timing.questionFocus,catchingUp:false,forfeit:Boolean(draft?.forfeit),scorePlayer:state.towers.filter(t=>t.side==='bot'&&t.hp<=0).length,scoreBot:state.towers.filter(t=>t.side==='player'&&t.hp<=0).length};}),[selected,setSelected]=useState<CardId|null>(null),[panel,setPanel]=useState(false),[confirmQuit,setConfirmQuit]=useState(false),[task,setTask]=useState<IssuedTask|null>(draft?.task||null),[feedback,setFeedback]=useState<TrainerCheckResult|null>(draft?.feedback||null),[input,setInput]=useState(draft?.typedAnswer||''),[taskBusy,setTaskBusy]=useState(false),[message,setMessage]=useState(''),[tier,setTier]=useState<Tier|'all'>('all'),[topic,setTopic]=useState('all'),[section,setSection]=useState('all'),[examNumber,setExamNumber]=useState<number|null>(null),[newOnly,setNewOnly]=useState(false),[earned,setEarned]=useState(0),[finishResult,setFinishResult]=useState<Finish|null>(null),[saving,setSaving]=useState(false),[finishError,setFinishError]=useState('');
 const gameRoot = useRef<HTMLElement>(null);
 const energyRef = useRef<HTMLDivElement>(null);
 const rewardRef = useRef<HTMLDivElement>(null);
 const taskTrigger = useRef<HTMLElement | null>(null);
 const [mobile, setMobile] = useState(false);
 const [statsOpen, setStatsOpen] = useState(false);
 const [fullscreen, setFullscreen] = useState(false);
 const [theater, setTheater] = useState(false);
 const lessonOpen = panel && !hud.result;
 const lessonOpenRef=useRef(false);
 useLayoutEffect(()=>{lessonOpenRef.current=lessonOpen;},[lessonOpen]);
 const [localRecap,setLocalRecap]=useState<LearningRecap|null>(null);
 const [answerHistory, setAnswerHistory] = useState<VerifiedAnswer[]>(() => draft?.answers || []);
 const answerSummary = { total: answerHistory.length, correct: answerHistory.filter(answer => answer.correct).length };
 useEffect(() => {
  const query = matchMedia('(max-width: 760px), (max-width: 920px) and (max-height: 530px)');
  const update = () => setMobile(query.matches);
  update();
  query.addEventListener('change', update);
  return () => query.removeEventListener('change', update);
 }, []);
 useEffect(() => {
  const update = () => setFullscreen(Boolean(gameRoot.current && document.fullscreenElement === gameRoot.current));
  document.addEventListener('fullscreenchange', update);
  return () => document.removeEventListener('fullscreenchange', update);
 }, []);
 useEffect(() => {
  const root = gameRoot.current;
  const viewport = window.visualViewport;
  if (!root || !viewport || !mobile || !lessonOpen) return;
  const resize = () => {
   root.style.setProperty('--lesson-height', `${viewport.height}px`);
   root.style.setProperty('--lesson-top', `${viewport.offsetTop}px`);
  };
  resize();
  viewport.addEventListener('resize', resize);
  viewport.addEventListener('scroll', resize);
  return () => {
   viewport.removeEventListener('resize', resize);
   viewport.removeEventListener('scroll', resize);
   root.style.removeProperty('--lesson-height');
   root.style.removeProperty('--lesson-top');
  };
 }, [mobile, lessonOpen]);
 async function toggleFullscreen() {
  if (theater) { setTheater(false); return; }
  if (document.fullscreenElement === gameRoot.current) {
   await document.exitFullscreen();
   return;
  }
  try {
   if (gameRoot.current?.requestFullscreen) {
    await gameRoot.current.requestFullscreen();
    return;
   }
  } catch { /* Use the browser viewport when full screen is unavailable. */ }
  setTheater(true);
 }
 useEffect(() => {
  if (!theater) return;
  const exit = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented) setTheater(false); };
  window.addEventListener('keydown', exit);
  return () => window.removeEventListener('keydown', exit);
 }, [theater]);
 useEffect(()=>{if(!message||panel)return;const timer=setTimeout(()=>setMessage(current=>current===message?'':current),5000);return()=>clearTimeout(timer);},[message,panel]);
 const arena=arenas.find(a=>a.id===match.arena)||arenas[0];
 const snapshot=useCallback(():SavedRun=>({match,commands:[...commands.current],tick:battleRef.current!.tick,savedAt:Date.now(),focusActive:focusActive.current,focusRemaining:focusRemaining.current,questionFocus:questionFocus.current,used:[...used.current],answers:[...answers.current],task:taskRef.current,feedback:feedbackRef.current,typedAnswer:typedRef.current,forfeit:forfeit.current}),[match]);
 const store=useCallback(()=>{if(committed.current)return Promise.resolve();const record=snapshot();const next=pendingStorage.current.catch(()=>undefined).then(()=>writeLocalRecord(storageKey,record));pendingStorage.current=next;void next.catch(()=>{if(alive.current)setMessage('Локальное сохранение недоступно. Не закрывайте вкладку до сохранения результата.');});return next;},[snapshot,storageKey]);
 useEffect(()=>{persist.current=()=>{void store();};},[store]);

 useEffect(()=>{
  const element=canvas.current;
  const overlay=healthCanvas.current;
  const framing=playFrame.current;
  if(!element||!overlay||!framing||hud.result)return;
  let cancelled=false,created:BattleView|null=null,observer:ResizeObserver|undefined;
  const capabilities=navigator as Navigator & {deviceMemory?:number};
  autoQuality.current=viewRevision?'low':initialAutoQuality(window.innerWidth,navigator.hardwareConcurrency||8,capabilities.deviceMemory);
  const preference=arenaQuality(preferencesRef.current.quality);
  const initial=viewRevision?'low':preference==='auto'?autoQuality.current:preference;
  const fail=()=>{if(!cancelled){viewRef.current=null;setViewLoading(null);setGraphicsFailure(true);}};
  const report=(message:string)=>{if(!cancelled){if(message.includes('WebGL'))fail();else setMessage(message);}};
  queueMicrotask(()=>{if(!cancelled)setViewLoading(0);});
  void import('@/lib/royale/three/renderer').then(module=>{
   if(cancelled)return;
   const {hand,botHand,units}=battleRef.current!;
   const startingFigures=[...hand,...botHand,...units.map(unit=>unit.card)];
   const displayFont=getComputedStyle(element).getPropertyValue('--font-display').trim();
   const healthFont=displayFont ? `${displayFont}, sans-serif` : undefined;
   const view=module.create3DView(element,overlay,match.arena,report,(ready,total)=>{
    if(!cancelled)setViewLoading((initial==='low'||ready===total)?null:Math.round(ready/total*100));
   },initial,startingFigures,healthFont,{initialUltra:!viewRevision&&preferencesRef.current.quality==='ultra',direction:'royal',continuousSky:true,revisedHealth:true,responsiveWorld:true});
   created=view;viewRef.current=view;
   const score=scoreboard.current;
   const topBar=score?.parentElement;
   const resize=()=>{
    const box=element.getBoundingClientRect();
    const scoreBottom=score ? score.getBoundingClientRect().bottom-box.top : 0;
    // Keep clearance while the header slides into its final position.
    const slide=topBar ? Math.max(0, -Number.parseFloat(getComputedStyle(topBar).translate.split(' ').at(1) ?? '0')) : 0;
    const safeTop=score ? scoreBottom+slide+9 : 0;
    const play=framing.getBoundingClientRect();
    view.resize(box.width,box.height,Math.min(devicePixelRatio||1,2),safeTop,{
     left:play.left-box.left,top:play.top-box.top,width:play.width,height:play.height,
    });
   };
   resize();observer=new ResizeObserver(resize);observer.observe(element);observer.observe(framing);
   if(score)observer.observe(score);
   // Low starts with the lightweight arena and does not run the preload progress callbacks.
   if(initial==='low')setViewLoading(null);
  }).catch(fail);
  return()=>{cancelled=true;observer?.disconnect();if(viewRef.current===created)viewRef.current=null;created?.dispose();};
 },[audio,viewRevision,match.arena,hud.result]);
 useEffect(()=>{const battle=battleRef.current!;alive.current=true;window.scrollTo({top:0,left:0});const previous=new Map<number,{x:number;y:number;travelled:number}>();let frame=0,last=performance.now(),accumulator=0,lastHud=0,lastEffect=0,lastDraw=0,lastMeasure=0,renderCost=0,draws=0,endedAt=0;const meter=new FrameMeter();let qualityMode=preferencesRef.current.quality,qualityLow=qualityMode==='low',slowWindows=0;let audible=true;const emit=battleCues(battle,cue=>{if(audible)audio.battle(cue);},()=>{if(audible)audio.play('countdown');});audio.prepareBattle([...battle.hand,...battle.botHand,...battle.queue,...battle.botQueue]);audio.play('start');const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const loop=(now:number)=>{if(qualityMode!==preferencesRef.current.quality){qualityMode=preferencesRef.current.quality;slowWindows=0;meter.reset();}const resolvedQuality=qualityMode==='auto'?autoQuality.current:arenaQuality(qualityMode);qualityLow=resolvedQuality==='low';const delta=paused.current?0:Math.max(0,now-last);last=now;let slowed=0;if(focusActive.current&&focusRemaining.current>0&&questionFocus.current<balance.focusPerQuestionSeconds&&!battle.result){slowed=Math.min(delta,focusRemaining.current*1000,(balance.focusPerQuestionSeconds-questionFocus.current)*1000);focusRemaining.current-=slowed/1000;questionFocus.current+=slowed/1000;}accumulator+=slowed*match.focusScale+(delta-slowed);let steps=0;
   audible=accumulator<300;
   if(!paused.current&&!battle.result)emit(battle);
   while(accumulator>=balance.tickMs&&steps++<32&&!battle.result){previous.clear();for(const unit of battle.units)previous.set(unit.id,{x:unit.x,y:unit.y,travelled:unit.travelled});stepBattle(battle);emit(battle);accumulator-=balance.tickMs;}
   if(battle.result&&!endedAt)endedAt=now;
   const finishTicks=endedAt?(now-endedAt)/balance.tickMs:0;
   const finishing=endedAt>0&&!reduced&&!preferencesRef.current.reducedEffects&&!forfeit.current&&
    (battle.result==='win'||battle.towers.some(t=>t.hp<=0&&battle.tick-t.hitAt<3))&&finishTicks<15;
   if(viewRef.current&&(!qualityLow||now-lastDraw>=32||battle.result)){const renderStarted=performance.now();if(lastDraw)meter.push(now-lastDraw);lastDraw=now;try{viewRef.current.render({battle,selected:selectedRef.current,alpha:Math.min(1,accumulator/balance.tickMs),previous,reducedMotion:reduced,cursor:selectedRef.current?cursor.current:undefined,quality:resolvedQuality,ultraEffects:qualityMode==='ultra',quietEffects:preferencesRef.current.reducedEffects||lessonOpenRef.current,observatoryFeedback:arenaFeedback.current,distantWorld:preferencesRef.current.distantWorld,finishTicks,typography:defaultBattleTypography,lowQuality:qualityLow});}catch(error){console.error('Physics Royale arena rendering failed',error);viewRef.current=null;setViewLoading(null);setGraphicsFailure(true);}renderCost+=performance.now()-renderStarted;draws++;}
   if(now-lastMeasure>1000){if(qualityMode==='auto'&&meter.ready&&!qualityLow){slowWindows=meter.fps<44?slowWindows+1:0;if(slowWindows>=2){autoQuality.current=stepDownQuality(autoQuality.current);slowWindows=0;meter.reset();}}setPerformanceStats({fps:meter.fps,frameMs:meter.frameMs,renderMs:draws?renderCost/draws:0,low:qualityLow,...(viewRef.current?.diagnostics?.()||{calls:0,triangles:0,geometries:0,textures:0})});lastMeasure=now;renderCost=0;draws=0;}
   const effect=battle.effects.findLast(e=>e.id>lastEffect);if(effect){lastEffect=effect.id;if(preferencesRef.current.haptics&&!reduced&&['fire','collapse'].includes(effect.kind)&&document.visibilityState==='visible')navigator.vibrate?.(18);}
   if(now-lastHud>100){setHud({tick:battle.tick,energy:battle.energy,hand:[...battle.hand],result:finishing?null:battle.result,slow:slowed>0&&match.focusScale<1,focus:Math.max(0,focusRemaining.current),questionFocus:questionFocus.current,catchingUp:!battle.result&&accumulator>300,forfeit:forfeit.current,scorePlayer:battle.towers.filter(t=>t.side==='bot'&&t.hp<=0).length,scoreBot:battle.towers.filter(t=>t.side==='player'&&t.hp<=0).length});lastHud=now;}
   if(!endedAt||now-endedAt<1000)frame=requestAnimationFrame(loop);
  };frame=requestAnimationFrame(loop);const save=setInterval(()=>persist.current(),2000),onHide=()=>persist.current();window.addEventListener('pagehide',onHide);
  return()=>{alive.current=false;audio.stopBattle();cancelAnimationFrame(frame);clearInterval(save);window.removeEventListener('pagehide',onHide);};
 },[audio,match.focusScale]);
 const finalize=useCallback(async()=>{const battle=battleRef.current!;if(saving||finishResult)return;setSaving(true);setFinishError('');focusActive.current=false;
  const recap=learningRecap(answers.current,battle.energy,battle.played);
  setLocalRecap(recap);
  try{await store();let result:Finish;if(match.practice){
   const rated=!forfeit.current&&answers.current.some(answer=>answer.correct);
   const outcome=battle.result||'loss';
   const profile=await updateLocalRecord<RoyaleProfile>(profileKey,current=>
    rewardMatch(normalizeProfile(current),outcome,answers.current,battle.played,match.id,{
     at:Date.now(),arena:match.arena,difficulty:match.difficulty,
     crowns:battle.towers.filter(tower=>tower.side==='bot'&&tower.hp<=0).length,
     rewarded:rated,forfeit:forfeit.current,learning:recap,
    }));
   result={profile,outcome,rewarded:rated};
  }
   else result=await royaleRequest<Finish>(user,{action:'finish',matchId:match.id,commands:commands.current,endTick:battle.tick,forfeit:forfeit.current});
   committed.current=true;await pendingStorage.current.catch(()=>undefined);await writeLocalRecord(storageKey,null);if(alive.current){setFinishResult(result);onProfile(result.profile);}
  }catch(error){if(alive.current)setFinishError(error instanceof Error?error.message:'Результат ожидает отправки.');}finally{if(alive.current)setSaving(false);}
 },[finishResult,match.arena,match.difficulty,match.id,match.practice,onProfile,profileKey,saving,storageKey,store,user]);
 useEffect(()=>{if(hud.result&&!taskBusy&&!finishedOnce.current){finishedOnce.current=true;queueMicrotask(()=>{setAudioOpen(false);void finalize();});}},[hud.result,taskBusy,finalize]);
 function choose(card:CardId){setPlacementPending(false);const battle=battleRef.current!;if(battle.result||hud.catchingUp)return;setSelected(card);selectedRef.current=card;canvas.current?.focus({preventScroll:true});setMessage('Выберите точку на своей стороне и подтвердите размещение. Заклинания доступны по всему полю.');audio.play('select');}
 function deploy(x:number,y:number){const battle=battleRef.current!;const card=selectedRef.current;if(!card||battle.result||hud.catchingUp)return;if(battle.energy<cards[card].cost){setMessage('Недостаточно энергии. Решите задачу, чтобы пополнить запас.');return;}if(!canPlace(battle,card,x,y)){setMessage('Выберите свободное место на своей стороне, вне башен.');return;}const command:GameCommand={tick:battle.tick,kind:'deploy',card,x:Math.round(x*10)/10,y:Math.round(y*10)/10};if(applyCommand(battle,command)){commands.current.push(command);selectedRef.current=null;setSelected(null);setPlacementPending(false);setHud(previous=>({...previous,energy:battle.energy,hand:[...battle.hand]}));setMessage(`${cards[card].name}: на арене`);void store();}}
 function dragTarget(clientX:number,clientY:number){
  const element=canvas.current;
  if(!element||!viewRef.current)return null;
  const rect=element.getBoundingClientRect();
  if(clientX<rect.left||clientX>rect.right||clientY<rect.top||clientY>rect.bottom)return null;
  return viewRef.current.pick(clientX,clientY,rect);
 }
 function cardInteractions(card:CardId):ButtonHTMLAttributes<HTMLButtonElement>{
  function finish(event:PointerEvent<HTMLButtonElement>,released:boolean){
   const current=drag.current;
   if(!current||current.id!==event.pointerId)return;
   drag.current=null;
   if(!current.started)return;
   setDragging(null);
   if(!released)return;
   const point=dragTarget(event.clientX,event.clientY);
   if(point){cursor.current=point;setPlacementPending(true);}
  }
  return {
   onPointerDown(event){
    if(!event.isPrimary||event.button!==0)return;
    suppressClick.current=false;
    drag.current={id:event.pointerId,card,x:event.clientX,y:event.clientY,started:false};
    event.currentTarget.setPointerCapture(event.pointerId);
   },
   onPointerMove(event){
    const current=drag.current;
    if(!current||current.id!==event.pointerId)return;
    if(!current.started&&Math.hypot(event.clientX-current.x,event.clientY-current.y)<9)return;
    if(!current.started){
     current.started=true;suppressClick.current=true;
     choose(current.card);setDragging({card:current.card,x:event.clientX,y:event.clientY});
    }
    const point=dragTarget(event.clientX,event.clientY);
    if(point)cursor.current=point;
    const ghost=dragGhost.current;
    if(ghost){ghost.style.left=`${event.clientX}px`;ghost.style.top=`${event.clientY}px`;}
   },
   onPointerUp:event=>finish(event,true),
   onPointerCancel:event=>finish(event,false),
   onLostPointerCapture:event=>finish(event,false),
   onClick(event){
    if(event.detail&&suppressClick.current){suppressClick.current=false;return;}
    choose(card);
   },
  };
 }
 function pick(event:PointerEvent<HTMLCanvasElement>){const rect=event.currentTarget.getBoundingClientRect();return viewRef.current?.pick(event.clientX,event.clientY,rect)||null;}
 function place(event:PointerEvent<HTMLCanvasElement>){event.preventDefault();const point=pick(event);if(!point){if(selectedRef.current)setMessage('Коснитесь игровой площадки на острове.');return;}cursor.current=point;if(selectedRef.current)setPlacementPending(true);}
 function movePreview(event:PointerEvent<HTMLCanvasElement>){if(selectedRef.current&&!placementPending){const point=pick(event);if(point)cursor.current=point;}}

 async function loadTask(){const battle=battleRef.current!;if(taskBusy||battle.result)return;setTaskBusy(true);setMessage('');questionFocus.current=0;focusActive.current=true;
  try{let issued:IssuedTask;if(match.practice){const eligible=catalog.filter(q=>!used.current.includes(q.id)&&!settings.disabled.includes(q.id)&&(!newOnly||!profile.solvedQuestionIds.includes(q.id))&&(section==='all'||q.section===section)&&(match.section==='all'||q.section===match.section)&&(!match.topics.length||q.topics.some(t=>match.topics.includes(t)))&&(topic==='all'||q.topics.includes(topic))&&(examNumber===null||q.examNumber===examNumber)&&(tier==='all'||(settings.taskTiers[q.id]||q.gameTier)===tier));if(!eligible.length)throw Error('Задачи с такими фильтрами закончились. Выберите другую тему или сложность.');const question=eligible[Math.floor(Math.random()*eligible.length)],classification=settings.taskTiers[question.id]||question.gameTier;issued={challengeId:crypto.randomUUID(),question,tier:classification,reward:settings.rewards[classification]};}
   else issued=await royaleRequest<IssuedTask>(user,{action:'question',matchId:match.id,tick:battle.tick,tier,topic,section,examNumber,newOnly});
   if(!alive.current)return;setEarned(0);setFeedback(null);feedbackRef.current=null;setInput('');typedRef.current='';if(issued.focusRemaining!==undefined)focusRemaining.current=Math.min(focusRemaining.current,issued.focusRemaining);if(issued.focusAllowance!==undefined)questionFocus.current=Math.max(questionFocus.current,balance.focusPerQuestionSeconds-issued.focusAllowance);if(issued.syncTick&&issued.syncTick>battle.tick)advanceBattle(battle,issued.syncTick);if(!used.current.includes(issued.question.id))used.current.push(issued.question.id);taskRef.current=issued;setTask(issued);void store();
  }catch(error){focusActive.current=false;if(alive.current)setMessage(error instanceof Error?error.message:'Задача недоступна.');}finally{if(alive.current)setTaskBusy(false);}
 }
 function openTask(){const battle=battleRef.current!;if(battle.result)return;taskTrigger.current=document.activeElement instanceof HTMLElement?document.activeElement:null;setAudioOpen(false);setStatsOpen(false);setPanel(true);focusActive.current=!feedbackRef.current;if(!taskRef.current)void loadTask();}
 async function check(){const battle=battleRef.current!;if(!taskRef.current||taskBusy||feedbackRef.current||!input.trim()||battle.result)return;setTaskBusy(true);setMessage('');const current=taskRef.current;
  try{const response=match.practice?await royaleRequest<{result:TrainerCheckResult}>(null,{action:'practice-answer',questionId:current.question.id,answer:input}):await royaleRequest<{result:TrainerCheckResult;receipt:{id:string;amount:number;minTick:number;focusRemaining?:number}}>(user,{action:'answer',matchId:match.id,challengeId:current.challengeId,answer:input,tick:battle.tick});
   if(!alive.current)return;focusActive.current=false;feedbackRef.current=response.result;setFeedback(response.result);answers.current.push({correct:response.result.correct===true,topics:current.question.topics,section:current.question.section,questionId:current.question.id});setAnswerHistory([...answers.current]);
   if(response.result.correct)pendingArenaFeedback.current={energy:0};
   const receipt='receipt'in response?response.receipt as {id:string;amount:number;minTick:number;focusRemaining?:number}:{id:current.challengeId,amount:response.result.correct?current.reward:0,minTick:battle.tick};
   if(receipt.focusRemaining!==undefined)focusRemaining.current=Math.min(focusRemaining.current,receipt.focusRemaining);if(receipt.minTick>battle.tick&&!battle.result)advanceBattle(battle,receipt.minTick);if(receipt.amount&&!battle.result){const previous=battle.energy,command:GameCommand={kind:'reward',tick:battle.tick,id:receipt.id,amount:receipt.amount};if(applyCommand(battle,command)){commands.current.push(command);setHud(hud=>({...hud,energy:battle.energy}));setEarned(battle.energy-previous);if(pendingArenaFeedback.current)pendingArenaFeedback.current.energy=battle.energy-previous;}}
   audio.play(response.result.correct?'correct':'wrong');void store();
  }catch(error){if(alive.current)setMessage(error instanceof Error?error.message:'Не удалось проверить ответ. Энергия не начислена.');}finally{if(alive.current)setTaskBusy(false);}
 }
 function closeTask(){
  focusActive.current=false;
  if(pendingArenaFeedback.current){arenaFeedback.current=pendingArenaFeedback.current;pendingArenaFeedback.current=undefined;}
  setPanel(false);
  requestAnimationFrame(() => taskTrigger.current?.focus({ preventScroll: true }));
  void store();
 }
 function quit(){if(!battleRef.current!.result){paused.current=match.practice;setConfirmQuit(true);}else onReturn();}
 function resume(){paused.current=false;setConfirmQuit(false);}
 function leaveBattle(){paused.current=false;forfeit.current=true;battleRef.current!.result='loss';setConfirmQuit(false);setHud(previous=>({...previous,result:'loss',forfeit:true}));}
 const resultTrack=hud.forfeit?'loss':hud.result==='draw'?undefined:hud.result??'arena';
 useLayoutEffect(()=>{audio.duck(lessonOpen);},[audio,lessonOpen]);
 useLayoutEffect(()=>{audio.scene(resultTrack);},[audio,resultTrack]);
 const seconds=Math.max(0,balance.matchSeconds-Math.floor(hud.tick*balance.tickMs/1000)),outcome=finishResult?.outcome||hud.result;
 const questionSeconds = feedback || (!task && !taskBusy) ? 0 :
  Math.max(0, Math.ceil(Math.min(balance.focusPerQuestionSeconds - hud.questionFocus, hud.focus)));
 return (
  <main ref={gameRoot} className={`${s.game} ${b.game} ${v.shell} ${typeStyle.type}`} data-type={defaultBattleTypography} data-hud="v7" data-deck="wood" data-horizon="v7" data-world="responsive" data-direction="royal" data-graphics="3d" data-task={lessonOpen}
    data-viewport={theater} data-card-selected={Boolean(selected)}>
   <BattleHeader seconds={seconds} scorePlayer={hud.scorePlayer} scoreBot={hud.scoreBot} scoreboard={scoreboard}
    inert={mobile&&lessonOpen} statsOpen={statsOpen} settingsOpen={audioOpen} fullscreen={fullscreen||theater}
    practice={match.practice} onStats={()=>{setStatsOpen(!statsOpen);setAudioOpen(false);}}
    onSettings={()=>{setAudioOpen(!audioOpen);setStatsOpen(false);}}
    onFullscreen={()=>void toggleFullscreen()} onPause={quit}/>
   <section className={b.battlefield} data-hud-part="field" aria-label={arena.name} inert={mobile && lessonOpen}>
    <div ref={playFrame} data-play-frame aria-hidden="true"/>
    <canvas key={viewRevision} ref={canvas} className={b.arena} role="application" tabIndex={0}
     aria-label="Арена Physics Royale. Выберите карту; стрелками перемещайте прицел, Enter размещает войско."
     onPointerDown={place} onPointerMove={movePreview} onKeyDown={event => {
      const directions: Record<string, [number, number]> = {ArrowLeft: [-15,0], ArrowRight: [15,0], ArrowUp: [0,-15], ArrowDown: [0,15]};
      const offset = directions[event.key];
      if (offset) {
       event.preventDefault();
       cursor.current = {x: Math.max(18, Math.min(402, cursor.current.x + offset[0])), y: Math.max(18, Math.min(702, cursor.current.y + offset[1]))};
      }
      if (event.key === 'Enter') { event.preventDefault(); if(viewRef.current)deploy(cursor.current.x, cursor.current.y); }
     }}/>
    <canvas ref={healthCanvas} className={`${b.arena} ${b.healthOverlay}`} aria-hidden="true" hidden={graphicsFailure}/>
    {viewLoading !== null && <div className={b.assetLoading} data-field-notice role="status">
     <BattleIcon name="atom"/><div><b>Загрузка 3D-арены · {viewLoading}%</b>
      <progress max={100} value={viewLoading} aria-label="Загрузка 3D-ресурсов"/>
     </div>
    </div>}
    {hud.catchingUp && <p className={b.battleNotice} data-field-notice role="status">Восстанавливаем ход боя…</p>}
   </section>
   <BattleDeck hand={hud.hand} energy={hud.energy} selected={selected} dragging={dragging?.card}
    upgraded={match.version===unifiedBattleVersion} level={card=>characterLevel(match.levels[card])}
    disabled={Boolean(hud.result)||hud.catchingUp} inert={mobile&&lessonOpen}
    lessonOpen={lessonOpen} rewards={settings.rewards} energyRef={energyRef} earned={earned}
    onSolve={openTask} cardProps={cardInteractions}>
    {selected ? <div className={b.placement} data-deck-part="placement">
     <button type="button" className={b.goldButton}
      disabled={graphicsFailure || (!placementPending && hud.energy >= cards[selected].cost) || hud.catchingUp || Boolean(hud.result)}
      onClick={() => {
       if (hud.energy < cards[selected].cost) openTask();
       else deploy(cursor.current.x,cursor.current.y);
      }}>
      {hud.energy < cards[selected].cost ? 'Решить задачу · нужна энергия' : placementPending ? 'Разместить: ' + cards[selected].name : 'Выберите точку на поле'}
     </button>
     <button type="button" className={b.iconButton} aria-label="Отменить выбор карты" onClick={() => {
      selectedRef.current = null; setSelected(null); setPlacementPending(false);
     }}><BattleIcon name="close"/></button>
    </div> : message && !lessonOpen && <p className={b.dockNotice} data-deck-part="notice" role="status">{message}</p>}
    {selected && message && !lessonOpen && <p className={b.srOnly} role="status">{message}</p>}
   </BattleDeck>
   {dragging&&<div ref={dragGhost} className={v.dragGhost} aria-hidden="true"
     style={{left:dragging.x,top:dragging.y}}><CardArtwork id={dragging.card}/></div>}
   <RoyaleTaskPanel open={lessonOpen} mobile={mobile} task={task} feedback={feedback} input={input}
    busy={taskBusy} ended={Boolean(outcome)} earned={earned} message={panel ? message : ''}
    slow={hud.slow} questionSeconds={questionSeconds} matchSeconds={Math.ceil(hud.focus)} catalog={catalog}
    match={match} tier={tier} section={section} topic={topic} examNumber={examNumber} newOnly={newOnly} rewardRef={rewardRef}
    onTier={setTier} onSection={value => { setSection(value); setTopic('all'); }} onTopic={setTopic}
    onExamNumber={setExamNumber} onNewOnly={setNewOnly} onInput={value => { setInput(value); typedRef.current = value; }}
    onCheck={() => void check()} onNext={() => void loadTask()} onClose={closeTask}/>
   {earned > 0 && <BattleEnergyBurst from={rewardRef} to={energyRef} mobile={mobile} amount={earned}/>}
   {audioOpen && !outcome && <section className={b.popover} data-hud-part="popover" aria-label="Звук и графика"
    onKeyDown={event => { if (event.key === 'Escape') setAudioOpen(false); }}>
    <div className={b.popoverHeading}><h2>Звук и графика</h2>
     <button type="button" className={b.iconButton} onClick={() => setAudioOpen(false)} aria-label="Закрыть настройки"><BattleIcon name="close"/></button>
    </div>
    <PreferenceFields value={preferences} onChange={updatePreferences}/>
   </section>}
   {statsOpen && !outcome && <section className={b.popover} data-hud-part="popover" aria-label="Статистика матча"
    onKeyDown={event => { if (event.key === 'Escape') setStatsOpen(false); }}>
    <div className={b.popoverHeading}><h2>Статистика матча</h2>
     <button type="button" className={b.iconButton} onClick={() => setStatsOpen(false)} aria-label="Закрыть статистику"><BattleIcon name="close"/></button>
    </div>
    <dl><div><dt>Башни</dt><dd>{hud.scorePlayer} : {hud.scoreBot}</dd></div>
     <div><dt>Верные ответы</dt><dd>{answerSummary.correct} / {answerSummary.total}</dd></div>
     <div><dt>Энергия</dt><dd>{hud.energy} / {balance.maxEnergy}</dd></div>
     <div><dt>Частота кадров</dt><dd>{performanceStats.fps || '—'} FPS</dd></div>
     <div><dt>Кадр / отрисовка</dt><dd>{performanceStats.frameMs.toFixed(1)} / {performanceStats.renderMs.toFixed(1)} мс</dd></div>
      <div><dt>Вызовы / треугольники</dt><dd>{performanceStats.calls} / {performanceStats.triangles.toLocaleString('ru-RU')}</dd></div>
      <div><dt>Геометрии / текстуры</dt><dd>{performanceStats.geometries} / {performanceStats.textures}</dd></div>
    </dl>
   </section>}

 {confirmQuit&&!outcome&&<KingdomDialog title={match.practice?'Пауза':'Завершить бой?'} onClose={resume} kind="settings">
  <h2>{match.practice?'Пауза':'Завершить бой?'}</h2><p>Досрочный выход не приносит кубков, XP или монет.</p>
  <div className={k.actions}><button className={k.goldButton} onClick={resume}>Продолжить бой</button><button onClick={leaveBattle}>Завершить без наград</button></div>
 </KingdomDialog>}
 {graphicsFailure&&!outcome&&<KingdomDialog title="Не удалось открыть 3D" onClose={()=>onReturn()} kind="settings">
  <header className={k.dialogHead}><h2>3D недоступно</h2></header>
  <p>Попробуйте облегчённую графику. Матч можно продолжить из меню, если время ещё не истекло.</p>
  <div className={k.actions}><button className={k.goldButton} onClick={()=>{updatePreferences({quality:'low'});setGraphicsFailure(false);setViewRevision(revision=>revision+1);}}>Повторить на Low</button>
   <button onClick={()=>{void store().finally(()=>onReturn());}}>В главное меню</button></div>
 </KingdomDialog>}
 {outcome&&<KingdomResult outcome={outcome} forfeit={hud.forfeit} score={[hud.scorePlayer,hud.scoreBot]}
   record={finishResult?.profile.history.find(item=>item.id===match.id)}
   trophies={finishResult?.profile.trophies} quality={preferences.quality}
   pending={localRecap??learningRecap(answerHistory,balance.startEnergy,{})}
   saving={saving} error={finishError} saved={Boolean(finishResult)} catalog={catalog}
   onRetry={()=>void finalize()} onMenu={()=>onReturn()} onStats={()=>onReturn('stats')} onLeague={()=>onReturn('progress')} onDeck={onDeck} onRematch={onRematch}/>}
  </main>
 );
}
