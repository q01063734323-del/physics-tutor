'use client';
import Link from'next/link';import{useEffect,useRef,useState}from'react';import{onAuthStateChanged,type User}from'firebase/auth';import{auth}from'@/lib/firebase';import{readLocalRecord,updateLocalRecord,writeLocalRecord}from'@/lib/blitz/storage';import{royaleRequest}from'@/lib/royale/client';import{starterDeck,validDeck,availableCards,arenas,defaultSettings,type Difficulty,type CardId,type RoyaleSettings}from'@/lib/royale/config';import{normalizeProfile,upgradeProfile,type RoyaleProfile}from'@/lib/royale/progress';import{resumeTiming}from'@/lib/royale/timeline';
import{replayBattle}from'@/lib/royale/engine';
import{balance,isBattleVersion,unifiedBattleVersion}from'@/lib/royale/config';
import { lazy, Suspense } from 'react';
import type { GameTask, MatchDescriptor, SavedRun } from './types';
import { RoyaleTeacher } from './RoyaleTeacher';
import { RoyalePreferences, useRoyalePreferences } from './RoyalePreferences';
import { KingdomShell, KingdomHome, KingdomBattleSetup, type KingdomTab } from './KingdomMenu';
import { KingdomDialog } from './KingdomDialog';
import { KingdomProgress } from './KingdomProgress';
import { mergeCharacterLevels, normalizeAdvancement, type FrameId, type TitleId } from '@/lib/royale/advancement';
import { RoyaleAdvancement } from './RoyaleAdvancement';
import { RoyaleChests } from './RoyaleChests';
import { RoyaleIcon } from './RoyaleIcon';
import { RoyaleSound } from '@/lib/royale/sound';
import s from './Royale.module.css';
import k from './Kingdom.module.css';

const RoyaleCollection=lazy(()=>import('./RoyaleCollection').then(module=>({default:module.RoyaleCollection})));
const RoyaleGame=lazy(()=>import('./RoyaleGame').then(module=>({default:module.RoyaleGame})));
const KingdomStats=lazy(()=>import('./KingdomStats').then(module=>({default:module.KingdomStats})));
type Catalog={questions:GameTask[];topics:string[];version:string;unifiedProgression?:boolean};type Account={progressionEnabled?:boolean;unifiedProgression?:boolean;role:'teacher'|'student';profile:RoyaleProfile;settings:RoyaleSettings};
export function RoyaleApp({teacher=false}:{teacher?:boolean}){const[user,setUser]=useState<User|null|undefined>(),[practice,setPractice]=useState(false);useEffect(()=>onAuthStateChanged(auth,u=>setUser(u)),[]);if(user===undefined)return<main className={s.loading} role="status">Открываем Physics Royale…</main>;if(teacher)return<RoyaleTeacher key={user?.uid||'guest'} user={user}/>;return<AccountRoyale key={`${user?.uid||'guest'}:${practice}`} user={user} practice={!user||practice} onPractice={()=>setPractice(true)} onCloud={()=>setPractice(false)}/>;}
function AccountRoyale({user,practice,onPractice,onCloud}:{user:User|null;practice:boolean;onPractice:()=>void;onCloud:()=>void}){
 const [catalog,setCatalog]=useState<Catalog|null>(null),[profile,setProfile]=useState<RoyaleProfile|null>(null),[settings,setSettings]=useState<RoyaleSettings>(defaultSettings),[error,setError]=useState(''),[busy,setBusy]=useState(false),[tab,setTab]=useState<KingdomTab>('home'),[settingsOpen,setSettingsOpen]=useState(false),[editDeck,setEditDeck]=useState(false),[difficulty,setDifficulty]=useState<Difficulty>('novice'),[arena,setArena]=useState('academy'),[run,setRun]=useState<{match:MatchDescriptor;draft:SavedRun|null}|null>(null),[saved,setSaved]=useState<SavedRun|null>(null),[active,setActive]=useState<MatchDescriptor|null>(null),[notice,setNotice]=useState(''),[deck,setDeck]=useState<CardId[]>([...starterDeck]);
 const {preferences,update:updatePreferences,ready:preferencesReady}=useRoyalePreferences();
 const [unified,setUnified]=useState(false);
 const [progression,setProgression]=useState(false),[profileOpen,setProfileOpen]=useState(false),[profileError,setProfileError]=useState('');
 const [loadRevision,setLoadRevision]=useState(0);
 const [checkedAt,setCheckedAt]=useState(()=>Date.now());useEffect(()=>{const timer=setInterval(()=>setCheckedAt(Date.now()),30000);return()=>clearInterval(timer);},[]);
 const [audio]=useState(()=>new RoyaleSound());
 const sound=preferences.sound, volume=preferences.volume, music=preferences.music, master=preferences.master, interfaceVolume=preferences.interfaceVolume;
 useEffect(()=>()=>audio.dispose(),[audio]);
 useEffect(()=>{
  if(!preferencesReady)return;
  audio.configure(sound,volume,music,master,interfaceVolume);
 },[audio,preferencesReady,sound,volume,music,master,interfaceVolume]);
 useEffect(()=>{
  if(!preferencesReady)return;
  // Safari grants Web Audio playback from an actual touch or keyboard gesture.
  window.addEventListener('click',audio.unlock,true);
  window.addEventListener('keydown',audio.unlock,true);
  document.addEventListener('visibilitychange',audio.visibility);
  window.addEventListener('pageshow',audio.visibility);
  window.addEventListener('focus',audio.restore);
  audio.visibility();
  return()=>{
   window.removeEventListener('click',audio.unlock,true);
   window.removeEventListener('keydown',audio.unlock,true);
   document.removeEventListener('visibilitychange',audio.visibility);
   window.removeEventListener('pageshow',audio.visibility);
   window.removeEventListener('focus',audio.restore);
  };
 },[audio,preferencesReady]);
 useEffect(()=>{if(!run){audio.duck(false);audio.scene('menu');}},[audio,run]);
 function changePreferences(patch:Partial<typeof preferences>){
  audio.configure(patch.sound??sound,patch.volume??volume,patch.music??music,patch.master??master,patch.interfaceVolume??interfaceVolume);
  audio.unlock();
  updatePreferences(patch);
 }
 const operations=useRef(new Map<string,string>());
 const practiceAdvancement=practice&&unified&&profile
  ? mergeCharacterLevels(normalizeAdvancement(profile.advancement),profile.levels) : undefined;
 const accountKey=practice?`practice:${user?.uid||'guest'}`:user!.uid,storageKey=`royale-run:${accountKey}`,profileKey=`royale-profile:${accountKey}`;
 useEffect(()=>{const controller=new AbortController();let alive=true;
  async function load(){try{const [data,draft]=await Promise.all([royaleRequest<Catalog>(null,undefined,'?view=catalog',controller.signal),readLocalRecord<SavedRun|null>(storageKey,null)]);if(!alive)return;setCatalog(data);if(draft?.match?.id&&Array.isArray(draft.commands)&&Number.isInteger(draft.tick)&&Number.isFinite(draft.savedAt)&&draft.commands.length<=400)setSaved(draft);
    if(practice){const local=normalizeProfile(await readLocalRecord<Partial<RoyaleProfile>>(profileKey,{}));if(alive){
     setUnified(data.unifiedProgression===true);
     setProfile(local);
     setDeck(local.deck);
    }}
    else{const [account,ongoing]=await Promise.all([royaleRequest<Account>(user,undefined,'',controller.signal),royaleRequest<{active:MatchDescriptor|null}>(user,undefined,'?view=active',controller.signal)]);if(alive){setProgression(account.progressionEnabled===true);setUnified(account.unifiedProgression===true);setProfile(account.profile);setDeck(account.profile.deck);setSettings(account.settings);setActive(ongoing.active);if(account.settings.studentDifficulty[user!.uid])setDifficulty(account.settings.studentDifficulty[user!.uid]);}}
   }catch(problem){if(alive&&!controller.signal.aborted)setError(problem instanceof Error?problem.message:'Не удалось открыть игру.');}}
  void load();return()=>{alive=false;controller.abort();};
 },[practice,profileKey,storageKey,user,loadRevision]);
 async function start(){if(!profile||busy)return;setBusy(true);setError('');try{let match:MatchDescriptor;if(!validDeck(profile.deck))throw Error('Сначала сохраните полную колоду.');audio.prepareBattle(profile.deck);if(practice){const selected=arenas.find(a=>a.id===arena)!;if(profile.trophies<selected.trophies)throw Error('Для этой арены пока не хватает кубков.');match={id:crypto.randomUUID(),seed:crypto.getRandomValues(new Uint32Array(1))[0]||1,difficulty,deck:profile.deck,levels:practiceAdvancement?.levels??profile.levels,arena,startedAt:Date.now(),focusScale:settings.focusScale,topics:[],section:selected.topic,practice:true,version:practiceAdvancement ? unifiedBattleVersion : balance.version};}
   else{const response=await royaleRequest<{match:Omit<MatchDescriptor,'practice'>}>(user,{action:'start',arena,difficulty});match={...response.match,practice:false};setActive(match);}
   const draft:SavedRun={match,commands:[],tick:0,savedAt:Date.now(),focusActive:false,focusRemaining:120,questionFocus:0,used:[],answers:[],task:null,feedback:null,typedAnswer:''};await writeLocalRecord(storageKey,draft);setSaved(draft);setRun({match,draft:null});
  }catch(problem){setError(problem instanceof Error?problem.message:'Не удалось начать бой.');if(!practice)try{setActive((await royaleRequest<{active:MatchDescriptor|null}>(user,undefined,'?view=active')).active);}catch{/* Preserve original error. */}}finally{setBusy(false);}}
 async function closeActive(){if(!active||!confirm('Закрыть незавершённый матч без наград?'))return;setBusy(true);try{await royaleRequest(user,{action:'abandon',matchId:active.id});await writeLocalRecord(storageKey,null);setActive(null);setSaved(null);setNotice('Незавершённый матч закрыт без начислений.');}catch(problem){setError(problem instanceof Error?problem.message:'Не удалось закрыть матч.');}finally{setBusy(false);}}
 async function collection(action:'upgrade'|'deck',card?:CardId){if(!profile||busy)return;if(action==='deck'&&(!validDeck(deck)||!deck.every(id=>availableCards(profile.xp).includes(id)))){setError('Выберите восемь разных открытых карт.');return;}setBusy(true);setError('');try{let next:RoyaleProfile;const operationKey=`upgrade:${card}`;if(action==='upgrade'&&!operations.current.has(operationKey))operations.current.set(operationKey,crypto.randomUUID());if(practice){next=await updateLocalRecord<RoyaleProfile>(profileKey,current=>{const data=normalizeProfile(current);return action==='upgrade'?upgradeProfile(data,card!):{...data,deck:[...deck]};});}else next=(await royaleRequest<{profile:RoyaleProfile}>(user,{action,card,deck,operationId:operations.current.get(operationKey)})).profile;operations.current.delete(operationKey);setProfile(next);if(action==='deck')setDeck(next.deck);setNotice(action==='upgrade'?'Карта улучшена. Бонус характеристик — 4% за уровень.':'Колода сохранена. Первые четыре карты будут в стартовой руке.');}catch(problem){setError(problem instanceof Error?problem.message:'Не удалось сохранить коллекцию.');}finally{setBusy(false);}}
 async function advanceCard(card:CardId,expectedLevel:number){
  const key='progression:'+card+':'+expectedLevel;
  if(!operations.current.has(key))operations.current.set(key,crypto.randomUUID());
  setBusy(true);setError('');setNotice('');
  try{
   const next=await royaleRequest<{profile:RoyaleProfile}>(user,{action:'progression-upgrade',card,expectedLevel,operationId:operations.current.get(key)});
   operations.current.delete(key);
   setProfile(next.profile);
   setNotice('Уровень повышен до '+next.profile.advancement?.levels[card]+'.');
  }catch(problem){
   setError(problem instanceof Error?problem.message:'Не удалось улучшить персонажа.');
   try{setProfile((await royaleRequest<Account>(user)).profile);}catch{/* Retry uses the same operation. */}
  }finally{setBusy(false);}
 }
 async function personalize(style:{frame?:FrameId|null;title?:TitleId|null}){
  setBusy(true);setError('');setProfileError('');
  try{setProfile((await royaleRequest<{profile:RoyaleProfile}>(user,{action:'progression-style',...style})).profile);}
  catch(problem){setProfileError(problem instanceof Error?problem.message:'Не удалось сохранить оформление.');}
  finally{setBusy(false);}
 }
 function returnMenu(tab:'home'|'stats'|'progress'='home'){setRun(null);setTab(tab);setEditDeck(false);setActive(null);void readLocalRecord<SavedRun|null>(storageKey,null).then(setSaved);if(!practice)void royaleRequest<{active:MatchDescriptor|null}>(user,undefined,'?view=active').then(result=>setActive(result.active)).catch(()=>undefined);}
 if(run&&profile&&catalog)return<Suspense fallback={<main className={k.arenaLoading} role="status"><RoyaleIcon name="swords"/><span>Открываем 3D-арену…</span></main>}><RoyaleGame audio={audio} preferences={preferences} updatePreferences={changePreferences} key={run.match.id} user={user} match={run.match} draft={run.draft} catalog={catalog.questions} settings={settings} profile={profile} storageKey={storageKey} profileKey={profileKey} onProfile={setProfile} onReturn={returnMenu} onRematch={()=>{setRun(null);void start();}} onDeck={()=>{returnMenu();setEditDeck(true);setTab('collection');}}/></Suspense>;
 const activeValid=active&&(!active.expiresAt||active.expiresAt>checkedAt)&&isBattleVersion(active.version)&&(!active.bankVersion||active.bankVersion===catalog?.version);const canResume=saved&&((practice&&saved.match.practice&&isBattleVersion(saved.match.version))||(!practice&&activeValid&&active?.id===saved.match.id));

 function navigate(next:KingdomTab){
  audio.play('menu');
  setEditDeck(false);setTab(next);
 }
 function resume(){
  if(!saved)return;
  try{
   const match = !practice && active?.id === saved.match.id ? { ...active, practice: false } : saved.match;
   const draft = { ...saved, match };
   resumeTiming(draft, match.focusScale, Date.now());
   replayBattle(match.seed, match.difficulty, match.deck, match.levels, draft.commands, draft.tick, match.version);
   setRun({match,draft});
  }catch{setSaved(null);setError('Локальная запись повреждена. Закройте незавершённый матч.');}
 }
 const action=canResume?<div className={k.actions}>
  <button className={k.goldButton} disabled={busy} onClick={resume}>Продолжить бой <RoyaleIcon name="swords"/></button>
  {!practice&&<button disabled={busy} onClick={()=>void closeActive()}>Закрыть бой</button>}
 </div>:active?<div className={k.actions}>
  <p>На аккаунте есть незавершённый матч.</p><button disabled={busy} onClick={()=>void closeActive()}>Закрыть незавершённый бой</button>
 </div>:<button className={k.goldButton} disabled={busy||!catalog||!preferencesReady} onClick={()=>void start()}>{busy?'Готовим арену…':'В бой'} <RoyaleIcon name="swords"/></button>;
 return <KingdomShell tab={tab} profile={profile} name={user?.displayName} portrait={user?.photoURL} onProfile={progression?()=>{setProfileError('');setProfileOpen(true);}:undefined} practice={practice} onNavigate={navigate} onSettings={()=>setSettingsOpen(true)}
  afterNavigation={profile&&tab==='home'&&user&&!practice?<RoyaleChests user={user} audio={audio} preferences={preferences} progression={progression} onProfile={setProfile}/>:null}>
  {error&&<p className={k.alert} role="alert">{error}</p>}
  {!profile&&error&&<button className={k.subButton} onClick={()=>{setError('');setLoadRevision(value=>value+1);}}>Повторить загрузку</button>}
  {notice&&<div className={k.notice} role="status"><span>{notice}</span><button aria-label="Скрыть сообщение" onClick={()=>setNotice('')}>×</button></div>}
  {!profile&&!error&&<p className={k.notice} role="status">Открываем профиль и банк задач…</p>}
  {!practice&&!profile&&error&&<button className={k.subButton} onClick={onPractice}>Открыть локальную практику</button>}
  {profile&&tab==='home'&&<KingdomHome profile={profile} topics={catalog?.topics??[]} preferences={preferences} ready={preferencesReady} launching={busy} action={action} showSettings={()=>navigate('battle')}/>}
  {profile&&tab==='battle'&&<KingdomBattleSetup profile={profile} arena={arena} setArena={setArena} difficulty={difficulty} setDifficulty={setDifficulty}
   fixed={Boolean(!practice&&settings.studentDifficulty[user?.uid||''])} preferences={preferences} updatePreferences={changePreferences}
   action={action} onDeck={()=>{setEditDeck(true);setTab('collection');}}/>}
  {profile&&tab==='collection'&&<Suspense fallback={<p className={k.notice} role="status">Открываем коллекцию…</p>}><RoyaleCollection profile={practiceAdvancement ? { ...profile, advancement: practiceAdvancement } : profile} deck={deck} setDeck={setDeck} busy={busy} save={()=>void collection('deck')}
   upgrade={id=>void collection('upgrade',id)} advancement={progression?profile.advancement:undefined} unified={unified} advance={advanceCard} quality={preferences.quality} initialDeck={editDeck}/></Suspense>}
  {profile&&tab==='progress'&&<KingdomProgress quality={preferences.quality} profile={profile} topics={catalog?.topics??[]} onBattle={()=>navigate('battle')}/>}
  {profile&&tab==='stats'&&<Suspense fallback={<p role="status" className={k.notice}>Открываем статистику…</p>}><KingdomStats profile={profile} topics={catalog?.topics??[]}
   catalog={catalog?.questions??[]} user={practice?null:user}/></Suspense>}
  {profileOpen&&profile&&<RoyaleAdvancement profile={profile} unified={unified} name={user?.displayName} portrait={user?.photoURL} busy={busy} error={profileError} onSelect={style=>void personalize(style)} onClose={()=>setProfileOpen(false)}/>}
  {settingsOpen&&<KingdomDialog title="Настройки Physics Royale" onClose={()=>setSettingsOpen(false)} kind="settings">
   <header className={k.dialogHead}><h2>Настройки</h2><button className={k.iconButton} onClick={()=>setSettingsOpen(false)} aria-label="Закрыть настройки">×</button></header>
   <RoyalePreferences preferences={preferences} update={changePreferences}/>
   {practice&&user&&<button type="button" className={k.subButton} onClick={onCloud}>Вернуться к облачному профилю</button>}
   {practice&&!user&&<Link className={k.subButton} href="/#login">Войти в аккаунт</Link>}
   <Link className={k.subButton} href="/teacher/royale">Задачи · преподавателю</Link>
  </KingdomDialog>}
 </KingdomShell>;
}
