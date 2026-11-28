"use client";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { User } from "firebase/auth";
import { leagueProgress } from "@/lib/royale/leagues";
import type { RoyaleProfile } from "@/lib/royale/progress";
import { lessonLabels, money, paid, parseMoney, type Workspace, type ClassAnalytics } from "@/lib/teacher-pro/model";
import { Card, dateTime, localDay, Metric, request, useClock } from "./shared";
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
export function Trend({ points, unit = "%" }: { points: [string,number][]; unit?: string }) {
  const fillId=useId();
  if(!points.length)return <p className={s.quiet}>Недостаточно данных для графика.</p>;
  const max=unit==="%"?100:Math.max(...points.map(x=>x[1]),1);
  const plot=points.map(([label,value],i)=>({label,value,x:24+i*352/Math.max(1,points.length-1),y:104-value*92/max}));
  const line=plot.map(p=>p.x+","+p.y).join(" ");
  const area=`${plot[0].x},104 ${line} ${plot.at(-1)!.x},104`;
  return <><svg viewBox="0 0 400 125" className={s.chart} role="img" aria-label="График значений по датам">
    <defs><linearGradient id={fillId} x2="0" y2="1"><stop stopColor="#0a79fb" stopOpacity=".23"/><stop offset="1" stopColor="#0a79fb" stopOpacity="0"/></linearGradient></defs>
    {[12,58,104].map(y=><line key={y} x1="24" y1={y} x2="376" y2={y}/>)}
    {plot.length>1&&<polygon points={area} fill={"url(#"+fillId+")"}/>}<polyline points={line}/>
    {plot.map(p=><circle key={p.label} cx={p.x} cy={p.y} r={3}><title>{p.label} · {p.value} {unit}</title></circle>)}
  </svg><small className={s.quiet}>{points[0][0]} — {points.at(-1)![0]} · шкала 0–{max} {unit}</small></>;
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
  return topics.length ? <ul className={s.list}>{topics.slice(0,8).map(x=><li key={x.topic}>{x.topic} · {x.accuracy}% <progress className={s.meter} max={100} value={x.accuracy} aria-label={x.topic}/></li>)}</ul> : <p className={s.quiet}>Проверенных решений по темам пока нет.</p>;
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
  return <>
    <Card title={game?"Physics Royale · аналитика":"Аналитика подготовки"}><div className={s.actions}>
      <label>Ученик<select value={student} onChange={e=>{setStudy(undefined);setRoyale(undefined);setError("");setLoading(Boolean(e.target.value));setStudent(e.target.value);}}><option value="">{game?"Выберите ученика":"Все активные ученики"}</option>{data.students.filter(x=>x.active).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label>Период<select value={period} onChange={e=>setPeriod(Number(e.target.value))}>{[7,30,90,365].map(n=><option key={n} value={n}>{n} дн.</option>)}</select></label>
      <button className={s.button} disabled={!(student?points:groupPointsByDay).length} onClick={()=>csv(game?"royale.csv":"preparation.csv",[["Дата","Точность, %"],...(student?points:groupPointsByDay)])}>Экспорт CSV</button>
    </div></Card>
    {!game&&!student&&<>
      {!group&&!groupError&&<p role="status">Загружаем сводку по классу…</p>}
      {groupError&&<p role="alert" className={s.error}>{groupError} <button className={s.button} onClick={retryGroup}>Повторить</button></p>}
      {group&&<>
        <div className={s.grid+" "+s.metrics}>
          <Metric title="Активные ученики" value={group.length}/>
          <Metric title="Решения за период" value={groupRows.length}/>
          <Metric title="Точность ответов" value={groupRows.length?Math.round(groupRows.filter(x=>x.correct).length*100/groupRows.length)+"%":"—"}/>
          <Metric title="Темы с данными" value={groupTopics.length}/>
        </div>
        <div className={s.grid+" "+s.columns}>
          <Card title="Динамика точности"><Trend points={groupPointsByDay}/></Card>
          <Card title="Карта знаний"><KnowledgeMap topics={groupTopics}/></Card>
          <Card title="Уровни подготовки · за год"><ul className={s.list}>{[["stable","Устойчивые знания"],["developing","В процессе"],["needs-practice","Нужно повторение"],["insufficient","Мало данных"]].map(([id,label])=><li key={id}>{label} · {group.filter(x=>x.mastery===id).length}</li>)}</ul><p className={s.quiet}>Уровень учитывает первые ответы. Для оценки нужно не менее 10 разных задач.</p></Card>
          <Card title="Рекомендации">{groupTopics.length?<p>Начните с темы «{groupTopics[0].topic}» и дайте по ней короткую проверочную работу. Средняя точность {groupTopics[0].accuracy}%, ответов {groupTopics[0].attemptsCount}.</p>:<p>Добавьте практику, чтобы появились рекомендации.</p>}</Card>
        </div>
      </>}
    </>}
    {(game&&!student||loading||student&&!study&&!royale&&!error)&&<p role="status">{student?"Загружаем статистику…":"Выберите ученика, чтобы открыть статистику."}</p>}
    {error&&<p role="alert" className={s.error}>{error} <button className={s.button} onClick={()=>{setError("");setRevision(n=>n+1);}}>Повторить</button></p>}
    {(study||royale)&&<>
      <div className={s.grid+" "+s.metrics}>
        <Metric title={game?"Матчи за период":"Решения за период"} value={game?matches.length:attempts}/>
        <Metric title="Правильные ответы" value={correct}/>
        <Metric title="Точность за период" value={attempts?Math.round(correct*100/attempts)+"%":"—"}/>
        <Metric title={game?"Кубки · текущие":"Последний проверенный пробник"} value={game?royale?.trophies:study?.fullExams.filter(x=>x.status==="reviewed"&&typeof x.testScore==="number").sort((a,b)=>(a.completedAt??"").localeCompare(b.completedAt??"")).at(-1)?.testScore??"—"}/>
      </div>
      <div className={s.grid+" "+s.columns}>
        <Card title="Динамика точности"><Trend points={points}/>{royale&&<p className={s.quiet}>Текущая лига · {leagueProgress(royale.trophies).current.name} · опыт {royale.xp}. За период ответов: {attempts}.</p>}</Card>
        <Card title="Карта знаний · за всё время">{weakest.length?<ul className={s.list}>{weakest.slice(0,8).map(x=><li key={x.topic}>{x.topic} · {Math.round(x.accuracy!)}% <progress className={s.meter} max={100} value={x.accuracy!} aria-label={x.topic}/></li>)}</ul>:<p>Пока нет проверенных решений по темам.</p>}</Card>
        <Card title="Рекомендации">{weakest.length?<p>Разберите тему «{weakest[0].topic}»: точность {Math.round(weakest[0].accuracy!)}%, проверено {weakest[0].attemptsCount}. После разбора дайте аналогичную задачу.</p>:<p>Сначала соберите несколько проверенных решений.</p>}{game?<button className={s.primary} disabled={!ids.length} onClick={()=>build(ids)}>Составить задание из ошибок</button>:<p className={s.quiet}>Точность практики не переводится в прогноз баллов ЕГЭ.</p>}</Card>
        {!game&&<Card title="Недавние ошибки">{studyRows.some(x=>!x.correct)?<ul className={s.list}>{studyRows.filter(x=>!x.correct).slice(-6).reverse().map(x=><li key={x.id}>{study?.tasks?.find(task=>task.id===x.taskId)?.topics.join(", ")||"Задача"} · {x.answer} · {dateTime(Date.parse(x.submittedAt))}</li>)}</ul>:<p>За этот период нет проверенных ошибок.</p>}</Card>}
        <Card title={game?"История матчей":"Номера ЕГЭ · за всё время"}><ul className={s.list}>{game?matches.slice().reverse().map(x=><li key={x.id}>{dateTime(x.at)} · {x.correct}/{x.attempts} верно</li>):study?.numbers.filter(x=>x.attemptsCount>0).map(x=><li key={x.number}>№ {x.number} · {Math.round(x.accuracy??0)}% из {x.attemptsCount}</li>)}</ul></Card>
      </div>
    </>}
  </>;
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
  for(const payment of [...payments].sort((a,b)=>a.at-b.at)){const day=localDay(payment.at);days.set(day,(days.get(day)??0)+payment.amount/100);}
  return <>
    <div className={s.actions}><label>Месяц<input type="month" value={month} onChange={e=>{if(e.target.value)setMonth(e.target.value);}}/></label><button className={s.button} onClick={()=>csv("teacher-finances.csv",[["Дата урока","Тема","Статус","Стоимость, ₽","Оплачено, ₽"],...lessons.map(x=>[dateTime(x.start),x.topic,lessonLabels[x.status],x.rate/100,paid(x)/100]),[],["Дата поступления","Урок","Сумма, ₽"],...payments.map(x=>[dateTime(x.at),x.topic,x.amount/100])])}>Экспорт CSV</button><Link className={s.button} href="?view=students">Тарифы учеников</Link></div>
    <div className={s.grid+" "+s.metrics}><Metric title="Получено за месяц" icon="progress" value={money(received)}/><Metric title="Долг за уроки месяца" icon="tasks" value={money(outstanding)}/><Metric title="План по расписанию" icon="calendar" value={money(expected)}/><Metric title="Средняя стоимость урока" icon="lab" value={held.length?money(Math.round(held.reduce((sum,x)=>sum+x.rate,0)/held.length)):"—"}/></div>
    <div className={s.grid+" "+s.columns}><Card title="Поступления по дням"><Trend points={[...days]} unit="₽"/></Card><Card title="Цель на месяц"><form className={s.actions} onSubmit={async e=>{e.preventDefault();const amount=target?parseMoney(target):0;if(amount===null){setError("Укажите цель в рублях.");return;}setError("");await save({action:"target",month,amount});}}><label>План, ₽<input value={target} inputMode="decimal" onChange={e=>setDraft({month,value:e.target.value})}/></label><button className={s.button}>Сохранить цель</button></form>{savedTarget>0&&<p>{Math.round(received*100/savedTarget)}% от цели</p>}</Card></div>
    <Card title="Уроки и оплаты">{!lessons.length?<p>За этот месяц нет уроков.</p>:<div className={s.table+" "+s.financeTable}><table><thead><tr><th>Урок</th><th>Статус</th><th>Стоимость</th><th>Оплачено</th><th>Подтверждение</th></tr></thead><tbody>{lessons.map(x=><tr key={x.id}>
      <td>{x.topic}<br/><small>{dateTime(x.start)}</small></td><td data-label="Статус"><span className={s.lessonState} data-state={x.status}>{lessonLabels[x.status]}</span></td><td data-label="Стоимость">{money(x.rate)}</td><td data-label="Оплачено">{money(paid(x))}</td>
      <td>{x.status==="held"&&paid(x)<x.rate&&<form className={s.actions} onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;const amount=parseMoney(String(new FormData(form).get("amount")));if(!amount){setError("Укажите сумму в рублях.");return;}setError("");const operation=form.dataset.operation??=crypto.randomUUID();if(await save({action:"payment",id:x.id,operation,amount})){delete form.dataset.operation;form.reset();}}}><input required name="amount" inputMode="decimal" aria-label={"Оплата за "+x.topic}/><button className={s.button}>Записать оплату</button></form>}</td>
    </tr>)}</tbody></table></div>}{error&&<p className={s.error} role="alert">{error}</p>}</Card>
  </>;
}
