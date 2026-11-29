"use client";
import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useState, useMemo } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { auth } from "@/lib/firebase";
import { StudioLogo } from "@/components/studio/StudioChrome";
import { PhysicsIcon, type PhysicsIconName } from "@/components/PhysicsMark";
import { type ClassAnalytics, type Workspace } from "@/lib/teacher-pro/model";
import { Schedule, type Save } from "./Schedule";
import { Students } from "./Students";

import { Analytics, Finances, groupPoints, KnowledgeMap, topicsFor, type StudyDetail } from "./Reports";
import type { RoyaleProfile } from "@/lib/royale/progress";
import s from "./TeacherPro.module.css";
import { Trend, Ring } from "./Charts";
import { Avatar, Card, LessonList, Metric, localDay, request, useClock } from "./shared";

const Homework = dynamic(() => import("./Homework").then(module => module.Homework), { loading: () => <p role="status">Загружаем конструктор…</p> });
const MaterialsLibrary = dynamic(() => import("@/components/library/MaterialsLibrary").then(module => module.MaterialsLibrary), { loading: () => <p role="status">Загружаем библиотеку…</p> });

const viewDetails: Record<string,string> = {
  students:"Учёт учеников, учебные результаты и подготовка к занятиям",
  schedule:"Планирование занятий и запуск виртуального класса",
  homework:"Собирайте задания из опубликованного банка Physics Studio",
  analytics:"Динамика подготовки, знания по темам и типичные ошибки",
  materials:"Учебные документы, презентации и материалы для занятий",
  royale:"Учебные результаты и разбор ошибок в игровых матчах",
  finances:"Поступления, тарифы и финансовый план преподавателя",
};
const tabs: [string, string, PhysicsIconName][] = [
  ["overview","Teacher Pro","home"],["students","Ученики","people"],["schedule","Расписание","calendar"],["homework","Домашние задания","tasks"],
  ["analytics","Аналитика","progress"],["materials","Материалы","book"],["royale","Physics Royale","lab"],["finances","Финансы","progress"],
];
function Dashboard({ data, save, user, group, groupError, retryGroup }: { data: Workspace; save: Save; user: User; group?: ClassAnalytics; groupError: string; retryGroup:()=>void }) {
  const now = useClock();
  const next = data.lessons.filter(lesson => lesson.start >= now && lesson.status === "planned").slice(0,3);
  const today = data.lessons.filter(lesson => localDay(lesson.start) === localDay(now) && lesson.status !== "cancelled");
  const attempts = (group??[]).flatMap(x=>x.attempts).filter(x=>Date.parse(x.submittedAt)>=now-30*86_400_000);
  const nextStudent = next[0]?.studentId;
  const [briefOpen,setBriefOpen]=useState(false);
  return <>
    <div className={s.grid+" "+s.heroGrid}>
      <section className={s.hero}><div className={s.heroCopy}><h1>Панель <strong>преподавателя</strong></h1><p>Занятия, задания и прогресс учеников в одном кабинете.</p><div className={s.actions}><Link prefetch={false} className={s.primary} href="?view=schedule&new=1"><PhysicsIcon name="calendar" size={18}/>Создать занятие</Link><Link prefetch={false} className={s.button} href="/classroom"><PhysicsIcon name="video" size={18}/>Виртуальный класс</Link></div></div><Image className={s.heroArt} src="/studio/teacher-pro/dashboard.webp" alt="" width={780} height={520} unoptimized loading="eager" /></section>
      <Card title="Ближайшие занятия" className={s.upcomingCard} action={<Link prefetch={false} href="?view=schedule" className={s.inlineLink}>К расписанию ↗</Link>}><LessonList lessons={next} data={data}/></Card>
    </div>
    <div className={s.grid+" "+s.metrics}>
      <Metric title="Активные ученики" icon="people" value={data.students.filter(x=>x.active).length}/>
      <Metric title="Занятия сегодня" icon="calendar" value={today.length}/>
      <Metric title="Точность ответов · 30 дней" icon="progress" value={attempts.length?Math.round(100*attempts.filter(x=>x.correct).length/attempts.length)+"%":"—"}/>
      <Metric title="На проверке" icon="tasks" value={data.submissions.filter(x=>x.status==="На проверке").length}/>
    </div>
    {groupError&&<p className={s.error} role="alert">{groupError} <button className={s.button} onClick={retryGroup}>Повторить</button></p>}
    {!group&&!groupError&&<p className={s.quiet} role="status">Загружаем учебную статистику…</p>}
    <div className={s.grid+" "+s.dashboardCharts}>
      {group&&<>
        <Card title="Точность ответов · 30 дней"><Trend points={groupPoints(attempts.map(x=>({date:Date.parse(x.submittedAt),good:Number(x.correct),total:1})))}/></Card>
        <Card title="Освоение тем · 30 дней" className={s.dashboardKnowledge}><Ring value={attempts.length?100*attempts.filter(x=>x.correct).length/attempts.length:null} label="точность"/><KnowledgeMap topics={topicsFor(attempts)}/></Card>
      </>}
      <Card title="Задачи преподавателя" className={s.dashboardWork}>
        <ul className={s.list}>{data.work.map(task=><li key={task.id}><label><input type="checkbox" checked={task.done} onChange={e=>void save({action:"work",id:task.id,done:e.target.checked})}/>{task.title}</label></li>)}</ul>
        <form className={s.form} onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;const title=new FormData(form).get("title");if(await save({action:"work",id:crypto.randomUUID(),title}))form.reset();}}><label>Новая задача<input name="title" required maxLength={160}/></label><button className={s.button}>Добавить</button></form>
      </Card>
    </div>
    <div className={s.prepRow}>
      <Card title="Подготовка к занятию" className={s.prepCard}><Image className={s.cornerArt} src="/studio/teacher-pro/ideas.svg" alt="" width={196} height={133}/>{next[0] ? <><LessonList lessons={next.slice(0,1)} data={data}/>{nextStudent&&<details className={s.lessonBrief} onToggle={event=>setBriefOpen(event.currentTarget.open)}><summary>Посмотреть результаты и план занятия</summary>{briefOpen&&<LessonBrief key={nextStudent} user={user} data={data} studentId={nextStudent}/>}</details>}<Link prefetch={false} className={s.button} href={"?view=students&student="+encodeURIComponent(next[0].studentId)}>Открыть прогресс и ошибки</Link></> : <p>Запланируйте занятие, чтобы перейти к подготовке ученика.</p>}<div className={s.actions}><Link prefetch={false} className={s.button} href="?view=homework">Создать домашнее задание</Link></div></Card>
    </div>
  </>;
}
function LessonBrief({user,data,studentId}:{user:User;data:Workspace;studentId:string}) {
  const [activity,setActivity]=useState<{study?:StudyDetail;royale?:RoyaleProfile;missing:boolean}>();
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    const query="?student="+encodeURIComponent(studentId);
    Promise.allSettled([
      request<StudyDetail>(user,"/api/preparation"+query,undefined,controller.signal),
      request<{profile:RoyaleProfile}>(user,"/api/royale"+query,undefined,controller.signal),
    ]).then(([study,game])=>{
      if(!controller.signal.aborted)setActivity({study:study.status==="fulfilled"?study.value:undefined,royale:game.status==="fulfilled"?game.value.profile:undefined,missing:study.status==="rejected"||game.status==="rejected"});
    });
    return ()=>controller.abort();
  },[user,studentId,revision]);
  const latest=data.submissions.filter(work=>work.studentId===studentId).sort((a,b)=>b.date-a.date)[0];
  const weak=activity?.study?.topics.filter(x=>x.attemptsCount&&x.accuracy!==null).sort((a,b)=>a.accuracy!-b.accuracy!)[0];
  const errors=activity?.study?.summary.attempts.filter(x=>!x.correct).slice(-3).reverse()??[];
  return <div>
    <p>{latest?`Последняя сданная работа — ${latest.title}. ${latest.status}.${latest.score!==""?` Баллы: ${latest.score}${latest.maxScore!==null?"/"+latest.maxScore:""}.`:""}`:"Сданных работ пока нет."}</p>
    {!activity&&<p role="status">Загружаем подготовку к занятию…</p>}
    {activity?.missing&&<p role="alert">Часть показателей недоступна. <button className={s.button} onClick={()=>setRevision(n=>n+1)}>Повторить</button></p>}
    {errors.length>0&&<ul className={s.list}>{errors.map(row=><li key={row.id}>{activity?.study?.tasks?.find(task=>task.id===row.taskId)?.topics.join(", ")||"Практика"} · ответ {row.answer}</li>)}</ul>}
    {activity?.royale&&<p>Physics Royale · матчей {activity.royale.matches}, верных ответов {activity.royale.correct} из {activity.royale.attempts}.</p>}
    {activity?.study&&<p>{weak?`План занятия. Разберите «${weak.topic}» и проверьте понимание на новой задаче. Точность по теме ${Math.round(weak.accuracy!)}%.`:"План занятия. Дайте короткую диагностическую работу по теме урока."}</p>}
  </div>;
}
function TeacherSession({ user }: { user: User }) {
  const params = useSearchParams(), router = useRouter(), pathname = usePathname();
  const view = tabs.some(([id])=>id===params.get("view")) ? params.get("view")! : "overview";
  const [data,setData]=useState<Workspace>(),[error,setError]=useState(""),[status,setStatus]=useState(""),[busy,setBusy]=useState(false),[range,setRange]=useState<{from:number;to:number;view:string}|null>(null),[revision,setRevision]=useState(0);
  const [group,setGroup]=useState<ClassAnalytics>(),[groupError,setGroupError]=useState(""),[groupRetry,setGroupRetry]=useState(0);
  const canLoadGroup=(view==="overview"||view==="analytics")&&Boolean(data);
  useEffect(()=>{
    if(!canLoadGroup||group)return;
    const controller=new AbortController();
    request<{students:ClassAnalytics}>(user,"/api/teacher-pro?view=analytics",undefined,controller.signal).then(result=>setGroup(result.students),error=>{if(!controller.signal.aborted)setGroupError(error.message);});
    return ()=>controller.abort();
  },[user,canLoadGroup,group,groupRetry]);
  const retryGroup=()=>{setGroupError("");setGroup(undefined);setGroupRetry(x=>x+1);};
  const activeRange = range?.view === view ? range : null;
  const refresh = useCallback(()=>setRevision(n=>n+1),[]);
  useEffect(()=>{
    const controller=new AbortController();
    const query=activeRange ? "?"+new URLSearchParams({from:String(activeRange.from),to:String(activeRange.to),view:activeRange.view}) : "";
    request<Workspace>(user,"/api/teacher-pro"+query,undefined,controller.signal).then(result=>{if(!controller.signal.aborted)setData(result);},error=>{
      if(!controller.signal.aborted){setError(error.message);setData(undefined);}
    });
    return ()=>controller.abort();
  },[user,activeRange,revision]);
  const save: Save=async body=>{
    setBusy(true); setError(""); setStatus("");
    try { await request(user,"/api/teacher-pro",body);setStatus("Сохранено");refresh();return true; }
    catch(error){setError((error as Error).message);return false;}
    finally{setBusy(false);}
  };
  const title=tabs.find(([id])=>id===view)![1];
  const changeRange=useCallback((from:number,to:number)=>setRange(current=>current?.from===from&&current.to===to&&current.view===view?current:{from,to,view}),[view]);
  return <div className={s.shell}><aside className={s.side}>
    <StudioLogo/><nav aria-label="Teacher Pro">{tabs.map(([id,label,icon])=><Link prefetch={false} key={id} href={pathname+(id==="overview"?"":"?view="+id)} aria-current={view===id?"page":undefined} onClick={()=>{setStatus("");setError("");}}><PhysicsIcon name={icon} size={18}/>{label}</Link>)}</nav>
    <div className={s.sideFoot}><Image className={s.sideArt} src="/studio/atom.svg" alt="" width={160} height={155}/>
      <Link prefetch={false} className={s.profile} href="/teacher"><Avatar name={user.displayName??"Преподаватель"}/><span><strong>{user.displayName??"Преподаватель"}</strong><small>Кабинет Physics Studio</small></span><span aria-hidden="true">↗</span></Link>
    </div>
  </aside>
  <main className={s.main}>
    <div className={s.topbar}><p className={s.crumb}><Link prefetch={false} href={pathname}>Physics Studio</Link><span aria-hidden="true"> / </span>{view==="overview"?"Teacher Pro":title}</p>
      <div className={s.topActions}><Link prefetch={false} href="/classroom" className={s.topIcon} aria-label="Виртуальный класс"><PhysicsIcon name="video" size={20}/></Link><Link prefetch={false} href="?view=homework" className={s.topIcon} aria-label="Домашние задания"><PhysicsIcon name="tasks" size={20}/></Link><Link prefetch={false} href="/teacher" aria-label="Кабинет преподавателя"><Avatar name={user.displayName??"Преподаватель"}/></Link></div>
    </div>
    {view!=="overview"&&view!=="materials"&&view!=="royale"&&<header className={s.heading} data-view={view}><div><h1>{title}</h1><p>{viewDetails[view]}</p></div>{view==="finances"&&<Image src="/studio/teacher-pro/finance.svg" alt="" width={267} height={125}/>}</header>}
    {error&&<p className={s.error} role="alert">{error} <button className={s.button} onClick={()=>{setError("");refresh();}}>Повторить загрузку</button></p>}
    {status&&<p className={s.status} role="status">{status}</p>}
    {busy&&<p role="status">Сохраняем…</p>}
    {!data&&!error&&<p role="status">Загружаем рабочее пространство…</p>}
    {data&&view==="overview"&&<Dashboard data={data} user={user} save={save} group={group} groupError={groupError} retryGroup={retryGroup}/>}
    {data&&view==="students"&&<Students data={data} user={user} save={save} initial={params.get("student")}/>}
    {data&&view==="schedule"&&<Schedule data={data} user={user} save={save} range={changeRange} initialStudent={params.get("student")} openCreate={params.get("new")==="1"} />}
    {data&&view==="homework"&&<Homework data={data} user={user} refresh={refresh} prefill={params.get("tasks")}/>}
    {data&&view==="materials"&&<Materials user={user}/>}
    {data&&(view==="analytics"||view==="royale")&&<Analytics key={view+"-"+(params.get("student")??"")} group={group} groupError={groupError} retryGroup={retryGroup} user={user} data={data} game={view==="royale"} build={ids=>router.push("?view=homework&tasks="+encodeURIComponent(ids.join(",")))}/>}
    {data&&view==="finances"&&<Finances data={data} save={save} range={changeRange}/>}
  </main></div>;
}

function Materials({user}:{user:User}){const context = useMemo(() => ({ user }), [user]); return <MaterialsLibrary context={context} workspace/>;}
function TeacherEntry() {
  const [user,setUser]=useState<User|null>();
  useEffect(()=>onAuthStateChanged(auth,setUser),[]);
  if (user===undefined) return <main className={s.main}><p role="status">Проверяем вход…</p></main>;
  if (!user) return <main className={s.main}><Card title="Teacher Pro"><p>Войдите в кабинет преподавателя.</p><Link prefetch={false} className={s.primary} href="/#login">Войти</Link></Card></main>;
  return <TeacherSession key={user.uid} user={user}/>;
}
export function TeacherPro(){return <Suspense fallback={<p role="status">Загрузка раздела…</p>}><TeacherEntry/></Suspense>;}
