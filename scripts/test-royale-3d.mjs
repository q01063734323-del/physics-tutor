import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
await fs.mkdir('node_modules/.cache',{recursive:true});const folder=await fs.mkdtemp(path.join(process.cwd(),'node_modules/.cache/royale3d-'));
try{
 for(const [name,file] of Object.entries({config:'src/lib/royale/config.ts',engine:'src/lib/royale/engine.ts',coordinates:'src/lib/royale/three/coordinates.ts',camera:'src/lib/royale/three/camera.ts',arena:'src/lib/royale/three/arena.ts',models:'src/lib/royale/three/models.ts',context:'src/lib/royale/three/context.ts',lod:'src/lib/royale/three/lod.ts'})){let text=await fs.readFile(file,'utf8');text=text.replace(/from\s*(['"])(\.\.?\/[^'"]+)\1/g,(_,q,source)=>`from ${q}./${path.basename(source)}.mjs${q}`);await fs.writeFile(path.join(folder,name+'.mjs'),ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText);}
 const {gameToWorld,worldToGame,arenaWorld}=await import(pathToFileURL(path.join(folder,'coordinates.mjs'))),{createBattleCamera,fitBattleCamera,fitWorldCamera}=await import(pathToFileURL(path.join(folder,'camera.mjs'))),{ModelWorkshop}=await import(pathToFileURL(path.join(folder,'models.mjs'))),{createArena,towerWorldPositions}=await import(pathToFileURL(path.join(folder,'arena.mjs'))),{cardIds,cards}=await import(pathToFileURL(path.join(folder,'config.mjs'))),{createBattle,advanceBattle}=await import(pathToFileURL(path.join(folder,'engine.mjs')));
 for(const [x,y]of [[0,0],[420,720],[110,360],[310,360],[210,658],[30,430]]){const p=gameToWorld(x,y),back=worldToGame(p.x,p.z);assert(Math.abs(back.x-x)<1e-9&&Math.abs(back.y-y)<1e-9);}
 assert.deepEqual(arenaWorld.bridgeCenters,[-5,5]);assert.equal(arenaWorld.riverWidth,1.6);
 const state=createBattle(12),towers=towerWorldPositions();assert.equal(towers.length,6);for(const t of state.towers){const p=gameToWorld(t.x,t.y);assert(towers.some(v=>v.x===p.x&&v.z===p.z&&v.side===t.side&&v.kind===t.kind));}
 for(const aspect of [.45,7/12,1,16/9]){const camera=createBattleCamera();fitBattleCamera(camera,aspect);for(const x of [-11.5,11.5])for(const z of [-19,19])for(const y of [-1.3,4.6]){const projected=new THREE.Vector3(x,y,z).project(camera);assert(Math.abs(projected.x)<1&&Math.abs(projected.y)<1,'all arena corners and tallest towers fit fixed camera');}for(const [x,y]of [[110,430],[310,650],[40,100],[210,360]]){const w=gameToWorld(x,y),screen=new THREE.Vector3(w.x,0,w.z).project(camera),ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(screen.x,screen.y),camera);const hit=ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0),new THREE.Vector3());assert(hit);const p=worldToGame(hit.x,hit.z);assert(Math.abs(p.x-x)<1e-7&&Math.abs(p.y-y)<1e-7,'raycast returns gameplay coordinate');}}
 // The world uses the full viewport while the play frame retains a uniform projection.
 for(const [width,height] of [[320,780],[390,844],[820,1180],[1280,720],[3440,1440]]){
  const camera=createBattleCamera(),frame={left:0,top:26,width,height:height-220};
  const {compact}=fitWorldCamera(camera,width,height,frame,true);
  const project=(x,y,z)=>{
   const p=new THREE.Vector3(x,y,z).project(camera);
   return new THREE.Vector2((p.x+1)*width/2,(1-p.y)*height/2);
  };
  assert.equal(compact,width/height<.79);
  for(const x of [-10.5,10.5])for(const z of [-18,18]){
   const point=project(x,0,z);
   assert(point.x>=0&&point.x<=width);
   assert(point.y>=frame.top&&point.y<=frame.top+frame.height);
  }
  const scale=project(1,0,0).x-project(0,0,0).x;
  assert(Math.abs(scale-width/(camera.right-camera.left))<1e-8);
  assert(Math.abs(scale-height/(camera.top-camera.bottom))<1e-8);
  const w=gameToWorld(110,442),screen=project(w.x,0,w.z);
  const ray=new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(screen.x*2/width-1,1-screen.y*2/height),camera);
  const hit=ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0),new THREE.Vector3());
  assert(hit);
  assert(Math.abs(worldToGame(hit.x,hit.z).y-442)<1e-7);
  if(width>1200){
   fitWorldCamera(camera,width,height,{...frame,width:width-400},true);
   assert(Math.abs(project(0,0,0).x-(width-400)/2)<1e-7,'desktop task sheet shifts the play frame');
   assert(Math.abs(project(1,0,0).x-project(0,0,0).x-scale)<1e-7,'opening the sheet preserves scale when there is room');
  }
 }
 const workshop=new ModelWorkshop(),geometries=new Set(),materials=new Set();let meshes=0;
 for(const side of ['player','bot'])for(const id of cardIds){const rig=workshop.createUnit(id,side);let count=0;rig.root.traverse(node=>{if(node.isMesh){count++;meshes++;geometries.add(node.geometry);(Array.isArray(node.material)?node.material:[node.material]).forEach(m=>materials.add(m));assert(!node.geometry.type.includes('Capsule'),'no capsule as a finished character');}});assert(count>=3,`${id} is composed geometry`);const bounds=new THREE.Box3().setFromObject(rig.root).getSize(new THREE.Vector3());assert(bounds.x>.2&&bounds.y>.4&&bounds.z>.1);rig.root.position.set(2,0,3);rig.root.rotation.y=.7;for(const pose of [{moving:false,attack:0,hit:0,death:0},{moving:true,attack:1,hit:1,death:0},{moving:false,attack:0,hit:0,death:1},{moving:false,attack:0,hit:0,death:0}]){rig.animate({...pose,time:1,reducedMotion:false});rig.root.updateMatrixWorld(true);assert(rig.root.matrixWorld.elements.every(Number.isFinite));assert.equal(rig.root.position.x,2);assert.equal(rig.root.rotation.y,.7);}assert(rig.root.visible,'pooled death rig resets');}
 for(const side of ['player','bot'])for(const kind of ['guard','king']){const rig=workshop.createTower(kind,side),size=new THREE.Box3().setFromObject(rig.root).getSize(new THREE.Vector3());assert(size.y>2&&size.y<4.5);rig.animate({time:0,moving:false,attack:1,hit:1,death:0,reducedMotion:true});}
 const {LowDetailCache}=await import(pathToFileURL(path.join(folder,'lod.mjs')));const low=new LowDetailCache();const a=low.create('knight',()=>workshop.createUnit('knight','player')),b=low.create('knight',()=>workshop.createUnit('knight','player'));assert.equal(a.geometry,b.geometry);assert(a.geometry.getAttribute('color'));assert.equal(low.size,1);low.dispose();assert.equal(low.size,0);
 const before={...workshop.resourceCounts};for(let i=0;i<100;i++)workshop.createUnit('knight','player');assert.deepEqual(workshop.resourceCounts,before,'repeated units reuse geometry/material cache');let disposed=0;for(const geometry of geometries)geometry.addEventListener('dispose',()=>disposed++);workshop.dispose();assert.equal(disposed,geometries.size);assert.equal(workshop.resourceCounts.geometries,0);assert.equal(workshop.resourceCounts.materials,0);workshop.dispose();assert.throws(()=>workshop.createUnit('knight','player'));
 for(const theme of ['academy','mechanics','heat','electricity','masters']){const art=createArena(theme);assert(art.root.children.some(o=>o.isInstancedMesh),'grass is instanced');for(const q of ['low','medium','high']){art.setQuality(q);art.animate(20,false);}const instanced=art.root.children.find(o=>o.isInstancedMesh);art.setQuality('low');assert.equal(instanced.visible,false);art.dispose();assert.equal(art.root.children.length,0);}
 const {watchContextLoss}=await import(pathToFileURL(path.join(folder,'context.mjs')));const target=new EventTarget();let contextLosses=0;const unwatch=watchContextLoss(target,()=>contextLosses++);const loss=new Event('webglcontextlost',{cancelable:true});target.dispatchEvent(loss);assert(loss.defaultPrevented);assert.equal(contextLosses,1);unwatch();target.dispatchEvent(new Event('webglcontextlost'));assert.equal(contextLosses,1,'disposed context observer does not call into React');
 const bytes=await fs.readFile('public/royale/3d/citadel-crystal.glb');assert.equal(bytes.toString('ascii',0,4),'glTF');assert.equal(bytes.readUInt32LE(4),2);assert.equal(bytes.readUInt32LE(8),bytes.byteLength);const arrayBuffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);const gltf=await new GLTFLoader().parseAsync(arrayBuffer,'');assert(gltf.scene.children.length);assert.equal(gltf.animations.length,1);assert.equal(gltf.animations[0].tracks.length,2);const mixer=new THREE.AnimationMixer(gltf.scene);mixer.clipAction(gltf.animations[0]).play();mixer.setTime(.75);assert(gltf.scene.getObjectByName('FloatingCrystal').position.y>1);mixer.stopAllAction();mixer.uncacheRoot(gltf.scene);gltf.scene.traverse(n=>{if(n.isMesh){n.geometry.dispose();for(const m of Array.isArray(n.material)?n.material:[n.material])m.dispose();}});
 advanceBattle(state,400);assert.equal(state.energy,4,'presentation adds no player energy');assert.equal(cards.fireball.cost,4);
 console.log(`Royale3D checks passed: coordinate round trips,6tower positions,2bridges,4camera aspect ratios,raycast inversion,16original model identities both sides,all poses/pooling/cache/disposal,5arena themes,instancing,animated GLB loading,and unchanged no-regeneration rules. ${meshes} articulated mesh instances checked. WebGL and physical devices are outside this Node test.`);
}finally{await fs.rm(folder,{recursive:true,force:true});}
