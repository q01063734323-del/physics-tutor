"use client";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { User } from "firebase/auth";
import { leagueProgress, leagues } from "@/lib/royale/leagues";
import type { RoyaleProfile } from "@/lib/royale/progress";
import { lessonLabels, money, paid, parseMoney, type Workspace, type ClassAnalytics } from "@/lib/teacher-pro/model";
import { Card, dateTime, localDay, Metric, request, useClock } from "./shared";
import { Bars, ChartEmpty, RadialKnowledge, RevenueRing, Ring, Trend } from "./Charts";
import type { Save } from "./Schedule";
import s from "./TeacherPro.module.css";

export type StudyDetail = {
  studentId: string;
  profile?: {targetScore?:number};
  summary: { accuracy: number|null; attemptsCount:number; uniqueSolved:number; attempts:{id:string;correct:boolean;submittedAt:string;taskId:string;answer:string}[] };
  tasks?: {id:string;topics:string[];examNumber:number|null}[];
  topics: {topic:string;accuracy:number|null;attemptsCount:number}[];
  numbers: {number:number;accuracy:number|null;attemptsCount:number}[];
  fullExams: {status:string;testScore?:number;completedAt?:string}[];
};
function csv(name:string,rows:(string|number)[][]) {
  const safe=(v:string|number)=>{const value=String(v);return '"'+(/^[\s]*[=+\-@\t\r]/.test(value)?"'":"")+value.replaceAll('"','""')+'"';};
  const url=URL.createObjectURL(new Blob(["\uFEFF",rows.map(row=>row.map(safe).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const link=document.createElement("a");link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function groupPoints(rows:{date:number;good:number;total:number}[]) {
  const buckets=new Map<string,{good:number;total:number}>();
  for(const row of rows.sort((a,b)=>a.date-b.date)){
    const day=localDay(row.date),old=buckets.get(day)??{good:0,total:0};old.good+=row.good;old.total+=row.total;buckets.set(day,old);
  }
  return [...buckets].map(([day,row]):[string,number]=>[day,row.total?Math.round(row.good*100/row.total):0]);
}
export function topicsFor(attempts: ClassAnalytics[number]["attempts"]) {
  const totals = new Map<string, { good: number; total: number }>();
  for (const attempt of attempts) {
    for (const topic of attempt.topics) {
      const count = totals.get(topic) ?? { good: 0, total: 0 };
      count.total++;
      count.good += Number(attempt.correct);
      totals.set(topic, count);
    }
  }
  return [...totals].map(([topic,count])=>({topic,attemptsCount:count.total,accuracy:Math.round(count.good*100/count.total)}))
    .sort((a,b)=>a.accuracy-b.accuracy);
}
export function KnowledgeMap({ topics }: { topics: ReturnType<typeof topicsFor> }) {
  return <RadialKnowledge rows={topics.slice(0,8)}/>;
}
export function Analytics({user,data,game,build,group,groupError,retryGroup}:{user:User;data:Workspace;game:boolean;build:(ids:string[])=>void;group?:ClassAnalytics;groupError:string;retryGroup:()=>void}) {
  const params=useSearchParams();
  const [student,setStudent]=useState(params.get("student")??""),[period,setPeriod]=useState(30),[study,setStudy]=useState<StudyDetail>(),[royale,setRoyale]=useState<RoyaleProfile>(),[error,setError]=useState(""),[revision,setRevision]=useState(0),[loading,setLoading]=useState(false);
  useEffect(()=>{
    if(!student)return;
    const controller=new AbortController();
    const query="?student="+encodeURIComponent(student);
    const fetchData=game?request<{profile:RoyaleProfile}>(user,"/api/royale"+query,undefined,controller.signal).then(result=>setRoyale(result.profile)):request<StudyDetail>(user,"/api/preparation"+query,undefined,controller.signal).then(setStudy);
    fetchData.catch(error=>{if(!controller.signal.aborted)setError(error.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[user,student,game,revision]);
  const now = useClock();
  const cutoff=now-period*86400000;
  const groupRows = (group??[]).flatMap(x=>x.attempts).filter(x=>Date.parse(x.submittedAt)>=cutoff);
  const groupPointsByDay = groupPoints(groupRows.map(x=>({date:Date.parse(x.submittedAt),good:Number(x.correct),total:1})));
  const groupTopics = topicsFor(groupRows);
  const matches=(royale?.history??[]).filter(x=>x.at>=cutoff);
  const studyRows=(study?.summary.attempts??[]).filter(x=>Date.parse(x.submittedAt)>=cutoff);
  const attempts=game?matches.reduce((sum,x)=>sum+x.attempts,0):studyRows.length;
  const correct=game?matches.reduce((sum,x)=>sum+x.correct,0):studyRows.filter(x=>x.correct).length;
  const points=groupPoints(game?matches.map(x=>({date:x.at,good:x.correct,total:x.attempts})):studyRows.map(x=>({date:Date.parse(x.submittedAt),good:Number(x.correct),total:1})));
  const ids=[...new Set(matches.flatMap(x=>x.learning?.missedIds??[]))].slice(0,20);
  const topics=game?Object.entries(royale?.topics??{}).map(([topic,x])=>({topic,attemptsCount:x.attempts,accuracy:x.attempts?x.correct*100/x.attempts:null})):study?.topics??[];
  const weakest=topics.filter(x=>x.attemptsCount>0&&x.accuracy!==null).sort((a,b)=>a.accuracy!-b.accuracy!);
  const league=royale?leagueProgress(royale.trophies):null;
  const errorTopics=new Map<string,number>();
  for(const row of groupRows.filter(row=>!row.correct))for(const topic of row.topics)errorTopics.set(topic,(errorTopics.get(topic)??0)+1);
  const gameTopics=weakest.slice(0,8).map(x=>({topic:x.topic,accuracy:Math.round(x.accuracy!),attemptsCount:x.attemptsCount}));
  return <>
    <div className={game?s.royalePage:undefined}>
    {game&&<section className={s.royaleBanner}><div><p className={s.heroLabel}>Physics Royale</p><h1>Учебный прогресс в игре</h1><p>Точность решений, история матчей и задачи для повторения.</p>
      {league&&<div className={s.leagueBadge}><Image src={`/royale/cinematic/league-${league.index}.webp`} alt="" width={46} height={46}/><span>{league.current.name}<small><Image src="/royale/trophy.svg" alt="" width={14} height={14}/> {royale?.trophies} кубков · {royale?.xp} опыта</small></span></div>}
    </div><Image src="/studio/teacher-pro/royale-panorama.webp" alt="" fill loading="eager" sizes="(max-width: 760px) 100vw, 85vw" /></section>}
    <Card className={s.filtersCard} title={game?"Игровая статистика":"Аналитика подготовки"}><div className={s.actions}>
      <label>Ученик<select value={student} onChange={e=>{setStudy(undefined);setRoyale(undefined);setError("");setLoading(Boolean(e.target.value));setStudent(e.target.value);}}><option value="">{game?"Выберите ученика":"Все активные ученики"}</option>{data.students.filter(x=>x.active).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label>Период<select value={period} onChange={e=>setPeriod(Number(e.target.value))}>{[7,30,90,365].map(n=><option key={n} value={n}>{n} дн.</option>)}</select></label>
      <button className={s.button} disabled={!(student?points:groupPointsByDay).length} onClick={()=>csv(game?"royale.csv":"preparation.csv",[["Дата","Точность, %"],...(student?points:groupPointsByDay)])}>Экспорт CSV</button>
    </div></Card>
    {!game&&!student&&<>
      {!group&&!groupError&&<p role="status">Загружаем сводку по классу…</p>}
      {groupError&&<p role="alert" className={s.error}>{groupError} <button className={s.button} onClick={retryGroup}>Повторить</button></p>}
      {group&&<>
        <div className={s.grid+" "+s.metrics}>
          <Metric icon="people" title="Активные ученики" value={group.length}/>
          <Metric icon="tasks" title="Решения за период" value={groupRows.length}/>
          <Metric icon="progress" title="Точность ответов" value={groupRows.length?Math.round(groupRows.filter(x=>x.correct).length*100/groupRows.length)+"%":"—"}/>
          <Metric icon="book" title="Темы с данными" value={groupTopics.length}/>
        </div>
        <div className={s.grid+" "+s.reportGrid}>
          <Card title="Динамика точности" className={s.reportWide}><Trend points={groupPointsByDay}/></Card>
          <Card title="Уровни подготовки · за год"><div className={s.ringLayout}><Ring value={group.length?100*group.filter(x=>x.mastery==="stable").length/group.length:null} label="устойчивые знания"/><Bars rows={[["stable","Устойчивые"],["developing","В процессе"],["needs-practice","Нужно повторение"],["insufficient","Мало данных"]].map(([id,label])=>({label,value:group.filter(x=>x.mastery===id).length}))}/></div><p className={s.quiet}>Уровень учитывает первые ответы. Для оценки нужно не менее 10 разных задач.</p></Card>
          <Card title="Карта знаний"><KnowledgeMap topics={groupTopics}/></Card>
          <Card title="Номера ЕГЭ"><Bars maximum={100} unit="%" rows={[...new Set(groupRows.map(r=>r.number).filter(n=>n!==null))].sort((a,b)=>a-b).slice(0,12).map(number=>{const rows=groupRows.filter(row=>row.number===number);return {label:"№ "+number,value:Math.round(100*rows.filter(r=>r.correct).length/rows.length)};})}/></Card>
          <Card title="Частые ошибки"><Bars rows={[...errorTopics].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([label,value])=>({label,value}))}/></Card>
          <Card title="Рекомендации">{groupTopics.length?<p>Начните с темы «{groupTopics[0].topic}» и дайте по ней короткую проверочную работу. Средняя точность {groupTopics[0].accuracy}%, ответов {groupTopics[0].attemptsCount}.</p>:<p>Добавьте практику, чтобы появились рекомендации.</p>}</Card>
        </div>
      </>}
    </>}
    {game&&!student&&<ChartEmpty>Выберите ученика, чтобы открыть игровую статистику.</ChartEmpty>}

    {(loading||student&&!study&&!royale&&!error)&&<p role="status">Загружаем статистику…</p>}
    {error&&<p role="alert" className={s.error}>{error} <button className={s.button} onClick={()=>{setError("");setRevision(n=>n+1);}}>Повторить</button></p>}
    {(study||royale)&&<>
      <div className={s.grid+" "+s.metrics}>
        <Metric icon="lab" art={game?"/royale/cinematic/league-0.webp":undefined} title={game?"Матчи за период":"Решения за период"} value={game?matches.length:attempts}/>
        <Metric icon="tasks" title="Правильные ответы" value={correct}/>
        <Metric icon="progress" title="Точность за период" value={attempts?Math.round(correct*100/attempts)+"%":"—"}/>
        <Metric icon="calendar" art={game?"/royale/trophy.svg":undefined} title={game?"Кубки · текущие":"Последний проверенный пробник"} value={game?royale?.trophies:study?.fullExams.filter(x=>x.status==="reviewed"&&typeof x.testScore==="number").sort((a,b)=>(a.completedAt??"").localeCompare(b.completedAt??"")).at(-1)?.testScore??"—"}/>
      </div>
      <div className={s.grid+" "+(game?s.royaleGrid:s.columns)}>
        <Card title="Динамика точности"><Trend points={points}/>{royale&&<p className={s.quiet}>Текущая лига · {leagueProgress(royale.trophies).current.name} · опыт {royale.xp}. За период ответов: {attempts}.</p>}</Card>
        <Card title="Карта знаний · за всё время"><RadialKnowledge rows={gameTopics}/></Card>
        {game&&league&&<Card title="Лиги Physics Royale"><div className={s.leagueTrack}>{leagues.map((item,index)=><div key={item.name} data-current={index===league.index||undefined} title={item.name}><Image src={`/royale/cinematic/league-${index}.webp`} width={42} height={42} alt={item.name}/><small>{item.trophies}</small></div>)}</div><progress className={s.meter} value={league.percent} max={100} aria-label="Прогресс до следующей лиги"/>{league.next&&<p className={s.quiet}>До лиги «{league.next.name}» {Math.max(0,league.next.trophies-(royale?.trophies??0))} кубков.</p>}</Card>}
        <Card title={game?"Разбор игровых ошибок":"Рекомендации"} className={game?s.royaleAction:undefined}>{weakest.length?<p>Разберите тему «{weakest[0].topic}»: точность {Math.round(weakest[0].accuracy!)}%, проверено {weakest[0].attemptsCount}. После разбора дайте аналогичную задачу.</p>:<p>Сначала соберите несколько проверенных решений.</p>}{game?<button className={s.primary} disabled={!ids.length} onClick={()=>build(ids)}>Составить задание из ошибок</button>:<p className={s.quiet}>Точность практики не переводится в прогноз баллов ЕГЭ.</p>}</Card>
        {!game&&<Card title="Недавние ошибки">{studyRows.some(x=>!x.correct)?<ul className={s.list}>{studyRows.filter(x=>!x.correct).slice(-6).reverse().map(x=><li key={x.id}>{study?.tasks?.find(task=>task.id===x.taskId)?.topics.join(", ")||"Задача"} · {x.answer} · {dateTime(Date.parse(x.submittedAt))}</li>)}</ul>:<p>За этот период нет проверенных ошибок.</p>}</Card>}
        <Card title={game?"История матчей":"Номера ЕГЭ · за всё время"} className={game?s.matchHistory:undefined}><ul className={s.list}>{game?matches.slice().reverse().map(x=><li key={x.id}>{dateTime(x.at)} · {x.correct}/{x.attempts} верно</li>):study?.numbers.filter(x=>x.attemptsCount>0).map(x=><li key={x.number}>№ {x.number} · {Math.round(x.accuracy??0)}% из {x.attemptsCount}</li>)}</ul></Card>
        {game&&<LeagueDistribution user={user} students={data.students}/>}
      </div>
    </>}
    {game&&!royale&&<LeagueDistribution user={user} students={data.students}/>}
    </div>
  </>;
}
function LeagueDistribution({user,students}:{user:User;students:Workspace["students"]}) {
  const active=students.filter(student=>student.active);
  const lastRequest=useRef<AbortController|null>(null);
  const [counts,setCounts]=useState<number[]>();
  const [message,setMessage]=useState("");
  const [loading,setLoading]=useState(false);
  useEffect(()=>()=>lastRequest.current?.abort(),[]);
  const run=async()=>{
    const controller=new AbortController();
    lastRequest.current?.abort();
    lastRequest.current=controller;
    setLoading(true);
    setCounts(undefined);
    setMessage("");
    const result=leagues.map(()=>0);
    let missing=0;
    for(let start=0;start<active.length;start+=6){
      if(controller.signal.aborted)return;
      const batch=await Promise.allSettled(active.slice(start,start+6).map(student=>request<{profile:RoyaleProfile}>(user,"/api/royale?student="+encodeURIComponent(student.id),undefined,controller.signal)));
      for(const item of batch){
        if(item.status==="fulfilled")result[leagueProgress(item.value.profile.trophies).index]++;
        else missing++;
      }
    }
    if(controller.signal.aborted)return;
    setLoading(false);
    if(missing){setMessage("Не удалось загрузить данные всех учеников. Повторите запрос.");return;}
    setCounts(result);
  };
  return <Card title="Распределение по лигам" className={s.distributionCard}
    action={<button className={s.button} disabled={loading||!active.length} onClick={()=>void run()}>{loading?"Загружаем…":counts?"Обновить":"Показать распределение"}</button>}>
    {counts?<Bars rows={leagues.map((league,i)=>({label:league.name,value:counts[i]}))}/>:<p className={s.quiet}>Текущие лиги активных учеников{active.length?" · "+active.length:""}.</p>}
    {message&&<p role="alert" className={s.error}>{message}</p>}
  </Card>;
}
export function Finances({data,save,range}:{data:Workspace;save:Save;range:(from:number,to:number)=>void}) {
  const [month,setMonth]=useState(() => localDay(Date.now()).slice(0,7)),[error,setError]=useState(""),[draft,setDraft]=useState<{month:string;value:string}>();
  const from=new Date(month+"-01T00:00").getTime();
  const date=new Date(from),to=new Date(date.getFullYear(),date.getMonth()+1,1).getTime();
  useEffect(()=>range(from,to),[from,to,range]);
  const lessons=data.lessons.filter(x=>x.start>=from&&x.start<to);
  const held=lessons.filter(x=>x.status==="held");
  const payments=(data.finance?.payments??[]).filter(x=>x.at>=from&&x.at<to);
  const savedTarget=data.finance?.targets[month]??0;
  const target=draft?.month===month?draft.value:savedTarget?String(savedTarget/100):"";
  const received=payments.reduce((sum,x)=>sum+x.amount,0);
  const outstanding=held.reduce((sum,x)=>sum+x.rate-paid(x),0);
  const expected=lessons.filter(x=>x.status==="planned").reduce((sum,x)=>sum+x.rate,0);
  const days=new Map<string,number>();
  const revenue=new Map<string,number>();
  for(const payment of [...payments].sort((a,b)=>a.at-b.at)){
    const day=localDay(payment.at);
    const label=payment.topic||"Без темы";
    days.set(day,(days.get(day)??0)+payment.amount/100);
    revenue.set(label,(revenue.get(label)??0)+payment.amount);
  }
  const revenueRows=[...revenue].map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value);
  const revenueTop=revenueRows.slice(0,4);
  if(revenueRows.length>4){
    revenueTop.push({label:"Остальные темы",value:revenueRows.slice(4).reduce((sum,row)=>sum+row.value,0)});
  }
  return <>
    <div className={s.actions}><label>Месяц<input type="month" value={month} onChange={e=>{if(e.target.value)setMonth(e.target.value);}}/></label><button className={s.button} onClick={()=>csv("teacher-finances.csv",[["Дата урока","Тема","Статус","Стоимость, ₽","Оплачено, ₽"],...lessons.map(x=>[dateTime(x.start),x.topic,lessonLabels[x.status],x.rate/100,paid(x)/100]),[],["Дата поступления","Урок","Сумма, ₽"],...payments.map(x=>[dateTime(x.at),x.topic,x.amount/100])])}>Экспорт CSV</button><Link className={s.button} href="?view=students">Тарифы учеников</Link></div>
    <div className={s.grid+" "+s.metrics}><Metric title="Получено за месяц" icon="progress" value={money(received)}/><Metric title="Долг за уроки месяца" icon="tasks" value={money(outstanding)}/><Metric title="План по расписанию" icon="calendar" value={money(expected)}/><Metric title="Средняя стоимость урока" icon="lab" value={held.length?money(Math.round(held.reduce((sum,x)=>sum+x.rate,0)/held.length)):"—"}/></div>
    <div className={s.grid+" "+s.financeGrid}><Card title="Поступления по дням"><Trend points={[...days]} unit="₽"/></Card><Card title="Цель на месяц"><div className={s.ringLayout}><Ring value={savedTarget>0?100*received/savedTarget:null} label="от цели" tone="green"/><div><p className={s.kicker}>Запланировано</p><strong className={s.bigValue}>{savedTarget?money(savedTarget):"План не задан"}</strong><p>{savedTarget>0?money(Math.max(0,savedTarget-received))+" до цели":"Укажите сумму на месяц."}</p></div></div><form className={s.actions} onSubmit={async e=>{e.preventDefault();const amount=target?parseMoney(target):0;if(amount===null){setError("Укажите цель в рублях.");return;}setError("");await save({action:"target",month,amount});}}><label>План, ₽<input value={target} inputMode="decimal" onChange={e=>setDraft({month,value:e.target.value})}/></label><button className={s.button}>Сохранить цель</button></form></Card><Card title="Структура поступлений"><RevenueRing rows={revenueTop} total={received}/></Card></div>
    <Card title="Тарифы и план" className={s.financePlan} action={<Link className={s.inlineLink} href="?view=students">Открыть тарифы учеников ↗</Link>}><div className={s.calendarStats}><div><strong>{held.length}</strong><small>Проведено занятий</small></div><div><strong>{lessons.length-held.length-lessons.filter(x=>x.status==="cancelled").length}</strong><small>Запланировано занятий</small></div></div></Card>
    {payments.length>0&&<details className={s.paymentHistory}><summary>История поступлений · {payments.length}</summary><ul className={s.list}>{[...payments].reverse().map(payment=><li key={payment.id+payment.at}><span>{dateTime(payment.at)} · {payment.topic}</span> <strong>{money(payment.amount)}</strong></li>)}</ul></details>}
    <Card title="Уроки и оплаты">{!lessons.length?<p>За этот месяц нет уроков.</p>:<div className={s.table+" "+s.financeTable}><table><thead><tr><th>Урок</th><th>Статус</th><th>Стоимость</th><th>Оплачено</th><th>Подтверждение</th></tr></thead><tbody>{lessons.map(x=><tr key={x.id}>
      <td>{x.topic}<br/><small>{dateTime(x.start)}</small></td><td data-label="Статус"><span className={s.lessonState} data-state={x.status}>{lessonLabels[x.status]}</span></td><td data-label="Стоимость">{money(x.rate)}</td><td data-label="Оплачено">{money(paid(x))}</td>
      <td>{x.status==="held"&&paid(x)<x.rate&&<form className={s.actions} onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;const amount=parseMoney(String(new FormData(form).get("amount")));if(!amount){setError("Укажите сумму в рублях.");return;}setError("");const operation=form.dataset.operation??=crypto.randomUUID();if(await save({action:"payment",id:x.id,operation,amount})){delete form.dataset.operation;form.reset();}}}><input required name="amount" inputMode="decimal" aria-label={"Оплата за "+x.topic}/><button className={s.button}>Записать оплату</button></form>}</td>
    </tr>)}</tbody></table></div>}{error&&<p className={s.error} role="alert">{error}</p>}</Card>
  </>;
}
