"use client";
import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import type { TrainerQuestion } from "@/lib/trainer-bank";
import type { TrainerCheckResult } from "@/lib/trainer-public";
import SourceScan from "@/components/SourceScan";
import { MathText } from "@/components/MathText";
import { statementPrefix } from "@/lib/theory/theory-model";
import { TrainerExamContent } from "@/components/TrainerExamContent";
import s from "./TeacherPro.module.css";
import { request } from "./shared";

type AssignmentData = {
  questions: TrainerQuestion[];
  result: { status: string; score: number|string; maxScore:number; answers:{id:string;text:string;correct:boolean|null}[];comment:string } | null;
  solutions: TrainerCheckResult[];
  closed: boolean;
};

function readDraft(key: string): Record<string, string> {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
    return Object.fromEntries(Object.entries(saved).filter(([, text]) => typeof text === "string" && text.length <= 1000));
  } catch {
    return {};
  }
}

function saveDraft(key: string, answers?: Record<string, FormDataEntryValue>) {
  try {
    if (answers) sessionStorage.setItem(key, JSON.stringify(answers));
    else sessionStorage.removeItem(key);
  } catch {
    // Storage can be unavailable in a restricted browser session.
  }
}

export function TaskContent({ question }: { question: TrainerQuestion }) {
  if (question.id.startsWith(statementPrefix)) return <div className={s.taskContent}><MathText text={question.prompt}/></div>;
  if (question.presentation) return <TrainerExamContent question={question} />;
  return <div className={s.taskContent}><MathText text={question.prompt}/>{question.assets.map(asset=><section className={s.taskVisual} key={asset.id}><SourceScan src={asset.url} alt={asset.alt}/></section>)}</div>;
}
export function AssignmentWork({user,id}:{user:User;id:string}) {
  const [data,setData]=useState<AssignmentData>(),[error,setError]=useState(""),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false);
  const [draft,setDraft]=useState<Record<string,string>>({});
  const route="/api/teacher-pro/assignment";
  const draftKey="teacher-pro-assignment:"+user.uid+":"+id;
  useEffect(()=>{
    const controller=new AbortController();
    request<AssignmentData>(user,route+"?id="+encodeURIComponent(id),undefined,controller.signal).then(next=>{
      if(controller.signal.aborted)return;
      const editable=!next.closed&&(!next.result||next.result.status==="Возвращено на доработку");
      if(!editable)saveDraft(draftKey);
      setDraft(editable?readDraft(draftKey):{});
      setData(next);
    },error=>{if(!controller.signal.aborted)setError(error.message);});
    return ()=>controller.abort();
  },[id,user,revision,draftKey]);
  const result=data?.result, canSubmit=data&&!data.closed&&(!result||result.status==="Возвращено на доработку");
  return <section className={s.assignmentWork} aria-label="Задачи домашней работы">
    {error&&<p role="alert">{error} <button type="button" onClick={()=>{setError("");setRevision(x=>x+1);}}>Повторить загрузку</button></p>}
    {!data&&!error&&<p role="status">Загружаем задачи…</p>}
    {result&&<p role="status">{result.status}{result.score!==""&&" · "+result.score+"/"+result.maxScore}{result.comment&&" · "+result.comment}</p>}
    {data?.closed&&<p>Приём ответов закрыт.</p>}
    {data&&<form onInput={event=>{
      if(canSubmit)saveDraft(draftKey,Object.fromEntries(new FormData(event.currentTarget)));
    }} onSubmit={async e=>{
      e.preventDefault();if(!canSubmit)return;
      setBusy(true);setError("");const fields=new FormData(e.currentTarget);
      try{
        await request(user,route,{id,answers:data.questions.map(q=>fields.get(q.id))});
        saveDraft(draftKey);
        setRevision(x=>x+1);
      }
      catch(error){setError((error as Error).message);}finally{setBusy(false);}
    }}>
      {data.questions.map((q,i)=><fieldset key={q.id}><legend>{q.id.startsWith(statementPrefix) ? "Утверждение" : "Задача"} {i+1}</legend><TaskContent question={q}/>
        {canSubmit && q.id.startsWith(statementPrefix) ? <label>Ваш ответ<select name={q.id} required defaultValue={draft[q.id]??result?.answers[i]?.text??""}>
          <option value="" disabled>Выберите ответ</option><option value="1">Верно</option><option value="0">Неверно</option>
        </select></label>:canSubmit?<label>{q.answer?.type==="manual"?"Развёрнутое решение":q.answer?.type==="numeric"&&q.answer.unit?"Ответ в "+q.answer.unit:"Ответ"}<textarea name={q.id} inputMode={q.answer?.type==="numeric"?"decimal":q.presentation?"numeric":"text"} rows={q.answer?.type==="manual"?4:2} maxLength={1000} required defaultValue={draft[q.id]??result?.answers[i]?.text}/></label>:result&&<p>Ваш ответ · {q.id.startsWith(statementPrefix) ? result.answers[i]?.text === "1" ? "Верно" : "Неверно" : result.answers[i]?.text} {result.answers[i]?.correct===true?"✓":result.answers[i]?.correct===false?"✗":""}</p>}
        {data.solutions[i]&&<details><summary>Решение</summary><MathText text={data.solutions[i].solution??""}/>{data.solutions[i].assets.map(asset=><SourceScan key={asset.id} src={asset.url} alt={asset.alt}/>)}</details>}
      </fieldset>)}
      {canSubmit&&<button className="primary" disabled={busy}>Отправить ответы</button>}
    </form>}
  </section>;
}
