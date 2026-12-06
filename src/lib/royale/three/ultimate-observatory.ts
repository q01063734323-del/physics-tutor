import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import type {ObservatoryOptions} from '../presentation';
import type {ArenaQuality, loadSkyArena} from './arena-model';
import {colorDirection,tintPigment,type ObservatoryDirection} from './observatory-direction';
import {paintCanal,paintRunoff} from './observatory-surfaces';

const assetPath='/royale/observatory-v6/';
const towerSlots=[
  ['V6 Blue keep',['04 Blue keep']],['V6 Red keep',['04 Red keep']],
  ['V6 Blue turret',['05 Blue left turret','05 Blue right turret']],
  ['V6 Red turret',['05 Red left turret','05 Red right turret']],
] as const;

function atlasTile(index:number){
  const quad=new T.PlaneGeometry(1,1);
  const uv=quad.getAttribute('uv');
  for(let i=0;i<uv.count;i++){
    uv.setXY(i,(index%2+T.MathUtils.lerp(.012,.988,uv.getX(i)))/2,
      (1-Math.floor(index/2)+T.MathUtils.lerp(.025,.975,uv.getY(i)))/2);
  }
  return quad;
}

function atmosphere(scene:T.Scene,camera:T.Camera){
  const container=new T.Group();
  scene.add(container);
  const skyGeometry=new T.PlaneGeometry(2,2);
  const skyPaint=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:`varying vec2 vSky;
      void main(){vSky=uv;gl_Position=vec4(position.xy,.9999,1.0);}`,
    fragmentShader:`varying vec2 vSky;
      void main(){
        float y=vSky.y;
        float light=1.0-smoothstep(.0,.70,length((vSky-vec2(.34,.66))*vec2(.83,1.17)));
        vec3 color=mix(vec3(.041,.096,.159),vec3(.274,.512,.622),smoothstep(.0,.58,y));
        color=mix(color,vec3(.135,.337,.513),smoothstep(.60,1.0,y));
        color=mix(color,vec3(.51,.68,.72),light*.48);
        gl_FragColor=vec4(color,1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky=new T.Mesh(skyGeometry,skyPaint);
  sky.frustumCulled=false;sky.renderOrder=-10;
  container.add(sky);
  const cloudTiles=[atlasTile(0),atlasTile(1),atlasTile(2)];
  const cloudPaint=new T.MeshBasicMaterial({transparent:true,depthWrite:false,opacity:.6,fog:false,toneMapped:false});
  const billows=[
    [-23,-14,-21,23,9], [19,-16,-24,24,10], [-7,-14,-29,24,7], [8,-18,-13,15,7],
    [-17,-12,-10,17,7], [16,-15,4,19,7], [-2,-19,8,28,8],
    [-15,-10,16,14,7], [16,-10,19,17,7], [-27,-8,8,10,6],
  ];
  const banks=billows.map(([x,y,z,w,h],i)=>{
    const mesh=new T.Mesh(cloudTiles[i%3],cloudPaint);
    mesh.position.set(x,y,z);mesh.scale.set(w,h,1);
    mesh.renderOrder=1;mesh.visible=false;
    container.add(mesh);
    return {mesh,x,i};
  });
  return {
    attach(atlas:T.Texture){
      cloudPaint.map=atlas;cloudPaint.needsUpdate=true;
    },
    update(visible:boolean,time:number,low:boolean){
      container.visible=visible;
      if(!visible)return;
      for(const {mesh,x,i} of banks){
        mesh.visible=Boolean(cloudPaint.map)&&(!low||i%2===0);
        if(!mesh.visible)continue;
        mesh.position.x=x+Math.sin(i+time*.12)*.77;
        mesh.quaternion.copy(camera.quaternion);
      }
    },
    dispose(){
      container.removeFromParent();skyGeometry.dispose();skyPaint.dispose();
      cloudTiles.forEach(tile=>tile.dispose());cloudPaint.dispose();
    },
  };
}

function contacts(texture:T.Texture){
  const geo=atlasTile(3);
  const paint=new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,opacity:.65,polygonOffset:true,polygonOffsetFactor:-1});
  const specs=[
    [-5,-11.7,4.78,4.47],[5,-11.7,4.78,4.47],[-5,11.7,4.78,4.47],[5,11.7,4.78,4.47],
    [0,-14.9,5.46,5.16],[0,14.9,5.46,5.16],[-8.75,4.9,2.14,2.52],[8.75,-4.9,2.14,2.52],
    [-8.9,13.3,2.1,2.3],[8.9,-13.3,2.1,2.3],
  ];
  const mesh=new T.InstancedMesh(geo,paint,specs.length);
  const origin=new T.Object3D();
  origin.rotation.x=-Math.PI/2;
  for(let i=0;i<specs.length;i++){
    const [x,z,w,h]=specs[i];
    origin.position.set(x+.21,.174,z-.16);origin.scale.set(w,h,1);origin.updateMatrix();
    mesh.setMatrixAt(i,origin.matrix);
  }
  mesh.computeBoundingSphere();
  return {mesh,dispose(){mesh.removeFromParent();mesh.dispose();geo.dispose();paint.dispose();}};
}

function detailsOfGrass(template:T.Mesh){
  const paint=(template.material as T.Material).clone();
  paint.side=T.DoubleSide;
  const specs:number[][]=[];
  for(const side of [-1,1])for(let i=0;i<26;i++){
    const u=(i*.61803398875)%1;
    const v=(i*.38196601125+.41)%1;
    const x=(i%2===0?-1:1)*(i%3===0?6.18+v*.49:8.1+v*1.33);
    const z=side*(1.31+u*14.87);
    specs.push([x,z,.44+v*.38]);
  }
  template.updateWorldMatrix(true,false);
  const blade=template.geometry.clone().applyMatrix4(template.matrixWorld);
  const mesh=new T.InstancedMesh(blade,paint,specs.length);
  const origin=new T.Object3D();
  for(let i=0;i<specs.length;i++){
    const [x,z,size]=specs[i];
    origin.position.set(x,.160,z);origin.rotation.y=i*2.39996;origin.scale.setScalar(size);
    origin.updateMatrix();mesh.setMatrixAt(i,origin.matrix);
  }
  mesh.computeBoundingSphere();
  return {mesh,dispose(){mesh.removeFromParent();mesh.dispose();blade.dispose();paint.dispose();}};
}

export function createUltimateObservatory(scene:T.Scene,camera:T.OrthographicCamera,base:ReturnType<typeof loadSkyArena>,done:(ok:boolean)=>void,direction?:ObservatoryDirection,continuous=false){
  const time={value:0}, canal=paintCanal(time,direction), runoff=paintRunoff(time);
  const tones=direction?colorDirection(direction):undefined;
  const skies=continuous?undefined:atmosphere(scene,camera);
  const assets=new Set<T.BufferGeometry|T.Material>();
  const horizonMaterials=new Set<T.MeshStandardMaterial>();
  const horizon:T.Mesh[]=[],foundation:T.Mesh[]=[],ornaments:T.Mesh[]=[],falls:T.Mesh[]=[],farFalls:T.Mesh[]=[];
  const towers:{model:T.Object3D;anchor:string}[]=[];
  let root:T.Group|undefined,texture:T.Texture|undefined,grass:ReturnType<typeof detailsOfGrass>|undefined,shadows:ReturnType<typeof contacts>|undefined;
  let disposed=false,stamp=-1,previousSky=false,previousLow=false;

  const model=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(assetPath+'arena-details.glb');
  const atlas=new T.TextureLoader().loadAsync(assetPath+'atmosphere.webp');
  void Promise.allSettled([model,atlas]).then(([models,images])=>{
    if(images.status==='fulfilled'){
      texture=images.value;
      if(disposed)texture.dispose();
      else {
        texture.colorSpace=T.SRGBColorSpace;
        skies?.attach(texture);stamp=-1;
        shadows=contacts(texture);scene.add(shadows.mesh);
      }
    }
    if(models.status==='fulfilled'){
      root=models.value.scene;
      root.traverse(node=>{
        if(!(node instanceof T.Mesh))return;
        assets.add(node.geometry);
        for(const mat of [node.material].flat())assets.add(mat);
        if(disposed)return;
        if(node.name.startsWith('V6_Tuft_template')){
          grass=detailsOfGrass(node);scene.add(grass.mesh);node.visible=false;
        }else if(node.name.startsWith('V6_Skyline_falls')||node.name.startsWith('V6_Island_falls')){
          node.material=runoff;
          node.renderOrder=3;
          (node.name.startsWith('V6_Skyline_falls')?farFalls:falls).push(node);
        }else if(/^V6_(Skyline|Horizon)_/.test(node.name)){
          horizon.push(node);
          if(continuous){
            const original=node.material as T.MeshStandardMaterial;
            const distance=node.name.startsWith('V6_Horizon')?.66:.43;
            const paint=original.clone();
            paint.color.setHex(0xb9c0c6);
            tintPigment(paint,[tones?.deeperFog??0x9daaaa,distance,.95]);
            horizonMaterials.add(paint);assets.add(paint);
            node.material=paint;
          }
        }else if(node.name.startsWith('V6_Island_foundation')){
          foundation.push(node);
        }else{
          node.receiveShadow=true;
          if(node.name.startsWith('V6_Ornaments'))ornaments.push(node);
          for(const paint of [node.material].flat()){
            if(paint.name.startsWith('Market canvas'))paint.side=T.DoubleSide;
          }
        }
      });
      if(disposed){for(const resource of assets)resource.dispose();assets.clear();}
      else{
        if(tones)for(const resource of assets){
          if(!(resource instanceof T.MeshStandardMaterial)||horizonMaterials.has(resource))continue;
          if(resource.name.startsWith('V6 Forged gold')||resource.name.startsWith('Buffed brass')){
            tintPigment(resource,[tones.brass,.57,.86]);resource.roughness=.46;
          }else if(resource.name.startsWith('Limewash')){
            tintPigment(resource,[tones.stone,.62,.96]);
          }else if(resource.name.startsWith('Leafy canopy')||resource.name.startsWith('Meadow crown')){
            tintPigment(resource,[tones.foliage,.56,.88]);
          }else if(resource.name.startsWith('Flower pigments')){
            tintPigment(resource,[0xa99588,.36,.74]);
          }
        }
        for(const [name,anchors] of towerSlots){
          const slot=root.getObjectByName(T.PropertyBinding.sanitizeNodeName(name));
          if(!slot)continue;
          for(let index=0;index<anchors.length;index++){
            const copy=index===0?slot:slot.clone();
            if(index)root.add(copy);
            towers.push({model:copy,anchor:anchors[index]});
          }
        }
        const bridge=root.getObjectByName('V6_Bridge_template');
        if(bridge){
          const copy=bridge.clone();
          bridge.position.x=-5;copy.position.x=5;
          root.add(copy);
        }
        scene.add(root);
      }
    }
    if(!disposed)done(models.status==='fulfilled'&&images.status==='fulfilled'&&towers.length===6);
  });
  return {
    update(seconds:number,quality:ArenaQuality,ultra:boolean,quiet:boolean,options?:ObservatoryOptions,hideDistant=false){
      const loaded=base.active()&&Boolean(root);
      const decor=loaded&&(options?.decor??true);
      const low=quality==='low',distant=decor&&(options?.horizon??true);
      const underside=decor&&(options?.foundation??true);
      const water=decor&&(options?.waterDetail??true);
      const rate=quality==='medium'?18:30;
      time.value=quiet||low||options?.motion===false?0:Math.floor(seconds*rate)/rate;
      if(root)root.visible=decor;
      if(stamp!==time.value||previousSky!==distant||previousLow!==low){
        stamp=time.value;previousSky=distant;previousLow=low;
        skies?.update(distant,time.value,low);
      }
      base.setWaterDetail(water?canal:undefined);
      if(grass)grass.mesh.visible=decor&&!low;
      if(shadows)shadows.mesh.visible=decor;
      for(const node of farFalls)node.visible=distant&&water&&!hideDistant;
      for(const node of falls)node.visible=water&&underside;
      for(const node of ornaments)node.visible=decor&&(options?.ornaments??true);
      for(const node of foundation)node.visible=underside;
      for(const node of horizon)node.visible=distant&&!hideDistant&&(!low||!node.name.startsWith('V6_Horizon'));
      // Attach to the live tower anchor so scene details move and collapse with it.
      for(const {model,anchor} of towers){
        const parent=base.towerAnchor(anchor);
        if(parent&&model.parent!==parent)parent.add(model);
        model.visible=decor;
      }
      if(grass)grass.mesh.count=ultra?52:quality==='medium'?40:52;
    },
    dispose(){
      disposed=true;
      for(const tower of towers)tower.model.removeFromParent();
      root?.removeFromParent();
      for(const resource of assets)resource.dispose();
      assets.clear();
      shadows?.dispose();grass?.dispose();skies?.dispose();texture?.dispose();
      canal.dispose();runoff.dispose();
    },
  };
}
