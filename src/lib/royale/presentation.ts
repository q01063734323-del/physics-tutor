import type {Battle} from './engine';
import type {CardId} from './config';
import type {GraphicsQuality} from './quality';
import type {BattleTypography} from './typography';
export type GraphicsMode='2d'|'3d';
export type DistantWorld='auto'|'visible'|'hidden';
export type ObservatoryOptions={decor:boolean;motion:boolean;particles:boolean;reactions:boolean;waterfalls:boolean;horizon?:boolean;ornaments?:boolean;foundation?:boolean;waterDetail?:boolean};
export type ObservatoryFeedback={energy:number};
export type BattleFraming={left:number;top:number;width:number;height:number};
export type GroundPoint={x:number;y:number};
export type ViewFrame={battle:Battle;selected:CardId|null;alpha:number;previous:Map<number,GroundPoint & {travelled?:number}>;cursor?:GroundPoint;reducedMotion:boolean;quality:GraphicsQuality;ultraEffects?:boolean;quietEffects?:boolean;finishTicks?:number;observatory?:ObservatoryOptions;distantWorld?:DistantWorld;observatoryFeedback?:ObservatoryFeedback;observatoryMinute?:boolean;observatoryWon?:boolean;typography?:BattleTypography;lowQuality:boolean};
/** Views consume state; they never advance the simulation or issue game commands. */
export interface BattleView{
 resize(width:number,height:number,dpr:number,safeTop?:number,framing?:BattleFraming):void;
 render(frame:ViewFrame):void;
 pick(clientX:number,clientY:number,rect:{left:number;top:number;width:number;height:number}):GroundPoint|null;
 dispose():void;
 diagnostics?():{calls:number;triangles:number;geometries:number;textures:number};
}
