import {OrthographicCamera,Vector3} from 'three';
import {arenaWorld} from './coordinates';
import type {BattleFraming} from '../presentation';
export function createBattleCamera(){const camera=new OrthographicCamera(-12,12,20,-20,.1,160);camera.position.set(0,29,37);camera.lookAt(0,.3,0);camera.updateMatrixWorld(true);return camera;}
/** Fit ALL scene corners, including the tallest tower; never change gameplay geometry. */
export function fitBattleCamera(camera:OrthographicCamera,aspect:number,frameIsland=false,compact=false){
 camera.updateMatrixWorld(true);let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;const point=new Vector3();
 const edge=arenaWorld.width/2+(compact ? .2 : 1);
 for(const x of [-edge,edge])for(const z of [-arenaWorld.depth/2-1,arenaWorld.depth/2+1])for(const y of [-1.3,4.8]){point.set(x,y,z).applyMatrix4(camera.matrixWorldInverse);minX=Math.min(minX,point.x);maxX=Math.max(maxX,point.x);minY=Math.min(minY,point.y);maxY=Math.max(maxY,point.y);}
 const safeAspect=Math.max(.2,Math.min(5,aspect||1)),cx=(minX+maxX)/2,cy=(minY+maxY)/2;
 const halfHeight=Math.max((maxY-minY)/2,(maxX-minX)/2/safeAspect)*1.035,halfWidth=halfHeight*safeAspect;
 // Use the spare space below the old board fit while keeping its playable scale.
 const shift=frameIsland && safeAspect>=.56 ? .43 : 0;
 camera.left=cx-halfWidth;camera.right=cx+halfWidth;camera.top=cy+halfHeight-shift;camera.bottom=cy-halfHeight-shift;camera.updateProjectionMatrix();
}

/** Fit the playable field, then extend that projection to every pixel of the world canvas. */
export function fitWorldCamera(camera:OrthographicCamera,width:number,height:number,frame:BattleFraming,frameIsland:boolean){
 const {left,top}=frame;
 const playWidth=Math.max(1,frame.width),playHeight=Math.max(1,frame.height);
 const compact=width/height<.79;
 const aspect=playWidth/playHeight;
 fitBattleCamera(camera,aspect,frameIsland,compact);

 const unit=(camera.top-camera.bottom)/playHeight;
 // The playable rectangle defines vertical scale even on very wide displays.
 const centerX=(camera.left+camera.right)/2;
 const centerY=(camera.top+camera.bottom)/2;
 const originX=left+playWidth/2,originY=top+playHeight/2;
 camera.left=centerX-originX*unit;
 camera.right=camera.left+width*unit;
 camera.top=centerY+originY*unit;
 camera.bottom=camera.top-height*unit;
 camera.updateProjectionMatrix();
 return {compact,playHalfWidth:playWidth*unit/2};
}
