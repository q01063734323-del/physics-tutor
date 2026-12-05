import type {Battle} from './engine';
import type {CardId} from './config';
import type {ArenaArtStyle} from './three/arena-art';
import type {GraphicsQuality} from './quality';
export type GraphicsMode='2d'|'3d';
export type GroundPoint={x:number;y:number};
export type ViewFrame={battle:Battle;selected:CardId|null;alpha:number;previous:Map<number,GroundPoint & {travelled?:number}>;cursor?:GroundPoint;reducedMotion:boolean;quality:GraphicsQuality;ultraEffects?:boolean;quietEffects?:boolean;finishTicks?:number;lowQuality:boolean};
/** Views consume state; they never advance the simulation or issue game commands. */
export interface BattleView{
 resize(width:number,height:number,dpr:number,safeTop?:number):void;
 render(frame:ViewFrame):void;
 pick(clientX:number,clientY:number,rect:{left:number;top:number;width:number;height:number}):GroundPoint|null;
 dispose():void;
 setArenaArtStyle?(style:Exclude<ArenaArtStyle,'v3'>):void;
 diagnostics?():{calls:number;triangles:number;geometries:number;textures:number};
}
