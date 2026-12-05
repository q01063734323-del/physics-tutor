import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {CardId,Side} from '../config';
import type {CombatVoice} from '../engine';

export const teamColors:Record<Side,number>={player:0x76d9ff,bot:0xff8564};
type Accent = { color:number; highlight:number; motion:'orbit'|'dust'|'wind'|'spark'; radius:number; lift:number; streak:number };
const accents: Record<CombatVoice, Accent> = {
 knight:{color:0xfbc468,highlight:0xfff0cd,motion:'orbit',radius:1,lift:.63,streak:1.9},
 archers:{color:0x79d99c,highlight:0xdaffd1,motion:'wind',radius:.83,lift:.49,streak:2.7},
 giant:{color:0xb38a5d,highlight:0xffe1ad,motion:'dust',radius:1.4,lift:.4,streak:1.2},
 skeletons:{color:0xa5bedf,highlight:0xe9f1ff,motion:'spark',radius:.75,lift:.57,streak:1.35},
 dragon:{color:0x51d4ff,highlight:0xdbfbff,motion:'wind',radius:1.4,lift:1.08,streak:2.5},
 mage:{color:0xb287ff,highlight:0xfcdeff,motion:'spark',radius:1.22,lift:1.15,streak:2.3},
 fireball:{color:0xff7528,highlight:0xffdca0,motion:'spark',radius:1.55,lift:1.25,streak:2.1},
 guardians:{color:0xf8a853,highlight:0xffe1b4,motion:'orbit',radius:.98,lift:.58,streak:1.55},
 spears:{color:0x61e8da,highlight:0xd9fff6,motion:'wind',radius:1.08,lift:.56,streak:3.1},
 sentinel:{color:0x9b68f7,highlight:0xf6d5ff,motion:'spark',radius:1.03,lift:.86,streak:1.82},
 rider:{color:0xfca85d,highlight:0xffeabc,motion:'wind',radius:1.29,lift:.49,streak:2.44},
 frost:{color:0x75bdf9,highlight:0xe0faff,motion:'orbit',radius:1.10,lift:.85,streak:1.47},
 ember:{color:0xf99443,highlight:0xfff1b1,motion:'spark',radius:1.2,lift:1.02,streak:2.35},
 ballista:{color:0xc2a17d,highlight:0xffe8c1,motion:'dust',radius:1.07,lift:.51,streak:1.68},
 meteor:{color:0x9768ff,highlight:0xe6bcff,motion:'orbit',radius:1.68,lift:1.34,streak:1.92},
 hunters:{color:0xac96ff,highlight:0xe1eaff,motion:'wind',radius:.88,lift:.65,streak:2.61},
 'tower-guard':{color:0xb69b77,highlight:0xeaddc4,motion:'dust',radius:1,lift:.68,streak:1.18},
 'tower-king':{color:0xc69a66,highlight:0xffedc4,motion:'dust',radius:1.2,lift:.8,streak:1.26},
};
export function impactAccent(card?:CombatVoice){return accents[card??'tower-guard'];}

type EffectQuality = 'low' | 'quiet' | 'medium' | 'high' | 'ultra';
const limits = {
 low:{particles:0,rings:12,arrivals:0,aura:0},
 quiet:{particles:0,rings:8,arrivals:0,aura:0},
 medium:{particles:60,rings:20,arrivals:3,aura:2},
 high:{particles:108,rings:26,arrivals:6,aura:4},
 ultra:{particles:150,rings:32,arrivals:9,aura:6},
};
const fade = (t:number) => Math.sin(Math.PI*t)**.78;

type Burst={x:number;z:number;start:number;radius:number;color:number};
export function expansionEffects(scene:T.Scene) {
 const p=new T.IcosahedronGeometry(.09,0),ring=new T.RingGeometry(.93,1,40);
 const pm=new T.MeshBasicMaterial({toneMapped:false,transparent:true,opacity:.66,depthWrite:false,blending:T.AdditiveBlending});
 const rm=new T.MeshBasicMaterial({transparent:true,opacity:.74,depthWrite:false,toneMapped:false,side:T.DoubleSide,blending:T.AdditiveBlending});
 const motes=new T.InstancedMesh(p,pm,limits.ultra.particles);
 const shockwaves=new T.InstancedMesh(ring,rm,limits.ultra.rings);
 const loops=Array.from({length:3},(_,i)=>new T.RingGeometry(.94,1,24).scale(.77,.30,1).rotateZ(i*Math.PI/3));
 const atom=mergeGeometries(loops);
 loops.forEach(loop=>loop.dispose());
 const runes=new T.InstancedMesh(atom,rm,12);
 const temp=new T.Object3D(),rgb=new T.Color();
 const bursts:Burst[]=[];
 for(const batch of [motes,shockwaves,runes]){
  batch.frustumCulled=false;
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  batch.count=0;
  scene.add(batch);
 }
 let particles=0,rings=0,symbols=0,current=0,enabled=false;
 let budget=limits.high;
 function seal(batch:T.InstancedMesh,index:number,x:number,z:number,y:number,radius:number,hex:number,brightness:number){
  temp.position.set(x,y,z);
  temp.rotation.set(-Math.PI/2,0,0);
  temp.scale.setScalar(radius);
  temp.updateMatrix();
  batch.setMatrixAt(index,temp.matrix);
  batch.setColorAt(index,color(hex,brightness));
 }
 function color(hex:number,brightness=1){return rgb.setHex(hex).multiplyScalar(brightness);}
 function dot(x:number,y:number,z:number,scale:number,hex:number,tilt:number,glow=1){
  if(particles>=budget.particles||scale<=0)return;
  temp.position.set(x,y,z);
  temp.scale.set(scale,scale*.64,scale*1.55);
  temp.rotation.set(tilt,tilt*.71,0);temp.updateMatrix();
  motes.setMatrixAt(particles,temp.matrix);motes.setColorAt(particles++,color(hex,glow));
 }
 return {
  begin(seconds:number,quality:EffectQuality,reduced:boolean){
   current=seconds;budget=limits[quality];enabled=!reduced;particles=rings=symbols=0;
  },
  arrival(card:CardId,x:number,z:number,side:Side,id:number,age:number){
   if(!enabled||age<0||age>=.72||rings>=budget.rings)return;
   const t=age/.72,{color:hex,motion}=accents[card],glow=fade(t);
   const radius=.40+.93*(1-(1-t)**2);
   seal(shockwaves,rings++,x,z,.26,radius,teamColors[side],.62*glow);
   if(budget.aura>0&&symbols<runes.instanceMatrix.count){
    seal(runes,symbols++,x,z,.28,radius*.85,hex,.82*glow);
   }
   for(let i=0;i<budget.arrivals;i++){
    const angle=i*2.4+id*.41+(motion==='wind'?2.1:.7)*t;
    const lift=motion==='dust'?.27:motion==='spark'?.79:.53;
    dot(x+radius*Math.cos(angle),.28+Math.sin(Math.PI*t)*lift,
     z+radius*Math.sin(angle),.68*glow,hex,angle,glow);
   }
  },
  strike(card:CardId,x:number,y:number,z:number,heading:number,t:number){
   if(!enabled||t<0||t>=1||budget.aura===0)return;
   const {color:hex,highlight,motion,radius,lift}=accents[card];
   const forwardX=Math.sin(heading),forwardZ=Math.cos(heading);
   const reach=(motion==='wind'?1.45:1.14)*radius;
   for(let i=0;i<budget.aura;i++){
    const spread=(i/(budget.aura-1)-.5);
    const angle=(motion==='orbit'?t*.65:0)+spread*2;
    const distance=reach*(.22+t)*(.88+i*.045);
    const lateral=angle*distance;
    dot(x-forwardX*distance+forwardZ*lateral,y+.22+Math.sin(t*Math.PI)*lift,
     z-forwardZ*distance-forwardX*lateral,.76*(1-t),i===0?highlight:hex,-heading+angle,1.26*(1-t));
   }
   if((motion==='dust'||motion==='orbit')&&rings<budget.rings){
    seal(shockwaves,rings++,x-forwardX*.65,z-forwardZ*.65,y+.09,.38+t*1.03,hex,.8*(1-t));
   }
  },
  towerShot(x:number,y:number,z:number,t:number,side:Side){
   if(!enabled||t<0||t>=1)return;
   const glow=1-t, hex=side==='player'?0xbfecff:0xffbf85;
   dot(x,y+t*.48,z,.92*glow,hex,t*3,glow*1.45);
   if(rings<budget.rings)seal(shockwaves,rings++,x,z,y-.14,.13+t*.91,hex,glow);
  },
  structure(x:number,z:number,side:Side,t:number,keep:boolean,falling:boolean){
   if(!enabled||t<0||t>=1)return;
   const glow=(1-t)**1.4, radius=(keep?1.70:1.13), tone=falling?0xf9cd92:teamColors[side];
   if(rings<budget.rings)seal(shockwaves,rings++,x,z,.24,radius*(.5+t*1.28),tone,glow*.92);
   for(let i=0;i<(falling?budget.arrivals*2:budget.arrivals);i++){
    const theta=i*2.399, distance=radius*(.29+t*.95);
    dot(x+Math.cos(theta)*distance,.25+Math.sin(t*Math.PI)*(falling?1.73:.88),z+Math.sin(theta)*distance,
     (.62+i*.036)*glow,i%3?0xc2a687:tone,theta,glow*.92);
   }
  },
  comet(card:'fireball'|'meteor',x:number,y:number,z:number,dx:number,dz:number){
   if(!enabled)return;
   const isMeteor=card==='meteor',count=budget.arrivals*2;
   for(let i=0;i<count;i++){
    const t=(i/count+current*.43)%1,a=t*11+current*8,step=t*3.2;
    dot(x-dx*step+Math.cos(a)*.60*t,y+Math.sin(a)*.68*t+t*.63,z-dz*step+Math.sin(a*.85)*.58*t,.65*(1-t)+.1,isMeteor?(i%3===0?0x79dfff:i%2===0?0x8c64ff:0xe983e4):i%3===0?0xffdeb0:0xff8b29,a,1.35);
   }
  },
  burst(card:CardId,x:number,z:number,radius:number){
   if(!enabled||budget.aura===0||bursts.length>=12)return;
   bursts.push({x,z,radius,start:current,color:accents[card].color});
  },
  finish(){
   for(let b=bursts.length-1;b>=0;b--){
    const {x,z,start,radius,color:hex}=bursts[b];const elapsed=current-start,t=elapsed/.62;
    if(t>=1){bursts.splice(b,1);continue;}
    if(!enabled)continue;
    if(rings<budget.rings){
     const radial=radius*(1-Math.exp(-5*(t+.035)));
     temp.position.set(x,.34,z);temp.rotation.set(-Math.PI/2,0,0);temp.scale.setScalar(radial);temp.updateMatrix();
     shockwaves.setMatrixAt(rings,temp.matrix);shockwaves.setColorAt(rings++,color(hex,1.4*(1-t)));
    }
    for(let i=0;i<budget.arrivals*2;i++){
     const a=i*2.399,dist=radius*t*(.54+.36*Math.cos(i*3));
     dot(x+Math.cos(a)*dist,.24+Math.sin(t*Math.PI)*(1.9+Math.cos(i)*.88),z+Math.sin(a)*dist,(1-t)*.95,hex,a+t,1.4);
    }
   }
   motes.count=particles;shockwaves.count=rings;runes.count=symbols;
   for(const batch of [motes,shockwaves,runes]){
    if(!batch.count)continue;
    batch.instanceMatrix.needsUpdate=true;
    if(batch.instanceColor)batch.instanceColor.needsUpdate=true;
   }
  },
  dispose(){
   scene.remove(motes,shockwaves,runes);
   [p,ring,atom,pm,rm,motes,shockwaves,runes].forEach(item=>item.dispose());
  },
 };
}
