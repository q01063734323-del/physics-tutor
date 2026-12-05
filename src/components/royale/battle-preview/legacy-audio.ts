import {balance,type CardId} from '@/lib/royale/config';
import type {BatteryLegacyCue} from './preview-types';

type Timbre = 'steel' | 'wood' | 'stone' | 'wind' | 'crystal' | 'fire' | 'electric';
const signatures: Record<CardId, readonly [Timbre, number, number]> = {
 knight: ['steel', 265, 1], archers: ['wood', 530, .73], giant: ['stone', 105, 1.22],
 skeletons: ['wood', 850, .68], dragon: ['wind', 155, 1.1], mage: ['electric', 360, 1],
 fireball: ['fire', 175, 1], guardians: ['steel', 173, 1.07], spears: ['wind', 760, .75],
 sentinel: ['steel', 118, 1.26], rider: ['wood', 185, 1.17], frost: ['crystal', 690, 1.17],
 ember: ['fire', 560, .78], ballista: ['wood', 124, 1.35], meteor: ['stone', 70, 1.47],
 hunters: ['crystal', 420, .78],
};



const profiles = {
 steel: [2.41, 3.17, .18], wood: [1.73, 2.92, .35], stone: [1.36, 2.06, .48],
 wind: [1.08, 2.1, .84], crystal: [2.01, 3.98, .07], fire: [1.67, 2.45, .68],
 electric: [1.51, 2.02, .38],
} as const;
const phases = {
 spawn: [.25, 1.18, 1.43, .58],
 attack: [.17, 1.22, .65, .71],
 impact: [.19, .9, .45, .53],
 defeat: [.3, .72, .37, .64],
 move: [.15, .81, .61, .22],
} as const;

export function createLegacyBattleAudio(context: AudioContext, bus: AudioNode) {
 const buffers = new Map<string, AudioBuffer>();
 const active = new Map<AudioBufferSourceNode, string>();
 const last = new Map<string, number>();
 function sample(cue: BatteryLegacyCue) {
  const [type, pitch, length] = cue.voice==='tower' ? ['stone', 91, 1.6] as const
   : cue.voice==='contact' ? ['wood', 147, .68] as const : signatures[cue.voice];
  const [partial, upper, noiseMix] = profiles[type];
  const [duration, from, to] = phases[cue.phase];
  const seconds = duration * length, rate = 24000;
  const buffer = context.createBuffer(1, Math.ceil(seconds * rate), rate);
  const channel = buffer.getChannelData(0);
  let seed = 12731, phase = 0, bass = 0;
  for (let i = 0; i < channel.length; i++) {
   const t = i / rate, progress = t / seconds;
   const frequency = pitch * (from + (to - from) * Math.min(1, progress * 1.25));
   phase += 2 * Math.PI * frequency / rate;
   seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
   const noise = seed / 2147483648 - 1;
   bass += (noise - bass) * (type==='stone' ? .13 : .34);
   const attack = Math.min(1, t / (cue.phase==='move' ? .032 : .006));
   const tail = (1-progress) ** 2.3;
   const overtone = .24 * Math.sin(phase * partial) * (1-progress) + .11 * Math.sin(phase * upper) * (1-progress)**2;
   const pulse = cue.phase==='move' ? .57 + .43*Math.sin(t*35) : 1;
   channel[i] = attack * tail * pulse * ((.36*Math.sin(phase)+overtone)*(1-noiseMix*.66) + bass * noiseMix);
  }
  return buffer;
 }
 return {
  play(cue: BatteryLegacyCue) {
   const now = context.currentTime, key = cue.voice + ':' + cue.phase;
   if (now - (last.get(key) ?? -1) < .085 || active.size >= (cue.phase==='move' ? 5 : 10)) return;
   last.set(key, now);
   let buffer = buffers.get(key);
   if (!buffer) {
    buffer = sample(cue);
    buffers.set(key, buffer);
   }
   const source = context.createBufferSource(), gain = context.createGain();
   const pan = typeof context.createStereoPanner==='function' ? context.createStereoPanner() : undefined;
   if (pan) {
    pan.pan.value = Math.max(-.32,Math.min(.32,(cue.x / balance.width * 2 - 1) * .32));
    gain.connect(pan).connect(bus);
   } else gain.connect(bus);
   const variation = (cue.id * 17 % 13) / 12;
   source.buffer = buffer;
   source.playbackRate.value = .96 + variation * .08;
   gain.gain.value = phases[cue.phase][3] * (.89 + variation * .11);
   source.connect(gain);
   active.set(source,key);
   source.onended = () => {
    active.delete(source);
    source.disconnect();
    gain.disconnect();
    pan?.disconnect();
   };
   source.start();
  },
  stop() {
   for (const source of active.keys()) source.stop();
   active.clear();
   last.clear();
  },
  dispose() {
   this.stop();
   buffers.clear();
  },
 };
}
