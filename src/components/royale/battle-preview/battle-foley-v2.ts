import type { BattleVoice, CuePhase } from '@/lib/royale/battle-cues';

type Material = 'plate'|'bow'|'stone'|'bone'|'wing'|'arc'|'flame'|'glass'|'air'|'drum'|'gear'|'bell';
type Tone = readonly [material:Material, frequency:number, duration:number, gain:number, offset?:number, bend?:number];
type Design = {spawn: Tone[]; attack: Tone[]; hit:Tone[]; defeat:Tone[]; move?:Tone[]; impact?:Tone[]};

export const foley: Record<BattleVoice,Design> = {
 knight: {
  spawn:[['plate',332,.115,.62],['bell',659,.23,.27,.055]],
  attack:[['air',510,.092,.66],['plate',477,.127,.53,.049]], hit:[['plate',273,.10,.55],['gear',620,.052,.25,.016]],
  impact:[['plate',300,.126,.70],['bow',117,.07,.28]], defeat:[['plate',222,.17,.5],['gear',145,.18,.46,.085]], move:[['gear',310,.064,.34]],
 },
 archers: {
  spawn:[['air',740,.13,.48],['bow',465,.113,.62,.045]],
  attack:[['gear',335,.065,.30],['bow',393,.115,.78,.045],['air',960,.08,.28,.059]],
  hit:[['bow',270,.087,.62]], impact:[['bow',290,.07,.72],['air',862,.049,.17]], defeat:[['bow',315,.14,.53],['air',500,.23,.39,.032,-.57]],
 },
 giant: {
  spawn:[['stone',86,.25,.88],['stone',152,.155,.48,.081]],
  attack:[['stone',108,.20,.53],['drum',70,.168,.72,.102]],
  hit:[['stone',168,.13,.64]], impact:[['drum',94,.135,.78],['stone',182,.17,.61]],
  defeat:[['drum',62,.292,.63],['stone',152,.16,.63,.089],['stone',105,.17,.47,.23]], move:[['stone',120,.127,.58]],
 },
 skeletons: {
  spawn:[['bone',560,.058,.58],['bone',737,.055,.51,.04],['bone',450,.065,.35,.085]],
  attack:[['bone',527,.063,.76],['air',823,.12,.43,.031]],
  hit:[['bone',837,.063,.68]], impact:[['bone',628,.066,.61],['bone',428,.049,.38,.032]],
  defeat:[['bone',418,.095,.64],['bone',576,.063,.38,.071],['bone',276,.07,.28,.119]],
 },
 dragon: {
  spawn:[['wing',129,.235,.89],['drum',79,.21,.38,.065],['bell',497,.19,.28,.105]],
  attack:[['drum',104,.18,.47],['wing',177,.12,.53,.015],['flame',232,.245,.74,.075]],
  hit:[['drum',188,.105,.48],['wing',235,.123,.36]], impact:[['flame',181,.20,.77],['drum',91,.11,.44]],
  defeat:[['wing',102,.32,.61],['bell',328,.21,.29,.12,-.33]],
  move:[['wing',150,.16,.68],['wing',99,.08,.25,.058]],
 },
 mage: {
  spawn:[['bell',392,.27,.6],['bell',588,.21,.51,.075],['arc',331,.15,.32]],
  attack:[['arc',195,.14,.68,0,.84],['bell',698,.24,.63,.074]],
  hit:[['arc',435,.10,.54],['gear',466,.085,.29]], impact:[['arc',345,.124,.67],['bell',552,.16,.34,.026]],
  defeat:[['bell',310,.26,.56],['arc',148,.135,.48,.097,-.49]],
 },
 fireball: {
  spawn:[['flame',180,.28,.77],['air',377,.24,.69,.07,-.38],['drum',82,.15,.37,.036]],
  attack:[['flame',221,.23,.61]], hit:[['flame',247,.17,.48]],
  impact:[['drum',69,.25,.87],['flame',117,.35,.78,.019],['stone',152,.16,.21,.092]],
  defeat:[['flame',108,.29,.58]],
 },
 guardians: {
  spawn:[['plate',273,.16,.52],['plate',182,.19,.52,.06],['gear',330,.09,.43,.1]],
  attack:[['gear',326,.09,.5],['plate',185,.16,.72,.063]],
  hit:[['plate',215,.14,.73],['drum',123,.082,.32]], impact:[['plate',238,.12,.69],['stone',126,.092,.25]],
  defeat:[['plate',203,.16,.61],['plate',127,.19,.48,.103]], move:[['gear',278,.07,.32]],
 },
 spears: {
  spawn:[['air',954,.185,.70,0,.61],['gear',442,.068,.30,.087]],
  attack:[['bow',520,.102,.63],['air',913,.19,.76,.039,-.43]],
  hit:[['gear',433,.084,.49]], impact:[['gear',567,.082,.65],['bow',248,.113,.43]],
  defeat:[['air',670,.206,.53,0,-.69],['gear',312,.101,.34,.08]],
 },
 sentinel: {
  spawn:[['drum',78,.22,.59],['plate',153,.23,.74,.07],['arc',292,.19,.29,.118]],
  attack:[['plate',114,.20,.67],['arc',173,.16,.64,.078]],
  hit:[['plate',121,.146,.75]], impact:[['plate',166,.152,.83],['drum',85,.134,.38]],
  defeat:[['plate',114,.24,.70],['stone',76,.28,.59,.11]], move:[['plate',139,.115,.38],['stone',84,.094,.36]],
 },
 rider: {
  spawn:[['gear',253,.12,.43],['drum',175,.085,.71,.043],['drum',127,.12,.68,.113]],
  attack:[['drum',157,.103,.58],['air',405,.111,.62,.025],['plate',287,.139,.63,.072]],
  hit:[['plate',262,.12,.54],['drum',111,.094,.40]], impact:[['plate',279,.15,.61],['drum',118,.14,.59]],
  defeat:[['gear',213,.2,.61],['drum',85,.21,.47,.104]],
  move:[['drum',164,.086,.63],['drum',136,.089,.51,.053]],
 },
 frost: {
  spawn:[['glass',642,.30,.61],['glass',949,.22,.46,.076],['air',385,.22,.31]],
  attack:[['glass',501,.25,.53,0,.17],['glass',842,.19,.64,.072],['air',625,.15,.45,.04]],
  hit:[['glass',728,.12,.57]], impact:[['glass',564,.22,.72],['glass',976,.11,.34,.043]],
  defeat:[['glass',382,.28,.61],['glass',625,.19,.32,.16,-.35]],
 },
 ember: {
  spawn:[['flame',544,.16,.61],['bell',780,.16,.34,.074]],
  attack:[['flame',458,.19,.56,0,.39],['wing',312,.129,.48,.044]],
  hit:[['flame',360,.084,.54]], impact:[['drum',112,.139,.68],['flame',493,.25,.74,.03]],
  defeat:[['flame',305,.18,.56],['bell',623,.21,.29,.069]], move:[['wing',254,.103,.40],['flame',651,.073,.28]],
 },
 ballista: {
  spawn:[['gear',176,.19,.66],['gear',238,.144,.51,.079],['drum',108,.13,.51,.16]],
  attack:[['gear',185,.11,.63],['bow',215,.158,.83,.082],['air',491,.14,.4,.108]],
  hit:[['gear',300,.146,.69]], impact:[['gear',209,.135,.75],['stone',149,.10,.38]],
  defeat:[['gear',128,.22,.72],['gear',248,.19,.56,.091],['drum',84,.18,.40,.187]],
 },
 meteor: {
  spawn:[['stone',105,.35,.63,0,-.28],['arc',180,.34,.61,.087,-.35],['air',545,.27,.5,.118]],
  attack:[['arc',149,.26,.53]], hit:[['stone',126,.13,.56]],
  impact:[['drum',53,.32,.93],['stone',118,.33,.79,.035],['arc',258,.25,.51,.078],['stone',188,.18,.42,.18]],
  defeat:[['stone',94,.34,.65],['bell',301,.22,.28,.095]],
 },
 hunters: {
  spawn:[['air',488,.134,.49],['gear',530,.101,.65,.039],['bell',581,.195,.22,.093]],
  attack:[['gear',495,.07,.56],['bow',467,.14,.71,.051],['bow',587,.09,.48,.095]],
  hit:[['gear',645,.092,.61]], impact:[['bow',392,.104,.71],['gear',508,.071,.32,.037]],
  defeat:[['gear',333,.14,.52],['bell',375,.20,.31,.095]],
 },
 'tower-guard': {
  spawn:[], attack:[['gear',206,.07,.57],['plate',269,.14,.47,.03],['drum',130,.125,.64,.042]],
  hit:[['stone',143,.14,.55],['plate',225,.117,.42]], impact:[['plate',177,.126,.71],['stone',249,.095,.37]],
  defeat:[['stone',91,.29,.75],['gear',163,.29,.59,.083],['stone',213,.194,.56,.245]],
 },
 'tower-king': {
  spawn:[], attack:[['drum',79,.19,.78],['plate',168,.18,.54,.028],['air',391,.16,.35,.075]],
  hit:[['stone',99,.195,.64],['plate',116,.186,.43]], impact:[['stone',116,.186,.72],['plate',192,.114,.40]],
  defeat:[['drum',52,.36,.91],['stone',95,.32,.74,.069],['bell',182,.33,.37,.095],['stone',137,.22,.62,.278],['stone',219,.16,.37,.465]],
 },
};

const materials: Record<Material,readonly [number,number,number,number,number]> = {
 // Partial ratios, filtered noise mix, resonant decay and noise cutoff.
 plate:[2.76,5.17,.16,2.1,2200], bow:[1.99,3.98,.15,4,2700], stone:[1.39,2.78,.69,3.8,620],
 bone:[2.21,3.62,.35,5,2800], wing:[1.31,2.04,.89,2.1,760],
 arc:[1.04,3.06,.29,2.4,2600], flame:[1.47,2.62,.78,2.6,1550],
 glass:[2.32,4.11,.07,2.5,3100], air:[1.17,2.83,.93,2.4,1850],
 drum:[1.72,2.22,.25,3,480], gear:[2.52,4.18,.54,4.3,1780], bell:[2.02,3.92,.06,2.6,2200],
};

export const foleyRate = 24000;
const tau=2*Math.PI;
export function renderFoley(voice:BattleVoice, phase:CuePhase, variation:number) {
 const design=foley[voice];
 const notes=phase==='impact' ? design.impact??design.hit : design[phase]??[];
 if(!notes.length)return null;
 const n=variation-1;
 const smear=1+n*.035;
 const total=Math.max(...notes.map(note=>((note[4]??0)+note[2])*smear));
 const samples=new Float32Array(Math.ceil(total*foleyRate));
 let seed=(voice.length*397)^((variation+1)*8621);
 for(const [material,freq,duration,gain,offset=0,bend=-.28] of notes){
  const [ratio1,ratio2,mix,decay,cutoff]=materials[material];
  const start=Math.floor(offset*smear*foleyRate),length=Math.max(2,Math.floor(duration*smear*foleyRate));
  const frequency=freq*(1+n*.022), speed=1-Math.exp(-tau*cutoff/foleyRate);
  const firstPartial=ratio1*frequency<foleyRate*.44, secondPartial=ratio2*frequency<foleyRate*.44;
  let angle=0, filtered=0, dc=0;
  for(let i=0;i<length;i++){
   const t=i/(length-1);
   angle+=tau*Math.min(1400,frequency*(1+bend*t))/foleyRate;
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   filtered+=speed*(seed/2147483648-1-filtered);
   dc+=(filtered-dc)*.025;
   const texture=material==='wing'||material==='flame'||material==='gear'
    ? .67+.33*Math.sin(t*(material==='wing'?7:material==='flame'?22:33)) : 1;
   const tone=Math.sin(angle)*.67+(firstPartial?Math.sin(angle*ratio1)*.23*(1-t):0)+(secondPartial?Math.sin(angle*ratio2)*.10*(1-t)**2:0);
   const env=Math.min(i/(foleyRate*(material==='wing'?.027:.005)),1)*(1-t)**decay;
   samples[start+i]+=gain*env*texture*(tone*(1-mix)+(filtered-dc)*mix*1.72);
  }
 }
 let peak=0;
 for(const n of samples)peak=Math.max(peak,Math.abs(n));
 const gain=Math.min(1.38,.83/Math.max(.01,peak));
 for(let i=0;i<samples.length;i++)samples[i]*=gain;
 return samples;
}
