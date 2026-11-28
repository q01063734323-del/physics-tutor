'use client';
import {useEffect,useState} from 'react';
import {readLocalRecord,writeLocalRecord} from '@/lib/blitz/storage';
import {soundtrack,soundtrackLicense,type Track} from '@/lib/royale/soundtrack';
import type {GraphicsMode} from '@/lib/royale/presentation';
import type {KingdomQuality} from '@/lib/royale/quality';
import s from './Royale.module.css';
export type Preferences={sound:boolean;volume:number;music:number;quality:KingdomQuality;graphics:GraphicsMode;haptics:boolean};
export const defaultPreferences:Preferences={sound:true,volume:.25,music:.45,quality:'auto',graphics:'3d',haptics:false};
export function useRoyalePreferences(){const [preferences,setPreferences]=useState(defaultPreferences),[ready,setReady]=useState(false);useEffect(()=>{let active=true;void readLocalRecord<Partial<Preferences>>('royale-preferences',{}).then(data=>{if(active){setPreferences({sound:data.sound??defaultPreferences.sound,volume:Math.min(1,Math.max(0,typeof data.volume==='number'&&Number.isFinite(data.volume)?data.volume:.25)),music:Math.min(1,Math.max(0,typeof data.music==='number'&&Number.isFinite(data.music)?data.music:defaultPreferences.music)),quality:data.quality==='low'||data.quality==='high'||data.quality==='medium'||data.quality==='ultra'?data.quality:'auto',graphics:data.graphics==='2d'?'2d':'3d',haptics:data.haptics===true});setReady(true);}}).catch(()=>{if(active)setReady(true);});return()=>{active=false;};},[]);function update(patch:Partial<Preferences>){setPreferences(previous=>{const next={...previous,...patch};void writeLocalRecord('royale-preferences',next).catch(()=>undefined);return next;});}return {preferences,update,ready};}
export function PreferenceFields({value,onChange}:{value:Preferences;onChange:(patch:Partial<Preferences>)=>void}){return <div className={s.preferences}><button aria-pressed={value.sound} onClick={()=>onChange({sound:!value.sound})}>Звук: {value.sound?'включён':'выключен'}</button><label>Громкость эффектов<input type="range" min="0" max="1" step=".05" value={value.volume} onChange={e=>onChange({volume:Number(e.target.value)})}/></label><label>Громкость музыки<input type="range" min="0" max="1" step=".05" value={value.music} onChange={e=>onChange({music:Number(e.target.value)})}/></label><label>Качество графики<select value={value.quality} onChange={e=>onChange({quality:e.target.value as KingdomQuality})}><option value="auto">Автоматически</option><option value="ultra">Ultra · королевство</option><option value="high">Высокое</option><option value="medium">Среднее</option><option value="low">Низкое · экономное</option></select></label><button aria-pressed={value.haptics} onClick={()=>onChange({haptics:!value.haptics})}>Вибрация: {value.haptics?'разрешена':'выключена'}</button><small>Вибрация доступна только на поддерживаемых устройствах. Графика не меняет правила или скорость симуляции.</small></div>;}
export function RoyalePreferences({preferences,update}:{preferences:Preferences;update:(patch:Partial<Preferences>)=>void}){
 return <section className={s.screenEnter}>
  <h2>Атмосфера и производительность</h2>
  <p>Браузер включает звук после первого нажатия. Громкость сохраняется на этом устройстве.</p>
  <PreferenceFields value={preferences} onChange={update}/>
  <details><summary>Музыка и лицензии</summary>
   <ul>{(Object.keys(soundtrack) as Track[]).map(track=>{
    const {title,author,page,license}=soundtrack[track];
    return <li key={track}><a href={`https://opengameart.org/content/${page}`} target="_blank" rel="noreferrer">{title}</a> · {author} · <a href={soundtrackLicense(track)} target="_blank" rel="noreferrer">{license}</a></li>;
   })}</ul>
   <p>Записи перекодированы в AAC. Музыкальные версии сохранены.</p>
  </details>
 </section>;
}
