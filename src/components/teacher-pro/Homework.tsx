"use client";
import { HomeworkFile } from "@/components/HomeworkFile";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import type { User } from "firebase/auth";
import { physicsSections, type TrainerQuestion } from "@/lib/trainer-bank";
import type { Workspace } from "@/lib/teacher-pro/model";
import { taskTier } from "@/lib/royale/tasks";
import { defaultSettings } from "@/lib/royale/config";
import { Card, request } from "./shared";
import { TheoryHomework } from "./TheoryHomework";
import { statementPrefix } from "@/lib/theory/theory-model";
import { TaskContent } from "./AssignmentWork";
import s from "./TeacherPro.module.css";

type Reviewed = { id:string; userId:string; status:string; score:number|string; maxScore:number; comment:string; fileUrl?:string; trainerAnswers?:{id:string;text:string;correct:boolean|null}[] };
export function Homework({data,user,refresh,prefill}:{data:Workspace;user:User;refresh:()=>void;prefill:string|null}) {
  const [questions,setQuestions]=useState<TrainerQuestion[]>([]),[selected,setSelected]=useState(()=>[...new Set(prefill?.split(",")??[])].slice(0,20));
  const [query,setQuery]=useState(""),[section,setSection]=useState(""),[topic,setTopic]=useState(""),[number,setNumber]=useState(""),[tier,setTier]=useState(""),[page,setPage]=useState(0),[preview,setPreview]=useState("");
  const [tab,setTab]=useState("build"),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[retry,setRetry]=useState(0);
  const [favorite,setFavorite]=useState<string[]>([]),[onlyFavorites,setOnlyFavorites]=useState(false),[work,setWork]=useState<Reviewed[]>([]);
  const [opened,setOpened]=useState(""),[previewAll,setPreviewAll]=useState(false);
  const favoriteKey="teacher-pro-favorites:"+user.uid;
  useEffect(()=>{queueMicrotask(()=>{try{const data=JSON.parse(localStorage.getItem(favoriteKey)??"[]");if(Array.isArray(data))setFavorite(data.filter(x=>typeof x==="string"));}catch{/* optional preferences */}});},[favoriteKey]);
  useEffect(()=>{
    const controller=new AbortController();
    fetch("/api/trainer",{signal:controller.signal,cache:"no-store"}).then(async response=>{
      if(!response.ok)throw new Error("Не удалось загрузить банк.");
      const data=await response.json();setQuestions(data.questions);
    }).catch(error=>{if(!controller.signal.aborted)setError(error.message);});
    return ()=>controller.abort();
  },[retry]);
  const byId=useMemo(()=>new Map(questions.map(q=>[q.id,q])),[questions]);
  const deferredQuery=useDeferredValue(query);
  const visible=useMemo(()=>questions.filter(q=>(!deferredQuery||[q.prompt,q.source.taskLabel,...q.topics].join(" ").toLocaleLowerCase("ru").includes(deferredQuery.toLocaleLowerCase("ru")))&&(!section||q.section===section)&&(!topic||q.topics.includes(topic))&&(!number||q.examNumber===Number(number))&&(!tier||taskTier(q,defaultSettings)===tier)&&(!onlyFavorites||favorite.includes(q.id))),[questions,deferredQuery,section,topic,number,tier,onlyFavorites,favorite]);
  const current=byId.get(preview)||visible[page*12];
  const chosen=selected.map(id=>byId.get(id)).filter((q):q is TrainerQuestion=>Boolean(q));
  const topics=[...new Set(questions.filter(q=>!section||q.section===section).flatMap(q=>q.topics))].sort();
  async function action(body:Record<string,unknown>) {
    setBusy(true);setNotice("");setError("");
    try{await request(user,"/api/homework",body);refresh();setNotice("Изменения сохранены.");return true;}
    catch(error){setError((error as Error).message);return false;}
    finally{setBusy(false);}
  }
  async function inspect(id:string){
    setOpened(id);setError("");setBusy(true);setWork([]);
    try{const result=await request<{submissions:Reviewed[]}>(user,"/api/homework?assignment="+encodeURIComponent(id));setWork(result.submissions);}
    catch(error){setError((error as Error).message);}
    finally{setBusy(false);}
  }
  function filter(update:()=>void){update();setPage(0);setPreview("");}
  const label=(q:TrainerQuestion)=>q.examNumber?"№ "+q.examNumber:q.source.taskLabel;
  return <>
    <div className={s.segmented}>{[["build","Конструктор"],["theory","Блиц №18"],["mine","Мои задания"],["review","Проверка"],["archive","Архив"]].map(([value,name])=><button key={value} className={s.button} aria-pressed={tab===value} onClick={()=>setTab(value)}>{name}</button>)}</div>
    {notice&&<p className={s.status} role="status">{notice}</p>}
    {error&&<p className={s.error} role="alert">{error} {!questions.length&&<button className={s.button} onClick={()=>{setError("");setRetry(x=>x+1);}}>Повторить загрузку</button>}</p>}
    {tab==="build"?<>
      <div className={s.grid+" "+s.homeworkGrid}>
        <Card title="База задач" className={s.taskFilters}>
          <label>Поиск по условию<input value={query} onChange={e=>filter(()=>setQuery(e.target.value))}/></label>
          <label>Номер ЕГЭ<input type="number" min="1" max="40" value={number} onChange={e=>filter(()=>setNumber(e.target.value))}/></label>
          <label>Раздел<select value={section} onChange={e=>filter(()=>{setSection(e.target.value);setTopic("");})}><option value="">Все разделы</option>{physicsSections.map(x=><option key={x}>{x}</option>)}</select></label>
          <label>Тема<select value={topic} onChange={e=>filter(()=>setTopic(e.target.value))}><option value="">Все темы</option>{topics.map(x=><option key={x}>{x}</option>)}</select></label>
          <label>Игровая сложность<select value={tier} onChange={e=>filter(()=>setTier(e.target.value))}><option value="">Любая</option><option value="easy">Базовая</option><option value="medium">Средняя</option><option value="hard">Продвинутая</option></select></label>
          <label><input type="checkbox" checked={onlyFavorites} onChange={e=>filter(()=>setOnlyFavorites(e.target.checked))}/> Избранное</label>
        </Card>
        <Card title="Найденные задачи" className={s.taskResults}>
            <div className={s.taskResultHead}>{!questions.length&&!error?<span role="status">Загрузка…</span>:<span>{visible.length.toLocaleString("ru")}</span>}</div>
            <div className={s.taskChoices}>{visible.slice(page*12,page*12+12).map(q=><button className={s.button} key={q.id} aria-pressed={current?.id===q.id} onClick={()=>setPreview(q.id)}><span>{label(q)}</span><small>{q.topics[0]??q.section}</small></button>)}</div>
            {visible.length>12&&<div className={s.taskPagination}><button className={s.button} disabled={!page} onClick={()=>{setPage(p=>p-1);setPreview("");}}>Назад</button><span>{page+1} / {Math.ceil(visible.length/12)}</span><button className={s.button} disabled={(page+1)*12>=visible.length} onClick={()=>{setPage(p=>p+1);setPreview("");}}>Далее</button></div>}
        </Card>
        <Card title="Предпросмотр" className={s.taskPreview}>
          {current&&<><h3>{label(current)} · {current.section}</h3><TaskContent key={current.id} question={current}/><div className={s.actions}>
            <button className={s.primary} disabled={selected.includes(current.id)||selected.length>=20} onClick={()=>setSelected(ids=>[...ids,current.id])}>Добавить задачу</button>
            <button className={s.button} aria-pressed={favorite.includes(current.id)} onClick={()=>{
              const next=favorite.includes(current.id)?favorite.filter(x=>x!==current.id):[...favorite,current.id];setFavorite(next);try{localStorage.setItem(favoriteKey,JSON.stringify(next));}catch{/* optional preferences */}
            }}>В избранное</button>
          </div></>}
        </Card>
        <Card title="Новое задание" className={s.taskForm}><form className={s.form} onSubmit={async e=>{
          e.preventDefault();const form=e.currentTarget,f=new FormData(form),students=f.getAll("student").map(String);
          if(!chosen.length||!students.length){setError("Выберите задачи и учеников.");return;}
          const order=form.dataset.operation??=crypto.randomUUID();
          const assignment={title:f.get("title"),description:f.get("description"),dueDate:f.get("due")?new Date(String(f.get("due"))).toISOString():null,trainerTasks:chosen.map(x=>x.id),revealTrainerSolutions:f.get("reveal")==="on"};
          setBusy(true);setError("");setNotice("");
          try{
            for(const id of students)await request(user,"/api/homework",{action:"create",requestId:order+"_"+id,assignment:{...assignment,assignedToId:id,audience:"student"}});
            setNotice("Работа назначена.");delete form.dataset.operation;form.reset();setSelected([]);refresh();setTab("mine");
          }catch(error){setError((error as Error).message);refresh();}finally{setBusy(false);}
        }}>
          <label>Название<input name="title" maxLength={200} required/></label>
          <label>Описание<textarea name="description" maxLength={12000}/></label>
          <label>Ученики<select name="student" multiple required defaultValue={[]}>{data.students.filter(x=>x.active).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
          <label>Срок выполнения<input name="due" type="datetime-local"/></label>
          <label><input type="checkbox" name="reveal"/> Показывать решения после проверки</label>
          <button className={s.primary} disabled={!chosen.length||busy}>Создать и назначить</button>
        </form></Card>
      </div>
      <Card className={s.selectedTasks} title={"Выбрано задач · "+chosen.length}>
        {!chosen.length?<p className={s.quiet}>Добавьте задачи из банка.</p>:<ol className={s.list}>{chosen.map((q,i)=><li key={q.id}><div className={s.actions}>{label(q)} · {q.section}<button className={s.button} disabled={!i} aria-label={"Поднять "+label(q)} onClick={()=>setSelected(ids=>{const next=[...ids];[next[i-1],next[i]]=[next[i],next[i-1]];return next;})}>↑</button><button className={s.button} onClick={()=>setSelected(ids=>ids.filter(id=>id!==q.id))}>Убрать</button></div>{previewAll&&<TaskContent question={q}/>}</li>)}</ol>}
        <button className={s.button} disabled={!chosen.length} onClick={()=>setPreviewAll(x=>!x)}>{previewAll?"Скрыть предпросмотр":"Предпросмотр работы"}</button>
      </Card>
    </>:tab==="theory"?<TheoryHomework data={data} user={user} onCreated={()=>{setNotice("Работа назначена."); refresh(); setTab("mine");}}/>:<Card title={tab==="review"?"Работы на проверку":tab==="archive"?"Архив":"Назначенные работы"}>
      <ul className={s.list}>{data.assignments.filter(x=>tab==="archive"?x.status==="cancelled":x.status!=="cancelled").map(x=><li key={x.id}><div className={s.actions}><button className={s.button} onClick={()=>void inspect(x.id)}>{x.title}</button>{x.due&&new Date(x.due).toLocaleString("ru")}{x.status!=="cancelled"&&tab!=="review"&&<button disabled={busy} className={s.button} onClick={()=>void action({action:"edit",assignmentId:x.id,patch:{status:"cancelled"}})}>В архив</button>}</div>
        {opened===x.id&&(busy?<p role="status">Загружаем…</p>:<ul className={s.list}>{!work.length&&<li>Ответов пока нет.</li>}{work.filter(w=>tab!=="review"||w.status==="На проверке").map(w=><li key={w.id}>
          <p>{data.students.find(x=>x.id===w.userId)?.name??"Ученик"} · {w.status}</p>
          {w.trainerAnswers&&<ol>{w.trainerAnswers.map(a=><li key={a.id}>{a.id.startsWith(statementPrefix) ? a.text==="1"?"Верно":"Неверно" : a.text} {a.correct===true?"✓":a.correct===false?"✗":"· нужна проверка"}</li>)}</ol>}
          {w.fileUrl && <HomeworkFile url={w.fileUrl}>Открыть решение</HomeworkFile>}
          <form className={s.form} onSubmit={async e=>{
            e.preventDefault();const form=new FormData(e.currentTarget);
            if(await action({action:"review",submissionId:w.id,score:form.get("score"),comment:form.get("comment"),status:form.get("status")}))await inspect(x.id);
          }}><label>Баллы<input type="number" name="score" min={0} max={w.maxScore||1000} defaultValue={w.score}/></label><label>Комментарий<textarea name="comment" maxLength={2000} defaultValue={w.comment}/></label><label>Статус<select name="status"><option>Проверено</option><option>Возвращено на доработку</option></select></label><button className={s.primary} disabled={busy}>Сохранить проверку</button></form>
        </li>)}</ul>)}</li>)}</ul>
      {!data.assignments.some(x=>tab==="archive"?x.status==="cancelled":x.status!=="cancelled")&&<p>Заданий пока нет.</p>}
    </Card>}
  </>;
}
