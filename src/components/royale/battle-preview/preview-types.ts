import type {CardId} from '@/lib/royale/config';
export type BatteryLegacyCue={voice:CardId|'tower'|'contact';phase:'spawn'|'move'|'attack'|'impact'|'defeat';x:number;id:number};
