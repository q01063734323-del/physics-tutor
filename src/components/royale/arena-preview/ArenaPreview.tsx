'use client';

import { useEffect, useRef, useState } from 'react';
import { cardIds, cards, isSpell, type Side } from '@/lib/royale/config';
import { createBattle, type Unit } from '@/lib/royale/engine';
import type { BattleView, ObservatoryFeedback, ObservatoryOptions } from '@/lib/royale/presentation';
import { FrameMeter } from '@/lib/royale/quality';
import css from './ArenaPreview.module.css';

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
const v5Shots=new Set<Shot>(['telescope','mill','sphere','fountain','workshop','market','optics']);
const v6Shots=new Set<Shot>(['composition','foundation','horizon','paving']);
const versions=[['v3','V3 · Observatory Cinematic'],['v4','V4 · Fantasy Premium'],['v5','V5 · Living Observatory'],['v6','V6 · Ultimate Polish']] as const;
type Version=typeof versions[number][0];
const living=(version:Version)=>version==='v5'||version==='v6';
const ultimateLayers=[['horizon','Дальнее окружение'],['ornaments','Новые орнаменты'],['foundation','Основание острова'],['waterDetail','Дополнительные водяные эффекты']] as const;
const layerControls=[
  ['decor','Декорации'],['motion','Анимация'],['particles','Частицы'],['reactions','Реакции'],['waterfalls','Водопады'],
] as const;
const initialLayers:ObservatoryOptions={decor:true,motion:true,particles:true,reactions:true,waterfalls:true,horizon:true,ornaments:true,foundation:true,waterDetail:true};
type Demo = {feedback?:ObservatoryFeedback; minute:boolean; won:boolean};
const tiers = [ ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']] as const;
type Tier = typeof tiers[number][0];
const stressCards = cardIds.filter(card => !isSpell(card));

export function ArenaPreview() {
  const [tier, setTier] = useState<Tier>('medium');
  const [version, setVersion] = useState<Version>('v6');
  const [shot, setShot] = useState<Shot>('field');
  const [stress, setStress] = useState(false);
  const [layers,setLayers]=useState(initialLayers);
  const [demo,setDemo]=useState<Demo>({minute:false,won:false});
  return <main className={css.page}>
    <header className={css.header}><div><h1>Живая обсерватория</h1><p>Сравнение в игровом движке</p></div><a href="/royale">В игру</a></header>
    <div className={css.styles} role="group" aria-label="Версия арены">
      {versions.map(([id,label]) => <button key={id} type="button" aria-pressed={version===id} onClick={()=>{
        setVersion(id);
        if((!living(id)&&v5Shots.has(shot))||(id!=='v6'&&v6Shots.has(shot)))setShot('field');
        setDemo({minute:false,won:false});
      }}>{label}</button>)}
    </div>
    <div className={css.controls} aria-label="Настройки сравнения">
      <div className={css.tiers} role="group" aria-label="Качество графики">{tiers.map(([id, label]) => <button key={id} type="button" aria-pressed={tier === id} onClick={() => setTier(id)}>{label}</button>)}</div>
      <label>Ракурс<select value={shot} onChange={event => setShot(event.target.value as Shot)}>{Object.entries(views).filter(([id])=>(living(version)||!v5Shots.has(id as Shot))&&(version==='v6'||!v6Shots.has(id as Shot))).map(([id, view]) => <option key={id} value={id}>{view.label}</option>)}</select></label>
      <label className={css.option}><input type="checkbox" checked={stress} onChange={event => setStress(event.target.checked)} />56 бойцов</label>
    </div>
    <div className={css.controls} aria-label="Окружение">
      {[...layerControls.filter(([id])=>living(version)||id==='motion'),...(version==='v6'?ultimateLayers:[])].map(([id,label])=><label key={id} className={css.option}><input type="checkbox" checked={layers[id]??true} onChange={event=>setLayers({...layers,[id]:event.target.checked})}/>{label}</label>)}
      {living(version)&&layers.reactions&&<>
        <button type="button" onClick={()=>setDemo(previous=>({...previous,feedback:{energy:4}}))}>Верный ответ + энергия</button>
        <button type="button" aria-pressed={demo.minute} onClick={()=>setDemo(previous=>({...previous,minute:!previous.minute,won:false}))}>Последняя минута</button>
        <button type="button" aria-pressed={demo.won} onClick={()=>setDemo(previous=>({...previous,won:!previous.won}))}>Победа</button>
      </>}
    </div>
    <Stage key={tier+shot+stress+version} tier={tier} version={version} shot={shot} stress={stress} layers={layers} demo={demo} />
  </main>;
}

function Stage({tier,version,shot,stress,layers,demo}: {tier:Tier;version:Version;shot:Shot;stress:boolean;layers:ObservatoryOptions;demo:Demo}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLCanvasElement>(null);
  const sceneOptions=useRef({layers,demo});
  const [report,setReport]=useState('Загрузка 3D-сцены…');
  const [settled,setSettled]=useState(false);
  useEffect(()=>{sceneOptions.current={layers,demo};},[layers,demo]);
  useEffect(() => {
    const target = canvas.current, overlay = labels.current;
    if (!target || !overlay) return;
    let cancelled = false, drawId = 0, view:BattleView|undefined, observer:ResizeObserver|undefined;
    let loaded = false, error = '';
    const meter = new FrameMeter();
    const battle = createBattle(17);
    const previous = new Map<number, {x:number; y:number; travelled:number}>();
    if (stress) {
      battle.units = Array.from({length:56}, (_,i):Unit => {
        const card = stressCards[i%stressCards.length];
        const maxHp = cards[card].hp;
        const side:Side = i<28?'player':'bot';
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
      },quality,stress?stressCards:[],undefined,{art:version==='v3'?'v3':'fantasy',living:living(version),ultimate:version==='v6',initialUltra:tier==='ultra',focus:'focus' in framing?framing.focus:undefined,onArenaLoaded:ok=>{
        if(quality==='low'&&ok){loaded=true;setSettled(true);}
        if(!ok)setReport('Не удалось загрузить модель арены.');
      }});
      const resize = () => {
        const {width,height} = target.getBoundingClientRect();
        view?.resize(width,height,Math.min(2,devicePixelRatio));
      };
      observer = new ResizeObserver(resize);
      observer.observe(target);
      resize();
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      let prior=performance.now(), reportAt=prior, sceneTime=0;
      const draw=(now:number) => {
        const delta=now-prior;
        prior=now;
        const {layers,demo}=sceneOptions.current;
        if(!reduce)sceneTime+=delta;
        const tick=Math.floor(sceneTime/50);
        battle.tick=tick;
        for(let i=0;i<battle.units.length;i++){
          const unit=battle.units[i];
          previous.set(unit.id,{x:unit.x,y:unit.y,travelled:unit.travelled});
          unit.x=48+(i%7)*54+Math.sin((layers.motion?sceneTime:0)/900+i)*13;
          unit.y=202+Math.floor(i/7)*45+Math.cos((layers.motion?sceneTime:0)/960+i)*11;
          unit.travelled=sceneTime/34;
        }
        try {
          view?.render({battle,previous,quality,alpha:sceneTime/50-tick,selected:null,lowQuality:quality==='low',reducedMotion:reduce,quietEffects:!layers.motion,ultraEffects:tier==='ultra',
            observatory:layers,observatoryFeedback:demo.feedback,observatoryMinute:demo.minute,observatoryWon:demo.won});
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
  },[tier,version,shot,stress]);
  return <section className={css.stage} data-ready={settled} data-art={version} aria-label="Предпросмотр игровой арены">
    <div className={css.scene}><canvas ref={canvas} aria-label="3D-арена" /><canvas ref={labels} aria-hidden="true" /></div>
    <output className={css.stats} data-metrics>{report}</output>
  </section>;
}
