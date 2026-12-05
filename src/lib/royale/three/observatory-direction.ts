import { Color, Vector2, type MeshStandardMaterial } from 'three';

export type ObservatoryDirection = 'royal' | 'arcane';

type Pigment = readonly [hue:number, strength:number, value:number];

const directions = {
  royal: {
    meadow: 0xa2b577, stone: 0xb9b09b, foliage: 0x7d9166, slate: 0x7d8280, brass: 0xb79866,
    blue: 0x387dc2, red: 0xc13e3e, fog: 0x9ca9a5, deeperFog: 0x9faeaa,
    sun: 0xffebce, sky: 0xd7e9ef, ground: 0x7a8476, key: 2.64, fill: 1.21,
    deepWater: 0x34758a, shoreWater: 0x66a9b5, glints: 0xc6e3d8,
  },
  arcane: {
    meadow: 0x91a880, stone: 0xa9a7a5, foliage: 0x75876d, slate: 0x7c819d, brass: 0x9f8465,
    blue: 0x517cc1, red: 0xb24257, fog: 0x98a4b6, deeperFog: 0x99a6bb,
    sun: 0xffe7d4, sky: 0xcbd6ef, ground: 0x748391, key: 2.56, fill: 1.26,
    deepWater: 0x365a87, shoreWater: 0x599aaf, glints: 0xc4d8e6,
  },
} as const;

export const colorDirection = (direction:ObservatoryDirection)=>directions[direction];

export function tintPigment(material:MeshStandardMaterial,[hue,strength,value]:Pigment){
  const before=material.onBeforeCompile;
  const previousKey=material.customProgramCacheKey();
  const color=new Color(hue);
  const grade=new Vector2(strength,value);
  // Local pigment values are uniforms so every color can share one shader program.
  material.customProgramCacheKey=()=>previousKey+'-observatory-pigment';
  material.onBeforeCompile=(shader,renderer)=>{
    before.call(material,shader,renderer);
    shader.uniforms.uObsPigment={value:color};
    shader.uniforms.uObsGrade={value:grade};
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nuniform vec3 uObsPigment;\nuniform vec2 uObsGrade;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        float obsLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
        vec3 obsColor=uObsPigment*(clamp(obsLuma*1.63+.54,.47,1.48)*uObsGrade.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,obsColor,uObsGrade.x);
      `);
  };
}

export function paintBaseMaterial(material:MeshStandardMaterial,direction:ObservatoryDirection){
  const constants=colorDirection(direction), name=material.name;
  let pigment:Pigment|undefined;
  if(name.startsWith('Meadow'))pigment=[constants.meadow,.89,1.05];
  else if(name.startsWith('Limestone'))pigment=[constants.stone,.58,.97];
  else if(name.startsWith('Foliage'))pigment=[constants.foliage,.57,.88];
  else if(name.startsWith('Slate'))pigment=[constants.slate,.36,.83];
  else if(name.startsWith('Flowers')){pigment=[0xa99588,.44,.60];material.emissiveIntensity*=.33;}
  else if(name.startsWith('Gold')||name.startsWith('Astronomy')){
    pigment=[constants.brass,.54,.88];
    material.metalness=.16;
    material.roughness=.47;
  }else if(name.startsWith('Team ')){
    const hue=name.startsWith('Team Blue')?constants.blue:constants.red;
    material.emissive.setHex(hue);
    material.emissiveIntensity=.08;
    material.roughness=.40;
    pigment=[hue,.55,1.12];
  }
  if(pigment)tintPigment(material,pigment);
}
