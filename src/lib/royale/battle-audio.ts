import { balance } from './config';
import type { BattleCue, BattleVoice, CuePhase } from './battle-cues';
import sampleIndex from './battle-samples.json';

export type Audition = 'mix' | 'voice' | 'effects';
type CueKey = CuePhase | `voice-${CuePhase}` | 'start' | 'finish' | 'countdown';
type Bank = BattleVoice | 'arena' | 'air-bed';
type Clip = { start:number; duration:number };
type IndexedBank = Partial<Record<CueKey, number[][]>>;
const index:Partial<Record<Bank,IndexedBank>>=sampleIndex;
const path='/royale/audio/v3/';
const maxPolyphony=9;
const maxFading=3;
const maxCachedBanks=22;
const priorities:Record<CuePhase,number>={move:0,hit:1,spawn:3,attack:3,impact:4,defeat:6};
const levels:Record<CuePhase,number>={move:.34,hit:.55,spawn:.73,attack:.67,impact:.79,defeat:.8};
type Voice={source:AudioBufferSourceNode; gain:GainNode; priority:number; vocal:boolean; owner?:number};

export function createBattleAudio(context: AudioContext, bus: AudioNode) {
 const buffers=new Map<Bank,AudioBuffer>();
 const pending=new Map<Bank,Promise<AudioBuffer|undefined>>();
 const controller=new AbortController();
 const active=new Set<Voice>(),fading=new Set<Voice>();
 const last=new Map<string,number>(),iterations=new Map<string,number>();
 const vocalBus=context.createGain(), effectsBus=context.createGain();
 const vocalHighpass=context.createBiquadFilter(), effectsHighpass=context.createBiquadFilter(), airLowpass=context.createBiquadFilter();
 vocalHighpass.type='highpass';vocalHighpass.frequency.value=105;
 effectsHighpass.type='highpass';effectsHighpass.frequency.value=72;
 airLowpass.type='lowpass';airLowpass.frequency.value=3100;
 vocalBus.gain.value=.79;effectsBus.gain.value=.86;
 vocalBus.connect(vocalHighpass).connect(bus);
 effectsBus.connect(effectsHighpass).connect(bus);
 airLowpass.connect(bus);
 let air:{source:AudioBufferSourceNode; gain:GainNode}|undefined;
 let airRevision=0, generation=0, disposed=false, airWanted=false;
 let lastVocal=-1, loading=0;
 const queue:(()=>void)[]=[];
 function drain(){
  while(loading<3 && queue.length)queue.shift()!();
 }
 function load(bank:Bank,urgent=false){
  if(disposed)return Promise.resolve(undefined);
  const buffer=buffers.get(bank);
  if(buffer){buffers.delete(bank);buffers.set(bank,buffer);return Promise.resolve(buffer);}
  const request=pending.get(bank);
  if(request)return request;
  let run!:()=>void;
  const promise=new Promise<AudioBuffer|undefined>(resolve=>{
   run=()=>{
    if(disposed){resolve(undefined);return;}
    loading++;
    void fetch(path+bank+'.m4a',{signal:controller.signal})
     .then(response=>{if(!response.ok)throw Error('Missing arena cue');return response.arrayBuffer();})
     .then(bytes=>context.decodeAudioData(bytes))
     .then(decoded=>{
      if(!disposed){
       buffers.set(bank,decoded);
       if(buffers.size>maxCachedBanks)buffers.delete(buffers.keys().next().value!);
       resolve(decoded);
      }else resolve(undefined);
     }).catch(()=>resolve(undefined)).finally(()=>{pending.delete(bank);loading--;drain();});
   };
  });
  pending.set(bank,promise);
  if(urgent)queue.unshift(run);else queue.push(run);
  drain();
  return promise;
 }
 function fade(voice:Voice){
  const now=context.currentTime,gain=voice.gain.gain;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(gain.value,now);
  gain.linearRampToValueAtTime(0,now+.03);
  voice.source.stop(now+.033);
  active.delete(voice);fading.add(voice);
  if(fading.size>maxFading){
   const oldest=fading.values().next().value!;
   fading.delete(oldest);oldest.source.stop(now);
  }
 }
 function trigger(bank:Bank,key:CueKey,clip:Clip,buffer:AudioBuffer,options:{level:number;priority:number;x:number;vocal:boolean;owner?:number}){
  if(disposed||context.state!=='running'||clip.start>=buffer.duration)return;
  let weakest:Voice|undefined, weakestVocal:Voice|undefined,vocals=0;
  for(const voice of active){
   if(!weakest||voice.priority<weakest.priority)weakest=voice;
   if(voice.vocal){vocals++;if(!weakestVocal||voice.priority<weakestVocal.priority)weakestVocal=voice;}
  }
  const replace=options.vocal&&vocals>=2?weakestVocal:active.size>=maxPolyphony?weakest:undefined;
  if(replace&&replace.priority>=options.priority)return;
  if(replace)fade(replace);
  const source=context.createBufferSource(), gain=context.createGain();
  const pan=typeof context.createStereoPanner==='function'?context.createStereoPanner():undefined;
  const destination=options.vocal?vocalBus:effectsBus;
  if(pan){pan.pan.value=Math.max(-.26,Math.min(.26,(options.x/balance.width*2-1)*.26));gain.connect(pan).connect(destination);}
  else gain.connect(destination);
  source.buffer=buffer;
  gain.gain.value=options.level;
  source.connect(gain);
  const voice={source,gain,priority:options.priority,vocal:options.vocal,owner:options.owner};
  active.add(voice);
  source.onended=()=>{
   active.delete(voice);fading.delete(voice);
   source.disconnect();gain.disconnect();pan?.disconnect();
  };
  source.start(context.currentTime,clip.start,Math.min(clip.duration,buffer.duration-clip.start));
  const tag=bank+':'+key;
  iterations.set(tag,(iterations.get(tag)??0)+1);
 }
 function slice(bank:Bank,key:CueKey){
  const takes=index[bank]?.[key];
  if(!takes?.length)return;
  const [start,duration]=takes[(iterations.get(bank+':'+key)??0)%takes.length];
  return {start,duration};
 }
 function startAir(){
  const rev=++airRevision;
  if(!airWanted||air)return;
  void load('air-bed').then(buffer=>{
   if(disposed||!airWanted||rev!==airRevision||air||!buffer)return;
   const source=context.createBufferSource(), gain=context.createGain();
   source.buffer=buffer;source.loop=true;source.connect(gain).connect(airLowpass);
   const now=context.currentTime;
   gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.32,now+.38);
   source.start();air={source,gain};
   source.onended=()=>{source.disconnect();gain.disconnect();};
  });
 }
 function stopAir(){
  airRevision++;
  if(!air)return;
  const {source,gain}=air, now=context.currentTime;
  gain.gain.cancelScheduledValues(now);gain.gain.setValueAtTime(gain.gain.value,now);
  gain.gain.linearRampToValueAtTime(0,now+.18);
  source.stop(now+.19);air=undefined;
 }
 return {
  prepare(voices:readonly BattleVoice[]){
   void load('arena',true);
   for(const voice of new Set(voices))void load(voice);
  },
  atmosphere(enabled:boolean){
   if(airWanted===enabled)return;
   airWanted=enabled;
   if(enabled)startAir();else stopAir();
  },
  stinger(key:'start'|'countdown'|'finish'){
   const clip=slice('arena',key)!;
   const rev=generation, at=performance.now();
   const play=(buffer?:AudioBuffer)=>{
    if(rev===generation&&buffer&&performance.now()-at<(key==='countdown'?85:270))
     trigger('arena',key,clip,buffer,{level:key==='countdown'?.40:.72,priority:9,x:210,vocal:false});
   };
   const buffer=buffers.get('arena');
   if(buffer)play(buffer);else void load('arena',true).then(play);
  },
  play(cue:BattleCue, audition:Audition='mix', waitForBank=false){
   const {voice:bank,phase,owner,x}=cue;
   const play=(buffer:AudioBuffer)=>{
    if(phase==='defeat'&&owner!==undefined){
     for(const voice of active)if(voice.owner===owner)fade(voice);
    }
    const now=context.currentTime,tag=bank+':'+phase;
    if(!waitForBank&&now-(last.get(tag)??-1)<(phase==='move'?.125:.078))return;
    last.set(tag,now);
    const priority=priorities[phase]+(bank.startsWith('tower-')?1:0);
    const fx=slice(bank,phase);
    if(fx&&audition!=='voice')trigger(bank,phase,fx,buffer,{level:levels[phase],priority,x,vocal:false,owner});
    const vocalKey=`voice-${phase}` as const;
    const vocal=slice(bank,vocalKey);
    const spellImpact=phase==='impact'&&(bank==='fireball'||bank==='meteor');
    const eligible=audition==='voice'||(audition==='mix'&&(spellImpact||phase==='spawn'||phase==='defeat'||
      (phase==='attack'&&cue.id%3===0)||(phase==='hit'&&cue.id%4===0)));
    if(vocal&&eligible&&(waitForBank||now-lastVocal>(phase==='defeat'?.12:.29))){
     lastVocal=now;
     trigger(bank,vocalKey,vocal,buffer,{level:phase==='hit'?.59:.77,priority,x,vocal:true,owner});
    }
   };
   const buffer=buffers.get(bank);
   if(buffer){play(buffer);return;}
   const rev=generation;
   void load(bank,waitForBank).then(buffer=>{
    // A cold battle cue is intentionally skipped if its animation already started.
    // Preview buttons may wait for a requested clip, but cannot outlive a new selection.
    if(buffer&&waitForBank&&rev===generation)play(buffer);
   });
  },
  stop(){
   generation++;last.clear();lastVocal=-1;
   for(const voice of active)fade(voice);
  },
  dispose(){
   disposed=true;generation++;controller.abort();drain();
   airWanted=false;stopAir();
   for(const voice of [...active,...fading])voice.source.stop();
   active.clear();fading.clear();last.clear();iterations.clear();buffers.clear();
   vocalBus.disconnect();effectsBus.disconnect();
   vocalHighpass.disconnect();effectsHighpass.disconnect();airLowpass.disconnect();
  },
 };
}
