"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { parseMoney, type Workspace } from "@/lib/teacher-pro/model";
import { groupPoints, Trend, type StudyDetail } from "./Reports";
import { Card, dateTime, LessonList, request, useClock } from "./shared";
import type { Save } from "./Schedule";
import s from "./TeacherPro.module.css";

export function Students({data,user,save,initial}:{data:Workspace;user:User;save:Save;initial:string|null}) {
  const [query,setQuery]=useState(""),[filter,setFilter]=useState("all"),[selection,setSelection]=useState(initial),[tab,setTab]=useState("overview");
  const [detail,setDetail]=useState<StudyDetail>(),[error,setError]=useState(""),[retry,setRetry]=useState(0);
  const student=data.students.find(x=>x.id===selection);
  const now = useClock();
  const id=student?.id,active=student?.active;
  useEffect(()=>{
    if(!active||!id)return;
    const controller=new AbortController();
    request<StudyDetail>(user,"/api/preparation?student="+encodeURIComponent(id),undefined,controller.signal).then(setDetail,error=>{
      if(!controller.signal.aborted)setError(error.message);
    });
    return ()=>controller.abort();
  },[active,id,user,retry]);
  const visible=data.students.filter(x=>x.name.toLocaleLowerCase("ru").includes(query.trim().toLocaleLowerCase("ru"))&&(filter==="all"||x.active===(filter==="active")));
  const history=data.lessons.filter(x=>x.studentId===id);
  const activeDetail=detail?.studentId===id?detail:undefined;
  const activity=data.summaries.find(x=>x.id===id)?.lastActivity;
  return <div className={s.grid+" "+s.split+" "+(student?s.studentSelected:"")}>
    <div className={s.studentPicker}><Card title="Список учеников">
      <div className={s.actions}><Link className={s.primary} href="/teacher/students">Пригласить ученика</Link></div>
      <label>Поиск<input value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <div className={s.actions}>{[["all","Все"],["active","Активные"],["archived","Архив"]].map(([value,name])=><button key={value} className={s.button} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{name}</button>)}</div>
      {visible.length?<ul className={s.list}>{visible.map(x=><li key={x.id}><button className={s.button} aria-pressed={x.id===id} onClick={()=>{setError("");setSelection(x.id);setTab("overview");}}>{x.name}</button></li>)}</ul>:<p className={s.quiet}>Ученики не найдены.</p>}
    </Card></div>
    <Card title={student?.name??"Карточка ученика"}>
      {!student?<p className={s.quiet}>Выберите ученика из списка.</p>:<>
        <button className={s.button+" "+s.studentBack} onClick={()=>setSelection(null)}>К списку</button>
        <p className={s.quiet}>{student.active?"Активен":"В архиве"} · {activity?"Последняя практика "+dateTime(Date.parse(activity)):"Пока нет даты практики"}</p>
        <div className={s.actions}>{[["overview","Обзор"],["lessons","Занятия"],["work","Задания"],["notes","Заметки"]].map(([value,name])=><button className={s.button} key={value} aria-pressed={tab===value} onClick={()=>setTab(value)}>{name}</button>)}<Link className={s.button} href={"?view=royale&student="+encodeURIComponent(student.id)}>Physics Royale</Link></div>
        {tab==="overview"&&<section className={s.stack}>
          {student.active&&!activeDetail&&!error&&<p role="status">Загружаем показатели…</p>}
          {error&&<p className={s.error} role="alert">{error} <button className={s.button} onClick={()=>{setError("");setRetry(x=>x+1);}}>Повторить</button></p>}
          {activeDetail&&<>
            <p>Цель ЕГЭ · {activeDetail.profile?.targetScore??"Не задана"} · точность практики {activeDetail.summary.accuracy===null?"—":Math.round(activeDetail.summary.accuracy)+"%"}</p>
            <div className={s.actions}><Link className={s.button} href={"/preparation?student="+encodeURIComponent(student.id)}>Цель и пробники</Link></div>
            <h3>Динамика точности</h3>
            <Trend points={groupPoints(activeDetail.summary.attempts.map(row=>({date:Date.parse(row.submittedAt),good:Number(row.correct),total:1})))}/>
            <h3>Пробные экзамены</h3>
            {activeDetail.fullExams.length?<ul className={s.list}>{activeDetail.fullExams.slice(-5).reverse().map((row,i)=><li key={i}>{row.status==="reviewed"?`${row.testScore??"—"} баллов`:"На проверке"}</li>)}</ul>:<p>Пробники пока не добавлены.</p>}
            <h3>Темы по проверенным решениям</h3>
            {activeDetail.topics.filter(x=>x.attemptsCount>0).length?<ul className={s.list}>{activeDetail.topics.filter(x=>x.attemptsCount>0).sort((a,b)=>(a.accuracy??0)-(b.accuracy??0)).slice(0,6).map(x=><li key={x.topic}>{x.topic} · {Math.round(x.accuracy??0)}% из {x.attemptsCount}</li>)}</ul>:<p>Проверенных решений пока нет.</p>}
          </>}
          <h3>Ближайшее занятие</h3><LessonList lessons={history.filter(x=>x.start>=now&&x.status==="planned").slice(0,1)} data={data}/>
        </section>}
        {tab==="lessons"&&<LessonList lessons={history} data={data}/>}
        {tab==="work"&&<ul className={s.list}>{data.assignments.filter(x=>x.studentId===id||x.studentId===null).map(x=><li key={x.id}>{x.title} {x.due&&" · "+x.due}</li>)}</ul>}
        {tab==="notes"&&<form className={s.form} key={id} onSubmit={e=>{
          e.preventDefault();const form=new FormData(e.currentTarget);const rate=parseMoney(String(form.get("rate")));
          if(rate===null){setError("Укажите стоимость в рублях.");return;}
          setError("");void save({action:"student",studentId:id,note:form.get("note"),rate});
        }}><label>Приватная заметка<textarea name="note" defaultValue={student.note} maxLength={4000} rows={5}/></label><label>Тариф за урок, ₽<input name="rate" defaultValue={student.rate/100} required inputMode="decimal"/></label>{error&&<p role="alert">{error}</p>}<button className={s.primary}>Сохранить</button></form>}
      </>}
    </Card>
  </div>;
}
