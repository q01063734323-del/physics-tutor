"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { User } from "firebase/auth";
import { lessonLabels, money, parseMoney, type Lesson, type Workspace } from "@/lib/teacher-pro/model";
import { Card, LessonList, localDay, useClock } from "./shared";
import s from "./TeacherPro.module.css";

export type Save = (body: Record<string, unknown>) => Promise<boolean>;
const addDays = (time: number, count: number) => {
  const date=new Date(time);date.setDate(date.getDate()+count);return date.getTime();
};
const startOfDay=(time:number)=>new Date(localDay(time)+"T00:00").getTime();
const clock=(time:number)=>new Date(time).toLocaleTimeString("ru",{hour:"2-digit",minute:"2-digit"});

export function Schedule({data,user,save,range,openCreate,initialStudent}:{data:Workspace;user:User;save:Save;range:(from:number,to:number)=>void;openCreate:boolean;initialStudent?:string|null}) {
  const now = useClock();
  const [cursor,setCursor]=useState(() => startOfDay(Date.now())),[mode,setMode]=useState(()=>window.matchMedia("(max-width: 600px)").matches?"day":"week"),[edit,setEdit]=useState<Lesson|null|undefined>(openCreate?null:undefined);
  const [error,setError]=useState(""),[busy,setBusy]=useState(false);
  const router=useRouter();
  const modal=useRef<HTMLDialogElement>(null);
  const date=new Date(cursor);
  const month=new Date(date.getFullYear(),date.getMonth(),1).getTime();
  const begin=mode==="week"?addDays(cursor,-((date.getDay()+6)%7)):mode==="month"?addDays(month,-((new Date(month).getDay()+6)%7)):cursor;
  const miniStart=addDays(month,-((new Date(month).getDay()+6)%7));
  const days=mode==="day"?1:mode==="week"?7:42;
  useEffect(()=>range(begin,addDays(begin,Math.max(days,30))),[begin,days,range]);
  useEffect(()=>{if(edit!==undefined&&!modal.current?.open)modal.current?.showModal();},[edit]);
  const shift=(direction:number)=>setCursor(mode==="month"?new Date(date.getFullYear(),date.getMonth()+direction,1).getTime():addDays(cursor,direction*days));
  function open(lesson:Lesson|null){setError("");setEdit(lesson);}
  const byStudent=new Map(data.students.map(x=>[x.id,x]));
  const sorted=data.lessons.filter(x=>x.start>=begin&&x.start<addDays(begin,days));
  const minuteOfDay=(time:number)=>{const d=new Date(time);return d.getHours()*60+d.getMinutes();};
  const firstHour=Math.min(8,...sorted.map(x=>Math.floor(minuteOfDay(x.start)/60)));
  const lastHour=Math.min(24,Math.max(20,...sorted.map(x=>Math.ceil((minuteOfDay(x.start)+x.minutes)/60))));
  const hours=Array.from({length:lastHour-firstHour+1},(_,i)=>firstHour+i);
  const timePercent=(minutes:number)=>(minutes-firstHour*60)*100/((lastHour-firstHour)*60);
  const showNow=mode!=="month"&&minuteOfDay(now)>=firstHour*60&&minuteOfDay(now)<=lastHour*60;
  const scheduled=sorted.filter(x=>x.status==="planned").length;
  const held=sorted.filter(x=>x.status==="held").length;
  return <>
    <div className={s.grid+" "+s.scheduleGrid}>
      <Card title="Календарь занятий" className={s.scheduleCard}>
        <div className={s.calendarToolbar}><div className={s.segmented}>{[["day","День"],["week","Неделя"],["month","Месяц"]].map(([value,label])=><button key={value} className={s.button} aria-pressed={mode===value} onClick={()=>setMode(value)}>{label}</button>)}</div><button className={s.primary} onClick={()=>open(null)}>Добавить занятие</button></div>
        <div className={s.actions}><button className={s.button} onClick={()=>shift(-1)} aria-label="Предыдущий период">‹</button><input aria-label="Дата календаря" type="date" value={localDay(cursor)} onChange={e=>{if(e.target.value)setCursor(new Date(e.target.value+"T00:00").getTime());}} style={{width:"auto"}}/><button className={s.button} onClick={()=>shift(1)} aria-label="Следующий период">›</button><button className={s.button} onClick={()=>setCursor(startOfDay(Date.now()))}>Сегодня</button></div>
        <div className={s.calendarMeta}><span><i/>{Intl.DateTimeFormat().resolvedOptions().timeZone} · сейчас <strong>{clock(now)}</strong></span><span className={s.calendarLegend}>Запланировано <i data-held/> Проведено</span></div>
        <div className={s.timelineViewport} data-mode={mode}>
        <div className={s.calendar} data-mode={mode} style={{"--days":days===1?1:7} as CSSProperties}>
          {mode!=="month"&&<div className={s.timeColumn} aria-hidden="true"><span>Время</span><div>{hours.map(hour=><time key={hour}>{String(hour).padStart(2,"0")}:00</time>)}</div></div>}
          {Array.from({length:days},(_,i)=>{
            const time=addDays(begin,i),day=localDay(time);
            return <div key={day} className={s.day} data-today={day===localDay(now)||undefined} onDragOver={e=>e.preventDefault()} onDrop={e=>{
              e.preventDefault();const lesson=data.lessons.find(x=>x.id===e.dataTransfer.getData("text/plain"));
              if(lesson&&lesson.status==="planned")open({...lesson,start:new Date(day+"T"+new Date(lesson.start).toTimeString().slice(0,5)).getTime()});
            }}><time dateTime={day}>{new Date(time).toLocaleDateString("ru",{weekday:"short"})}<b>{new Date(time).getDate()}</b></time>
              <div className={s.slots} style={mode==="month"?undefined:{"--hour-count":hours.length-1} as CSSProperties}>
                {showNow&&day===localDay(now)&&<div className={s.nowLine} style={{top:timePercent(minuteOfDay(now))+"%"}} aria-hidden="true"/>}
                {sorted.filter(x=>localDay(x.start)===day).map(lesson=><button className={s.event} data-status={lesson.status} key={lesson.id}
                  style={mode==="month"?undefined:{top:timePercent(minuteOfDay(lesson.start))+"%",height:Math.min(100-timePercent(minuteOfDay(lesson.start)),100*lesson.minutes/((lastHour-firstHour)*60))+"%"}}
                  draggable={lesson.status==="planned"} onDragStart={e=>e.dataTransfer.setData("text/plain",lesson.id)} onClick={()=>open(lesson)}>
                  <time>{clock(lesson.start)}</time><strong>{lesson.topic}</strong><small>{byStudent.get(lesson.studentId)?.name}</small>
                </button>)}
              </div>
            </div>;
          })}
        </div></div>
        <div className={s.calendarStats}><div><strong>{held}</strong><small>Проведено</small></div><div><strong>{scheduled}</strong><small>Запланировано</small></div><div><strong>{sorted.length-held-scheduled}</strong><small>Отменено</small></div></div>
      </Card>
      <div className={s.stack}>
        <Card title="Physics Studio" className={s.classroomCard}><Image src="/studio/teacher-pro/calendar.svg" alt="" width={114} height={98}/><p>Откройте класс и выберите ученика.</p><Link prefetch={false} href="/classroom" className={s.primary}>Открыть класс ↗</Link></Card>
        <Card title={new Date(month).toLocaleDateString("ru",{month:"long",year:"numeric"})}>
          <div className={s.miniCalendar} aria-label="Мини-календарь">
            {["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].map(label=><span key={label}>{label}</span>)}
            {Array.from({length:42},(_,index)=>{
              const time=addDays(miniStart,index),d=new Date(time),day=localDay(time);
              return <button key={day} className={s.miniDay} type="button" aria-label={day} aria-pressed={day===localDay(cursor)}
                data-adjacent={d.getMonth()!==new Date(month).getMonth()||undefined}
                onClick={()=>{setCursor(time);setMode("day");}}>{d.getDate()}</button>;
            })}
          </div>
        </Card>
        <Card title="Ближайшие уроки"><LessonList lessons={data.lessons.filter(x=>x.status==="planned"&&x.start>=now).slice(0,6)} data={data}/></Card>
        <Card title="Занятий проведено"><b>{sorted.filter(x=>x.status==="held").length}</b></Card>
      </div>
    </div>
    <dialog ref={modal} onClose={()=>setEdit(undefined)}>
      {edit!==undefined&&<><h2>{edit?"Карточка занятия":"Новое занятие"}</h2><form key={edit?.id??"new"} className={s.form} onSubmit={async e=>{
        e.preventDefault();setBusy(true);setError("");const f=new FormData(e.currentTarget);
        const studentId=String(f.get("student")), entered=String(f.get("rate")??"");
        const rate=entered?parseMoney(entered):(byStudent.get(studentId)?.rate??0);
        if(rate===null){setError("Укажите стоимость в рублях.");setBusy(false);return;}
        const start = new Date(String(f.get("start"))).getTime();
        const repeat = Number(f.get("repeat") ?? 1);
        const starts = Array.from({ length: repeat }, (_, index) => addDays(start, index * 7));
        try {
          if(await save({action:"lesson",id:edit?.id??crypto.randomUUID(),revision:edit?.revision??0,studentId,topic:f.get("topic"),start,minutes:Number(f.get("minutes")),status:f.get("status"),rate,repeat,starts}))modal.current?.close();
          else setError("Занятие не сохранено. Проверьте сообщение рабочего пространства.");
        } finally {setBusy(false);}
      }}>
        <label>Ученик<select required name="student" defaultValue={edit?.studentId??initialStudent??""}><option value="">Выберите ученика</option>{data.students.filter(x=>x.active||x.id===edit?.studentId).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label>Тема<input name="topic" required maxLength={160} defaultValue={edit?.topic}/></label>
        <label>Начало<input name="start" type="datetime-local" required defaultValue={edit?localDay(edit.start)+"T"+new Date(edit.start).toTimeString().slice(0,5):localDay(cursor)+"T15:00"}/></label>
        <label>Длительность, мин<input name="minutes" type="number" required min={15} max={360} defaultValue={edit?.minutes??60}/></label>
        <label>Стоимость, ₽<input name="rate" inputMode="decimal" placeholder="Тариф ученика" defaultValue={edit?String(edit.rate/100):""}/></label>
        <label>Статус<select name="status" defaultValue={edit?.status??"planned"}>{Object.entries(lessonLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        {!edit&&<label>Еженедельных занятий<input name="repeat" type="number" min={1} max={12} defaultValue={1}/></label>}
        {edit&&<p>Стоимость · {money(edit.rate)}</p>}
        {error&&<p role="alert" className={s.error}>{error}</p>}
        <div className={s.actions}><button className={s.primary} disabled={busy}>Сохранить</button><button type="button" className={s.button} onClick={()=>modal.current?.close()}>Закрыть</button>
          {edit&&edit.status==="planned"&&byStudent.get(edit.studentId)?.active&&<button type="button" disabled={busy} className={s.button} onClick={async()=>{
            setBusy(true);setError("");
            try {
              const { classroomRequest }=await import("@/lib/classroom-client");
              const response=await classroomRequest<{roomId?:string; lesson?:{id:string}}>(user,{action:"create",studentId:edit.studentId});
              const id=response.roomId??response.lesson?.id;
              if(!id)throw new Error("Комната не вернула идентификатор.");
              router.push("/classroom?room="+encodeURIComponent(id));
            }catch(e){setError((e as Error).message);}finally{setBusy(false);}
          }}>Открыть класс</button>}</div>
      </form></>}
    </dialog>
  </>;
}
