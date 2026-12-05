import { createBattleAudio } from './battle-audio';
import type { BattleCue, BattleVoice } from './battle-cues';
import { soundtrack, soundtrackPath, type Track } from './soundtrack';

const transition = 1.75;
type Effect = 'hit' | 'spawn' | 'collapse' | 'fire' | 'correct' | 'wrong' | 'select' | 'start' | 'menu' | 'countdown' | 'chest-click' | 'chest-lock' | 'chest-lid' | 'chest-reward';
type Voice = { track: Track; source: AudioBufferSourceNode; gain: GainNode; start: number; offset: number; fadeIn: number; fadeOut?: { start: number; end: number; gain: number } };
const loops = (track: Track) => track === 'menu' || track === 'arena';

export class RoyaleSound {
  private context?: AudioContext;
  private musicBus?: GainNode;
  private effectsBus?: GainNode;
  private interfaceBus?: GainNode;
  private masterBus?: GainNode;
  private arenaAudio?: ReturnType<typeof createBattleAudio>;
  private master = .85;
  private ui = .25;
  private hidden = false;
  private buffers = new Map<Track, Promise<AudioBuffer>>();
  private voices = new Set<Voice>();
  private voice?: Voice;
  private desired?: Track;
  private menuOffset = 0;
  private muted = true;
  private music = .45;
  private volume = .25;
  private ducked = false;
  private lastEffect = -1;
  private playedResult = false;
  private noise?: AudioBuffer;

  private get playable() {
    return !this.muted && this.master > 0 && this.music > 0;
  }

  configure(sound: boolean, volume: number, music: number, master = .85, ui = volume) {
    const wasPlayable = this.playable;
    this.muted = !sound;
    this.volume = volume;
    this.music = music;
    this.master = master;
    this.ui = ui;
    this.updateVolume();
    if (!this.playable && wasPlayable && this.voice) {
      if (this.voice.track === 'menu') this.rememberMenu(this.voice);
      this.fade(this.voice, this.context!.currentTime, .06);
      this.voice = undefined;
    }
    void this.sync();
  }

  unlock = () => {
    if (this.hidden || this.muted || this.master <= 0 || (this.music <= 0 && this.volume <= 0 && this.ui <= 0)) return;
    try {
      if (!this.context) {
        const context = new AudioContext();
        this.context = context;
        this.musicBus = context.createGain();
        this.effectsBus = context.createGain();
        this.interfaceBus = context.createGain();
        this.masterBus = context.createGain();
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -13;
        limiter.knee.value = 12;
        limiter.ratio.value = 7;
        this.musicBus.gain.value = this.music * (this.ducked ? .2 : 1);
        this.effectsBus.gain.value = this.volume * (this.ducked ? .2 : 1);
        this.interfaceBus.gain.value = this.ui;
        this.masterBus.gain.value = this.master;
        this.musicBus.connect(this.masterBus);
        this.effectsBus.connect(this.masterBus);
        this.interfaceBus.connect(this.masterBus);
        this.masterBus.connect(limiter).connect(context.destination);
        this.arenaAudio = createBattleAudio(context, this.effectsBus);
        this.arenaAudio.atmosphere(this.desired === 'arena');
        context.addEventListener('statechange', this.stateChanged);
      }
      const context = this.context;
      const resume = context.state === 'running' ? Promise.resolve() : context.resume();
      void resume.then(() => {
        if (this.context === context) void this.sync();
      }).catch(() => undefined);
    } catch {
      // Audio is optional on devices without Web Audio.
    }
  };

  private stateChanged = () => {
    if (this.context?.state === 'running') void this.sync();
  };

  visibility = () => {
    this.hidden = document.visibilityState === 'hidden';
    this.updateVolume();
    this.restore();
  };

  restore = () => {
    if (!this.hidden && this.context) this.unlock();
  };

  prepareBattle(voices: readonly BattleVoice[]) {
    this.arenaAudio?.prepare(['tower-guard', 'tower-king', ...voices]);
  }

  stopBattle() {
    this.arenaAudio?.stop();
    this.arenaAudio?.atmosphere(false);
  }

  battle(cue: BattleCue) {
    if (!this.hidden && !this.muted && this.master > 0 && this.volume > 0 && this.context?.state === 'running') {
      this.arenaAudio?.play(cue);
    }
  }

  scene(track?: Track) {
    if (this.desired === track) return;
    const leavingArena = this.desired === 'arena' && track !== 'menu';
    this.desired = track;
    this.arenaAudio?.atmosphere(track === 'arena');
    if (leavingArena && !this.muted && this.master > 0 && this.volume > 0) this.arenaAudio?.stinger('finish');
    this.playedResult = false;
    if (!track && this.voice && this.context) {
      for (const voice of this.voices) this.fade(voice, this.context.currentTime, .3);
      this.voice = undefined;
    }
    void this.sync();
  }

  duck(open: boolean) {
    if (this.ducked === open) return;
    this.ducked = open;
    this.updateVolume();
  }

  private updateVolume() {
    if (!this.context || !this.musicBus || !this.effectsBus || !this.masterBus || !this.interfaceBus) return;
    const now = this.context.currentTime;
    this.musicBus.gain.setTargetAtTime(this.playable ? this.music * (this.ducked ? .2 : 1) : 0, now, .06);
    this.effectsBus.gain.setTargetAtTime(this.volume * (this.ducked ? .2 : 1), now, .045);
    this.interfaceBus.gain.setTargetAtTime(this.ui, now, .025);
    this.masterBus.gain.setTargetAtTime(this.hidden || this.muted ? 0 : this.master, now, .045);
  }

  private load(track: Track, context: AudioContext) {
    const cached = this.buffers.get(track);
    if (cached) return cached;
    const pending = fetch(soundtrackPath + soundtrack[track].file)
      .then(response => {
        if (!response.ok) throw new Error('Soundtrack unavailable');
        return response.arrayBuffer();
      }).then(bytes => context.decodeAudioData(bytes)).then(buffer => {
        if (loops(track)) this.smoothLoopBoundary(buffer);
        return buffer;
      }).catch(error => {
        if (this.buffers.get(track) === pending) this.buffers.delete(track);
        throw error;
      });
    this.buffers.set(track, pending);
    return pending;
  }

  private smoothLoopBoundary(buffer: AudioBuffer) {
    // Smooth the codec/source discontinuity without changing the loop length.
    const count = Math.min(Math.round(buffer.sampleRate * .004), buffer.length - 1);
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const samples = buffer.getChannelData(channel);
      const correction = samples[0] - samples[samples.length - 1];
      for (let i = 1; i <= count; i++) {
        const weight = (count - i + 1) / count;
        samples[samples.length - i] += correction * weight * weight;
      }
    }
  }

  private rememberMenu(voice: Voice) {
    const elapsed = Math.max(0, this.context!.currentTime - voice.start);
    this.menuOffset = (voice.offset + elapsed) % voice.source.buffer!.duration;
  }

  private fade(voice: Voice, start: number, duration: number) {
    const parameter = voice.gain.gain;
    const previous = voice.fadeOut;
    if (previous && previous.end <= start + duration) return;
    const gain = previous
      ? previous.gain * Math.max(0, (previous.end - start) / (previous.end - previous.start))
      : Math.max(0, Math.min(1, (start - voice.start) / voice.fadeIn));
    parameter.cancelScheduledValues(start);
    parameter.setValueAtTime(gain, start);
    parameter.linearRampToValueAtTime(0, start + duration);
    voice.fadeOut = { start, end: start + duration, gain };
    voice.source.stop(start + duration);
  }

  private async sync() {
    const context = this.context;
    const track = this.desired;
    if (this.hidden || !context || context.state !== 'running' || !this.musicBus || !track || !this.playable ||
        this.voice?.track === track || (!loops(track) && this.playedResult)) return;
    try {
      const buffer = await this.load(track, context);
      if (this.hidden || context.state !== 'running' || this.context !== context || this.desired !== track || !this.musicBus || !this.playable ||
          this.voice?.track === track || (!loops(track) && this.playedResult)) return;

      const previous = this.voice;
      const now = context.currentTime;
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      source.loop = loops(track);
      source.connect(gain).connect(this.musicBus);

      // Briefly release the arena before the first note so the result cue
      // lands with the crown, with no arena music underneath the fanfare.
      const result = !source.loop;
      const crossfade = previous !== undefined && loops(previous.track) && !result;
      const start = now + (previous && !crossfade ? .06 : 0);
      if (previous?.track === 'menu') this.rememberMenu(previous);
      for (const voice of this.voices) {
        if (voice !== previous) this.fade(voice, now, 0);
        else this.fade(voice, now, crossfade ? transition : .06);
      }
      const offset = track === 'menu' ? this.menuOffset : 0;
      const fadeIn = result ? .02 : crossfade ? transition : .25;
      const voice: Voice = { track, source, gain, start, offset, fadeIn };
      this.voices.add(voice);
      this.voice = voice;
      if (result) this.playedResult = true;
      source.onended = () => {
        this.voices.delete(voice);
        if (this.voice === voice) this.voice = undefined;
        source.disconnect();
        gain.disconnect();
      };
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(1, start + fadeIn);
      source.start(start, offset);

      if (track === 'menu' || track === 'arena') {
        const upcoming: Track[] = track === 'menu' ? ['arena', 'win', 'loss'] : ['win', 'loss'];
        for (const next of upcoming) void this.load(next, context).catch(() => undefined);
      }
    } catch {
      // A transient audio download failure leaves gameplay available.
    }
  }

  play(kind: Effect) {
    const ctx = this.context;
    const combat = kind === 'hit' || kind === 'spawn' || kind === 'collapse' || kind === 'fire' || kind === 'start' || kind === 'countdown';
    const bus = combat ? this.effectsBus : this.interfaceBus;
    if (this.hidden || this.muted || this.master <= 0 || !ctx || ctx.state !== 'running' || !bus || (combat ? this.volume : this.ui) <= 0) return;
    if (kind === 'start' || kind === 'countdown') {
      this.arenaAudio?.stinger(kind);
      return;
    }
    const now = ctx.currentTime;
    if (now - this.lastEffect < .055 && (kind === 'hit' || kind === 'spawn')) return;
    this.lastEffect = now;

    const tones: Record<Effect, [number, number, number]> = {
      hit: [133, 75, .09], spawn: [330, 510, .14], collapse: [108, 39, .32],
      fire: [420, 64, .21], correct: [480, 820, .22], wrong: [200, 98, .16],
      select: [415, 290, .07], start: [220, 360, .20], countdown: [620, 560, .12], menu: [370, 470, .08],
      'chest-click': [482, 388, .075], 'chest-lock': [740, 330, .14],
      'chest-lid': [100, 185, .36], 'chest-reward': [523, 784, .34],
    };
    const [from, to, length] = tones[kind];
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = now + (kind === 'chest-lid' ? .12 : 0);
    oscillator.type = kind === 'fire' || kind === 'collapse' || kind === 'chest-lid' ? 'triangle' : 'sine';
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + length * .8);
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(.33, start + .009);
    gain.gain.exponentialRampToValueAtTime(.0001, start + length);
    oscillator.connect(gain).connect(bus);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    oscillator.start(start);
    oscillator.stop(start + length);

    if (kind === 'hit' || kind === 'fire' || kind === 'collapse') {
      if (!this.noise) {
        this.noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .33), ctx.sampleRate);
        const samples = this.noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const envelope = ctx.createGain();
      noise.buffer = this.noise;
      filter.type = 'lowpass';
      filter.frequency.value = kind === 'hit' ? 1800 : 620;
      envelope.gain.setValueAtTime(.15, now);
      envelope.gain.exponentialRampToValueAtTime(.0001, now + length);
      noise.connect(filter).connect(envelope).connect(bus);
      noise.onended = () => { noise.disconnect(); filter.disconnect(); envelope.disconnect(); };
      noise.start(now);
      noise.stop(now + length);
    }
  }

  dispose() {
    const context = this.context;
    this.context = undefined;
    this.musicBus = undefined;
    this.effectsBus = undefined;
    this.interfaceBus = undefined;
    this.masterBus = undefined;
    this.arenaAudio?.dispose();
    this.arenaAudio = undefined;
    context?.removeEventListener('statechange', this.stateChanged);
    this.buffers.clear();
    this.voices.clear();
    this.voice = undefined;
    this.noise = undefined;
    if (context) void context.close().catch(() => undefined);
  }
}
