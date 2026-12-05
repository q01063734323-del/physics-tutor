import { balance } from '@/lib/royale/config';
import { foleyRate, renderFoley } from './battle-foley-v2';
import type { BattleCue, CuePhase } from '@/lib/royale/battle-cues';

const mix: Record<CuePhase,{limit:number;priority:number;gain:number;interval:number;variations:number}> = {
 move:{limit:2,priority:0,gain:.27,interval:.13,variations:3},
 hit:{limit:3,priority:1,gain:.43,interval:.09,variations:3},
 spawn:{limit:3,priority:2,gain:.67,interval:.10,variations:1},
 attack:{limit:4,priority:3,gain:.73,interval:.064,variations:3},
 impact:{limit:4,priority:4,gain:.75,interval:.07,variations:3},
 defeat:{limit:3,priority:5,gain:.81,interval:.074,variations:1},
};
type Voice={source:AudioBufferSourceNode; gain:GainNode; priority:number; owner?:number; phase:CuePhase};
const voiceLimit=10;
const cacheLimit=96;

export function createV2BattleAudio(context: AudioContext, bus: AudioNode) {
 const buffers=new Map<string,AudioBuffer>();
 const active=new Set<Voice>(),releasing=new Set<Voice>();
 const last=new Map<string,number>(),iterations=new Map<string,number>();
 function fade(voice:Voice){
  const now=context.currentTime,gain=voice.gain.gain;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(gain.value,now);
  gain.linearRampToValueAtTime(0,now+.026);
  voice.source.stop(now+.028);
  active.delete(voice);
  releasing.add(voice);
  // A dense cluster may arrive within the same render frame.
  if(releasing.size>4){
   const oldest=releasing.values().next().value!;
   releasing.delete(oldest);
   oldest.source.stop(now);
  }
 }
 function buffer(cue:BattleCue,key:string,variant:number){
  const cacheKey=key+':'+variant;
  const cached=buffers.get(cacheKey);
  if(cached){
   buffers.delete(cacheKey);buffers.set(cacheKey,cached);
   return cached;
  }
  const samples=renderFoley(cue.voice,cue.phase,variant);
  if(!samples)return;
  const audio=context.createBuffer(1,samples.length,foleyRate);
  audio.getChannelData(0).set(samples);
  buffers.set(cacheKey,audio);
  if(buffers.size>cacheLimit)buffers.delete(buffers.keys().next().value!);
  return audio;
 }
 return {
  play(cue:BattleCue) {
   const now=context.currentTime,key=cue.voice+':'+cue.phase, spec=mix[cue.phase];
   if(cue.phase==='defeat'&&cue.owner!==undefined){
    for(const voice of active)if(voice.owner===cue.owner)fade(voice);
   }
   if(now-(last.get(key)??-1)<spec.interval)return;
   const tower=cue.voice.startsWith('tower-');
   const priority=spec.priority+(tower?1:0);
   let candidate:Voice|undefined, duplicate:Voice|undefined, count=0;
   for(const voice of active){
    if(!candidate||voice.priority<candidate.priority)candidate=voice;
    if(voice.phase===cue.phase){count++;if(!duplicate||voice.priority<duplicate.priority)duplicate=voice;}
   }
   const replace=count>=spec.limit?duplicate:active.size>=voiceLimit?candidate:undefined;
   if(replace&&replace.priority>=priority)return;
   const iteration=iterations.get(key)??0, sample=buffer(cue,key,iteration%spec.variations);
   if(!sample)return;
   if(replace)fade(replace);
   last.set(key,now);
   iterations.set(key,iteration+1);
   const source=context.createBufferSource(), gain=context.createGain();
   const pan=typeof context.createStereoPanner==='function'?context.createStereoPanner():undefined;
   if(pan){pan.pan.value=Math.max(-.30,Math.min(.30,(cue.x/balance.width*2-1)*.30));gain.connect(pan).connect(bus);}
   else gain.connect(bus);
   source.buffer=sample;
   gain.gain.value=spec.gain*(tower?.96:1);
   source.connect(gain);
   const voice={source,gain,phase:cue.phase,priority,owner:cue.owner};
   active.add(voice);
   source.onended=()=>{
    active.delete(voice);releasing.delete(voice);
    source.disconnect();gain.disconnect();pan?.disconnect();
   };
   source.start();
  },
  stop() {
   for(const voice of active)fade(voice);
   last.clear();
  },
  dispose(){
   for(const voice of [...active,...releasing])voice.source.stop();
   active.clear();releasing.clear();last.clear();iterations.clear();buffers.clear();
  },
 };
}
