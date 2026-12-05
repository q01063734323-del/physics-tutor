import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import type {Tower} from '../engine';
import {applyArenaMaterials, type ArenaArtStyle} from './arena-art';
import {paintBaseMaterial,type ObservatoryDirection} from './observatory-direction';
import {refineMeadow} from './observatory-surfaces';
import {createWaterfallAlpha} from './waterfall-alpha';

export type ArenaQuality='high'|'medium'|'low';
export type ArenaDetail=ArenaQuality|'ultra';

const anchors=['04 Blue keep','04 Red keep','05 Blue left turret','05 Blue right turret','05 Red left turret','05 Red right turret'];
const lookupNames=new Map(anchors.map(name=>[T.PropertyBinding.sanitizeNodeName(name),name]));

type LoadedArena={
 root:T.Group;
 mixer:T.AnimationMixer;
 towers:Map<string,{mesh:T.Object3D;y:number;scale:number}>;
 flowing:Map<T.Texture,{u:number;v:number; offsetX:number; offsetY:number}>;
 resources:Set<T.BufferGeometry|T.Material|T.Texture>;
 materials:Set<T.MeshStandardMaterial>;
 terraces:T.Object3D[];
 canal?:{mesh:T.Mesh;paint:T.Material|T.Material[]};
 caustics:T.Object3D[];
};

export function loadSkyArena(scene:T.Scene,onSettled:(ok:boolean)=>void,initial:ArenaDetail,style:ArenaArtStyle,ultimate=false,direction?:ObservatoryDirection) {
 const v3=style==='v3';
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
 const pending=new Set<ArenaDetail>();
 let disposed=false,requested=initial,active:LoadedArena|undefined,activeDetail:ArenaDetail|undefined,lastTime=-1,shadowsDirty=true;
 let notified=false;

 function release(arena:LoadedArena){
  arena.mixer.stopAllAction();
  arena.mixer.uncacheRoot(arena.root);
  arena.root.removeFromParent();
  const images=new Set<ImageBitmap>();
  for(const item of arena.resources){
   if(item instanceof T.Texture&&typeof ImageBitmap!=='undefined'&&item.image instanceof ImageBitmap)images.add(item.image);
   item.dispose();
  }
  for(const image of images)image.close();
 }
 function report(ok:boolean){if(!notified){notified=true;onSettled(ok);}}
 async function loadQuality(next:ArenaDetail){
  requested=next;
  if(disposed||activeDetail===next||pending.has(next))return;
  pending.add(next);
  try{
   const url='/royale/'+(v3?'observatory':ultimate?'observatory-v6':'observatory-v4')+'/arena-'+next+'.glb';
   const gltf=await loader.loadAsync(url);
   const model:LoadedArena={root:gltf.scene,mixer:new T.AnimationMixer(gltf.scene),towers:new Map(),resources:new Set(),materials:new Set(),terraces:[],flowing:new Map(),caustics:[]};
   const roots=new Set<T.Object3D>();
   let alpha:T.Texture|undefined;
   gltf.scene.traverse(node=>{
    const anchor=lookupNames.get(node.name);
    if(anchor){model.towers.set(anchor,{mesh:node,y:node.position.y,scale:node.scale.y});roots.add(node);}
    if(!(node instanceof T.Mesh))return;
    if(/^Survey_terrace_[1-4](?:_|$)/.test(node.name))model.terraces.push(node);
    if(ultimate){
     if(node.name.startsWith('Observatory_canal'))model.canal={mesh:node,paint:node.material};
     if(node.name.startsWith('Canal_caustics'))model.caustics.push(node);
    }
    model.resources.add(node.geometry);
    let p:T.Object3D|null=node.parent;
    while(p&&!roots.has(p))p=p.parent;
    const mats=[node.material].flat() as T.MeshStandardMaterial[];
    const clouds=mats.some(m=>m.name.startsWith('Cloud'));
    const translucent=clouds||mats.some(m=>m.name.startsWith('Waterfall'));
    node.receiveShadow=!translucent;
    const architecture=['East_gardens','West_gardens','Gate_of','River_bridges'].some(prefix=>node.name.startsWith(prefix));
    node.castShadow=(Boolean(p)||architecture)&&next!=='low'&&!translucent;
    if(translucent)node.renderOrder=clouds?2:3;
    for(const mat of mats){
     if(model.resources.has(mat))continue;
     model.resources.add(mat);
     model.materials.add(mat);
     for(const value of Object.values(mat))if(value instanceof T.Texture)model.resources.add(value);
     if(ultimate&&mat.name.startsWith('Meadow'))refineMeadow(mat);
     const isFall=mat.name.startsWith('Waterfall');
     const isCanal=mat.name.startsWith('Canal');
     if(isFall){
      if(!alpha){alpha=createWaterfallAlpha();model.resources.add(alpha);}
      mat.alphaMap=alpha;
      mat.transparent=true;
      mat.depthWrite=false;
      mat.opacity=.80;
      mat.emissive.setHex(0x198ed4);
      mat.emissiveIntensity=.36;
      mat.side=T.DoubleSide;
     }
     if(mat.name.startsWith('Banners'))mat.side=T.DoubleSide;
     if(mat.name.startsWith('Cloud')){
      mat.color.setHex(0x91a0ca);
      mat.emissiveIntensity*=.31;
      mat.depthWrite=false;
      mat.transparent=true;
      mat.opacity=mat.name.startsWith('Cloud banks')?.24:.21;
     }
     if(isFall||isCanal){
      for(const field of ['map','normalMap'] as const){
       const original=mat[field];if(!original)continue;
       const map=original.clone();
       map.wrapS=map.wrapT=T.RepeatWrapping;
       map.needsUpdate=true;
       mat[field]=map;model.resources.add(map);
       const velocity=isFall?{u:field==='normalMap'?-.013:.010,v:field==='normalMap'?-.241:-.165}:{u:.076,v:-.032};
       model.flowing.set(map,{...velocity,offsetX:map.offset.x,offsetY:map.offset.y});
      }
     }
    }
   });
   if(disposed){release(model);return;}
   if(model.towers.size!==anchors.length){release(model);if(requested===next)report(false);return;}
   for(const clip of gltf.animations)model.mixer.clipAction(clip).play();
   if(requested===next){
    if(active)release(active);
    active=model;activeDetail=next;
    if(style!=='v3')applyArenaMaterials(model.materials,style);
    if(direction)for(const material of model.materials)paintBaseMaterial(material,direction);
    scene.add(model.root);
    lastTime=-1;shadowsDirty=true;
    report(true);
   }else release(model);
  }catch{
   if(!disposed&&requested===next)report(false);
  }finally{pending.delete(next);}
 }
 return {
  setQuality(next:ArenaDetail){if(next!==requested||!active&&!notified)void loadQuality(next);},
  active(){return Boolean(active);},
  setOldTerraces(visible:boolean){if(active)for(const terrace of active.terraces)terrace.visible=visible;},
  towerAnchor(name:string){return active?.towers.get(name)?.mesh;},
  setWaterDetail(paint:T.Material|undefined){
   if(!active?.canal)return;
   active.canal.mesh.material=paint??active.canal.paint;
   for(const node of active.caustics)node.visible=!paint;
  },
  consumeShadowChange(){const dirty=shadowsDirty;shadowsDirty=false;return dirty;},
  setTower(t:Tower, recoil=0, hit=0, collapse=0){
   const team=t.side==='player'?'Blue':'Red';
   const key=t.kind==='king'?'04 '+team+' keep':'05 '+team+(t.x<210?' left':' right')+' turret';
   const tower=active?.towers.get(key);
   if(!tower)return;
   const visible=t.hp>0||collapse>0&&collapse<1;
   if(tower.mesh.visible!==visible){tower.mesh.visible=visible;shadowsDirty=true;}
   if(!visible)return;
   tower.mesh.position.y=tower.y+.038*recoil-.65*collapse;
   tower.mesh.scale.y=tower.scale*(1-.035*hit-.45*collapse);
  },
  update(seconds:number,reduced:boolean){
   if(!active)return;
   const hz=requested==='low'?10:requested==='medium'?18:30;
   const time=reduced||requested==='low'?0:Math.floor(seconds*hz)/hz;
   if(time===lastTime)return;
   lastTime=time;active.mixer.setTime(time);
   for(const [texture,{u,v,offsetX,offsetY}] of active.flowing)texture.offset.set(offsetX+(u*time)%1,offsetY+(v*time)%1);
  },
 dispose(){disposed=true;if(active)release(active);active=undefined;},
 };
}
