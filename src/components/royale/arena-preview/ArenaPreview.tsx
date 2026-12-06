'use client';

import { useEffect, useRef, useState } from 'react';
import {useRouter} from 'next/navigation';
import { cardIds, cards, isSpell, balance, defaultSettings, type CardId, type Side } from '@/lib/royale/config';
import { createBattle, type Unit } from '@/lib/royale/engine';
import type { BattleView, DistantWorld, ObservatoryFeedback, ObservatoryOptions } from '@/lib/royale/presentation';
import { FrameMeter } from '@/lib/royale/quality';
import type {ObservatoryDirection} from '@/lib/royale/three/observatory-direction';
import {BattleDeck,BattleHeader} from '../BattleHud';
import battleStyle from '../RoyaleBattle.module.css';
import hudStyle from '../ObservatoryHud.module.css';
import css from './ArenaPreview.module.css';
import typeStyle from '../RoyaleTypography.module.css';
import { KingdomResult } from '../KingdomResult';
import { battleTypography, defaultBattleTypography, type BattleTypography } from '@/lib/royale/typography';

const views = {
  field: { label: 'Вся арена' },
  composition: { label: 'Панорама обсерватории', focus: [0, -1.65, -1.35, 41, 13] },
  foundation: { label: 'Основание острова', focus: [3.0, -2.40, 18.75, 12.5, 6] },
  horizon: { label: 'Острова на горизонте', focus: [19.3, -7.65, -15.0, 14.5, 7] },
  paving: { label: 'Газон и плитка', focus: [-5.7, .20, 6.4, 5.2] },
  redKeep: { label: 'Красная центральная', focus: [0, 2.2, -14.9, 6.7] },
  redLeft: { label: 'Красная левая', focus: [-5, 1.55, -11.7, 4.9] },
  redRight: { label: 'Красная правая', focus: [5, 1.55, -11.7, 4.9] },
  blueKeep: { label: 'Синяя центральная', focus: [0, 2.2, 14.9, 6.7] },
  blueLeft: { label: 'Синяя левая', focus: [-5, 1.55, 11.7, 4.9] },
  blueRight: { label: 'Синяя правая', focus: [5, 1.55, 11.7, 4.9] },
  westBridge: { label: 'Западный мост', focus: [-5, .15, 0, 5.8] },
  eastBridge: { label: 'Восточный мост', focus: [5, .15, 0, 5.8] },
  canal: { label: 'Река и шлюз', focus: [7.6, .35, 0, 8.3] },
  garden: { label: 'Сад и стена', focus: [9.4, .7, 8, 6.6] },
  gate: { label: 'Ворота и флаги', focus: [2, 1.2, -17.5, 6.8] },
  telescope: { label: 'Остров телескопа', focus: [-14.55, -.52, -9.85, 6.1] },
  mill: { label: 'Остров мельницы и водопада', focus: [14.70, -2.04, -4.27, 7.6] },
  sphere: { label: 'Остров армиллярной сферы', focus: [-14.25, -.4, 7.3, 5.85] },
  fountain: { label: 'Остров энергетического фонтана', focus: [14.19, -.44, 10.65, 5.7] },
  workshop: { label: 'Лавка, часы и маятник', focus: [3.8, .70, -18.4, 6.8] },
  market: { label: 'Лавка и гравировка', focus: [-5.7, .60, -18.6, 6.1] },
  optics: { label: 'Призма и оптическая терраса', focus: [7.2, .67, 19.03, 5.4] },
} as const;
type Shot = keyof typeof views;
const v6Shots=new Set<Shot>(['composition','foundation','horizon','paving']);
const formats=[
  ['desktop','Desktop · 1920 × 1080'],
  ['laptop','Laptop · 1440 × 900'],
  ['tablet','Tablet · 820 × 1180'],
  ['mobile','Mobile · 390 × 844'],
] as const;
type Format=typeof formats[number][0];
const versions=[['v5','V5 · Living Observatory'],['v6','V6 · Ultimate Polish'],
  ['royal','V7 A · Royal Observatory'],['arcane','V7 B · Arcane Observatory'],['responsive','V7.1 · Responsive World']] as const;
type Version=typeof versions[number][0];
const hasDirection=(version:Version): version is ObservatoryDirection=>version==='royal'||version==='arcane';
const samples=['knight','fireball','dragon','archers'] as const;
const fieldCards=['knight','archers','dragon','giant'] as const;
const comparisonControls=[
  ['hud','HUD'],['deck','Панель карт'],['palette','Палитра арены'],['sky','Небо и глубина'],
] as const;
type Comparison=Record<typeof comparisonControls[number][0],boolean>;
const v7Comparison:Comparison={hud:true,deck:true,palette:true,sky:true};
const oldComparison:Comparison={hud:false,deck:false,palette:false,sky:false};
const ultimateLayers=[['horizon','Дальнее окружение'],['ornaments','Новые орнаменты'],['foundation','Основание острова'],['waterDetail','Дополнительные водяные эффекты']] as const;
const layerControls=[
  ['decor','Декорации'],['motion','Анимация'],['particles','Частицы'],['reactions','Реакции'],['waterfalls','Водопады'],
] as const;
const initialLayers:ObservatoryOptions={decor:true,motion:true,particles:true,reactions:true,waterfalls:true,horizon:true,ornaments:true,foundation:true,waterDetail:true};
type Demo = {feedback?:ObservatoryFeedback; minute:boolean; won:boolean};
const tiers = [ ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']] as const;
type Tier = typeof tiers[number][0];
const typographyOptions = Object.entries(battleTypography);
const resultSample = {
  energy:14, attempts:4, correct:3, topics:{'Механика':{attempts:4,correct:3}}, missedIds:[],
};
const stressCards = cardIds.filter(card => !isSpell(card));

export function ArenaPreview() {
  const router=useRouter();
  const labControls=useRef<HTMLDivElement>(null);
  const [tier, setTier] = useState<Tier>('medium');
  const [version, setVersion] = useState<Version>('responsive');
  const [shot, setShot] = useState<Shot>('field');
  const [stress, setStress] = useState(false);
  const [format,setFormat]=useState<Format>('desktop');
  const [distantWorld,setDistantWorld]=useState<DistantWorld>('auto');
  const [comparison,setComparison]=useState(v7Comparison);
  const [energy,setEnergy]=useState(6);
  const [selected,setSelected]=useState<CardId|null>(null);
  const [showBattleControls,setShowBattleControls]=useState(true);
  const [layers,setLayers]=useState(initialLayers);
  const [demo,setDemo]=useState<Demo>({minute:false,won:false});
  const [typography,setTypography]=useState<BattleTypography | ''>(defaultBattleTypography);
  const [outcome,setOutcome]=useState<'win'|'loss'|null>(null);
  const style=version==='responsive'&&typography ? typography : undefined;
  const closeResult=()=>setOutcome(null);
  return <main className={`${css.page} ${typeStyle.type}`} data-type={style}>
    <header className={css.header}><div><h1>Обсерватория</h1><p>Лаборатория художественных вариантов</p></div><a href="/royale">В игру</a></header>
    <div className={css.styles} role="group" aria-label="Версия арены">
      {versions.map(([id,label]) => <button key={id} type="button" aria-pressed={version===id} onClick={()=>{
        setVersion(id);
        if(id==='v5'&&v6Shots.has(shot))setShot('field');
        setComparison(hasDirection(id)||id==='responsive'?v7Comparison:oldComparison);
        setDemo({minute:false,won:false});
      }}>{label}</button>)}
    </div>
    <div ref={labControls} tabIndex={-1} className={css.controls} aria-label="Настройки сравнения">
      <div className={css.tiers} role="group" aria-label="Качество графики">{tiers.map(([id, label]) => <button key={id} type="button" aria-pressed={tier === id} onClick={() => setTier(id)}>{label}</button>)}</div>
      <label>Ракурс<select value={shot} onChange={event => setShot(event.target.value as Shot)}>{Object.entries(views).filter(([id])=>version!=='v5'||!v6Shots.has(id as Shot)).map(([id, view]) => <option key={id} value={id}>{view.label}</option>)}</select></label>
      <label>Устройство<select aria-label="Устройство" value={format} onChange={event=>setFormat(event.target.value as Format)}>
        {formats.map(([id,label])=><option key={id} value={id}>{label}</option>)}
      </select></label>
      {version==='responsive'&&<label>Типографика<select aria-label="Типографика" value={typography}
        onChange={event=>setTypography(event.target.value as BattleTypography | '')}>
        <option value="">V7.1 · Исходная</option>
        {typographyOptions.map(([id,{label}])=><option key={id} value={id}>{label}</option>)}
      </select></label>}
      <label className={css.option}><input type="checkbox" checked={stress} onChange={event => setStress(event.target.checked)} />56 бойцов</label>
    </div>
    <div className={css.controls} aria-label="Художественные слои">
      {comparisonControls.map(([id,label])=><label key={id}>{label}<select aria-label={label} value={comparison[id]?'v7':'v6'}
        onChange={event=>setComparison({...comparison,[id]:event.target.value==='v7'})}>
        <option value="v6">V6</option><option value="v7">V7</option>
      </select></label>)}
      <label className={css.option}><input type="checkbox" checked={showBattleControls} onChange={event=>setShowBattleControls(event.target.checked)}/>Показывать интерфейс</label>
      {showBattleControls&&shot==='field'&&<label>Запас энергии<input type="range" min={0} max={balance.maxEnergy}
        value={energy} onChange={event=>setEnergy(Number(event.target.value))}/><output>{energy}</output></label>}
    </div>
    <div className={css.controls} aria-label="Окружение">
      {[...layerControls,...(version!=='v5'?ultimateLayers.filter(([id])=>version!=='responsive'||id!=='horizon'):[])].map(([id,label])=><label key={id} className={css.option}><input type="checkbox" checked={layers[id]??true} onChange={event=>setLayers({...layers,[id]:event.target.checked})}/>{label}</label>)}
      {version==='responsive'&&<label>Дальнее окружение<select value={distantWorld}
        onChange={event=>setDistantWorld(event.target.value as DistantWorld)}>
        <option value="auto">По размеру экрана</option><option value="visible">Показывать</option><option value="hidden">Скрывать</option>
      </select></label>}
      {layers.reactions&&<>
        <button type="button" onClick={()=>setDemo(previous=>({...previous,feedback:{energy:4}}))}>Верный ответ + энергия</button>
        <button type="button" aria-pressed={demo.minute} onClick={()=>setDemo(previous=>({...previous,minute:!previous.minute,won:false}))}>Последняя минута</button>
        <button type="button" aria-pressed={demo.won} onClick={()=>setDemo(previous=>({...previous,won:!previous.won}))}>Победа</button>
      </>}
    </div>
    {version==='responsive'&&showBattleControls&&shot==='field'&&<div className={css.controls} aria-label="Примеры экрана итогов">
      <button type="button" onClick={()=>setOutcome('win')}>Итоги · Победа</button>
      <button type="button" onClick={()=>setOutcome('loss')}>Итоги · Поражение</button>
    </div>}
    <Stage key={tier+shot+stress+version+comparison.hud+comparison.palette+comparison.sky} tier={tier}
      version={version} shot={shot} stress={stress} layers={layers} demo={demo}
      comparison={comparison} format={format} distantWorld={distantWorld} showBattleControls={showBattleControls}
      energy={energy} selected={selected} setSelected={setSelected} typography={style}
      onSolve={()=>router.push('/royale')} onSettings={()=>labControls.current?.focus()} />
    {outcome&&<KingdomResult outcome={outcome} forfeit={false}
      score={outcome==='win'?[2,1]:[1,2]} quality="low" trophies={1767}
      record={{id:'preview',at:0,arena:'academy',difficulty:'normal',outcome,correct:3,attempts:4,
        crowns:outcome==='win'?2:1,xp:75,coins:40,trophies:outcome==='win'?28:-12,forfeit:false}}
      pending={resultSample} saving={false} error="" saved catalog={[]}
      onRetry={closeResult} onMenu={closeResult} onStats={closeResult}
      onLeague={closeResult} onDeck={closeResult} onRematch={closeResult}/>}
  </main>;
}

function Stage({tier,version,shot,stress,layers,demo,comparison,format,distantWorld,showBattleControls,energy,selected,setSelected,typography,onSolve,onSettings}: {
  tier:Tier;version:Version;shot:Shot;stress:boolean;layers:ObservatoryOptions;demo:Demo;
  comparison:Comparison;format:Format;distantWorld:DistantWorld;showBattleControls:boolean;energy:number;selected:CardId|null;
  typography?:BattleTypography;setSelected:(card:CardId|null)=>void;onSolve:()=>void;onSettings:()=>void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLCanvasElement>(null);
  const scoreboard = useRef<HTMLDivElement>(null);
  const playFrame=useRef<HTMLDivElement>(null);
  const sceneElement = useRef<HTMLDivElement>(null);
  const statsElement = useRef<HTMLOutputElement>(null);
  const {hud,palette,sky,deck}=comparison;
  const direction=hasDirection(version)?version:'royal';
  const responsive=version==='responsive';
  const landscape=format==='desktop'||format==='laptop';
  const equipped=shot==='field'&&showBattleControls;
  const [simulatedPause,setSimulatedPause]=useState(false);
  const sceneOptions=useRef({layers,demo,simulatedPause,distantWorld,typography});
  const [report,setReport]=useState('Загрузка 3D-сцены…');
  const [settled,setSettled]=useState(false);
  useEffect(()=>{sceneOptions.current={layers,demo,simulatedPause,distantWorld,typography};},[layers,demo,simulatedPause,distantWorld,typography]);
  useEffect(() => {
    const target = canvas.current, overlay = labels.current;
    if (!target || !overlay) return;
    let cancelled = false, drawId = 0, view:BattleView|undefined, observer:ResizeObserver|undefined;
    let loaded = false, error = '';
    const meter = new FrameMeter();
    const battle = createBattle(17);
    const previous = new Map<number, {x:number; y:number; travelled:number}>();
    const simulate=shot==='field';
    if(stress||simulate){
      battle.units = Array.from({length:stress?56:4}, (_,i):Unit => {
        const card = stress?stressCards[i%stressCards.length]:fieldCards[i];
        const maxHp = cards[card].hp;
        const side:Side = i<(stress?28:2)?'player':'bot';
        return {id:100+i, card, side, level:5, x:48+(i%7)*54, y:202+Math.floor(i/7)*45, maxHp, hp:maxHp,
          attackAt:0, hitAt:-100, lane:i%7<3?110:310, facing:side==='player'?-Math.PI/2:Math.PI/2,
          lastAttack:-100, slowUntil:0, bornAt:-40, chargeReady:false, travelled:0};
      });
    }
    const quality = tier === 'ultra' ? 'high' : tier;
    const framing = views[shot];
    void import('@/lib/royale/three/renderer').then(({create3DView}) => {
      if (cancelled) return;
      view = create3DView(target,overlay,'academy',message=>{error=message;},(ready,total)=>{
        if (ready===total&&!loaded) {
          loaded=true;
          setSettled(true);
        }
      },quality,stress?stressCards:simulate?fieldCards:[],undefined,{
        art:'fantasy',living:true,ultimate:version!=='v5',initialUltra:tier==='ultra',responsiveWorld:responsive,frameIsland:version!=='v5',
        direction:palette?direction:undefined,continuousSky:sky,revisedHealth:hud,
        focus:'focus' in framing?framing.focus:undefined,onArenaLoaded:ok=>{
        if(quality==='low'&&ok){loaded=true;setSettled(true);}
        if(!ok)setReport('Не удалось загрузить модель арены.');
      }});
      const resize = () => {
        const bounds=target.getBoundingClientRect();
        const header=scoreboard.current?.getBoundingClientRect();
        const frame=playFrame.current?.getBoundingClientRect();
        view?.resize(bounds.width,bounds.height,Math.min(2,devicePixelRatio),header?header.bottom-bounds.top+8:0,frame?{
          left:frame.left-bounds.left,top:frame.top-bounds.top,width:frame.width,height:frame.height,
        }:undefined);
      };
      observer = new ResizeObserver(resize);
      observer.observe(target);
      if(scoreboard.current)observer.observe(scoreboard.current);
      if(playFrame.current)observer.observe(playFrame.current);
      resize();
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      let prior=performance.now(), reportAt=prior, sceneTime=0;
      const draw=(now:number) => {
        const delta=now-prior;
        prior=now;
        const {layers,demo,simulatedPause,distantWorld,typography}=sceneOptions.current;
        if(!reduce&&!simulatedPause)sceneTime+=delta;
        const tick=Math.floor(sceneTime/50);
        battle.tick=tick;
        for(let i=0;i<battle.units.length;i++){
          const unit=battle.units[i];
          previous.set(unit.id,{x:unit.x,y:unit.y,travelled:unit.travelled});
          const x=stress?48+(i%7)*54:[148,298,111,276][i];
          const y=stress?202+Math.floor(i/7)*45:[448,560,269,223][i];
          unit.x=x+Math.sin((layers.motion?sceneTime:0)/900+i)*13;
          unit.y=y+Math.cos((layers.motion?sceneTime:0)/960+i)*11;
          unit.travelled=sceneTime/34;
        }
        try {
          view?.render({battle,previous,quality,alpha:sceneTime/50-tick,selected:null,lowQuality:quality==='low',reducedMotion:reduce,quietEffects:!layers.motion,ultraEffects:tier==='ultra',
            typography,observatory:layers,distantWorld:responsive?distantWorld:undefined,observatoryFeedback:demo.feedback,observatoryMinute:demo.minute,observatoryWon:demo.won});
        } catch {
          setReport('Не удалось отрисовать арену. Проверьте поддержку WebGL 2.');
          return;
        }
        meter.push(delta);
        if (now-reportAt>900) {
          reportAt=now;
          const stats=view?.diagnostics?.();
          if (stats && loaded) setReport(error||`${meter.fps} FPS · ${stats.calls} вызовов · ${stats.triangles.toLocaleString('ru-RU')} треуг. · ${stats.geometries} геометрий · ${stats.textures} текстур`);
        }
        drawId=requestAnimationFrame(draw);
      };
      drawId=requestAnimationFrame(draw);
    }).catch(()=>{if(!cancelled)setReport('Не удалось запустить 3D. Проверьте поддержку WebGL 2.');});
    return()=>{cancelled=true;cancelAnimationFrame(drawId);observer?.disconnect();view?.dispose();};
  },[tier,version,shot,stress,direction,hud,palette,sky,responsive]);
  return <section className={css.stage} data-lab-format={format} data-ready={settled} data-art={version} aria-label="Предпросмотр игровой арены">
    <div className={css.previewFrame}>
      <div ref={sceneElement} className={`${css.scene} ${battleStyle.game} ${hudStyle.shell}`}
        data-graphics="3d" data-lab-size={format==='mobile'?'phone':format} data-lab-landscape={landscape}
        data-world={responsive?'responsive':'legacy'} data-direction={direction}
        data-hud={hud?'v7':'v6'} data-deck={deck?'wood':'legacy'} data-horizon={sky?'v7':'v6'}
        data-equipped={equipped}>
        {equipped&&<BattleHeader scoreboard={scoreboard} seconds={demo.minute?38:153} scorePlayer={0} scoreBot={0}
          practice onPause={()=>setSimulatedPause(!simulatedPause)}
          onSettings={onSettings} onStats={()=>statsElement.current?.focus()}
          onFullscreen={()=>void sceneElement.current?.requestFullscreen?.()?.catch(()=>undefined)}/>}
        <div className={battleStyle.battlefield} data-hud-part="field">
          {responsive&&<div ref={playFrame} data-play-frame aria-hidden="true"/>}
          <canvas className={battleStyle.arena} ref={canvas} aria-label="3D-арена" />
          <canvas className={`${battleStyle.arena} ${battleStyle.healthOverlay}`} ref={labels} aria-hidden="true" />
        </div>
        {equipped&&<BattleDeck hand={samples} energy={energy} selected={selected} upgraded={responsive} level={()=>5} rewards={defaultSettings.rewards}
          cardProps={card=>({onClick:()=>setSelected(selected===card?null:card)})} onSolve={onSolve}/>}
      </div>
    </div>
    <output ref={statsElement} tabIndex={-1} className={css.stats} data-metrics>{report}</output>
  </section>;
}
