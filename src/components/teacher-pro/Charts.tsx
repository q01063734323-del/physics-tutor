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
  const maximum=unit==="%"?100:Math.max(1,Math.ceil(Math.max(...points.map(p=>p[1]))/100)*100);
  const left=53, right=480, top=20, bottom=151;
  const times=points.map(([label])=>Date.parse(label));
  const first=times[0], span=times[times.length-1]-first;
  const useDates=span>0&&times.every(Number.isFinite);
  const plot=points.map(([label,value],i)=>({
    label,
    value,
    x:points.length===1?(left+right)/2:left+(right-left)*(useDates?(times[i]-first)/span:i/(points.length-1)),
    y:bottom-value*(bottom-top)/maximum,
  }));
  const index=Math.min(picked,plot.length-1);
  const selected=plot[index];
  const line=plot.map(p=>p.x+","+p.y).join(" ");
  const tickLabels=plot.filter((point,i)=>i===0||i===plot.length-1||
    (i%5===0&&point.x-plot[0].x>65&&plot[plot.length-1].x-point.x>65&&point.x-plot[Math.max(0,i-5)].x>60));
  return <figure className={s.chartFigure} aria-label="График значений по датам">
    <div className={s.chartValue} aria-live="polite"><strong>{values.format(selected.value)} {unit}</strong><time>{selected.label}</time></div>
    <svg viewBox="0 0 510 175" preserveAspectRatio="none" className={s.chart} aria-hidden="true" onPointerMove={event=>{
      const bounds=event.currentTarget.getBoundingClientRect();
      const position=(event.clientX-bounds.left)*510/bounds.width;
      const closest=plot.reduce((best,point,i)=>Math.abs(position-point.x)<Math.abs(position-plot[best].x)?i:best,0);
      setPicked(closest);
    }}>
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop stopColor="#4b9aff" stopOpacity=".38"/><stop offset="1" stopColor="#4b9aff" stopOpacity=".035"/></linearGradient></defs>
      {[1,.75,.5,.25,0].map(v=><g key={v}><line x1={left} x2={right} y1={bottom-v*(bottom-top)} y2={bottom-v*(bottom-top)}/><text x={left-8} y={bottom-v*(bottom-top)+4} textAnchor="end">{values.format(v*maximum)}</text></g>)}
      {tickLabels.map(point=><line key={point.label} x1={point.x} x2={point.x} y1={top} y2={bottom}/>)}
      {plot.length>1&&<polygon points={`${left},${bottom} ${line} ${right},${bottom}`} fill={`url(#${id})`}/>}
      <line className={s.guide} x1={selected.x} x2={selected.x} y1={top} y2={bottom}/>
      <polyline points={line}/>
      {plot.filter(p=>plot.length<=32||p===selected).map(p=><circle key={p.label} data-active={p===selected||undefined} cx={p.x} cy={p.y} r={p===selected?5.5:3}/>)}
      {tickLabels.map(p=><text key={p.label} x={p.x} y={171} textAnchor="middle">{shortDate(p.label)}</text>)}
    </svg>
    {points.length>1&&<label className={s.chartRange}>Дата графика<input type="range" min={0} max={points.length-1} value={index} onChange={event=>setPicked(Number(event.target.value))} aria-valuetext={selected.label+" · "+selected.value+" "+unit}/></label>}
  </figure>;
}

export function RevenueRing({rows,total}:{rows:{label:string;value:number}[];total:number}) {
  if(!total)return <ChartEmpty>За выбранный месяц поступлений пока нет.</ChartEmpty>;
  const format=new Intl.NumberFormat("ru-RU",{style:"currency",currency:"RUB",maximumFractionDigits:2,minimumFractionDigits:0});
  const segments=rows.map((row,index)=>{
    const offset=100*rows.slice(0,index).reduce((sum,item)=>sum+item.value,0)/total;
    return {...row,offset,portion:100*row.value/total};
  });
  return <div className={s.revenueRing}>
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <circle className={s.ringBase} cx="60" cy="60" r="48"/>
      {segments.map(item=><circle key={item.label} cx="60" cy="60" r="48" pathLength="100"
        className={s.revenueSegment}
        strokeDasharray={item.portion+" 100"} strokeDashoffset={-item.offset} transform="rotate(-90 60 60)"/>)}
    </svg>
    <ul>{segments.map(item=><li key={item.label}><span>{item.label}</span><strong>{format.format(item.value/100)}</strong></li>)}</ul>
  </div>;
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
