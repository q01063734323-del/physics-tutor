"use client";
import { useEffect, useRef, useState } from "react";
import type { User } from "firebase/auth";
import { theorySections, type TheorySection } from "@/lib/theory/theory-model";
import type { Workspace } from "@/lib/teacher-pro/model";
import { theoryRequest, type TheoryCatalog } from "@/components/theory/shared";
import { sectionName } from "@/components/theory/TheoryAnalytics";
import { Card, request } from "./shared";
import s from "./TeacherPro.module.css";

export function TheoryHomework({ data, user, onCreated }: { data: Workspace; user: User; onCreated: () => void }) {
  const [catalog, setCatalog] = useState<TheoryCatalog>();
  const [sections, setSections] = useState<TheorySection[]>([]);
  const [topics, setTopics] = useState<string[]>([]);
  const [count, setCount] = useState(10);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const operation = useRef("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    theoryRequest<TheoryCatalog>(null, "", undefined, controller.signal).then(result => setCatalog(result), cause => {
      if (!controller.signal.aborted) setError(cause.message);
    });
    return () => controller.abort();
  }, [retry]);
  const labels = catalog?.labels.filter(item => !sections.length || sections.includes(item.section)) ?? [];
  const available = labels.filter(item => !topics.length || topics.includes(item.topic)).length;
  return <Card title="Блиц №18">
    {error && <p role="alert" className={s.error}>{error} {!catalog && <button className={s.button} onClick={() => { setError(""); setRetry(revision => revision + 1); }}>Повторить загрузку</button>}</p>}
    <form className={s.form} onSubmit={async event => {
      event.preventDefault();
      if (busy) return;
      const fields = new FormData(event.currentTarget);
      setBusy(true); setError("");
      operation.current ||= crypto.randomUUID();
      try {
        await request(user, "/api/homework", { action: "create", requestId: operation.current, assignment: {
          title: fields.get("title"), assignedToId: fields.get("student"), audience: "student",
          topic: "Тренажёр утверждений №18", revealTrainerSolutions: true,
          dueDate: fields.get("due") ? new Date(String(fields.get("due"))).toISOString() : null,
          theoryFilter: { sections, topics, length: count, mode: "blitz", focus: "all" },
        } });
        operation.current = "";
        onCreated();
      } catch (cause) { setError((cause as Error).message); }
      finally { setBusy(false); }
    }}>
      <label>Название<input name="title" defaultValue="№18 · Блиц по теории" required maxLength={200}/></label>
      <label>Ученик<select name="student" defaultValue="" required><option value="" disabled>Выберите ученика</option>
        {data.students.filter(item => item.active).map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
      <label>Разделы<select multiple value={sections} size={5} onChange={event => {
        setSections([...event.currentTarget.selectedOptions].map(option => option.value as TheorySection));
        setTopics([]);
      }}>{theorySections.map(section => <option key={section} value={section}>{sectionName(section)}</option>)}</select></label>
      <label>Подтемы<select multiple value={topics} size={6} onChange={event => setTopics([...event.currentTarget.selectedOptions].map(option => option.value))}>
        {[...new Set(labels.map(item => item.topic))].map(topic => <option key={topic}>{topic}</option>)}</select></label>
      <p className={s.quiet}>Без выбранных пунктов используются все темы. Доступно утверждений: {available}.</p>
      <label>Количество утверждений<input type="number" value={count} min={1} max={Math.max(1, Math.min(50, available))}
        onChange={event => setCount(Number(event.target.value))} required/></label>
      <label>Срок выполнения<input name="due" type="datetime-local"/></label>
      <button className={s.primary} disabled={busy || count < 1 || count > available}>Назначить блиц</button>
    </form>
  </Card>;
}
