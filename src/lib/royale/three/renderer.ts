import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {balance,cards,cardIds,isSpell,type CardId} from '../config';
import {canPlace,type Battle,type Unit} from '../engine';
import type {BattleView,GroundPoint,ViewFrame} from '../presentation';
import {gameToWorld,worldToGame,WORLD_SCALE} from './coordinates';
import {createBattleCamera,fitBattleCamera,fitWorldCamera} from './camera';
import {createArena} from './arena';
import {createSkyBloom} from './sky-bloom';
import {createSkyMotes} from './sky-motes';
import {watchContextLoss} from './context';
import {LowDetailCache} from './lod';
import {createFigureLibrary} from './library';
import {loadSkyArena,type ArenaDetail,type ArenaQuality} from './arena-model';
import {expansionEffects,impactAccent} from './expansion-effects';
import {ModelWorkshop,type ModelRig} from './models';

import {artDirection,defaultArenaArt,type ArenaArtStyle} from './arena-art';
import {createLivingObservatory} from './living-observatory';
import {colorDirection,type ObservatoryDirection} from './observatory-direction';
import {createUltimateObservatory} from './ultimate-observatory';
import {createHealthOverlay} from './health-overlay';
type Figure={rig:ModelRig;art?:NonNullable<ReturnType<ReturnType<typeof createFigureLibrary>['create']>>;height:number;heading:number;gait:number;stride:number;charged:boolean;wasChargeReady:boolean;attackTick:number;unit:Unit;deadAt:number|null;knightTier?:ArenaQuality};
type Turret={rig:ModelRig;rubble:T.Group};
const strideLength: Partial<Record<CardId, number>> = {
 giant:42, sentinel:36, rider:58, guardians:29, skeletons:19, archers:25, hunters:26,
};
const scaleOf=(id:CardId)=>id==='dragon'?1:1.22;
type ArenaViewOptions={art?:ArenaArtStyle;responsiveWorld?:boolean;direction?:ObservatoryDirection;continuousSky?:boolean;revisedHealth?:boolean;living?:boolean;ultimate?:boolean;frameIsland?:boolean;initialUltra?:boolean;onArenaLoaded?:(loaded:boolean)=>void;focus?:readonly [x:number,y:number,z:number,span:number,elevation?:number]};
/** The only source of combat truth is ViewFrame.battle. No timers advance game rules here. */
export function create3DView(canvas:HTMLCanvasElement,healthCanvas:HTMLCanvasElement,theme:string,onFailure:(message:string)=>void,onProgress?:(ready:number,total:number)=>void,initialQuality:ArenaQuality='high',initialFigures:readonly CardId[]=cardIds,healthFont='system-ui, sans-serif',arenaOptions:ArenaViewOptions={}):BattleView{
 let renderer:T.WebGLRenderer;
 try{renderer=new T.WebGLRenderer({canvas,antialias:initialQuality!=='low',alpha:true,powerPreference:initialQuality==='low'?'low-power':'default'});}catch{throw Error('На этом устройстве недоступен WebGL 2. Попробуйте облегчённую 3D-графику.');}
 const startLow=initialQuality==='low';
 const scene=new T.Scene();
 const initialArt=arenaOptions.art??defaultArenaArt;
 const ultimateEnabled=arenaOptions.ultimate??arenaOptions.art===undefined;
 const frameIsland=arenaOptions.frameIsland??arenaOptions.art===undefined;
 const livingEnabled=arenaOptions.living??(ultimateEnabled||arenaOptions.art===undefined);
 scene.fog=new T.Fog(0x879fbe,41,101);
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.025;
 renderer.shadowMap.type=T.PCFShadowMap;
 renderer.shadowMap.autoUpdate=false;
 renderer.info.autoReset=false;
 const camera=createBattleCamera(),healthOverlay=createHealthOverlay(healthCanvas,camera,healthFont,arenaOptions.revisedHealth),world=createArena(theme),workshop=new ModelWorkshop();scene.add(world.root);
 const ambient=new T.HemisphereLight(0xb7cbff,0x708281,1.50);
 scene.add(ambient);
 const sun=new T.DirectionalLight(0xffdfb8,2.66);sun.position.set(-14,29,9);sun.shadow.camera.left=-25;sun.shadow.camera.right=25;sun.shadow.camera.top=28;sun.shadow.camera.bottom=-28;sun.shadow.camera.near=1;sun.shadow.camera.far=80;sun.shadow.bias=-.001;sun.shadow.normalBias=.028;sun.shadow.radius=2.4;scene.add(sun);scene.add(sun.target);
 const motes=createSkyMotes(scene,true);
 function styleLights(style:Exclude<ArenaArtStyle,'v3'>){
  const light=artDirection[style];
  ambient.color.setHex(light.sky);ambient.groundColor.setHex(light.ground);ambient.intensity=light.fill;
  sun.color.setHex(light.sun);sun.intensity=light.key;
  renderer.toneMappingExposure=light.exposure;
  sun.shadow.intensity=.86;sun.shadow.radius=3.15;
  if(scene.fog instanceof T.Fog){scene.fog.color.setHex(light.fog);scene.fog.near=61;scene.fog.far=117;}
 }
 if(initialArt!=='v3')styleLights(initialArt);
 if(arenaOptions.direction){
  const tone=colorDirection(arenaOptions.direction);
  ambient.color.setHex(tone.sky);ambient.groundColor.setHex(tone.ground);ambient.intensity=tone.fill;
  sun.color.setHex(tone.sun);sun.intensity=tone.key;
  sun.shadow.intensity=.93;
 }
 if(arenaOptions.continuousSky){
  const fog=arenaOptions.direction?colorDirection(arenaOptions.direction).fog:0x9ca9a5;
  scene.fog=new T.Fog(fog,55,87);
 }
 let bloom:ReturnType<typeof createSkyBloom>|undefined;
 const geometry:T.BufferGeometry[]=[],materials:T.Material[]=[];
 const geo=<G extends T.BufferGeometry>(g:G)=>{geometry.push(g);return g;};
 const material=(color:number,transparent=false)=>{const m=new T.MeshBasicMaterial({color,transparent,opacity:transparent?.28:1,depthWrite:!transparent});materials.push(m);return m;};
 const shadowGeo=geo(new T.CircleGeometry(.46,14)),shadowMaterial=material(0x182938,true),rubbleGeo=geo(new T.BoxGeometry(.3,.25,.28)),rubbleMat=new T.MeshStandardMaterial({color:0xaaa78a,roughness:1});materials.push(rubbleMat);
 let subscribed=0,totalAssets=0,failedAssets=0,arenaDone=false,arenaFailed=false,livingDone=!livingEnabled,ultimateDone=!ultimateEnabled,cometDone=false,cometFailed=false,loading=false;
 let comet:Awaited<ReturnType<typeof import('./approved-comet.mjs')['createCometFlame']>>|undefined;
 const comets=new Map<number,number>();
 let arenaNotified=false;
 const publishProgress=()=>{
  if(!arenaNotified&&arenaDone&&livingDone&&ultimateDone){arenaNotified=true;arenaOptions.onArenaLoaded?.(!arenaFailed);}
  if(!loading)return;
  const environmentReady=arenaDone&&livingDone&&ultimateDone;
  onProgress?.(subscribed+Number(environmentReady)+Number(cometDone),totalAssets+2);
  if(environmentReady&&cometDone&&subscribed===totalAssets&&(failedAssets||arenaFailed||cometFailed))onFailure('Часть 3D-ресурсов не загрузилась. Для них используются облегчённые модели.');
 };
 const library=createFigureLibrary((ready,total,failed)=>{subscribed=ready;totalAssets=total;failedAssets=failed;publishProgress();},initialQuality);
 const effects=expansionEffects(scene);
 const sky=loadSkyArena(scene,ok=>{arenaDone=true;arenaFailed=!ok;publishProgress();},arenaOptions.initialUltra?'ultra':initialQuality,initialArt,ultimateEnabled,arenaOptions.direction);
 const living=livingEnabled?createLivingObservatory(scene,ok=>{
  livingDone=true;publishProgress();
  if(!ok)onFailure('Не удалось загрузить декорации Обсерватории.');
 },arenaOptions.direction):undefined;
 const ultimate=ultimateEnabled?createUltimateObservatory(scene,camera,sky,ok=>{
  ultimateDone=true;publishProgress();
  if(!ok)onFailure('Не удалось загрузить часть окружения Ultimate Polish.');
 },arenaOptions.direction,arenaOptions.continuousSky):undefined;
 function preload(){
  if(loading)return;
  loading=true;library.preload(initialFigures);
  void import('./approved-comet.mjs').then(module=>module.createCometFlame(scene,{
   baseURL:new URL('/royale/v1/',location.href),quality:'medium',capacity:3,
  })).then(instance=>{if(disposed)instance.dispose();else comet=instance;})
   .catch(()=>{cometFailed=true;}).finally(()=>{cometDone=true;if(!disposed)publishProgress();});
 }
 const lod=new LowDetailCache(),lowMeshes=new WeakMap<T.Group,T.Mesh>();
 const figures=new Map<number,Figure>(),turrets=new Map<number,Turret>(),free=new Map<string,Figure[]>();let freeCount=0,disposed=false,lastQuality='',width=1,height=1,dpr=1;
 const contact=(rig:ModelRig,scale=1)=>{const disk=new T.Mesh(shadowGeo,shadowMaterial);disk.rotation.x=-Math.PI/2;disk.position.y=.025;disk.scale.setScalar(scale);disk.userData.contact=true;rig.root.add(disk);};
 const unitHeights=new Map<CardId,number>(),modelBounds=new T.Box3();
 function acquire(unit:Unit):Figure{const key=unit.card+unit.side+(unit.card==='hunters'?unit.id%2:''),cached=free.get(key)?.pop();if(cached){freeCount--;cached.unit=unit;cached.heading=-unit.facing-Math.PI/2;cached.gait=cached.stride=0;cached.charged=false;cached.wasChargeReady=unit.chargeReady;cached.attackTick=unit.lastAttack;cached.art?.reset();cached.deadAt=null;cached.rig.root.visible=true;scene.add(cached.rig.root);return cached;}const rig=workshop.createUnit(unit.card,unit.side);rig.root.traverse(node=>{if(node instanceof T.Mesh)node.castShadow=false;});let height=unitHeights.get(unit.card);if(height===undefined){height=modelBounds.setFromObject(rig.root).max.y;unitHeights.set(unit.card,height);}contact(rig,cards[unit.card].radius/13);scene.add(rig.root);return{rig,unit,height,heading:-unit.facing-Math.PI/2,gait:0,stride:0,charged:false,wasChargeReady:unit.chargeReady,attackTick:unit.lastAttack,deadAt:null};}
 function release(id:number,entry:Figure){scene.remove(entry.rig.root);figures.delete(id);if(freeCount<32){const key=entry.unit.card+entry.unit.side+(entry.unit.card==='hunters'?entry.unit.id%2:''),bucket=free.get(key)||[];bucket.push(entry);free.set(key,bucket);freeCount++;}else{entry.art?.dispose();}}
 const pointer=new T.Vector2(),ray=new T.Raycaster(),ground=new T.Plane(new T.Vector3(0,1,0),0),intersection=new T.Vector3();
 const zoneMaterial=material(0x9ee2af,true),zone=new T.Mesh(geo(new T.PlaneGeometry(19.2,15.4)),zoneMaterial);zone.rotation.x=-Math.PI/2;zone.position.set(0,.23,9.4);zone.visible=false;scene.add(zone);
 const markerMaterial=material(0xd3f7bd),marker=new T.Mesh(geo(new T.RingGeometry(.5,.57,32)),markerMaterial);marker.rotation.x=-Math.PI/2;marker.position.y=.28;marker.visible=false;scene.add(marker);
 let ghost:ModelRig|null=null,ghostCard:CardId|null=null;const ghostMaterials:T.Material[]=[];
 function clearGhost(){if(ghost)scene.remove(ghost.root);ghostMaterials.splice(0).forEach(m=>m.dispose());ghost=null;ghostCard=null;}
 const projectileGeo=geo(new T.IcosahedronGeometry(.16,0)),arrowGeo=geo(new T.CylinderGeometry(.025,.025,.65,5)),headGeo=geo(new T.ConeGeometry(.085,.18,5)),hot=material(0xffb955),cold=material(0xa8f5ff),arrowMat=material(0xffedba);
 const projectiles=new Map<number,T.Group>(),projectilePool:T.Group[]=[];
 function projectileGroup(){const group=projectilePool.pop()||new T.Group();if(!group.children.length){const orb=new T.Mesh(projectileGeo,hot),shaft=new T.Mesh(arrowGeo,arrowMat),tip=new T.Mesh(headGeo,arrowMat);shaft.rotation.x=Math.PI/2;tip.rotation.x=Math.PI/2;tip.position.z=.4;group.add(orb,shaft,tip);}scene.add(group);return group;}
 const particleMat=new T.MeshBasicMaterial({vertexColors:true}),particles=new T.InstancedMesh(geo(new T.IcosahedronGeometry(.075,0)),particleMat,160);materials.push(particleMat);particles.frustumCulled=false;particles.count=0;scene.add(particles);const dummy=new T.Object3D(),color=new T.Color(),aim=new T.Vector3();
 const crystalRoot=new T.Group();scene.add(crystalRoot);const mixers:T.AnimationMixer[]=[];const importedGeos=new Set<T.BufferGeometry>(),importedMats=new Set<T.Material>();
 const disposeImported=(root:T.Object3D)=>root.traverse(node=>{if(node instanceof T.Mesh){node.geometry.dispose();for(const m of Array.isArray(node.material)?node.material:[node.material])m.dispose();}});
 new GLTFLoader().load('/royale/3d/citadel-crystal.glb',gltf=>{if(disposed){disposeImported(gltf.scene);return;}gltf.scene.traverse(node=>{if(node instanceof T.Mesh){importedGeos.add(node.geometry);for(const m of Array.isArray(node.material)?node.material:[node.material])importedMats.add(m);}});for(const [x,z] of [[-8,-16],[8,16]]){const model=gltf.scene.clone(true);model.position.set(x,.17,z);crystalRoot.add(model);const mixer=new T.AnimationMixer(model);gltf.animations.forEach(clip=>mixer.clipAction(clip).play());mixers.push(mixer);}},undefined,()=>{if(!disposed)onFailure('Декоративная GLB-модель не загрузилась; бой доступен.');});
 const stopWatchingContext=watchContextLoss(canvas,()=>{if(!disposed)onFailure('WebGL-контекст потерян. Попробуйте восстановить 3D-кадр.');});
 function renderSize(){
  const detail=lastQuality||initialQuality;
  const maxRatio=detail==='low'?1:detail==='medium'?1.5:detail==='high'?1.75:2;
  const pixelBudget=detail==='low'?1_450_000:detail==='medium'?2_450_000:detail==='high'?2_850_000:3_450_000;
  // Limit frame-buffer work on large or high-DPI screens without cropping the CSS viewport.
  const limit=arenaOptions.responsiveWorld?Math.sqrt(pixelBudget/(width*height)):maxRatio;
  const ratio=Math.min(dpr,maxRatio,limit);
  renderer.setDrawingBufferSize(width,height,ratio);
  bloom?.resize(width,height,ratio);
 }
 function quality(mode:ArenaQuality,ultra=false){
  const detail:ArenaDetail=ultra&&mode==='high'?'ultra':mode;
  if(lastQuality===detail)return;
  lastQuality=detail;
  const high=mode==='high', shadowSize=detail==='ultra'?1536:high?1024:512;
  library.setKnightQuality(mode);
  renderer.shadowMap.enabled=mode!=='low';sun.castShadow=mode!=='low';
  sun.shadow.mapSize.set(shadowSize,shadowSize);sun.shadow.map?.dispose();sun.shadow.map=null;
  renderer.shadowMap.needsUpdate=true;
  if(high&&renderer.extensions.has('EXT_color_buffer_float')){
   bloom??=createSkyBloom(renderer,scene,camera);
  }
  renderSize();
  world.setQuality(mode);sky.setQuality(detail);
  if(mode!=='low')preload();
 }
 if(!startLow)preload();
 function present(entry:Figure,pose:Parameters<ModelRig['animate']>[0],low:boolean){
  const {rig,unit}=entry;
  rig.animate(pose);
  const knight=unit.card==='knight';
  const tier=knight?library.knightTier():undefined;
  if(knight&&tier&&entry.knightTier!==tier){
   entry.art?.dispose();
   entry.art=library.create('knight',false,unit.side,tier);
   entry.knightTier=tier;
   if(entry.art)rig.root.add(entry.art.root);
  }else if(!knight&&!entry.art&&!low){
   entry.art=library.create(unit.card,unit.id%2===0);
   if(entry.art)rig.root.add(entry.art.root);
  }
  const active=Boolean(entry.art&&(knight||!low));
  detail(rig,low&&!active,'unit:'+unit.card+unit.side,()=>workshop.createUnit(unit.card,unit.side));
  if(entry.art){entry.art.root.visible=active;if(active){rig.body.visible=false;entry.art.animate(pose);}}
 }
 function detail(rig:ModelRig,low:boolean,key:string,factory:()=>ModelRig){rig.body.visible=!low;let mesh=lowMeshes.get(rig.root);if(low&&!mesh){mesh=lod.create(key,factory);lowMeshes.set(rig.root,mesh);rig.root.add(mesh);}if(mesh)mesh.visible=low;}
 let previousTime=0;
 let compactWorld=false,playHalfWidth=0;
 let lastHand:Battle['hand']=[];
 let lastBotHand:Battle['botHand']=[];
 return{
 resize(w,h,pixelRatio,safeTop,framing){
  const nextWidth=Math.max(1,Math.round(w)),nextHeight=Math.max(1,Math.round(h));
  if(width!==nextWidth||height!==nextHeight||dpr!==pixelRatio){
   width=nextWidth;height=nextHeight;dpr=pixelRatio;
   renderSize();
  }
  if(arenaOptions.responsiveWorld&&framing){
   const fit=fitWorldCamera(camera,width,height,framing,frameIsland);
   compactWorld=fit.compact;playHalfWidth=fit.playHalfWidth;
  }else fitBattleCamera(camera,width/height,frameIsland);
  if(arenaOptions.focus){
   const [x,y,z,span,elevation=11]=arenaOptions.focus;
   camera.position.set(x+4,y+elevation,z+15);camera.lookAt(x,y,z);
   camera.top=span/2;camera.bottom=-span/2;camera.left=-span*width/height/2;camera.right=-camera.left;
   camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  }
  const uiDpr=arenaOptions.responsiveWorld?Math.min(dpr,Math.max(1,Math.sqrt(2_800_000/(width*height)))):dpr;
  healthOverlay.resize(width,height,uiDpr,safeTop,arenaOptions.responsiveWorld&&height<500);
 },
 pick(x,y,rect):GroundPoint|null{if(disposed||!rect.width||!rect.height)return null;pointer.set((x-rect.left)/rect.width*2-1,-(y-rect.top)/rect.height*2+1);ray.setFromCamera(pointer,camera);if(!ray.ray.intersectPlane(ground,intersection))return null;const result=worldToGame(intersection.x,intersection.z);return result.x>=0&&result.x<=420&&result.y>=0&&result.y<=720?result:null;},
 render(f:ViewFrame){if(disposed||renderer.getContext().isContextLost())return;const state=f.battle,time=state.tick+f.alpha+(f.finishTicks??0),seconds=time/20,resolved=f.lowQuality||f.quality==='low'?'low':f.quality==='medium'?'medium':'high';const dt=T.MathUtils.clamp(seconds-previousTime,0,.1);previousTime=seconds;quality(resolved,f.ultraEffects);healthOverlay.begin(performance.now(),f.reducedMotion,f.typography);effects.begin(seconds,f.quietEffects?'quiet':f.ultraEffects&&resolved==='high'?'ultra':resolved,f.reducedMotion);sky.update(seconds,f.reducedMotion||Boolean(f.quietEffects));
  living?.update({seconds,quality:resolved,reduced:f.reducedMotion,quiet:!f.observatory&&Boolean(f.quietEffects),feedback:f.observatoryFeedback,
   minute:f.observatoryMinute??state.tick>=((balance.matchSeconds-60)*1000/balance.tickMs),won:f.observatoryWon??state.result==='win',options:f.observatory});
  if(living)sky.setOldTerraces(!living.visible());
  if(ultimate){
   if(!arenaOptions.focus)living?.fit(arenaOptions.responsiveWorld&&compactWorld?playHalfWidth:camera.right);
   const automaticHorizon=arenaOptions.responsiveWorld&&compactWorld&&!arenaOptions.focus;
   const hideDistant=f.distantWorld==='hidden'||(f.distantWorld!=='visible'&&automaticHorizon);
   ultimate.update(seconds,resolved,f.ultraEffects??false,f.reducedMotion||Boolean(f.quietEffects),f.observatory,hideDistant);
  }
  world.root.visible=!sky.active();crystalRoot.visible=!sky.active()&&resolved!=='low';if(world.root.visible)world.animate(time,f.reducedMotion);mixers.forEach(m=>m.setTime(f.reducedMotion?0:seconds));
  if(resolved!=='low'&&subscribed===totalAssets&&
   (state.hand.some((card,i)=>card!==lastHand[i])||state.botHand.some((card,i)=>card!==lastBotHand[i]))){
   lastHand=[...state.hand];lastBotHand=[...state.botHand];
   library.prepare([...lastHand,...lastBotHand,...state.units.map(unit=>unit.card)]);
  }
  for(const t of state.towers){
   let entry=turrets.get(t.id);
   if(!entry){
    const rig=workshop.createTower(t.kind,t.side);
    contact(rig,t.kind==='king'?2.2:1.8);scene.add(rig.root);
    const rubble=new T.Group();
    for(let i=0;i<9;i++)rubble.add(new T.Mesh(rubbleGeo,rubbleMat));
    rubble.visible=false;scene.add(rubble);entry={rig,rubble};turrets.set(t.id,entry);
   }
   const p=gameToWorld(t.x,t.y), death=t.hp<=0?T.MathUtils.clamp((time-t.hitAt)/15,0,1):0;
   const shotAge=time-(t.attackAt-Math.round(balance.tower.cooldownSeconds*1000/balance.tickMs));
   const attack=t.attackAt>0&&shotAge>=0?Math.max(0,1-shotAge/6):0, hit=Math.max(0,1-(time-t.hitAt)/5);
   const animated=!f.reducedMotion&&!f.quietEffects;
   entry.rig.root.position.set(p.x,.18,p.z);entry.rig.root.rotation.y=t.side==='player'?0:Math.PI;
   sky.setTower(t,animated?attack:0,animated?hit:0,animated?death:Number(t.hp<=0));
   entry.rig.animate({time:seconds,moving:false,attack,hit,death,reducedMotion:!animated});
   detail(entry.rig,f.lowQuality,'tower:'+t.kind+t.side,()=>workshop.createTower(t.kind,t.side));
   entry.rig.root.visible=death<1&&!sky.active()&&(t.hp>0||animated);
   entry.rubble.position.set(p.x,.1,p.z);entry.rubble.visible=t.hp<=0;
   if(t.hp<=0){
    const progress=animated?death:1;
    const keep=t.kind==='king',size=keep?1.32:1;
    entry.rubble.children.forEach((block,i)=>{
     const age=T.MathUtils.clamp((progress-i*.018)/(1-i*.018),0,1);
     const angle=i*2.399,dist=(.30+i*.088)*(.35+age*1.50)*size;
     block.visible=age>0;
     block.position.set(Math.cos(angle)*dist,.13+4*age*(1-age)*(1.08+i*.071)*size,Math.sin(angle)*dist);
     block.rotation.set(i*.3+age*3.6,i*.8+age*1.4,i*.4+age*2.2);
     block.scale.setScalar(size);
    });
    if(animated)effects.structure(p.x,p.z,t.side,death,keep,true);
   }else if(animated){
    if(hit>0)effects.structure(p.x,p.z,t.side,1-hit,t.kind==='king',false);
    if(attack>0)effects.towerShot(p.x,t.kind==='king'?3.02:2.23,p.z+(t.side==='player'?-.86:.86),shotAge/6,t.side);
   }
  }
  const currentIds=new Set<number>();
  for(const u of state.units){
   currentIds.add(u.id);
   let entry=figures.get(u.id);
   if(!entry){entry=acquire(u);figures.set(u.id,entry);}
   if(entry.attackTick!==u.lastAttack&&u.lastAttack>=0)entry.charged=entry.wasChargeReady&&u.travelled>=40;
   entry.attackTick=u.lastAttack;
   entry.wasChargeReady=u.chargeReady;
   entry.unit=u;
   const old=f.previous.get(u.id)||u,dx=u.x-old.x,dy=u.y-old.y;
   const p=gameToWorld(old.x+dx*f.alpha,old.y+dy*f.alpha),flying=cards[u.card].flying?.7:0;
   const lastTravel=old.travelled??u.travelled;
   const locomotion=Math.max(0,u.travelled-lastTravel);
   const nominal=cards[u.card].speed*.05;
   const heading=-u.facing-Math.PI/2;
   const turn=heading-entry.heading, angle=Math.atan2(Math.sin(turn),Math.cos(turn));
   const heavy=u.card==='giant'||u.card==='sentinel';
   entry.heading=f.reducedMotion?heading:entry.heading+angle*(1-Math.exp(-dt*(heavy?13:22)));
   entry.gait=T.MathUtils.lerp(entry.gait,nominal?Math.min(1,locomotion/nominal):0,1-Math.exp(-dt*19));
   entry.stride=((lastTravel+locomotion*f.alpha)/(strideLength[u.card]??31)*Math.PI*2)%(Math.PI*2);
   const hover=flying&&!f.reducedMotion?Math.sin(seconds*4.1+u.id*.62)*.085:0;
   entry.rig.root.position.set(p.x,.18+flying+hover,p.z);
   entry.rig.root.rotation.y=entry.heading;
   const age=time-u.bornAt,swing=(time-u.lastAttack)/8;
   present(entry,{time:seconds,moving:entry.gait>.12,gait:entry.gait,stridePhase:entry.stride,lean:f.reducedMotion?0:T.MathUtils.clamp(angle*entry.gait,-.6,.6)*(flying?.28:.07),
    spawn:1-age/6,charge:entry.charged,attack:Math.max(0,1-swing),hit:Math.max(0,1-(time-u.hitAt)/5),death:0,reducedMotion:f.reducedMotion},f.lowQuality);
   entry.rig.root.scale.multiplyScalar(scaleOf(u.card)*(f.reducedMotion?1:.53+.47*T.MathUtils.smoothstep(age,0,8)));
   const modelTop=entry.art?.root.visible ? entry.art.healthAnchorY() : entry.height+entry.rig.body.position.y;
   healthOverlay.draw(u,p.x,entry.rig.root.position.y+modelTop*entry.rig.root.scale.y+.18,p.z);
   effects.arrival(u.card,p.x,p.z,u.side,u.id,age/20);
   effects.strike(u.card,p.x,.24+flying+hover,p.z,entry.heading,swing);
  }
  for(const [id,entry] of figures){if(currentIds.has(id))continue;if(entry.deadAt===null){
    entry.deadAt=time;
    if(entry.unit.card==='ember'&&time-entry.unit.lastAttack<3){const location=gameToWorld(entry.unit.x,entry.unit.y);effects.burst('ember',location.x,location.z,cards.ember.splash!*WORLD_SCALE);}
   }const death=(time-entry.deadAt)/12;if(death>=1)release(id,entry);else{present(entry,{time:seconds,moving:false,attack:0,hit:0,death,reducedMotion:f.reducedMotion},f.lowQuality);entry.rig.root.scale.setScalar(scaleOf(entry.unit.card)*(f.reducedMotion ? 1 : 1-T.MathUtils.smoothstep(death,.26,1)*.92));}}
  const projectileIds=new Set<number>();for(const p of state.projectiles){projectileIds.add(p.id);let group=projectiles.get(p.id);if(!group){group=projectileGroup();projectiles.set(p.id,group);}const pos=gameToWorld(p.x,p.y),progress=Math.max(0,Math.min(1,(time-p.start)/(p.end-p.start))),tower=state.towers.find(t=>Math.hypot(t.x-p.fromX,t.y-p.fromY)<2),startHeight=tower?(tower.kind==='king'?3.1:2.3):1.1,height=startHeight*(1-progress)+.8*progress+Math.sin(progress*Math.PI)*(p.kind==='comet'?5:p.kind==='arrow'?.45:.2);group.position.set(pos.x,height,pos.z);const target=gameToWorld(p.toX,p.toY);aim.set(target.x,.8,target.z);group.lookAt(aim);group.visible=true;group.children[0].visible=p.kind!=='arrow';group.children[1].visible=group.children[2].visible=p.kind==='arrow';const orb=group.children[0] as T.Mesh;orb.material=p.kind==='ice'?cold:hot;orb.scale.setScalar(p.kind==='comet'?2.2:1);
   if(p.kind==='comet'){
    const card=p.end-p.start===24?'meteor':'fireball';
    if(!group.userData.burst)group.userData.burst={card,x:target.x,z:target.z,radius:p.splash*WORLD_SCALE,end:p.end};
   }
   if(p.kind==='comet'&&resolved!=='low'){
    const card=p.end-p.start===24?'meteor':'fireball';
    if(card==='fireball'&&comet&&!f.reducedMotion&&!f.quietEffects){
     if(!comets.has(p.id)){
      const from=gameToWorld(p.fromX,p.fromY),to=gameToWorld(p.toX,p.toY);
      if(comet.spawn({from:new T.Vector3(from.x,1.1,from.z),to:new T.Vector3(to.x,.27,to.z),
       start:p.start/20,flight:(p.end-p.start)/20,lead:0,radius:p.splash*WORLD_SCALE,size:.58,height:5})){
       comets.set(p.id,p.end/20+.82);
      }
     }
     if(comets.has(p.id)){group.userData.burst=null;group.visible=false;continue;}
    }
    aim.set(target.x-pos.x,0,target.z-pos.z).normalize();
    effects.comet(card,pos.x,height,pos.z,aim.x,aim.z);
    let skin:T.Object3D|undefined=group.children[3];
    if(!skin){skin=library.projectile(p.end-p.start===24?'meteor':'fireball');if(skin)group.add(skin);}
    if(skin){skin.visible=true;skin.rotation.z=f.reducedMotion?0:progress*2.6;orb.visible=false;}
   }else if(group.children[3])group.children[3].visible=false;
  }
  for(const [id,group] of projectiles)if(!projectileIds.has(id)){
   const landing=group.userData.burst;if(landing&&time>=landing.end&&time<landing.end+3)effects.burst(landing.card,landing.x,landing.z,landing.radius);
   delete group.userData.burst;scene.remove(group);group.children[3]?.removeFromParent();projectiles.delete(id);if(projectilePool.length<60)projectilePool.push(group);}
  let count=0;
  for(const event of state.effects){
   if(f.reducedMotion||event.kind==='spawn'||event.towerKind)continue;
   const age=(time-event.at)/20;
   const duration=event.kind==='fire'?.63:event.kind==='collapse'?.60:.31;
   if(age<0||age>=duration||(f.quietEffects&&event.kind!=='collapse'))continue;
   const p=gameToWorld(event.x,event.y),progress=age/duration;
   const profile=impactAccent(event.source??event.card);
   const total=f.quietEffects?2:f.lowQuality?2:event.kind==='fire'?9:5;
   for(let i=0;i<total&&count<160;i++){
    const angle=i*2.399+event.id, dist=progress*(event.kind==='fire'?2.45:.90)*profile.radius;
    dummy.position.set(p.x+Math.cos(angle)*dist,.32+Math.sin(progress*Math.PI)*profile.lift,p.z+Math.sin(angle)*dist);
    dummy.rotation.set(age*4,i,-angle);
    const size=(1-progress)**1.4*(event.kind==='fire'?1.5:1);
    dummy.scale.set(size*.65,size*.8,size*profile.streak);
    dummy.updateMatrix();
    particles.setMatrixAt(count,dummy.matrix);
    color.setHex(i%3===0?profile.highlight:profile.color);particles.setColorAt(count++,color);
   }
  }
  particles.count=count;
  if(count){particles.instanceMatrix.needsUpdate=true;if(particles.instanceColor)particles.instanceColor.needsUpdate=true;}
  zone.visible=Boolean(f.selected);if(f.selected){const spell=isSpell(f.selected);zone.position.z=spell?0:9.4;zone.scale.y=spell?34.2/15.4:1;const valid=f.cursor&&canPlace(state,f.selected,f.cursor.x,f.cursor.y);zoneMaterial.color.setHex(spell?0xf2d188:0x95dba9);markerMaterial.color.setHex(valid?0xd1f6b4:0xffa58a);marker.visible=Boolean(f.cursor);if(f.cursor){const p=gameToWorld(f.cursor.x,f.cursor.y);marker.position.set(p.x,.48,p.z);const radius=cards[f.selected].radius*WORLD_SCALE;marker.scale.setScalar(radius/.55);if(ghostCard!==f.selected){clearGhost();if(!spell){ghost=workshop.createUnit(f.selected,'player');ghostCard=f.selected;ghost.root.traverse(node=>{if(node instanceof T.Mesh){const clone=(node.material as T.Material).clone();clone.transparent=true;clone.opacity=.36;clone.depthWrite=false;ghostMaterials.push(clone);node.material=clone;node.castShadow=false;}});scene.add(ghost.root);}}if(ghost){ghost.root.position.set(p.x,.2,p.z);ghost.root.visible=Boolean(valid);ghost.animate({time:seconds,moving:false,attack:0,hit:0,death:0,reducedMotion:f.reducedMotion});ghost.root.scale.multiplyScalar(scaleOf(f.selected));}}}else{marker.visible=false;if(ghost)clearGhost();}
  if(comet){if(resolved==='low'||f.reducedMotion||f.quietEffects){comet.reset();comets.clear();}
   else{comet.update(seconds);for(const [id,end] of comets)if(seconds>=end)comets.delete(id);}}
  for(const tower of arenaOptions.focus?[]:state.towers){
   const {position}=turrets.get(tower.id)!.rig.root;
   const top=tower.kind==='king'?(sky.active()?4.96:3.95):3.07;
   healthOverlay.draw(tower,position.x,top,position.z);
  }
  healthOverlay.end();
  effects.finish();
  motes.update(seconds,resolved,!livingEnabled&&sky.active()&&!f.reducedMotion,f.ultraEffects);
  if(sky.consumeShadowChange()||!sky.active())renderer.shadowMap.needsUpdate=true;
  renderer.info.reset();
  if(resolved==='high'&&sky.active()&&bloom)bloom.render();else renderer.render(scene,camera);
 },
 diagnostics(){return{calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures};},
 dispose(){if(disposed)return;disposed=true;healthOverlay.dispose();stopWatchingContext();clearGhost();mixers.forEach(m=>{m.stopAllAction();m.uncacheRoot(m.getRoot());});importedGeos.forEach(g=>g.dispose());importedMats.forEach(m=>m.dispose());lod.dispose();workshop.dispose();world.dispose();ultimate?.dispose();sky.dispose();living?.dispose();effects.dispose();comet?.dispose();comets.clear();library.dispose();geometry.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());scene.clear();figures.clear();free.clear();turrets.clear();projectiles.clear();projectilePool.length=0;motes.dispose();particles.dispose();sun.shadow.dispose();bloom?.dispose();renderer.renderLists.dispose();renderer.dispose();renderer.forceContextLoss();}
 };
}
