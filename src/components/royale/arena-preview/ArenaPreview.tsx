'use client';

import { useEffect, useRef, useState } from 'react';
import { cardIds, cards, isSpell, type Side } from '@/lib/royale/config';
import { createBattle, type Unit } from '@/lib/royale/engine';
import type { BattleView } from '@/lib/royale/presentation';
import { arenaLooks, defaultArenaArt, type ArenaArtStyle } from '@/lib/royale/three/arena-art';
import { FrameMeter } from '@/lib/royale/quality';
import css from './ArenaPreview.module.css';

const views = {
  field: { label: 'Вся арена' },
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
} as const;
type Shot = keyof typeof views;
const tiers = [ ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']] as const;
type Tier = typeof tiers[number][0];
const stressCards = cardIds.filter(card => !isSpell(card));

export function ArenaPreview() {
  const [tier, setTier] = useState<Tier>('medium');
  const [style, setStyle] = useState<ArenaArtStyle>(defaultArenaArt);
  const [shot, setShot] = useState<Shot>('field');
  const [stress, setStress] = useState(false);
  const [playing, setPlaying] = useState(true);
  return <main className={css.page}>
    <header className={css.header}><div><h1>Арена «Обсерватория»</h1><p>Сравнение оформления в игровой камере</p></div><a href="/royale">В игру</a></header>
    <div className={css.styles} role="group" aria-label="Художественный стиль">
      {arenaLooks.map(([id,label]) => <button key={id} type="button" aria-pressed={style===id} onClick={() => setStyle(id)}>{label}</button>)}
    </div>
    <div className={css.controls} aria-label="Настройки сравнения">
      <div className={css.tiers} role="group" aria-label="Качество графики">{tiers.map(([id, label]) => <button key={id} type="button" aria-pressed={tier === id} onClick={() => setTier(id)}>{label}</button>)}</div>
      <label>Ракурс<select value={shot} onChange={event => setShot(event.target.value as Shot)}>{Object.entries(views).map(([id, view]) => <option key={id} value={id}>{view.label}</option>)}</select></label>
      <label className={css.option}><input type="checkbox" checked={playing} onChange={event => setPlaying(event.target.checked)} />Анимация</label>
      <label className={css.option}><input type="checkbox" checked={stress} onChange={event => setStress(event.target.checked)} />56 бойцов</label>
    </div>
    <Stage key={tier+shot+stress+(style==='v3'?'v3':'v4')} tier={tier} style={style} shot={shot} stress={stress} playing={playing} />
  </main>;
}

function Stage({tier, style, shot, stress, playing}: {tier:Tier; style:ArenaArtStyle; shot:Shot; stress:boolean; playing:boolean}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLCanvasElement>(null);
  const animate = useRef(playing);
  const art = useRef(style);
  const viewRef = useRef<BattleView|null>(null);
  const [report, setReport] = useState('Загрузка 3D-сцены…');
  const [settled, setSettled] = useState(false);
  useEffect(() => { animate.current = playing; }, [playing]);
  useEffect(() => {
    art.current=style;
    if(style!=='v3')viewRef.current?.setArenaArtStyle?.(style);
  },[style]);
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
      },quality,stress?stressCards:[],undefined,{art:art.current,initialUltra:tier==='ultra',focus:'focus' in framing?framing.focus:undefined,onArenaLoaded:ok=>{
        if(quality==='low'&&ok){loaded=true;setSettled(true);}
        if(!ok)setReport('Не удалось загрузить модель арены.');
      }});
      viewRef.current=view;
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
        if(animate.current&&!reduce)sceneTime+=delta;
        const tick=Math.floor(sceneTime/50);
        battle.tick=tick;
        for(let i=0;i<battle.units.length;i++){
          const unit=battle.units[i];
          previous.set(unit.id,{x:unit.x,y:unit.y,travelled:unit.travelled});
          unit.x=48+(i%7)*54+Math.sin(sceneTime/900+i)*13;
          unit.y=202+Math.floor(i/7)*45+Math.cos(sceneTime/960+i)*11;
          unit.travelled=sceneTime/34;
        }
        try {
          view?.render({battle,previous,quality,alpha:sceneTime/50-tick,selected:null,lowQuality:quality==='low',reducedMotion:reduce||!animate.current,ultraEffects:tier==='ultra'});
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
    return()=>{cancelled=true;cancelAnimationFrame(drawId);observer?.disconnect();viewRef.current=null;view?.dispose();};
  },[tier,shot,stress]);
  return <section className={css.stage} data-ready={settled} data-art={style} aria-label="Предпросмотр игровой арены">
    <div className={css.scene}><canvas ref={canvas} aria-label="3D-арена" /><canvas ref={labels} aria-hidden="true" /></div>
    <output className={css.stats} data-metrics>{report}</output>
  </section>;
}
