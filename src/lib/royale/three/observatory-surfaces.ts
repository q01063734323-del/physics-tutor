import * as T from 'three';
import {colorDirection,type ObservatoryDirection} from './observatory-direction';

export function refineMeadow(material:T.MeshStandardMaterial) {
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vMeadow;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvMeadow=(modelMatrix*vec4(position,1.0)).xz;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec2 vMeadow;
      float meadowHash(vec2 p){return fract(sin(dot(p,vec2(27.1,91.7)))*4375.13);}
      float meadowNoise(vec2 p){
        vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(meadowHash(i),meadowHash(i+vec2(1,0)),f.x),
          mix(meadowHash(i+vec2(0,1)),meadowHash(i+vec2(1,1)),f.x),f.y);
      }`).replace('#include <color_fragment>',`#include <color_fragment>
      vec2 p=vMeadow;
      float rolling=meadowNoise(p*.47+vec2(2.1,0.0))*.64+meadowNoise(p*.93)*.36;
      float streak=meadowNoise(p*vec2(4.0,12.0)+1.2);
      float shoulder=1.0-smoothstep(.70,1.72,abs(abs(p.x)-5.0));
      shoulder*=smoothstep(.82,1.7,abs(p.y))*(1.0-smoothstep(15.7,16.9,abs(p.y)));
      float fleck=smoothstep(.79,.99,streak)*.10;
      vec3 pigment=mix(vec3(.69,.86,.92),vec3(1.02,1.04,.71),rolling);
      diffuseColor.rgb*=pigment*(1.02+fleck-shoulder*.13);
    `);
  };
}

export function paintCanal(time:{value:number},direction?:ObservatoryDirection) {
  const tones=direction?colorDirection(direction):undefined;
  return new T.ShaderMaterial({
    uniforms:{
      uTime:time,uDeep:{value:tones?new T.Color(tones.deepWater):new T.Color(.010,.277,.413)},
      uShore:{value:tones?new T.Color(tones.shoreWater):new T.Color(.029,.568,.598)},
      uFoam:{value:tones?new T.Color(tones.glints):new T.Color(.85,.96,.96)},
      uQuietWater:{value:Number(Boolean(tones))},
    },
    vertexShader:`
      varying vec2 vCreek;
      void main(){
        vCreek=(modelMatrix*vec4(position,1.0)).xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }`,
    fragmentShader:`
      varying vec2 vCreek;
      uniform float uTime, uQuietWater;
      uniform vec3 uDeep, uShore, uFoam;
      void main(){
        float x=vCreek.x, z=vCreek.y;
        float flow=x-uTime*.82;
        float ripple=sin(flow*7.0+sin(flow*2.6+z*13.0)*.62+z*21.0);
        float fine=sin(flow*14.0-z*27.0+sin(flow*8.0+z*16.0)*.60);
        float edge=smoothstep(.17,.79,abs(z)+.055*sin(x*3.1+z*24.0));
        float shelf=smoothstep(.15,.83,edge);
        float broad=sin(flow*1.98+sin(z*9.0+x*.14)*.59)*.5+.5;
        vec3 color=mix(uDeep,uShore,shelf*.62+broad*.34);
        color+=mix(vec3(.025,.088,.074),vec3(.036,.054,.062),uQuietWater)*(ripple*.5+.5);
        float shore=.80-.018*sin(x*9.0)-.034*sin(x*3.2-uTime*1.5);
        float froth=(1.0-smoothstep(.0,.052,abs(shore-abs(z))))*(.23+.62*smoothstep(-.40,.89,fine));
        float sparkle=smoothstep(.79,.99,ripple)*smoothstep(.50,.96,fine)*(.16+.51*broad);
        float pierDistance=abs(abs(x)-5.0);
        float whirl=(1.0-smoothstep(.0,.047,abs(abs(z)-(.57+sin(flow*12.0+z*15.0)*.05))));
        whirl*=(1.0-smoothstep(1.26,2.45,pierDistance))*smoothstep(.87,1.22,pierDistance);
        color=mix(color,uFoam,min(.91,(froth*.78+sparkle*.44+whirl*.39)*(1.0-uQuietWater*.33)));
        gl_FragColor=vec4(color,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function paintRunoff(time:{value:number}) {
  return new T.ShaderMaterial({
    uniforms:{uTime:time},transparent:true,side:T.DoubleSide,depthWrite:false,
    vertexShader:`
      varying vec2 vFall;
      void main(){
        vFall=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }`,
    fragmentShader:`
      varying vec2 vFall;
      uniform float uTime;
      void main(){
        float x=vFall.x, y=vFall.y;
        float phase=y-uTime*.83;
        float stream=sin(x*42.0+sin(phase*11.0)*.55+y*2.0)*.5+.5;
        float streak=smoothstep(.45,.97,sin(x*71.0+phase*23.0+sin(x*17.0-phase*8.0)));
        float glint=stream*.58+streak*.32;
        vec3 color=mix(vec3(.024,.44,.60),vec3(.69,.92,.95),glint);
        float side=smoothstep(.06,.22,min(x,1.0-x));
        float vanish=1.0-smoothstep(.65,.99,y+sin(x*20.0-uTime*2.6)*.055);
        gl_FragColor=vec4(color,side*vanish*(.54+glint*.38));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
