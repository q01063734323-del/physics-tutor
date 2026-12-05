import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import type {ObservatoryFeedback, ObservatoryOptions} from '../presentation';
import {colorDirection,tintPigment,type ObservatoryDirection} from './observatory-direction';
import type {ArenaQuality} from './arena-model';

const defaults: ObservatoryOptions = {decor:true,motion:true,particles:true,reactions:true,waterfalls:true};
const spinAxes = {x:'x', y:'y', z:'z'} as const;
type Axis = keyof typeof spinAxes;
type Motion = {node:T.Object3D; axis?:Axis; start:number; speed:number; bob:number};
type Sample = {
  seconds:number;
  quality:ArenaQuality;
  reduced:boolean;
  quiet:boolean;
  feedback?:ObservatoryFeedback;
  minute:boolean;
  won:boolean;
  options?:ObservatoryOptions;
};

function flowingWater(time:{value:number}, falling:boolean) {
  return new T.ShaderMaterial({
    uniforms:{uTime:time,uFalls:{value:Number(falling)}},
    side:T.DoubleSide,transparent:falling,depthWrite:!falling,
    vertexShader:`
      varying vec2 vWater;
      void main(){
        vWater=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }`,
    fragmentShader:`
      uniform float uTime;
      uniform float uFalls;
      varying vec2 vWater;
      void main(){
        float x=vWater.x, y=vWater.y;
        float flow=y+uTime*mix(-.30,-.86,uFalls);
        x+=uFalls*(sin(y*11.0+uTime*2.7)*.023+sin(flow*47.0)*.010);
        float ripples=sin((x+flow*.67)*15.0+sin(flow*9.0+x*3.1)*1.13);
        float grain=sin(x*42.0+2.0*sin(flow*12.0+x*5.0)+flow*19.0);
        float crest=smoothstep(.70,1.0,ripples)*smoothstep(.0,.69,grain);
        float lane=sin(x*17.0+sin(flow*5.3)*.65+grain*.19)*.5+.5;
        float edge=uFalls*smoothstep(.59,.99,y)*.22;
        vec3 blue=mix(vec3(.016,.27,.39),vec3(.024,.68,.77),lane*.72+.14);
        vec3 color=mix(blue,vec3(.66,.95,.98),min(.86,crest*.62+edge));
        float veil=smoothstep(.015,.14,x)*smoothstep(.015,.14,1.0-x);
        float mist=1.0-smoothstep(.70,.995,y+.036*sin(x*78.0+uTime*4.8));
        float opacity=mix(1.0,veil*mist*(.87+.13*grain),uFalls);
        gl_FragColor=vec4(color,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function release(root:T.Object3D) {
  const disposable = new Set<T.BufferGeometry|T.Material>();
  root.traverse(node=>{
    if (!(node instanceof T.Mesh)) return;
    disposable.add(node.geometry);
    for(const material of [node.material].flat())disposable.add(material);
  });
  for (const resource of disposable) resource.dispose();
  root.removeFromParent();
}

export function createLivingObservatory(scene:T.Scene, done:(ok:boolean)=>void,direction?:ObservatoryDirection) {
  const motions:Motion[]=[];
  const islands:{node:T.Object3D;x:number;y:number;z:number}[]=[];
  let islandFit=0;
  const waterfalls:T.Mesh[]=[];
  const animatedPaint=new Set<T.MeshStandardMaterial>();
  const time={value:0};
  const particleGeometry=new T.IcosahedronGeometry(.047,0);
  const particlePaint=new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.75,depthWrite:false});
  const particles=new T.InstancedMesh(particleGeometry,particlePaint,60);
  const wing=new T.BufferGeometry();
  wing.setAttribute('position',new T.Float32BufferAttribute([
    -1,0,0,-.17,.23,.17,0,0,-.16,-.98,0,0,0,0,-.16,-.19,-.02,-.39,
    1,0,0,0,0,-.16,.17,.23,.17,.98,0,0,.19,-.02,-.39,0,0,-.16,
  ],3));
  const wingPaint=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide});
  const wildlife=new T.InstancedMesh(wing,wingPaint,9);
  particles.count=0;wildlife.count=0;
  particles.frustumCulled=wildlife.frustumCulled=false;
  scene.add(particles,wildlife);
  const point=new T.Object3D(),color=new T.Color();
  let active:T.Group|undefined,disposed=false,sampled=-1;
  let previousFeedback:ObservatoryFeedback|undefined,clock=0,feedbackAt=-10,victoryAt=-10,celebrated=false;

  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/royale/observatory-v5/living-observatory.glb').then(gltf=>{
    if(disposed){release(gltf.scene);return;}
    active=gltf.scene;
    const replaced=new Set<T.Material>();
    const adjusted=new Set<T.Material>();
    const tones=direction?colorDirection(direction):undefined;
    const spill=flowingWater(time,true), pool=flowingWater(time,false);
    let usedSpill=false,usedPool=false;
    active.traverse(node=>{
      if(/^V5_Island_[1-4]$/.test(node.name))islands.push({node,x:node.position.x,y:node.position.y,z:node.position.z});
      const {spinAxis,speed,bob}=node.userData;
      if(typeof speed==='number'){
        const axis=typeof spinAxis==='string'&&Object.hasOwn(spinAxes,spinAxis)?spinAxes[spinAxis as Axis]:undefined;
        motions.push({node,axis,start:axis?node.rotation[axis]:node.position.y,speed,bob:typeof bob==='number'?bob:0});
      }
      if(!(node instanceof T.Mesh))return;
      const paint=node.material as T.MeshStandardMaterial;
      node.receiveShadow=false;
      if(tones&&!adjusted.has(paint)){
        adjusted.add(paint);
        if(/^(Meadow crown|Leafy canopy)/.test(paint.name))tintPigment(paint,[tones.foliage,.48,.93]);
        else if(paint.name.startsWith('Buffed brass'))tintPigment(paint,[tones.brass,.36,.88]);
        else if(paint.name.startsWith('Limewash'))tintPigment(paint,[tones.stone,.39,.96]);
      }
      if(paint.name.startsWith('V5 Water')){
        const isSpill=node.name.startsWith('V5_Waterfall')&&!node.name.includes('_pool');
        if(isSpill){usedSpill=true;node.renderOrder=3;}else usedPool=true;
        replaced.add(paint);
        node.material=isSpill?spill:pool;
        if(node.name.startsWith('V5_Waterfall'))waterfalls.push(node);
      }else if(paint.name.startsWith('V5 Symbols')||paint.name.startsWith('V5 Light')){
        animatedPaint.add(paint);
      }else if(paint.name.startsWith('Market canvas')){
        paint.side=T.DoubleSide;
      }
    });
    for(const paint of replaced)paint.dispose();
    if(!usedSpill)spill.dispose();
    if(!usedPool)pool.dispose();
    scene.add(active);
    done(true);
  }).catch(()=>{if(!disposed)done(false);});

  return {
    fit(halfWidth:number){
      const blend=1-T.MathUtils.smoothstep(halfWidth,11.4,16.3);
      if(!active||islandFit===blend)return;
      islandFit=blend;
      for(const {node,x,y,z} of islands){
        node.position.x=T.MathUtils.lerp(x,Math.sign(x)*10.92,blend);
        node.position.y=y-.68*blend;
        node.position.z=T.MathUtils.lerp(z,Math.sign(z)*(z<0?19.9:17.2),blend);
        node.scale.setScalar(1-.24*blend);
      }
    },
    update({seconds,quality,reduced,quiet,feedback,minute,won,options=defaults}:Sample){
      const show=Boolean(active&&options.decor);
      if(active)active.visible=show;
      if(!show){particles.count=wildlife.count=0;return;}
      const dynamic=!reduced&&quality!=='low';
      const moving=dynamic&&options.motion&&!quiet;
      const reacting=dynamic&&options.reactions;
      const rate=quality==='medium'?20:30;
      const stamp=Math.floor(seconds*rate)/rate;
      const step=sampled!==stamp;
      const motionTime=moving?stamp:0;
      if(step||motionTime!==time.value){
        sampled=stamp;
        time.value=motionTime;
        for(const m of motions){
          if(m.axis)m.node.rotation[m.axis]=m.start+motionTime*m.speed;
          else m.node.position.y=m.start+Math.sin(motionTime*m.speed)*m.bob;
        }
      }
      for(const node of waterfalls)node.visible=options.waterfalls;
      if(feedback!==previousFeedback){
        previousFeedback=feedback;
        if(feedback){feedbackAt=stamp;clock=feedback.energy;}
      }
      if(won&&!celebrated)victoryAt=stamp;
      celebrated=won;
      const flash=reacting?Math.max(0,1-(stamp-feedbackAt)/1.7):0;
      const party=reacting&&won?Math.max(0,1-(stamp-victoryAt)/2.1):0;
      const urgent=reacting&&minute ? .23 : 0;
      for(const paint of animatedPaint){
        const idle=paint.name.startsWith('V5 Light')?.44:.15;
        paint.emissiveIntensity=idle+urgent+flash*.72+party*.63;
      }
      const showParticles=dynamic&&options.particles&&!quiet;
      const dust=showParticles&&moving?(quality==='medium'?13:19):0;
      const spray=showParticles&&reacting?Math.min(14,Math.ceil(flash*(clock?16:6))):0;
      const confetti=showParticles?Math.ceil(party*24):0;
      const count=dust+spray+confetti;
      if(step||particles.count!==count){
        particles.count=count;
        for(let i=0;i<count;i++){
          const a=i*2.3999;
          if(i<dust){
            const r=.34+(i%6)*.12;
            const y=(motionTime*.49+i*.28)%1;
            const haze=i%4===0&&options.waterfalls;
            if(haze){
              point.position.set(14.34+Math.cos(a+motionTime*.25)*(.4+y*.45),-4.34+.85*y,-2.43+Math.sin(a)*r*.60);
              point.scale.setScalar(Math.sin(Math.PI*y)*1.13);
              color.setHex(0xc5eff4);
            }else{
              point.position.set(14.19+Math.cos(a+motionTime*.25)*r,-.15+1.23*y,10.65+Math.sin(a+motionTime*.25)*r);
              point.scale.setScalar(Math.sin(Math.PI*y)*.84);
              color.setHex(i%3===0?0xffe6a1:0x9ff9e7);
            }
            const island=islands.find(({node})=>node.name===(haze?'V5_Island_2':'V5_Island_4'));
            if(island){
              point.position.x=island.node.position.x+(point.position.x-island.x)*island.node.scale.x;
              point.position.y=island.node.position.y+(point.position.y-island.y)*island.node.scale.y;
              point.position.z=island.node.position.z+(point.position.z-island.z)*island.node.scale.z;
            }
          }else if(i<dust+spray){
            const r=.18+(1-flash)*1.45+(i%4)*.06;
            point.position.set((i%2?-1:1)*7.3+Math.cos(a)*r,.29+(1-flash)*1.54,1.79+Math.sin(a)*r);
            point.scale.setScalar(.85*flash);
            color.setHex(i%3===0?0xffedb5:0x94f8ed);
          }else{
            const r=.25+(1-party)*2.0+(i%3)*.19;
            point.position.set((i%2?-1:1)*8.6+Math.cos(a)*r,.75+1.1*Math.sin((1-party)*Math.PI)+i%4*.24,15.9+Math.sin(a)*r);
            point.scale.set(.85,1.38,.55).multiplyScalar(party);
            color.setHex(i%3===0?0x9bdffc:0xffd582);
          }
          point.rotation.set(a,stamp*.7+a,a+stamp);
          point.updateMatrix();
          particles.setMatrixAt(i,point.matrix);
          particles.setColorAt(i,color);
        }
        if(count){particles.instanceMatrix.needsUpdate=true;if(particles.instanceColor)particles.instanceColor.needsUpdate=true;}
      }
      const fliers=showParticles&&moving?(quality==='medium'?5:9):0;
      if(step||wildlife.count!==fliers){
        wildlife.count=fliers;
        for(let i=0;i<fliers;i++){
          const a=motionTime*(i<3?.65:1.28)+i*1.93;
          const bird=i<3;
          point.position.set((bird?12.4:-9.75)+Math.cos(a)*(bird?2.45:.61),
            bird?2.82+Math.sin(a*1.2)*.34:.84+Math.sin(a*1.75)*.26,
            (bird?-10.45:13.12)+Math.sin(a)*(bird?5.4:.75));
          point.rotation.set((bird?.28:.65)*Math.sin(motionTime*(bird?9:17)+i),-a,0);
          point.scale.set((bird?.22:.108)*(.73+.27*Math.abs(Math.sin(motionTime*15+i))),.20,bird?.31:.11);
          point.updateMatrix();
          wildlife.setMatrixAt(i,point.matrix);
          wildlife.setColorAt(i,color.setHex(bird?0xffffff:i%2?0xf9cb73:0xebabe2));
        }
        if(fliers){wildlife.instanceMatrix.needsUpdate=true;if(wildlife.instanceColor)wildlife.instanceColor.needsUpdate=true;}
      }
    },
    visible(){return Boolean(active?.visible);},
    dispose(){
      disposed=true;
      if(active)release(active);
      particles.removeFromParent();wildlife.removeFromParent();
      particles.dispose();wildlife.dispose();particleGeometry.dispose();particlePaint.dispose();wing.dispose();wingPaint.dispose();
    },
  };
}
