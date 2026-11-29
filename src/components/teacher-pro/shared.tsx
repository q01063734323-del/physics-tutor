import { useEffect, useState } from "react";
import Image from "next/image";
import type { ReactNode } from "react";
import type { User } from "firebase/auth";
import { PhysicsIcon, type PhysicsIconName } from "@/components/PhysicsMark";
import { auth } from "@/lib/firebase";
import { lessonLabels, type Lesson, type Workspace } from "@/lib/teacher-pro/model";
import s from "./TeacherPro.module.css";

export const dateTime = (time: number) => new Intl.DateTimeFormat("ru", { dateStyle: "medium", timeStyle: "short" }).format(time);
export const localDay = (time: number) => {
  const d = new Date(time);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
};
export async function request<T>(user: User, path: string, body?: object, signal?: AbortSignal) {
  const token = await user.getIdToken();
  if (auth.currentUser?.uid !== user.uid) throw new Error("Аккаунт изменился. Войдите снова.");
  const response = await fetch(path, { cache: "no-store", signal, method: body ? "POST" : "GET", headers: { Authorization: "Bearer " + token, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Действие не выполнено.");
  return data as T;
}
export function Card({ title, children, className, action }: { title: string; children: ReactNode; className?: string; action?: ReactNode }) {
  return <section className={[s.card,className].filter(Boolean).join(" ")}><div className={s.cardHeader}><h2>{title}</h2>{action}</div>{children}</section>;
}
export function Avatar({name,large=false}:{name:string;large?:boolean}) {
  const initials=name.trim().split(/\s+/).slice(0,2).map(part=>part[0]?.toUpperCase()).join("");
  return <span className={large?s.largeAvatar:s.avatar} aria-hidden="true">{initials||"Ф"}</span>;
}
export function Metric({ title, value, icon, art }: { title: string; value: ReactNode; icon?: PhysicsIconName; art?: string }) {
  return <div className={s.card+" "+s.metric}>
    {(icon||art)&&<span className={s.metricIcon}>{art?<Image src={art} alt="" width={28} height={28}/>:icon&&<PhysicsIcon name={icon} size={19}/>}</span>}
    <span>{title}</span><b>{value}</b>
  </div>;
}
const lessonDate=new Intl.DateTimeFormat("ru",{day:"numeric",month:"short"});
const lessonTime=new Intl.DateTimeFormat("ru",{hour:"2-digit",minute:"2-digit"});
export function LessonList({lessons,data,compact=false}:{lessons:Lesson[];data:Workspace;compact?:boolean}) {
  if(!lessons.length)return <p className={s.quiet}>Занятий в этом списке пока нет.</p>;
  return <ul className={compact?s.lessonList:s.list}>{lessons.map(lesson=>{
    const student=data.students.find(item=>item.id===lesson.studentId)?.name??"Ученик";
    return <li key={lesson.id}>{compact?
      <><time dateTime={new Date(lesson.start).toISOString()}><b>{lessonTime.format(lesson.start)}</b><small>{lessonDate.format(lesson.start)}</small></time>
      <div><strong>{lesson.topic}</strong><small>{student} · {lesson.minutes} мин.</small></div></>:
      <><b>{lesson.topic}</b><br/>{dateTime(lesson.start)} · {student}<br/><span className={s.lessonState} data-state={lesson.status}>{lessonLabels[lesson.status]}</span></>}
    </li>;
  })}</ul>;
}

export function useClock() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}
