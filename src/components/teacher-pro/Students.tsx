"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { money, parseMoney, type Workspace } from "@/lib/teacher-pro/model";
import { groupPoints, KnowledgeMap, type StudyDetail } from "./Reports";
import { Avatar, Card, dateTime, LessonList, Metric, request, useClock } from "./shared";
import type { Save } from "./Schedule";
import s from "./TeacherPro.module.css";
import { Ring, Trend } from "./Charts";

export function Students({data,user,save,initial}:{data:Workspace;user:User;save:Save;initial:string|null}) {
  const [query,setQuery]=useState(""),[filter,setFilter]=useState("all"),[selection,setSelection]=useState(()=>initial??(window.matchMedia("(min-width: 761px)").matches?data.students.find(student=>student.active)?.id??null:null)),[tab,setTab]=useState("overview");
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
    <div className={s.studentPicker}><Card title="Список учеников" className={s.rosterCard}>
      <div className={s.actions}><Link prefetch={false} className={s.primary} href="/teacher/students">Пригласить ученика</Link></div>
      <label>Поиск<input value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <div className={s.actions}>{[["all","Все"],["active","Активные"],["archived","Архив"]].map(([value,name])=><button key={value} className={s.button} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{name}</button>)}</div>
      {visible.length?<ul className={s.roster}>{visible.map(x=><li key={x.id}><button type="button" aria-pressed={x.id===id} onClick={()=>{setError("");setSelection(x.id);setTab("overview");}}><Avatar name={x.name}/><span><strong>{x.name}</strong><small><i data-active={x.active||undefined}/>{x.active?"Активен":"Архив"}</small></span><span aria-hidden="true">›</span></button></li>)}</ul>:<p className={s.quiet}>Ученики не найдены.</p>}
    </Card></div>
    <Card title={student?.name??"Карточка ученика"} className={s.studentProfile}>
      {!student?<div className={s.chartEmpty}><Avatar name="Ученик" large/><p>Выберите ученика, чтобы открыть его карточку.</p></div>:<>
        <button className={s.button+" "+s.studentBack} onClick={()=>setSelection(null)}>К списку</button>
        <div className={s.studentSummary}><Avatar name={student.name} large/><div><strong>{student.active?"Активен":"В архиве"}</strong><p className={s.quiet}>{activity?"Последняя практика "+dateTime(Date.parse(activity)):"Практика пока не зафиксирована"}</p></div><Link prefetch={false} className={s.button} href={"?view=schedule&new=1&student="+encodeURIComponent(student.id)}>Создать занятие</Link></div>
        <div className={s.segmented}>{[["overview","Обзор"],["lessons","Занятия"],["work","Задания"],["notes","Заметки"]].map(([value,name])=><button className={s.button} key={value} aria-pressed={tab===value} onClick={()=>setTab(value)}>{name}</button>)}<Link prefetch={false} className={s.button} href={"?view=royale&student="+encodeURIComponent(student.id)}>Physics Royale</Link></div>
        {tab==="overview"&&<section className={s.stack}>
          {student.active&&!activeDetail&&!error&&<p role="status">Загружаем показатели…</p>}
          {error&&<p className={s.error} role="alert">{error} <button className={s.button} onClick={()=>{setError("");setRetry(x=>x+1);}}>Повторить</button></p>}
          {activeDetail&&<>
            <div className={s.studentMetrics}>
              <Metric title="Цель ЕГЭ" value={activeDetail.profile?.targetScore??"—"}/>
              <Metric title="Решено задач" value={activeDetail.summary.uniqueSolved}/>
              <Metric title="Стоимость урока" value={student.rate?money(student.rate):"—"}/>
            </div>
            <div className={s.profileChart}><div><h3>Динамика точности</h3><Trend points={groupPoints(activeDetail.summary.attempts.map(row=>({date:Date.parse(row.submittedAt),good:Number(row.correct),total:1})))}/></div><Ring value={activeDetail.summary.accuracy} label="точность"/></div>
            <div className={s.studentLearning}>
              <section><h3>Темы по проверенным решениям</h3>
                <KnowledgeMap topics={activeDetail.topics.filter(x=>x.attemptsCount>0&&x.accuracy!==null).map(x=>({topic:x.topic,attemptsCount:x.attemptsCount,accuracy:Math.round(x.accuracy!)})).sort((a,b)=>a.accuracy-b.accuracy)}/>
              </section>
              <section><h3>Пробные экзамены</h3>
                {activeDetail.fullExams.length?<ul className={s.list}>{activeDetail.fullExams.slice(-5).reverse().map((row,i)=><li key={i}>{row.status==="reviewed"?`${row.testScore??"—"} баллов`:"На проверке"}</li>)}</ul>:<p className={s.quiet}>Пробники пока не добавлены.</p>}
                <Link prefetch={false} className={s.inlineLink} href={"/preparation?student="+encodeURIComponent(student.id)}>Цель и пробники ↗</Link> <Link prefetch={false} className={s.inlineLink} href={"/trainer/theory?student="+encodeURIComponent(student.id)}>Аналитика №18 ↗</Link>
                <h3>Ближайшее занятие</h3><LessonList lessons={history.filter(x=>x.start>=now&&x.status==="planned").slice(0,1)} data={data}/>
              </section>
            </div>
          </>}
          {!activeDetail&&<><h3>Ближайшее занятие</h3><LessonList lessons={history.filter(x=>x.start>=now&&x.status==="planned").slice(0,1)} data={data}/></>}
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
