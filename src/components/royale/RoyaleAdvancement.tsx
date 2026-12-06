/* eslint-disable @next/next/no-img-element -- Small local illustrations with alpha. */
'use client';

import { useState } from 'react';
import { frameArt, frames, titles, type FrameId, type TitleId } from '@/lib/royale/advancement';
import { cardIds, cards } from '@/lib/royale/config';
import { leagueProgress } from '@/lib/royale/leagues';
import { achievementLabels, playerLevel, type RoyaleProfile } from '@/lib/royale/progress';
import { CardArtwork } from './CardArtwork';
import { KingdomDialog } from './KingdomDialog';
import s from './RoyaleAdvancement.module.css';

const number = new Intl.NumberFormat('ru-RU');

export function Points({ amount }: { amount: number }) {
  return <span className={s.points}><img src={frameArt + 'points.webp'} alt="" width="24" height="24"/>{number.format(amount)} <span>оч. прокачки</span></span>;
}

export function ProfileAvatar({ frame, portrait }: { frame?: FrameId | null; portrait?: string | null }) {
  return <span className={s.avatar}>
    <span className={s.portrait}>{portrait?.startsWith('https://') ? <img alt="" src={portrait} referrerPolicy="no-referrer"/> : <CardArtwork id="knight"/>}</span>
    {frame && <img className={s.rim} src={frameArt + frame + '.webp'} alt="" width="288" height="288"/>}
  </span>;
}

export function RoyaleAdvancement({ profile, unified, name, portrait, busy, error, onSelect, onClose }: {
  profile: RoyaleProfile; unified: boolean; name?: string | null; portrait?: string | null; busy: boolean; error: string;
  onSelect: (style: { frame?: FrameId | null; title?: TitleId | null }) => void; onClose: () => void;
}) {
  const [view,setView] = useState<'frames' | 'titles'>('frames');
  const data = profile.advancement;
  if (!data) return null;
  const league = leagueProgress(profile.trophies).current;
  return <KingdomDialog title="Профиль и награды" onClose={onClose} className={s.dialog}>
    <header className={s.heading}><span>Профиль и награды</span><button type="button" onClick={onClose} aria-label="Закрыть профиль">×</button></header>
    <div className={s.identity}>
      <ProfileAvatar frame={data.frame} portrait={portrait}/>
      <div><h2>{name || 'Игрок'}</h2><p>{data.title ? titles[data.title].name : 'Без титула'}</p><small>{league.name}</small></div>
    </div>
    <dl className={s.balance}>
      <div><dt>Уровень аккаунта</dt><dd data-game-type="number">{playerLevel(profile.xp)}</dd></div>
      <div><dt>Кубки</dt><dd data-game-type="number">{number.format(profile.trophies)}</dd></div>
      <div><dt>Монеты</dt><dd data-game-type="number">{number.format(profile.coins)}</dd></div>
      <div><dt>Прокачка</dt><dd><Points amount={data.points}/></dd></div>
    </dl>
    {unified && <details className={s.achievements}>
      <summary>Уровни персонажей</summary>
      <dl className={s.levelList}>{cardIds.map(id => <div key={id}><dt>{cards[id].name}</dt><dd data-game-type="number">{data.levels[id]} / 10</dd></div>)}</dl>
    </details>}
    {(profile.achievements.length > 0 || data.titles.length > 0) && <details className={s.achievements}>
      <summary>Достижения и полученные титулы</summary>
      <ul>{[...new Set([...profile.achievements.map(id => achievementLabels[id]), ...data.titles.map(id => titles[id].name)])].map(label => <li key={label}>{label}</li>)}</ul>
    </details>}
    {error && <p role="alert">{error}</p>}
    <div className={s.switcher} aria-label="Персонализация">
      <button type="button" aria-pressed={view==='frames'} onClick={()=>setView('frames')}>Рамки · {data.frames.length}/{Object.keys(frames).length}</button>
      <button type="button" aria-pressed={view==='titles'} onClick={()=>setView('titles')}>Титулы · {data.titles.length}/{Object.keys(titles).length}</button>
    </div>
    {view==='frames' ? <>
      <button type="button" className={s.reset} disabled={busy || !data.frame} onClick={()=>onSelect({frame:null})}>Стандартная рамка</button>
      <ul className={s.frames}>
        {(Object.keys(frames) as FrameId[]).map(id => {
          const owned=data.frames.includes(id), active=id===data.frame;
          return <li key={id} data-owned={owned} data-active={active}>
            <img src={frameArt + id + '.webp'} width="112" height="112" alt="" loading="lazy" decoding="async"/>
            <strong>{frames[id].name}</strong><small>{frames[id].condition}</small>
            <button type="button" disabled={busy||!owned||active} aria-label={'Выбрать рамку «'+frames[id].name+'»'} onClick={()=>onSelect({frame:id})}>{active?'Выбрана':owned?'Выбрать':'Закрыта'}</button>
          </li>;
        })}
      </ul>
    </> : <>
      <button type="button" className={s.reset} disabled={busy || !data.title} onClick={()=>onSelect({title:null})}>Снять титул</button>
      <ul className={s.titles}>
        {(Object.keys(titles) as TitleId[]).map(id => {
          const owned=data.titles.includes(id), active=id===data.title;
          return <li key={id} data-owned={owned} data-active={active}><div><strong>{titles[id].name}</strong><small>{titles[id].condition}</small></div>
            <button type="button" disabled={busy||!owned||active} aria-label={'Выбрать титул «'+titles[id].name+'»'} onClick={()=>onSelect({title:id})}>{active?'Выбран':owned?'Выбрать':'Закрыт'}</button></li>;
        })}
      </ul>
    </>}
  </KingdomDialog>;
}
