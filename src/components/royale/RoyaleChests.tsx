'use client';

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { chestArt, chestRules, chestTiers, chestTypes, type ChestEvent, type ChestInventory, type ChestTier } from '@/lib/royale/chests';
import { frameArt, frames, pointsForChest, titles } from '@/lib/royale/advancement';
import { Points } from './RoyaleAdvancement';
import { royaleRequest } from '@/lib/royale/client';
import type { RoyaleProfile } from '@/lib/royale/progress';
import type { RoyaleSound } from '@/lib/royale/sound';
import { KingdomDialog } from './KingdomDialog';
import type { Preferences } from './RoyalePreferences';
import s from './RoyaleChests.module.css';

const ChestScene = lazy(() => import('./RoyaleChestScene'));
type Inbox = { enabled: false } | { enabled: true; inventory: ChestInventory };
type Claim = { event: ChestEvent; inventory: ChestInventory; profile: RoyaleProfile; replay: boolean };

function RewardMetric({ kind, amount, label }: { kind: 'coin' | 'xp' | 'points'; amount: number; label: string }) {
  return <div className={s.metric} data-kind={kind}>
    {/* eslint-disable-next-line @next/next/no-img-element -- Small local transparent icons. */}
    <img src={frameArt + kind + '.webp'} alt="" width="44" height="44"/>
    <strong data-game-type="number">+{amount} <span>{label}</span></strong>
  </div>;
}

function Preview({ tier, immediate = false }: { tier: ChestTier; immediate?: boolean }) {
  // Native lazy loading keeps preview art out of the arena and below-the-fold requests.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={chestArt + tier + '-v2.webp'} alt="" width="454" height="400" loading={immediate ? "eager" : "lazy"} decoding="async" />;
}

export function RoyaleChests({ user, audio, preferences, progression, onProfile }: {
  user: User; audio: RoyaleSound; preferences: Preferences; progression: boolean; onProfile: (profile: RoyaleProfile) => void;
}) {
  const key = 'royale-chest-pending:' + user.uid;
  const [inventory, setInventory] = useState<ChestInventory>();
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<string | undefined>(() => {
    try {
      const previous = localStorage.getItem(key);
      if (previous && /^(silver|gold|magic|legendary)-[1-9]\d{0,14}$/.test(previous)) return previous;
    } catch { /* The next inventory read still reflects saved rewards. */ }
  });
  const [claiming, setClaiming] = useState(false);
  const [event, setEvent] = useState<ChestEvent>();
  const busy = useRef(false);
  const mounted = useRef(false);
  const revision = useRef(0);
  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    async function refresh() {
      if (busy.current) return;
      const sequence = ++revision.current;
      try {
        const inbox = await royaleRequest<Inbox>(user, undefined, '?view=chests', controller.signal);
        if (!mounted.current || sequence !== revision.current) return;
        setVisible(inbox.enabled);
        if (inbox.enabled) setInventory(inbox.inventory);
        setError('');
      } catch {
        if (mounted.current && !controller.signal.aborted && sequence === revision.current) {
          setVisible(true);
          setError('Не удалось загрузить сундуки. Проверьте соединение.');
        }
      }
    }
    void refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    return () => {
      mounted.current = false;
      controller.abort();
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [user]);

  async function claim(id: string) {
    if (busy.current) return;
    busy.current = true;
    revision.current++;
    audio.unlock();
    audio.play('chest-click');
    setError('');
    setPending(id);
    setClaiming(true);
    try { localStorage.setItem(key, id); } catch { /* Recovery is still safe with server state. */ }
    try {
      const result = await royaleRequest<Claim>(user, { action: 'chest-open', chestId: id });
      if (!mounted.current) return;
      setInventory(result.inventory);
      onProfile(result.profile);
      setEvent(result.event);
    } catch (problem) {
      if (mounted.current) setError(problem instanceof Error ? problem.message : 'Повторите открытие после восстановления связи.');
    } finally {
      busy.current = false;
      if (mounted.current) setClaiming(false);
    }
  }

  function acknowledge() {
    try { if (localStorage.getItem(key) === pending) localStorage.removeItem(key); } catch { /* Optional receipt recovery. */ }
    setPending(undefined);
    setEvent(undefined);
    if (progression && event) {
      const sequence=++revision.current;
      void royaleRequest<Inbox>(user,undefined,'?view=chests').then(result=>{
        if(mounted.current&&sequence===revision.current&&result.enabled)setInventory(result.inventory);
      }).catch(()=>undefined);
    }
  }

  if (!visible) return null;
  return <section className={s.panel} aria-labelledby="chests-title">
    <header className={s.header}><h2 id="chests-title">Сундуки</h2>
      {inventory && <p>До золотого сундука <b>{inventory.solvedInBatch}/{chestRules.goldEvery}</b></p>}
    </header>
    {error && <p className={s.error} role="alert">{error}</p>}
    {pending && !event && <div className={s.pending}>
      <button className={s.retry} disabled={claiming} onClick={() => void claim(pending)}>
        {claiming ? 'Открываем сундук…' : 'Повторить открытие'}
      </button>
      {error && !claiming && <button className={s.retry} onClick={acknowledge}>Вернуться к сундукам</button>}
    </div>}
    {inventory && <ul className={s.slots}>{chestTiers.map(tier => {
      const chest = chestTypes[tier];
      const slot = inventory.slots[tier];
      return <li key={tier} className={s.slot} data-tier={tier} data-ready={slot.count > 0}>
        <div className={s.art}><Preview tier={tier}/><span className={s.count} aria-label={'Доступно: ' + slot.count}>×{slot.count}</span></div>
        <h3>{chest.name}</h3>
        <p>{chest.condition}</p>
        <div className={s.value}><span>{chest.coins} монет</span><span>{chest.xp} XP</span>
          {progression&&<Points amount={pointsForChest[tier]}/>}
        </div>
        {progression&&slot.cosmetics&&<p>
          {slot.cosmetics.frame?frames[slot.cosmetics.frame].name:''}
          {slot.cosmetics.frame&&slot.cosmetics.title?' · ':''}
          {slot.cosmetics.title?titles[slot.cosmetics.title].name:''}
        </p>}
        <button type="button" disabled={!slot.next || Boolean(pending)} aria-label={'Открыть сундук: ' + chest.name}
          onClick={() => { if (slot.next) void claim(slot.next); }}>{slot.count ? 'Открыть' : 'Пусто'}</button>
      </li>;
    })}</ul>}
    {event && <ChestReveal key={event.id} event={event} audio={audio} preferences={preferences} onClose={acknowledge}/>}
  </section>;
}

function ChestReveal({ event, audio, preferences, onClose }: {
  event: ChestEvent; audio: RoyaleSound; preferences: Preferences; onClose: () => void;
}) {
  const [animate] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches && preferences.graphics === '3d');
  const [revealed, setRevealed] = useState(!animate);
  const settled = useRef(false);
  const [sceneLoaded, setSceneLoaded] = useState(false);
  const chest = chestTypes[event.tier];

  useEffect(() => {
    audio.duck(true);
    return () => audio.duck(false);
  }, [audio]);

  useEffect(() => {
    if (revealed || sceneLoaded) return;
    const fallback = window.setTimeout(() => setRevealed(true), 6500);
    return () => window.clearTimeout(fallback);
  }, [revealed, sceneLoaded]);

  useEffect(() => {
    if (revealed && !settled.current) {
      settled.current = true;
      audio.play('chest-reward');
    }
  }, [revealed, audio]);

  const loadScene = useCallback(() => setSceneLoaded(true), []);
  const reveal = useCallback(() => setRevealed(true), []);
  const failScene = useCallback(() => { setSceneLoaded(false); setRevealed(true); }, []);
  const soundOpening = useCallback(() => {
    audio.play('chest-lock');
    audio.play('chest-lid');
  }, [audio]);

  return <KingdomDialog title={chest.name + ' сундук'} onClose={revealed ? onClose : reveal} className={s.reveal}>
    <div className={s.revealLayout} data-tier={event.tier} data-revealed={revealed} data-motion={animate}>
      <header className={s.revealHead}><h2>{chest.name} сундук</h2>
        <button type="button" className={s.close} aria-label="Закрыть сундук" onClick={revealed ? onClose : reveal}>×</button></header>
      <div className={s.scene} data-chest-model={sceneLoaded ? '3d' : 'static'}>
        <div className={s.rays} aria-hidden="true"/>
        {!sceneLoaded && <Preview tier={event.tier} immediate/>}
        {animate && (!revealed || sceneLoaded) && <Suspense fallback={null}><ChestScene tier={event.tier} quality={preferences.quality} opened={revealed}
          onLoaded={loadScene} onFail={failScene} onOpen={soundOpening} onReveal={reveal}/></Suspense>}
        {revealed && animate && <div className={s.particles} aria-hidden="true">
          {Array.from({ length: preferences.quality === 'low' ? 6 : 12 }, (_, i) =>
            <i key={i} style={{ rotate: (i * 137.5) + 'deg', animationDelay: (i % 5) * 55 + 'ms' }}/>)}</div>}
      </div>
      <footer className={s.result}>
        {revealed ? <><div className={s.award} role="status">
          <RewardMetric kind="coin" amount={event.reward.coins} label="монет"/>
          <RewardMetric kind="xp" amount={event.reward.xp} label="XP"/>
          {event.reward.points!==undefined&&<RewardMetric kind="points" amount={event.reward.points} label="оч. прокачки"/>}
          {event.reward.frame&&<div className={s.cosmetic}>
            {/* eslint-disable-next-line @next/next/no-img-element -- Local cosmetic artwork. */}
            <img src={frameArt + event.reward.frame + '.webp'} alt="" width="82" height="82"/>
            <div><small>Рамка профиля</small><strong>{frames[event.reward.frame].name}</strong></div>
          </div>}
          {event.reward.title&&<div className={s.cosmetic}><div><small>Титул</small>
            <strong>{titles[event.reward.title].name}</strong><small>{titles[event.reward.title].condition}</small></div></div>}
        </div>
          <button type="button" className={s.continue} onClick={onClose}>Продолжить</button></>
          : <button type="button" className={s.retry} onClick={() => setRevealed(true)}>Пропустить анимацию</button>}
      </footer>
    </div>
  </KingdomDialog>;
}
