"use client";

import { useId, useState } from "react";
import { PhysicsIcon } from "@/components/PhysicsMark";
import s from "./TeacherPro.module.css";

const values = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });
const shortDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.slice(8)+"."+date.slice(5,7) : date;

export function ChartEmpty({children}:{children:string}) {
  return <div className={s.chartEmpty}><span><PhysicsIcon name="progress" size={24}/></span><p>{children}</p></div>;
}
export function Trend({points,unit="%"}:{points: [string,number][];unit?:string}) {
  const id=useId(), [picked,setPicked]=useState(0);
  if(!points.length)return <ChartEmpty>График появится, когда будут данные за выбранный период.</ChartEmpty>;
  const max=unit==="%"?100:Math.max(1,Math.ceil(Math.max(...points.map(p=>p[1]))/100)*100);
  const left=60, right=480, bottom=151, height=132;
  const plot=points.map(([label,value],i)=>({label,value,x:points.length===1?(left+right)/2:left+i*(right-left)/(points.length-1),y:bottom-value*height/max}));
  const selected=plot[Math.min(picked,plot.length-1)];
  const line=plot.map(p=>p.x+","+p.y).join(" ");
  return <figure className={s.chartFigure} aria-label="График значений по датам">
    <div className={s.chartValue} aria-live="polite"><strong>{values.format(selected.value)} {unit}</strong><span>{selected.label}</span></div>
    <svg viewBox="0 0 510 175" preserveAspectRatio="none" className={s.chart} aria-hidden="true" onPointerMove={event=>{
      const bounds=event.currentTarget.getBoundingClientRect();
      const position=(event.clientX-bounds.left)*510/bounds.width;
      setPicked(Math.max(0,Math.min(plot.length-1,Math.round((position-left)*(plot.length-1)/(right-left)))));
    }}>
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop stopColor="#287ef7" stopOpacity=".3"/><stop offset="1" stopColor="#287ef7" stopOpacity=".025"/></linearGradient></defs>
      {[1,.75,.5,.25,0].map(v=><g key={v}><line x1={left} x2={right} y1={bottom-v*height} y2={bottom-v*height}/><text x={left-9} y={bottom-v*height+4} textAnchor="end">{values.format(v*max)}</text></g>)}
      {plot.length>1&&<polygon points={`${left},${bottom} ${line} ${right},${bottom}`} fill={`url(#${id})`}/>}
      <line className={s.guide} x1={selected.x} x2={selected.x} y1={19} y2={bottom}/>
      <polyline points={line}/>
      {plot.filter(p=>plot.length<=32||p===selected).map(p=><circle key={p.label} cx={p.x} cy={p.y} r={p===selected?5:3}/>)}
      {plot.filter((_,i)=>i===0||i===plot.length-1||plot.length>4&&i===Math.floor(plot.length/2)).map(p=><text key={p.label} x={p.x} y={171} textAnchor="middle">{shortDate(p.label)}</text>)}
    </svg>
    {points.length>1&&<label className={s.chartRange}>Дата графика<input type="range" min={0} max={points.length-1} value={Math.min(picked,points.length-1)} onChange={event=>setPicked(Number(event.target.value))} aria-valuetext={selected.label+" · "+selected.value+" "+unit}/></label>}
  </figure>;
}

export function Ring({value,label,tone="blue"}:{value:number|null;label:string;tone?:"blue"|"green"}) {
  return <div className={s.ring} data-tone={tone} role="img" aria-label={value===null?label+" · нет данных":label+" · "+Math.round(value)+"%"}>
    <svg viewBox="0 0 120 120" aria-hidden="true"><circle className={s.ringBase} cx="60" cy="60" r="50"/>{value!==null&&<circle className={s.ringFill} cx="60" cy="60" r="50" pathLength="100" strokeDasharray={Math.max(0,Math.min(value,100))+" 100"} transform="rotate(-90 60 60)"/>}</svg>
    <span><strong>{value===null?"—":Math.round(value)+"%"}</strong><small>{label}</small></span>
  </div>;
}

export function Bars({rows,maximum,unit=""}:{rows:{label:string;value:number}[];maximum?:number;unit?:string}) {
  if(!rows.length)return <ChartEmpty>Данных за выбранный период пока нет.</ChartEmpty>;
  const max=maximum||Math.max(1,...rows.map(x=>x.value));
  return <ul className={s.bars}>{rows.map(({label,value})=><li key={label}>
    <span>{label}</span><progress max={max} value={value} aria-label={label}/><strong>{values.format(value)}{unit}</strong>
  </li>)}</ul>;
}

export function RadialKnowledge({rows}:{rows:{topic:string;accuracy:number}[]}) {
  const [active,setActive]=useState(0);
  if(rows.length<3)return <Bars rows={rows.map(x=>({label:x.topic,value:x.accuracy}))} maximum={100} unit="%"/>;
  const axes=rows.slice(0,6), center=83, radius=60;
  const point=(i:number,magnitude:number)=>{
    const angle=(i/axes.length)*Math.PI*2-Math.PI/2;
    return [center+Math.cos(angle)*radius*magnitude,center+Math.sin(angle)*radius*magnitude] as const;
  };
  const selected=axes[Math.min(active,axes.length-1)];
  return <div className={s.radial}>
    <svg viewBox="0 0 166 166" role="img" aria-label={selected.topic+" · "+selected.accuracy+"%"}>
      {[.25,.5,.75,1].map(v=><polygon key={v} points={axes.map((_,i)=>point(i,v).join(",")).join(" ")}/>)}
      {axes.map((x,i)=>{const [cx,cy]=point(i,1);return <line key={x.topic} x1={center} y1={center} x2={cx} y2={cy}/>;})}
      <polygon className={s.radialFill} points={axes.map((x,i)=>point(i,x.accuracy/100).join(",")).join(" ")}/>
      {axes.map((x,i)=>{const [cx,cy]=point(i,x.accuracy/100);return <circle key={x.topic} cx={cx} cy={cy} r={x===selected?5:3}><title>{x.topic} · {x.accuracy}%</title></circle>;})}
    </svg>
    <div>{axes.map((x,i)=><button type="button" key={x.topic} aria-pressed={i===active} onClick={()=>setActive(i)}>{x.topic}<b>{Math.round(x.accuracy)}%</b></button>)}</div>
  </div>;
}
