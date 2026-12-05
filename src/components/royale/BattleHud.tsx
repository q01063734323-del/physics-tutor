'use client';

import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { balance, cards, characterLevel, type CardId, type RoyaleSettings } from '@/lib/royale/config';
import { BattleIcon } from './RoyaleBattleIcon';
import { CardArtwork } from './CardArtwork';
import b from './RoyaleBattle.module.css';

type HeaderProps = {
  seconds: number;
  scorePlayer: number;
  scoreBot: number;
  scoreboard?: Ref<HTMLDivElement>;
  inert?: boolean;
  statsOpen?: boolean;
  settingsOpen?: boolean;
  fullscreen?: boolean;
  practice?: boolean;
  onStats?: () => void;
  onSettings?: () => void;
  onFullscreen?: () => void;
  onPause?: () => void;
};

export function BattleHeader({seconds,scorePlayer,scoreBot,scoreboard,inert,statsOpen,settingsOpen,fullscreen,practice,onStats,onSettings,onFullscreen,onPause}: HeaderProps) {
  return <header className={b.topBar} data-hud-part="header" inert={inert}>
    <div className={b.wordmark} data-hud-part="wordmark" role="img" aria-label="Physics Royale">
      <div className={b.crest} data-hud-part="crest"><BattleIcon name="atom"/></div>
      <div aria-hidden="true">PHYSICS<span>ROYALE</span></div>
    </div>
    <div ref={scoreboard} className={b.scoreboard} data-hud-part="scoreboard">
      <div className={b.team} data-team="player" aria-label="Башни, разрушенные игроком">
        <BattleIcon name="crown"/><b key={scorePlayer}>{scorePlayer}</b>
      </div>
      <div className={b.clock} data-hud-part="clock" aria-label="Осталось времени" data-urgent={seconds<=30}>
        <span key={seconds}>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</span>
      </div>
      <div className={b.team} data-team="opponent" aria-label="Башни, разрушенные соперником">
        <b key={scoreBot}>{scoreBot}</b><BattleIcon name="crown"/>
      </div>
    </div>
    <div className={b.toolbar} data-hud-part="toolbar">
      <button type="button" className={b.iconButton} onClick={onStats}
        aria-expanded={statsOpen} aria-label="Статистика матча" title="Статистика матча"><BattleIcon name="stats"/></button>
      <button type="button" className={b.iconButton} onClick={onSettings}
        aria-expanded={settingsOpen} aria-label="Настройки звука и графики" title="Настройки"><BattleIcon name="settings"/></button>
      <button type="button" className={b.iconButton} onClick={onFullscreen}
        aria-pressed={fullscreen} aria-label={fullscreen?'Выйти из полноэкранного режима':'Полноэкранный режим'}
        title={fullscreen?'Выйти из полноэкранного режима':'Полноэкранный режим'}><BattleIcon name={fullscreen?'shrink':'fullscreen'}/></button>
      <button type="button" className={b.iconButton} onClick={onPause}
        aria-label={practice?'Пауза':'Меню'} title={practice?'Пауза':'Меню'}><BattleIcon name="pause"/></button>
    </div>
  </header>;
}

type DeckProps = {
  hand: readonly CardId[];
  energy: number;
  selected?: CardId|null;
  dragging?: CardId|null;
  level?: (card:CardId)=>number;
  upgraded?: boolean;
  disabled?: boolean;
  inert?: boolean;
  lessonOpen?: boolean;
  rewards: RoyaleSettings['rewards'];
  earned?: number;
  energyRef?: Ref<HTMLDivElement>;
  onSolve?: () => void;
  cardProps?: (card:CardId)=>ButtonHTMLAttributes<HTMLButtonElement>;
  children?: ReactNode;
};

export function BattleDeck({hand,energy,selected,dragging,level,upgraded,disabled,inert,lessonOpen,rewards,earned=0,energyRef,onSolve,cardProps,children}: DeckProps) {
  const withLevel=upgraded ? level??characterLevel : undefined;
  return <section className={b.dock} data-deck-part="dock" aria-label="Карты и энергия" inert={inert}>
    {children}
    <span aria-hidden="true" className={b.deckFitting} data-deck-part="fitting"/>
    <div className={b.hand} data-deck-part="hand" aria-label="Четыре активные карты">
      {hand.map(card=>{
        const cost=cards[card].cost, deficit=cost-energy;
        return <button type="button" className={b.card} key={card}
          data-card={card} data-unaffordable={deficit>0} data-dragging={dragging===card} aria-pressed={selected===card}
          aria-label={`${cards[card].name}${withLevel?`, уровень ${withLevel(card)}`:''}, ${cost} энергии${deficit>0?`, не хватает ${deficit}`:''}`}
          disabled={disabled} {...cardProps?.(card)}>
          <CardArtwork id={card}/>
          <span className={b.cardCost} data-deck-part="cost">{cost}</span>
          {withLevel&&<span className={b.cardLevel} data-deck-part="level" aria-hidden="true">Ур. {withLevel(card)}</span>}
          {deficit>0&&<span className={b.cardDeficit} data-deck-part="deficit" aria-hidden="true">−{deficit}</span>}
          <b>{cards[card].name}</b>
        </button>;
      })}
    </div>
    <div data-deck-part="controls" className={b.deckControls}>
      <div className={b.energy} data-deck-part="energy" ref={energyRef} data-earned={earned>0}>
        <div className={b.energyGem} data-deck-part="crystal"><BattleIcon name="energy"/></div>
        <span className={b.energyNumber} data-deck-part="number"><b>{energy}</b><small> / {balance.maxEnergy}</small></span>
        <div className={b.energySegments} data-deck-part="segments" role="meter" aria-label="Энергия" aria-valuemin={0}
          aria-valuemax={balance.maxEnergy} aria-valuenow={energy}>
          {Array.from({length:balance.maxEnergy},(_,index)=><i key={index} data-filled={energy>index}/>)}
        </div>
      </div>
      <button type="button" className={`${b.goldButton} ${b.solve}`} data-deck-part="solve"
        data-needs-energy={hand.some(card=>energy<cards[card].cost)}
        aria-controls={lessonOpen===undefined?undefined:"royale-task"} aria-expanded={lessonOpen} disabled={disabled} onClick={onSolve}>
        <i aria-hidden="true"><BattleIcon name="atom"/></i>
        <span><b>Решить задачу</b><small>+{rewards.easy} / +{rewards.medium} / +{rewards.hard}</small></span>
      </button>
    </div>
  </section>;
}
