'use client';

import {useEffect,useRef,useState} from 'react';
import {cardIds,cards} from '@/lib/royale/config';
import {createBattleAudio,type Audition} from '@/lib/royale/battle-audio';
import type {BattleCue} from '@/lib/royale/battle-cues';
import {createV2BattleAudio} from './battle-audio-v2';
import {createLegacyBattleAudio} from './legacy-audio';
import {createPreviewScene,type PreviewAction,type PreviewTarget} from './preview-scene';
import css from './BattleEffectsPreview.module.css';

const actions: [PreviewAction,string][]=[
 ['idle','Ожидание'],['move','Движение'],['spawn','Появление'],['attack','Способность'],
 ['impact','Попадание'],['hit','Получение урона'],['defeat','Исчезновение / разрушение'],['all','Полный показ'],
];
type Version='V1'|'V2'|'V3';
type Control={play:(target:PreviewTarget,action:PreviewAction,version:Version,layer:Audition)=>void};
const towerNames=['Синяя левая','Синяя правая','Синяя центральная','Красная левая','Красная правая','Красная центральная'];

export function BattleEffectsPreview(){
 const arena=useRef<HTMLCanvasElement>(null), hp=useRef<HTMLCanvasElement>(null), controller=useRef<Control>(null);
 const [target,setTarget]=useState<PreviewTarget>('knight'),[version,setVersion]=useState<Version>('V3'),[layer,setLayer]=useState<Audition>('mix');
 const [caption,setCaption]=useState('Загрузка арены'),[ready,setReady]=useState(false),[error,setError]=useState('');
 useEffect(()=>{
  let closed=false;
  const canvas=arena.current, overlay=hp.current;
  if(!canvas||!overlay)return;
  let context:AudioContext|undefined, current:Version='V3', audition:Audition='mix';
  let v1:ReturnType<typeof createLegacyBattleAudio>|undefined, v2:ReturnType<typeof createV2BattleAudio>|undefined, v3:ReturnType<typeof createBattleAudio>|undefined;
  let cleanup:((()=>void))|undefined;
  const emit=(cue:BattleCue)=>{
   if(current==='V3')v3?.play(cue,audition,true);
   else if(current==='V2')v2?.play(cue);
   else v1?.play({...cue,voice:cue.voice==='tower-guard'||cue.voice==='tower-king'?'tower':cue.voice,phase:cue.phase==='hit'?'impact':cue.phase});
  };
  const scene=createPreviewScene(emit,setCaption);
  const started=performance.now();
  const clock=(now=performance.now())=>Math.max(0,(now-started)/1000);
  void import('@/lib/royale/three/renderer').then(({create3DView})=>{
   if(closed)return;
   const font=getComputedStyle(canvas).getPropertyValue('--font-display').trim()||'system-ui';
   const view=create3DView(canvas,overlay,'academy',message=>{if(message.includes('WebGL'))setError(message);},undefined,'medium',['knight'],font+', sans-serif');
   const resize=()=>{const {width,height}=canvas.getBoundingClientRect();view.resize(width,height,Math.min(2,devicePixelRatio));};
   const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
   controller.current={play(selection,action,sound,listen){
    if(!context){
     try{
      const ctx=new AudioContext(), master=ctx.createGain(), limiter=ctx.createDynamicsCompressor();
      context=ctx;master.gain.value=.66;limiter.threshold.value=-13;
      master.connect(limiter).connect(ctx.destination);
      v1=createLegacyBattleAudio(ctx,master);v2=createV2BattleAudio(ctx,master);v3=createBattleAudio(ctx,master);
     }catch{setError('Браузер не открыл аудиоконтекст. Анимации доступны.');}
    }
    void context?.resume().catch(()=>undefined);
    v1?.stop();v2?.stop();v3?.stop();current=sound;audition=listen;
    if(sound==='V3'){
     const tower=selection.startsWith('tower-');
     const towerVoice=(selection==='tower-2'||selection==='tower-5')?'tower-king':'tower-guard';
     const voice=tower?towerVoice:selection as (typeof cardIds)[number];
     v3?.prepare(action==='tour'?[...cardIds,'tower-guard','tower-king']:[voice]);
    }
    scene.play(clock(),selection,action);
   }};
   scene.play(clock(),'knight','idle');setReady(true);
   const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
   let id=0;
   const draw=(now:number)=>{
    const state=scene.frame(clock(now));
    view.render({...state,alpha:1,selected:null,quality:'medium',lowQuality:false,reducedMotion:reduced});
    id=requestAnimationFrame(draw);
   };
   id=requestAnimationFrame(draw);
   cleanup=()=>{cancelAnimationFrame(id);observer.disconnect();view.dispose();};
  }).catch(()=>{if(!closed)setError('Не удалось запустить 3D. Проверьте поддержку WebGL 2.');});
  return()=>{closed=true;controller.current=null;cleanup?.();v1?.dispose();v2?.dispose();v3?.dispose();void context?.close();};
 },[]);
 const towerSelected=target.startsWith('tower-');
 const play=(action:PreviewAction)=>controller.current?.play(target,action,version,version==='V3'?layer:'mix');
 return <main className={css.lab}>
  <header><h1>Лаборатория боевых эффектов</h1><a href="/royale">В игру</a></header>
  <div className={css.layout}>
   <section aria-label="Арена предпросмотра" className={css.stage}>
    <canvas ref={arena} aria-label="3D-арена Physics Royale"/>
    <canvas ref={hp} aria-hidden="true"/>
    <p className={css.caption} role="status">{caption}</p>
   </section>
   <section aria-label="Управление предпросмотром" className={css.controls}>
    <label>Персонаж или башня<select aria-label="Персонаж или башня" value={target} onChange={event=>{
     const selection=event.target.value as PreviewTarget;
     const listen=selection.startsWith('tower-')&&layer==='voice'?'mix':layer;
     setTarget(selection);setLayer(listen);controller.current?.play(selection,'idle',version,listen);
    }}>
     <optgroup label="16 карт">{cardIds.map(id=><option key={id} value={id}>{cards[id].name}</option>)}</optgroup>
     <optgroup label="Шесть башен">{towerNames.map((name,i)=><option key={name} value={`tower-${i}`}>{name}</option>)}</optgroup>
    </select></label>
    <fieldset><legend>Версия звука</legend>{(['V1','V2','V3'] as const).map(skin=><button type="button" aria-pressed={version===skin} key={skin} onClick={()=>{
     setVersion(skin);controller.current?.play(target,'idle',skin,layer);
    }}>{skin}</button>)}</fieldset>
    {version==='V3'&&<fieldset className={css.layers}><legend>Что прослушать</legend>
     {([['mix','Вместе'],['voice','Только голос'],['effects','Только эффекты']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={layer===id} disabled={towerSelected&&id==='voice'} onClick={()=>{
      setLayer(id);controller.current?.play(target,'idle',version,id);
     }}>{label}</button>)}
    </fieldset>}
    <div className={css.actions}>{actions.map(([key,label])=><button disabled={!ready} type="button" key={key} onClick={()=>play(key)}>{label}</button>)}</div>
    <button className={css.primary} disabled={!ready} type="button" onClick={()=>play('tour')}>Показ всех карт и башен</button>
    {error&&<p role="alert">{error}</p>}
   </section>
  </div>
 </main>;
}
