/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { StudioAvatar, StudioHeader, StudioLogo, StudioNavigation } from "@/components/studio/StudioChrome";
import { recordStudioActivity, studioDay } from "@/lib/studio-progress";
import { PushNotifications } from "@/components/PushNotifications";
import { HomeworkControls, ExistingReminderSetup } from "@/components/HomeworkControls";
import { accountRequest, disableDevicePush } from "@/lib/push/client";
import { assignmentAudience } from "@/lib/assignment-access";
import StudentAccess from "./student-access";
import StudentRecord from "./student-record";
import Link from "next/link";
import dynamic from "next/dynamic";
import { PhysicsIcon, type PhysicsIconName } from "@/components/PhysicsMark";
import { PhysicsLanding } from "@/components/PhysicsLanding";
import { PhysicsOverview, PhysicsSchedule } from "@/components/PhysicsOverview";
import { isClassroomId } from "@/lib/classroom";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import BlitzTrainer from "@/components/BlitzTrainer";
import { queueExamResult, syncExamResults } from "@/lib/blitz/sync";
import { onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { addDoc, collection, doc, getDoc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { gradeNumericAnswer } from "@/lib/grading";
import { isOverdue, learningStreak, submissionStats } from "@/lib/dashboard";
import { validateUpload } from "@/lib/file-validation";
import { validateFormula, type FormulaCheckResult } from "@/lib/formulaValidator";
import FormulaRecallTrainer from "@/components/FormulaRecallTrainer";
import PhysicalLab from "@/components/PhysicalLab";
import FormulaReference from "@/components/FormulaReference";
import { egeTopics, importedQuestionBank } from "@/lib/question-bank";
import { createPlatformAssignment, createPlatformSubmission } from "@/lib/platform-service";


const AssignmentWork = dynamic(() => import("@/components/teacher-pro/AssignmentWork").then(module => module.AssignmentWork));

const assignments = [
  { icon: "🚀", title: "Законы Ньютона", text: "5 задач на второй закон Ньютона", due: "Сдать до 25 окт.", time: "20 мин", tone: "blue" },
  { icon: "🧲", title: "Электричество: базовый тест", text: "Мини-эксперимент и короткий вывод", due: "Сдать до 27 окт.", time: "15 мин", tone: "mint" },
  { icon: "🔢", title: "Числовая задача: скорость", text: "Интерактивный тест из 10 вопросов", due: "Можно начать", time: "10 мин", tone: "orange" },
  { icon: "📐", title: "Лабораторная №2", text: "Измерение коэффициента трения", due: "Сдать до 30 окт.", time: "30 мин", tone: "purple" },
  { icon: "🌡️", title: "Тепловые явления ЕГЭ", text: "PDF: https://drive.google.com/file/d/1v9xeHTBp1O9f-jPQd4dxcVVuzdJ0WY-Z/view?usp=sharing", due: "Новое задание", time: "25 мин", tone: "orange" },
];
const getFileUrl = (text: string) => text.startsWith("Файл загружен: ") ? text.replace("Файл загружен: ", "") : text.startsWith("PDF: ") ? text.replace("PDF: ", "") : null;
const examQuestions = [
  { id: 1, text: "Тело движется со скоростью 20 м/с. Какой путь оно пройдёт за 5 с?", answer: "100", hint: "Используй формулу s = v·t." },
  { id: 2, text: "Сила 12 Н сообщает телу массой 3 кг ускорение…", answer: "4", hint: "Вырази ускорение из F = ma." },
  { id: 3, text: "Напряжение 12 В, сопротивление 6 Ом. Найдите силу тока.", answer: "2", hint: "Примени закон Ома I = U/R." },
  { id: 4, text: "Камень массой 2 кг подняли на высоту 5 м. Примите g = 10 Н/кг. Потенциальная энергия?", answer: "100", hint: "Ep = mgh." },
  { id: 5, text: "Мощность двигателя 600 Вт, работа выполнена за 20 с. Найдите работу.", answer: "12000", hint: "A = P·t." },
  { id: 6, text: "Температура газа выросла с 27 °C до 127 °C. На сколько градусов изменилась температура?", answer: "100", hint: "Для разности температур градусы Цельсия и кельвины равны." },
  { id: 7, text: "Сколько теплоты нужно для нагревания 2 кг воды на 10 °C? c = 4200 Дж/(кг·°C).", answer: "84000", hint: "Q = cmΔt." },
  { id: 8, text: "Линза имеет фокусное расстояние 0,2 м. Чему равна оптическая сила в диоптриях?", answer: "5", hint: "D = 1/F, расстояние бери в метрах." },
  { id: 9, text: "Через проводник сопротивлением 4 Ом течёт ток 3 А. Найдите напряжение.", answer: "12", hint: "U = IR." },
  { id: 10, text: "Тело совершает 20 колебаний за 10 секунд. Найдите частоту в герцах.", answer: "2", hint: "ν = N/t." },
  { id: 11, text: "Координата тела меняется по закону x = 4 − 2t, где x измеряется в метрах, а t — в секундах. Определите проекцию скорости тела.", answer: "-2", hint: "Скорость равна коэффициенту при t в законе x(t)." },
  { id: 12, text: "Координата тела меняется по закону x = 4t − 6, где x измеряется в метрах, а t — в секундах. Определите проекцию скорости тела.", answer: "4", hint: "Скорость равна коэффициенту при t в законе x(t)." },
];
const ogeQuestions = [
  { id: 1, text: "Автомобиль проехал 180 м за 12 с. Найдите его скорость в м/с.", answer: "15", hint: "v = s/t." },
  { id: 2, text: "Какую силу тяжести испытывает тело массой 2 кг? g = 10 Н/кг.", answer: "20", hint: "F = mg." },
  { id: 3, text: "За 5 секунд тело изменило скорость на 20 м/с. Найдите ускорение.", answer: "4", hint: "a = Δv/t." },
  { id: 4, text: "Сопротивление проводника 10 Ом, ток 2 А. Найдите напряжение.", answer: "20", hint: "U = IR." },
  { id: 5, text: "Сколько секунд в 3 минутах?", answer: "180", hint: "В одной минуте 60 секунд." },
];
const numericQuestion = { title: "Числовая задача: скорость", prompt: "Тело прошло 120 м за 10 с. Найдите скорость в м/с.", expected: 12, tolerance: 0 };
const theoryTopics = [{name:"Механика", description:"Движение, силы и законы Ньютона", formula:"F = ma", units:"Ньютон (Н)", error:"Не забывай учитывать направление силы."},{name:"Термодинамика", description:"Температура, тепло и агрегатные состояния", formula:"Q = cmΔt", units:"Джоуль (Дж)", error:"Следи за единицами массы и температуры."},{name:"Электродинамика", description:"Ток, напряжение, сопротивление", formula:"I = U / R", units:"Ампер (А)", error:"Сопротивление измеряется в Омах."}];
const officialResources = [{title:"ФИПИ: демоверсии, спецификации и кодификаторы ЕГЭ",url:"https://fipi.ru/ege/demoversii-specifikacii-kodifikatory",description:"Официальные документы и демонстрационные варианты экзамена."},{title:"ФИПИ: демоверсии и спецификации ОГЭ",url:"https://fipi.ru/oge/demoversii-specifikacii-kodifikatory",description:"Официальные материалы для подготовки к ОГЭ по физике."},{title:"Навигатор подготовки ЕГЭ-2026: механика",url:"https://doc.fipi.ru/navigator-podgotovki/navigator-ege/2026/fi-1-mehanika.pdf",description:"Темы механики и проверяемые элементы содержания."}];
const formulaCards = [{topic:"Механика", name:"Второй закон Ньютона", formula:"F = ma", meaning:"Сила изменяет движение тела и равна произведению массы на ускорение."},{topic:"Механика", name:"Скорость", formula:"v = s/t", meaning:"Связывает путь и время равномерного движения."},{topic:"Механика", name:"Импульс", formula:"p = mv", meaning:"Импульс зависит от массы и скорости тела."},{topic:"Механика", name:"Энергия", formula:"Eк = mv²/2", meaning:"Кинетическая энергия движущегося тела."},{topic:"Молекулярная физика", name:"Плотность", formula:"ρ = m/V", meaning:"Масса единицы объёма вещества."},{topic:"Термодинамика", name:"Количество теплоты", formula:"Q = cmΔt", meaning:"Энергия нагревания зависит от массы, теплоёмкости и изменения температуры."},{topic:"Термодинамика", name:"Первый закон термодинамики", formula:"Q = ΔU + A", meaning:"Теплота расходуется на изменение внутренней энергии и работу."},{topic:"Электростатика", name:"Закон Кулона", formula:"F = kq₁q₂/r²", meaning:"Сила взаимодействия точечных зарядов."},{topic:"Электродинамика", name:"Закон Ома", formula:"I = U / R", meaning:"Сила тока растёт с напряжением и уменьшается с сопротивлением."},{topic:"Электродинамика", name:"Мощность тока", formula:"P = UI", meaning:"Мощность электрического тока через напряжение и силу тока."},{topic:"Магнетизм", name:"Сила Ампера", formula:"F = BIl", meaning:"Сила действия магнитного поля на проводник с током."},{topic:"Оптика", name:"Тонкая линза", formula:"1/F = 1/d + 1/f", meaning:"Связывает фокусное расстояние линзы и расстояния до предмета и изображения."},{topic:"Квантовая физика", name:"Энергия фотона", formula:"E = hν", meaning:"Энергия фотона пропорциональна частоте излучения."}];
const quizBank: Record<string, Array<{q: string; a: string[]; correct: number}>> = {
  "Тепловые явления ЕГЭ": [{q:"Как изменяется внутренняя энергия тела при нагревании?",a:["Увеличивается","Уменьшается","Не изменяется"],correct:0},{q:"В каких единицах измеряют количество теплоты?",a:["Ньютонах","Джоулях","Паскалях"],correct:1},{q:"Что происходит с температурой кипящей воды?",a:["Растёт","Падает","Остаётся постоянной"],correct:2}],
  "Законы Ньютона": [{q:"Что называют силой?",a:["Меру взаимодействия тел","Массу тела","Скорость движения"],correct:0},{q:"Единица силы в СИ?",a:["Джоуль","Ньютон","Паскаль"],correct:1},{q:"По второму закону Ньютона F равно…",a:["m/a","ma","a/m"],correct:1}],
  "Электричество": [{q:"Единица силы тока?",a:["Ампер","Вольт","Ом"],correct:0},{q:"Что измеряет вольтметр?",a:["Сопротивление","Напряжение","Мощность"],correct:1},{q:"Формула закона Ома?",a:["I=U/R","U=IR²","R=UI"],correct:0}]
};
const TEACHER_EMAIL = "e.galkin07@mail.ru";
const DEMO_PASSWORD = process.env.NEXT_PUBLIC_DEMO_PASSWORD || "";
const DEMO_ENABLED = process.env.NEXT_PUBLIC_ENABLE_DEMO === "true";

export default function Home() {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const openedPush = useRef("");
  const assignmentSaving = useRef(false);
  const [publishing, setPublishing] = useState(false);
  const [assignmentId, setAssignmentId] = useState<string>();
  const [studentName, setStudentName] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [activeView, setActiveView] = useState(pathname === "/teacher/students" ? "students" : "home");
  const [examMode, setExamMode] = useState<"ЕГЭ" | "ОГЭ">("ЕГЭ");
  const [bankTopic, setBankTopic] = useState("Все темы");
  const [bankSearch, setBankSearch] = useState("");
  const [bankLimit, setBankLimit] = useState("all");
  const [bankAnswers, setBankAnswers] = useState<Record<string, string>>({});
  const [bankFeedbacks, setBankFeedbacks] = useState<Record<string, string>>({});
  const [bankQuestions, setBankQuestions] = useState(importedQuestionBank);
  const [newBankPrompt, setNewBankPrompt] = useState("");
  const [newBankAnswer, setNewBankAnswer] = useState("");
  const [newBankTopic, setNewBankTopic] = useState<string>(egeTopics[0]);
  const [newBankSolution, setNewBankSolution] = useState("");
  const [currentTime, setCurrentTime] = useState<Date>();
  const [taskFilter, setTaskFilter] = useState("all");
  const [taskSearch, setTaskSearch] = useState("");
  const [formulaId, setFormulaId] = useState("ohm");
  const [formulaInput, setFormulaInput] = useState("");
  const [formulaResult, setFormulaResult] = useState<FormulaCheckResult | null>(null);
  const [formulaAttempts, setFormulaAttempts] = useState(0);
  const [formulaCorrect, setFormulaCorrect] = useState(0);
  useEffect(() => { const savedBankAnswers = window.localStorage.getItem("physics-tutor-bank-answers"); if (savedBankAnswers) { try { setBankAnswers(JSON.parse(savedBankAnswers)); } catch { /* ignore invalid answers */ } } }, []);
  useEffect(() => { window.localStorage.setItem("physics-tutor-bank-answers", JSON.stringify(bankAnswers)); }, [bankAnswers]);
  useEffect(() => { const savedFormulaStats = window.localStorage.getItem("physics-tutor-formula-stats"); if (savedFormulaStats) { try { const parsed = JSON.parse(savedFormulaStats); setFormulaAttempts(Number(parsed.attempts) || 0); setFormulaCorrect(Number(parsed.correct) || 0); } catch { /* ignore invalid formula stats */ } } }, []);
  useEffect(() => { window.localStorage.setItem("physics-tutor-formula-stats", JSON.stringify({ attempts: formulaAttempts, correct: formulaCorrect })); }, [formulaAttempts, formulaCorrect]);
  const [markedTasks, setMarkedTasks] = useState<string[]>([]);
  const [examAnswers, setExamAnswers] = useState<Record<number,string>>({});
  const [examHints, setExamHints] = useState<Record<number, boolean>>({});
  const [examSubmitted, setExamSubmitted] = useState(false);
  const [examTime, setExamTime] = useState(15 * 60);
  useEffect(() => { const savedExam = window.localStorage.getItem("physics-tutor-exam"); if (savedExam) { try { const parsed = JSON.parse(savedExam); setExamAnswers(parsed.answers || {}); setExamTime(parsed.time || 15 * 60); if (parsed.mode === "ЕГЭ" || parsed.mode === "ОГЭ") setExamMode(parsed.mode); } catch { /* ignore invalid saved attempt */ } } }, []);
  useEffect(() => { if (activeView === "exam" && !examSubmitted) window.localStorage.setItem("physics-tutor-exam", JSON.stringify({ answers: examAnswers, time: examTime, mode: examMode })); }, [activeView, examAnswers, examTime, examMode, examSubmitted]);
  const [role, setRole] = useState<"student" | "teacher">("student");
  const [items, setItems] = useState(assignments);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newDue, setNewDue] = useState("2026-10-31");
  const [newTopic, setNewTopic] = useState("Механика");
  const [newMaxScore, setNewMaxScore] = useState("10");
  const [assignedStudent, setAssignedStudent] = useState("Все ученики");
  const [fileName, setFileName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [solutionFile, setSolutionFile] = useState<File | null>(null);
  const [notice, setNotice] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [numericAnswer, setNumericAnswer] = useState("");
  const [numericFeedback, setNumericFeedback] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [reviewScore, setReviewScore] = useState("");
  const [reviewStatus, setReviewStatus] = useState<"Проверено" | "Возвращено на доработку">("Проверено");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const quizQuestions = quizBank[selected || "Тепловые явления ЕГЭ"] || quizBank["Тепловые явления ЕГЭ"];
  const activeExamQuestions = examMode === "ЕГЭ" ? examQuestions : ogeQuestions;
  const bankTopics = ["Все темы", ...Array.from(new Set([...egeTopics, ...bankQuestions.map(question => question.topic)]))];
  const filteredBankQuestions = bankQuestions.filter(question => (role === "teacher" || question.verification === "verified") && (bankTopic === "Все темы" || question.topic === bankTopic) && (!bankSearch.trim() || question.prompt.toLowerCase().includes(bankSearch.toLowerCase()) || question.subtopic.toLowerCase().includes(bankSearch.toLowerCase())));
  const visibleBankQuestions = bankLimit === "all" ? filteredBankQuestions : filteredBankQuestions.slice(0, Number(bankLimit));
  const [inviteName, setInviteName] = useState("");
  const [students, setStudents] = useState(["Алексей К."]);
  const [linkedStudents, setLinkedStudents] = useState<{ id: string; email: string }[]>([]);
  const [studentInvitations, setStudentInvitations] = useState<Array<{ id: string; email?: string; displayName?: string; status?: string; expiresAt?: string }>>([]);
  const [selectedStudent, setSelectedStudent] = useState<string | null>(null);
  const [newStudent, setNewStudent] = useState("");
  const [studentAttempts, setStudentAttempts] = useState<Array<{assignment?: string; answer?: number; correct?: boolean}>>([]);
  const [studentReviews, setStudentReviews] = useState<Array<{assignmentId?: string; assignment?: string; assignmentText?: string; comment?: string; score?: string; user?: string; fileUrl?: string; fileName?: string; fileType?: string; fileSize?: number; status?: string; createdAt?: unknown}>>([]);
  useEffect(() => { if (activeView !== "exam" || examSubmitted) return; const timer = window.setInterval(() => setExamTime(value => value > 0 ? value - 1 : 0), 1000); return () => window.clearInterval(timer); }, [activeView, examSubmitted]);
  const examSaveLock = useRef(false);
  const examResultId = useRef<string | null>(null);
  const finishExam = useCallback(async () => {
    if (examSaveLock.current || examSubmitted) return;
    examSaveLock.current = true;
    const user = auth.currentUser;
    const account = demoMode ? `demo-${role}` : user?.uid || "guest";
    const id = examResultId.current || crypto.randomUUID();
    examResultId.current = id;
    const score = activeExamQuestions.filter(question => gradeNumericAnswer(examAnswers[question.id] || "", Number(question.answer), { tolerance: 0 }).correct).length;
    try {
      await queueExamResult(account, { id, kind: "exam-v2", score, total: activeExamQuestions.length, answers: examAnswers, mode: examMode, finishedAt: new Date().toISOString() });
      setExamSubmitted(true);
      try { window.localStorage.removeItem("physics-tutor-exam"); } catch { /* Durable result is already saved independently. */ }
      setNotice({ message: demoMode || !user ? "Вариант завершён. Результат сохранён на этом устройстве, без отправки в Firebase." : "Результат сохранён на устройстве. Синхронизируем с аккаунтом…", tone: "success" });
      if (!demoMode && user) {
        const result = await syncExamResults(account, user, false);
        setNotice({ message: result.pending ? "Результат сохранён на устройстве. Отправка повторится при восстановлении связи." : "Результат сохранён и синхронизирован с аккаунтом.", tone: result.pending ? "info" : "success" });
      }
    } catch {
      setNotice({ message: "Не удалось завершить сохранение. Ответы оставлены в черновике: не закрывай вкладку и нажми «Завершить вариант» ещё раз.", tone: "error" });
    } finally { examSaveLock.current = false; }
  }, [activeExamQuestions, demoMode, examAnswers, examMode, examSubmitted, role]);
  useEffect(() => { if (activeView === "exam" && !examSubmitted && examTime === 0) void finishExam(); }, [activeView, examSubmitted, examTime, finishExam]);
  useEffect(() => {
    if (!loggedIn || demoMode || !auth.currentUser) return;
    const user = auth.currentUser;
    const retry = () => void syncExamResults(user.uid, user, false).catch(() => undefined);
    retry(); window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [demoMode, loggedIn]);
  useEffect(() => { setCurrentTime(new Date()); }, []);
  const [results, setResults] = useState<Array<{user?: string; score?: number; total?: number}>>([]);
  const saveQuizResult = async (score: number) => { try { await addDoc(collection(db, "quizResults"), { title: selected || "Тепловые явления ЕГЭ", topic: selected || "Термодинамика", score, total: quizQuestions.length, user: auth.currentUser?.email || "ученик", createdAt: serverTimestamp() }); } catch { setNotice({ message: "Результат показан, но пока не сохранён в Firestore. Проверьте правила базы.", tone: "error" }); } };
  useEffect(() => {
    const savedDemo = DEMO_ENABLED ? window.localStorage.getItem("physics-tutor-demo") : null;
    if (savedDemo === "teacher" || savedDemo === "student") { setDemoMode(true); setLoggedIn(true); setRole(savedDemo); }
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setSelected(null); setAssignmentId(undefined); openedPush.current = "";
        setAuthReady(true);
        if (DEMO_ENABLED && window.localStorage.getItem("physics-tutor-demo")) return;
        setLoggedIn(false);
        setItems([]);
        setStatuses({});
        setStudentReviews([]);
        setStudentAttempts([]);
        window.localStorage.removeItem("physics-tutor-session");
        return;
      }
      const isTeacher = user.email?.toLowerCase() === TEACHER_EMAIL;
      if (!isTeacher) {
        try {
          const profile = (await getDoc(doc(db, "users", user.uid))).data();
          if (profile?.role !== "student" || profile.status !== "active") throw new Error();
          setStudentName(profile.displayName || "");
        } catch {
          await signOut(auth);
          setLoginError("Доступ не подтверждён. Обратитесь к преподавателю.");
          return;
        }
      }
      setItems([]);
      try {
        const source = collection(db, "assignments");
        const snapshots = isTeacher ? [await getDocs(source)] : await Promise.all([
          getDocs(query(source, where("audience", "==", "class"))),
          getDocs(query(source, where("audience", "==", "student"), where("assignedToId", "==", user.uid))),
        ]);
        if (auth.currentUser?.uid !== user.uid) return;
        setItems(snapshots.flatMap(snapshot => snapshot.docs.map(item => ({ ...item.data(), id: item.id }) as typeof assignments[number] & { id: string })));
      } catch { setNotice({ message: "Не удалось загрузить домашние задания.", tone: "error" }); }
      if (auth.currentUser?.uid !== user.uid) return;
      const nextRole = isTeacher ? "teacher" : "student";
      setRole(nextRole);
      setLoggedIn(true);
      setAuthReady(true);
      window.localStorage.setItem("physics-tutor-session", "active");
      window.localStorage.setItem("physics-tutor-role", nextRole);
      const attemptsRef = isTeacher ? collection(db, "attempts") : query(collection(db, "attempts"), where("user", "==", user.email));
      const submissionsRef = isTeacher ? collection(db, "submissions") : query(collection(db, "submissions"), where("user", "==", user.email));
      try { const snapshot = await getDocs(attemptsRef); setStudentAttempts(snapshot.docs.map(doc => doc.data() as {assignment?: string; answer?: number; correct?: boolean})); } catch { setStudentAttempts([]); }
      try { const snapshot = await getDocs(submissionsRef); setStudentReviews(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as {assignmentId?: string; assignment?: string; assignmentText?: string; comment?: string; score?: string; user?: string; fileUrl?: string; fileName?: string; fileType?: string; fileSize?: number; status?: string; createdAt?: unknown}))); } catch { setNotice({ message: "Не удалось загрузить список отправленных работ. Проверьте вход в Firebase.", tone: "error" }); }
      try { const bankRef = isTeacher ? collection(db, "questionBank") : query(collection(db, "questionBank"), where("verification", "==", "verified")); const snapshot = await getDocs(bankRef); if (!snapshot.empty) setBankQuestions(current => { const merged = [...snapshot.docs.map(item => ({ ...item.data(), docId: item.id }) as typeof importedQuestionBank[number] & {docId?: string}), ...current]; return Array.from(new Map(merged.map(item => [item.id, item])).values()); }); } catch { /* банк может быть пустым до публикации первой задачи */ }
    });
    const savedMarked = window.localStorage.getItem("physics-tutor-marked");
    if (savedMarked) setMarkedTasks(JSON.parse(savedMarked));
    const savedStudents = window.localStorage.getItem("physics-tutor-students");
    if (savedStudents) setStudents(JSON.parse(savedStudents));
    const saved = window.localStorage.getItem("physics-tutor-assignments");
    if (DEMO_ENABLED && savedDemo) setItems(saved ? JSON.parse(saved) : assignments);
    const savedStatuses = window.localStorage.getItem("physics-tutor-statuses");
    if (savedStatuses && DEMO_ENABLED && savedDemo) setStatuses(JSON.parse(savedStatuses));
    return () => unsubscribe();
  }, []);
  useEffect(() => { window.localStorage.setItem("physics-tutor-students", JSON.stringify(students)); }, [students]);
  useEffect(() => { if (!loggedIn || demoMode || role !== "teacher" || !auth.currentUser?.uid) return; getDocs(query(collection(db, "teacherStudents"), where("teacherId", "==", auth.currentUser.uid))).then(snapshot => setLinkedStudents(snapshot.docs.flatMap(item => { const { studentId, studentEmail } = item.data(); return typeof studentId === "string" && typeof studentEmail === "string" ? [{ id: studentId, email: studentEmail }] : []; }))).catch(() => setLinkedStudents([])); }, [demoMode, loggedIn, role]);
  useEffect(() => { if (!loggedIn || demoMode || role !== "teacher" || !auth.currentUser?.uid) return; getDocs(query(collection(db, "invitations"), where("teacherId", "==", auth.currentUser.uid))).then(snapshot => { const records = snapshot.docs.map(item => ({ id: item.id, email: item.data().email, displayName: item.data().displayName, status: item.data().status, expiresAt: item.data().expiresAt })); setStudentInvitations(records); }).catch(() => setStudentInvitations([])); }, [demoMode, loggedIn, role]);
  useEffect(() => { window.localStorage.setItem("physics-tutor-marked", JSON.stringify(markedTasks)); }, [markedTasks]);
  useEffect(() => { if (demoMode) window.localStorage.setItem("physics-tutor-assignments", JSON.stringify(items)); }, [items, demoMode]);
  useEffect(() => { if (demoMode) window.localStorage.setItem("physics-tutor-statuses", JSON.stringify(statuses)); }, [statuses, demoMode]);
  useEffect(() => { const savedReviews = window.localStorage.getItem("physics-tutor-demo-reviews"); if (DEMO_ENABLED && window.localStorage.getItem("physics-tutor-demo") && savedReviews) { try { setStudentReviews(JSON.parse(savedReviews)); } catch { /* ignore invalid demo data */ } } }, []);
  useEffect(() => { if (demoMode) window.localStorage.setItem("physics-tutor-demo-reviews", JSON.stringify(studentReviews)); }, [studentReviews, demoMode]);
  useEffect(() => {
    const syncBack = () => {
      setActiveView(window.location.pathname === "/teacher/students" ? "students" : "home");
      setMenuOpen(false);
    };
    window.addEventListener("popstate", syncBack);
    return () => window.removeEventListener("popstate", syncBack);
  }, []);
  useEffect(() => {
    if (!selected) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setSelected(null); setAssignmentId(undefined); }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [selected]);
  const dashboardStats = submissionStats(items, studentReviews, currentTime);
  useEffect(() => {
    if (!loggedIn || demoMode) return;
    if (pathname === "/") {
      const room = new URLSearchParams(window.location.search).get("classroom");
      if (isClassroomId(room)) { router.replace(`/classroom?room=${room}`); return; }
    }
    const wrongRole = (pathname.startsWith("/teacher") && role !== "teacher") || (pathname === "/student" && role !== "student");
    if (pathname === "/" || wrongRole) { const params = new URLSearchParams(window.location.search); const id = params.get("assignment"); const suffix = id && /^[A-Za-z0-9_-]{1,128}$/.test(id) ? `?assignment=${id}` : params.get("notifications") === "1" ? "?notifications=1" : ""; router.replace((role === "teacher" ? "/teacher" : "/student") + suffix); }
  }, [demoMode, loggedIn, pathname, role, router]);
  useEffect(() => {
    if (!loggedIn || demoMode || role !== "student" || !auth.currentUser) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("notifications") === "1") setActiveView("notifications");
    const id = params.get("assignment");
    if (!id || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) return;
    const key = auth.currentUser.uid + ":" + id; if (openedPush.current === key) return;
    openedPush.current = key;
    void accountRequest<{ assignment: { id:string; title:string; text?:string; description?:string }; submissions: typeof studentReviews }>(`/api/homework?assignment=${id}`).then(data => {
      setItems(current => current.some(item => (item as {id?:string}).id === id) ? current : [...current, { ...data.assignment, text: data.assignment.text || data.assignment.description || "", icon: "📄", due: "", time: "15 мин", tone: "blue" }]);
      setStudentReviews(current => [...current.filter(work => work.assignmentId !== id), ...data.submissions]);
      setAssignmentId(id); setSelected(data.assignment.title); setActiveView("tasks");
    }).catch(error => { openedPush.current = ""; setNotice({ message: error instanceof Error ? error.message : "Работа недоступна.", tone: "error" }); });
  }, [loggedIn, demoMode, role, pathname]);
  const assignmentKey = (item: { title: string; id?: string }) => item.id || item.title;
  const statusFor = (item: { title: string; id?: string }) => {
    if ((item as {status?:string}).status === "cancelled") return "Отменено";
    if (demoMode || !item.id) return statuses[assignmentKey(item)];
    const time = (value: unknown) => {
      if (typeof value === "string") return Date.parse(value) || 0;
      if (value && typeof value === "object" && "toMillis" in value && typeof value.toMillis === "function") return Number(value.toMillis()) || 0;
      return 0;
    };
    const work = studentReviews.filter(review => review.assignmentId === item.id).sort((a, b) => time(a.createdAt) - time(b.createdAt));
    return statuses[item.id] || work.at(-1)?.status;
  };
  const selectedAssignment = assignmentId ? items.find(item => (item as { id?: string }).id === assignmentId) : items.find(item => item.title === selected);
  const structuredUser = assignmentId && role === "student" && (selectedAssignment as { trainerTasks?: unknown[] } | undefined)?.trainerTasks?.length ? auth.currentUser : null;
  const visibleItems = items.filter((item) => { const assignedTo = (item as typeof item & { assignedTo?: string }).assignedTo; const overdue = isOverdue(item as typeof item & { dueDate?: string | null }, currentTime); const status = statusFor(item) || (overdue ? "Просрочено" : ""); const matchesOwner = role === "teacher" || !demoMode || !assignedTo || assignedTo === "Все ученики" || assignedTo === "Алексей К."; const matchesStatus = taskFilter === "all" || (taskFilter === "new" && !status) || (taskFilter === "submitted" && (status === "На проверке" || status === "Отправлено")) || (taskFilter === "reviewed" && status === "Проверено") || (taskFilter === "marked" && markedTasks.includes(item.title)); const matchesSearch = !taskSearch.trim() || item.title.toLowerCase().includes(taskSearch.toLowerCase()) || item.text.toLowerCase().includes(taskSearch.toLowerCase()); return matchesOwner && matchesStatus && matchesSearch; });
  const completedCount = items.filter(item => statusFor(item) === "Проверено").length;
  const visibleStudents = demoMode ? students : Array.from(new Set(linkedStudents.map(student => student.email)));
  const submittedCount = dashboardStats.pending;
  const streakDays = learningStreak(studentReviews, currentTime);
  const completionPercent = items.length ? Math.round((completedCount / items.length) * 100) : 0;
  const topicStats = ["Механика", "Термодинамика", "Электродинамика", "Оптика"].map(topic => { const related = studentAttempts.filter(attempt => (attempt.assignment || "").toLowerCase().includes(topic.toLowerCase())); const correct = related.filter(attempt => attempt.correct).length; return { topic, total: related.length, percent: related.length ? Math.round((correct / related.length) * 100) : 0 }; });
  const failedAttempts = studentAttempts.filter(attempt => !attempt.correct);
  const averagePercent = studentAttempts.length ? Math.round((studentAttempts.filter(attempt => attempt.correct).length / studentAttempts.length) * 100) : 0;
  const submittedHistory = studentReviews.filter(review => review.status === "На проверке" || review.status === "Отправлено" || review.status === "Возвращено на доработку");
  const historyCount = studentAttempts.length + submittedHistory.length;
  const exportResults = () => { const csv = ["Ученик,Результат,Всего", ...results.map(result => `${result.user || "Ученик"},${result.score || 0},${result.total || 0}`)].join("\n"); const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = "physics-tutor-results.csv"; link.click(); URL.revokeObjectURL(url); };
  const loadResults = async () => { try { const snapshot = await getDocs(collection(db, "quizResults")); setResults(snapshot.docs.map(doc => doc.data() as {user?: string; score?: number; total?: number})); } catch { setResults([]); } };
  useEffect(() => { if (role === "teacher" && loggedIn && !demoMode) loadResults(); }, [role, loggedIn, demoMode]);
  const signIn = async (e: React.FormEvent) => { e.preventDefault(); setLoginError(""); const normalizedLogin = login.trim().toLowerCase(); if (DEMO_ENABLED && DEMO_PASSWORD && normalizedLogin === "demo" && password === DEMO_PASSWORD) { window.localStorage.setItem("physics-tutor-demo", "teacher"); setDemoMode(true); setLoggedIn(true); setRole("teacher"); return; } if (DEMO_ENABLED && DEMO_PASSWORD && normalizedLogin === "student" && password === DEMO_PASSWORD) { window.localStorage.setItem("physics-tutor-demo", "student"); setDemoMode(true); setLoggedIn(true); setRole("student"); return; } setSigningIn(true); try { if (!normalizedLogin || !normalizedLogin.includes("@")) { setLoginError("Введите корректный email."); return; } await signInWithEmailAndPassword(auth, normalizedLogin, password); } catch (error) { const code = (error as {code?: string}).code; setLoginError(code === "auth/email-already-in-use" ? "Этот email уже зарегистрирован. Переключитесь на вход." : code === "auth/weak-password" ? "Пароль должен быть не короче 6 символов." : code === "auth/invalid-credential" || code === "auth/user-not-found" || code === "auth/wrong-password" ? "Пользователь не найден или пароль неверный. Проверьте данные или обратитесь к преподавателю." : code === "auth/operation-not-allowed" ? "В Firebase не включён вход по Email/Password." : "Не удалось выполнить вход. Проверьте email и пароль."); } finally { setSigningIn(false); } };
  const addAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (assignmentSaving.current) return;
    assignmentSaving.current = true; setPublishing(true);
    try {
    if (!newTitle.trim()) return;
    let text = newDescription.trim() || fileName || "Новое задание от преподавателя";
    if (file) {
      const validationError = validateUpload(file);
      if (validationError) { setNotice({ message: validationError, tone: "error" }); return; }

      if (demoMode) {
        text = `Файл выбран: ${file.name}`;
      } else {
        const body = new FormData();
        body.append("file", file);
        body.append("upload_preset", "physics_homework");
        try {
          const response = await fetch("https://api.cloudinary.com/v1_1/y3gl6xsx/raw/upload", { method: "POST", body });
          const result = await response.json();
          if (!response.ok || !result.secure_url) throw new Error(result.error?.message || "Upload failed");
          text = `Файл загружен: ${result.secure_url}`;
        } catch {
          setNotice({ message: "Не удалось загрузить файл. Проверьте Cloudinary preset.", tone: "error" });
          return;
        }
      }
    }
    const created = { icon: "📄", title: newTitle, text, due: newDue ? `Сдать до ${newDue}` : "Без дедлайна", dueDate: newDue || null, topic: newTopic, maxScore: Number(newMaxScore) || 10, time: "15 мин", tone: "blue", assignedTo: assignedStudent, teacherId: auth.currentUser?.uid || null };
    try { if (demoMode) { setItems(current => [created as typeof assignments[number], ...current]); setNotice({ message: "Демо-задание опубликовано для проверки интерфейса", tone: "success" }); } else { const id = await createPlatformAssignment(db, { ...created, ...assignmentAudience(assignedStudent, linkedStudents), title: created.title, description: created.text, level: "school", due: created.due, assignedTo: created.assignedTo, createdById: auth.currentUser?.uid || "", teacherId: auth.currentUser?.uid || "" }); setItems(current => [{ ...created, id }, ...current]); setNotice({ message: "Задание опубликовано в кабинете ученика", tone: "success" }); } setNewTitle(""); setNewDescription(""); setAssignedStudent("Все ученики"); setFileName(""); setFile(null); } catch { setNotice({ message: "Не удалось сохранить задание в базе. Проверьте вход преподавателя и правила Firestore.", tone: "error" }); }
    } finally { assignmentSaving.current = false; setPublishing(false); }
  };
  if (!loggedIn && !authReady && pathname !== "/") {
    return <main className="pt-account-loading" aria-busy="true">
      <StudioLogo />
      <p role="status">Загружаем кабинет…</p>
    </main>;
  }
  if (!loggedIn) return (
    <PhysicsLanding>
      <form className="login-card pt-login-form" onSubmit={signIn}>
        <h3>Войти в кабинет</h3>
        <label>Электронная почта<input value={login} onChange={e => setLogin(e.target.value)} placeholder={DEMO_ENABLED ? "Email или demo" : "name@example.com"} type={DEMO_ENABLED ? "text" : "email"} autoComplete="username" required /></label>
        <label>Пароль<input value={password} onChange={e => setPassword(e.target.value)} type="password" autoComplete="current-password" required /></label>
        <button className="primary" type="submit" disabled={signingIn}>{signingIn ? "Входим…" : "Войти"}</button>
        {loginError && <div className="login-error" role="status">{loginError}</div>}
        {loginError && <button type="button" className="auth-toggle" onClick={async () => {
          if (!login.trim()) return;
          try {
            await sendPasswordResetEmail(auth, login.trim().toLowerCase());
            setLoginError("Письмо для сброса пароля отправлено на email.");
          } catch {
            setLoginError("Не удалось отправить письмо. Проверьте email.");
          }
        }}>Восстановить пароль</button>}
        {DEMO_ENABLED && <div className="demo-login-actions">
          <button type="button" className="auth-toggle" onClick={() => { window.localStorage.setItem("physics-tutor-demo", "teacher"); setDemoMode(true); setRole("teacher"); setLoggedIn(true); }}>Войти как демо-преподаватель</button>
          <button type="button" className="auth-toggle" onClick={() => { window.localStorage.setItem("physics-tutor-demo", "student"); setDemoMode(true); setRole("student"); setLoggedIn(true); }}>Войти как демо-ученик</button>
        </div>}
        {DEMO_ENABLED && <div className="guest-trainer">
          <b>Хочешь попробовать без регистрации?</b>
          <span>Открой демо-тренажёр ученика: задачи, формулы и результат доступны сразу.</span>
          <button type="button" className="primary" onClick={() => { window.localStorage.setItem("physics-tutor-demo", "student"); setDemoMode(true); setRole("student"); setLoggedIn(true); setNotice({ message: "Ознакомительный тренажёр открыт", tone: "info" }); }}>Попробовать тренажёр</button>
        </div>}
      </form>
    </PhysicsLanding>
  );
  const teacher = role === "teacher";
  const displayName = teacher ? "Егор" : demoMode ? "Алексей К." : studentName || "Ученик";

  const deadlines = items.flatMap(item => {
    const date = (item as { dueDate?: string | null }).dueDate;
    const deadline = date ? Date.parse(`${date}T23:59:59`) : NaN;
    return date && deadline >= (currentTime?.getTime() ?? Infinity) && statusFor(item) !== "Проверено"
      ? [{ id: assignmentKey(item), date, title: item.title }]
      : [];
  }).sort((a, b) => a.date.localeCompare(b.date));
  const studioAccount = demoMode ? `demo-${role}` : auth.currentUser?.uid || "guest";
  const occurredToday = (value: unknown) => { const d = value && typeof value === "object" && "toDate" in value && typeof value.toDate === "function" ? value.toDate() : new Date(value as string); return Number.isFinite(d.getTime()) && studioDay(d) === studioDay(currentTime || new Date()); };
  const solvedToday = studentAttempts.filter(a => a.correct && occurredToday((a as {createdAt?:unknown}).createdAt)).length;
  const submittedToday = studentReviews.filter(a => occurredToday(a.createdAt)).length;
  const navGroups: { title: string; entries: [string, string, PhysicsIconName][] }[] = [
    { title: "Кабинет", entries: teacher
      ? [["home", "Обзор", "home"], ["tasks", "Задания", "tasks"], ["schedule", "Расписание", "calendar"], ["students", "Ученики", "people"]]
      : [["home", "Обзор", "home"], ["tasks", "Мои задания", "tasks"], ["schedule", "Расписание", "calendar"], ["progress", "Прогресс", "progress"], ["materials", "Материалы", "book"]] },
    { title: "Практика", entries: [["royale", teacher ? "Задачи Physics Royale" : process.env.NEXT_PUBLIC_ROYALE_BETA !== "false" ? "Physics Royale · Бета" : "Physics Royale", "progress"], ["preparation", "Моя подготовка", "progress"], ["library", teacher?"Мои материалы":"Библиотека", "book"], ["exam", "ЕГЭ-тренажёр", "tasks"], ["bank", "Банк задач", "book"], ["theory", "Теория", "book"], ["formulas", "Формулы", "book"], ["blitz", "Блиц", "progress"], ["lab", "Лаборатория", "lab"], ["errors", "Разбор ошибок", "progress"]] },
    { title: "Аккаунт", entries: teacher ? [["teacher-pro", "Teacher Pro", "home"], ["profile", "Профиль", "profile"]] : [["notifications", "Уведомления", "bell"], ["profile", "Профиль", "profile"]] },
  ];
  const viewTitle = navGroups.flatMap(group => group.entries).find(([key]) => key === activeView)?.[1];
  function navigate(view: string) {
    setMenuOpen(false);
    if (teacher && view === "teacher-pro") { router.push("/teacher/pro"); return; }
    if (view === "royale") { router.push(teacher ? "/teacher/royale" : "/royale"); return; }
    if (view === "library") { router.push("/library"); return; }
    if (view === "preparation") { router.push(`/preparation${demoMode ? `?demo=${role}` : ""}`); return; }
    if (teacher && !demoMode && view === "students") window.history.pushState(null, "", "/teacher/students");
    else if (pathname === "/teacher/students") window.history.pushState(null, "", "/teacher");
    setActiveView(view);
    if (window.matchMedia("(max-width: 650px)").matches) {
      requestAnimationFrame(() => document.getElementById("pt-main")?.focus());
    }
  }
  return (
    <div className={`app-shell pt-dashboard studio-dashboard ${teacher?"studio-teacher":"studio-student"}`} data-view={activeView}>
      <a className="pt-skip" href="#pt-main">Перейти к содержанию</a>
      <aside className="sidebar">
        <div className="pt-sidebar-head"><StudioLogo /><button type="button" className="pt-menu-button" aria-controls="pt-dashboard-nav" aria-expanded={menuOpen} aria-label="Меню кабинета" onClick={() => setMenuOpen(value => !value)}><PhysicsIcon name="menu" /></button></div>
        <StudioNavigation teacher={teacher} groups={navGroups} active={activeView} navigate={navigate} open={menuOpen}/>
        <div className="profile">
          <button type="button" className="avatar profile-avatar" aria-label="Открыть профиль" onClick={() => navigate("profile")}><StudioAvatar/></button>
          <div><strong>{displayName}</strong><small>{teacher ? "Преподаватель" : "Ученик"}</small></div><button className="studio-profile-chevron" aria-label="Открыть настройки профиля" onClick={()=>navigate("profile")}>⌄</button>
        </div>
      </aside>
      <main className="content" id="pt-main" tabIndex={-1}>
        <StudioHeader teacher={teacher} view={activeView} title={viewTitle} streak={streakDays} remaining={Math.max(0,items.length-completedCount)} name={displayName} navigate={navigate} logout={async () => { try { await disableDevicePush(); } catch (error) { setNotice({ message: error instanceof Error ? error.message : "Не удалось отключить уведомления.", tone: "error" }); return; } window.localStorage.removeItem("physics-tutor-session"); window.localStorage.removeItem("physics-tutor-demo"); setDemoMode(false); try { await signOut(auth); } catch { /* local demo logout still succeeds */ } setLoggedIn(false); }}/>

        {notice && <div className="pt-notification" data-tone={notice.tone} role={notice.tone === "error" ? "alert" : "status"}><PhysicsIcon name="bell" size={18} /><span>{notice.message}</span><button type="button" aria-label="Закрыть уведомление" onClick={() => setNotice(null)}>×</button></div>}
        {activeView === "home" && <PhysicsOverview teacher={teacher} items={items.length} completed={completedCount} pending={submittedCount} average={averagePercent} attempts={studentAttempts.length} streak={streakDays} deadlines={deadlines} navigate={navigate} account={studioAccount} solvedToday={solvedToday} submittedToday={submittedToday} />}
        {activeView === "notifications" && role === "student" && <PushNotifications demo={demoMode}/>}
        {activeView === "schedule" && <PhysicsSchedule deadlines={deadlines} openTasks={() => navigate("tasks")} />}
        {activeView === "profile" && (teacher || demoMode) && <section className="students-card"><h3>{teacher ? "Егор · преподаватель" : "Профиль ученика"}</h3><p>{auth.currentUser?.email || "Демонстрационный режим"}</p></section>}
        {teacher && !demoMode && activeView === "tasks" && <ExistingReminderSetup/>}
        {teacher && activeView === "tasks" && (
          <section className="teacher-card" aria-labelledby="publish-title">
            <h2 id="publish-title">Опубликовать домашнюю работу</h2>
            <p>Укажите, кому предназначена работа. Можно добавить документ или изображение.</p>
            <form onSubmit={addAssignment} className="publish-form">
              <label className="pt-publish-field">Название задания
                <input value={newTitle} onChange={event => setNewTitle(event.target.value)} required />
              </label>
              <label className="pt-publish-field">Тема
                <select value={newTopic} onChange={event => setNewTopic(event.target.value)}>
                  <option>Механика</option><option>Термодинамика</option><option>Электродинамика</option><option>Оптика</option>
                </select>
              </label>
              <label className="pt-publish-field pt-publish-description">Описание или инструкция
                <textarea value={newDescription} onChange={event => setNewDescription(event.target.value)} rows={3} />
              </label>
              <label className="pt-publish-field">Максимальный балл
                <input type="number" min="1" max="100" value={newMaxScore} onChange={event => setNewMaxScore(event.target.value)} />
              </label>
              <label className="pt-publish-field">Срок сдачи
                <input type="date" value={newDue} onChange={event => setNewDue(event.target.value)} />
              </label>
              <label className="pt-publish-field">Получатель
                <select value={assignedStudent} onChange={event => setAssignedStudent(event.target.value)}>
                  <option>Все ученики</option>
                  {visibleStudents.map(student => <option key={student}>{student}</option>)}
                </select>
              </label>
              <div className="pt-publish-actions">
                <label className="file-input">
                  <PhysicsIcon name="tasks" size={17} />
                  <span>{fileName || "Выбрать файл"}</span>
                  <input type="file" accept=".doc,.docx,.pdf,image/*" onChange={event => {
                    const attachment = event.target.files?.[0] || null;
                    setFile(attachment);
                    setFileName(attachment?.name || "");
                  }} />
                </label>
                <button className="primary" type="submit" disabled={publishing}>{publishing ? "Сохраняем…" : "Опубликовать"}</button>
              </div>
            </form>
          </section>
        )}
        {teacher && !demoMode && activeView === "home" && <div className="studio-tools"><Link className="secondary" href="/teacher/pro">Открыть Teacher Pro ↗</Link></div>}
        {role === "teacher" && !demoMode && (activeView === "students" || activeView === "home") && <StudentAccess reviews={studentReviews} summaryOnly={activeView === "home"} />}
        {role === "student" && !demoMode && activeView === "profile" && auth.currentUser && <StudentRecord key={auth.currentUser.uid} studentId={auth.currentUser.uid} />}
        {role === "student" && activeView === "materials" && <section className="students-card"><h3>Мои материалы</h3>{items.some(item => getFileUrl(item.text)) ? items.flatMap((item, index) => { const url = getFileUrl(item.text); return url ? [<p key={index}><a href={url} target="_blank" rel="noreferrer">{item.title}</a></p>] : []; }) : <p>Учебных файлов пока нет.</p>}</section>}
        {role === "teacher" && activeView === "students" && <section className="students-card"><div className="section-head"><div><div className="eyebrow">Класс</div><h3>{demoMode ? "Мои ученики" : "Добавить ученика"}</h3></div>{demoMode && <div className="group-code">Код группы: <b>EGOR-8A</b><button type="button" onClick={() => { navigator.clipboard?.writeText("EGOR-8A"); setNotice({ message: "Код группы скопирован", tone: "success" }); }}>Копировать</button></div>}</div>{demoMode && <div className="student-list">{visibleStudents.map(student => <button className="student-row" key={student} onClick={() => setSelectedStudent(student)}><span className="avatar small-avatar">{student.slice(0,2).toUpperCase()}</span><div><b>{student}</b><small>Открыть личную страницу ученика</small></div><span className="tag ready">Открыть →</span></button>)}</div>}{demoMode && selectedStudent && <div className="student-overview"><b>Профиль ученика: {selectedStudent}</b><span>Заданий назначено: {items.filter(item => { const owner = (item as typeof item & {assignedTo?: string}).assignedTo; return !owner || owner === "Все ученики" || owner === selectedStudent; }).length}</span><span>Работ на проверке: {studentReviews.filter(review => review.user === selectedStudent || review.user === "student").filter(review => review.status === "На проверке").length}</span><span>Всего отправок: {studentReviews.filter(review => review.user === selectedStudent || review.user === "student").length}</span><button className="secondary" onClick={() => setSelectedStudent(null)}>Закрыть профиль</button></div>}<form className="invite-form" onSubmit={async e => { e.preventDefault(); const value = newStudent.trim(); if (!value) return; try { if (!demoMode) { const idToken = await auth.currentUser?.getIdToken(); if (!idToken) throw new Error("Войдите как преподаватель"); const response = await fetch("/api/invitations", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` }, body: JSON.stringify({ email: value.toLowerCase(), displayName: inviteName.trim() }) }); const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.error || "Не удалось создать приглашение"); setStudentInvitations(current => [{ id: payload.id, email: value.toLowerCase(), displayName: inviteName.trim(), status: "pending", expiresAt: payload.expiresAt }, ...current]); setNotice({ message: `Приглашение создано на 7 дней. ${payload.delivery === "accepted" ? "Запрос принят почтовым сервисом." : payload.delivery === "failed" ? "Письмо отправить не удалось." : "Почта не подключена."} Ссылка: ${window.location.origin}${payload.invitePath || ""}`, tone: "error" }); } else { setStudents(current => current.includes(value) ? current : [...current, value]); setNotice({ message: "Ученик добавлен в демо-группу", tone: "success" }); } setNewStudent(""); setInviteName(""); } catch (error) { setNotice({ message: error instanceof Error ? error.message : "Не удалось создать приглашение.", tone: "error" }); } }}>{!demoMode && <input required maxLength={120} aria-label="Имя и фамилия" value={inviteName} onChange={e => setInviteName(e.target.value)} placeholder="Имя и фамилия" />}<input required type={demoMode ? "text" : "email"} aria-label={demoMode ? "Имя ученика" : "Email ученика"} value={newStudent} onChange={e => setNewStudent(e.target.value)} placeholder={demoMode ? "Имя ученика" : "Email ученика"} /><button className="primary" type="submit">{demoMode ? "Добавить" : "Создать приглашение"}</button></form></section>}
        {role === "teacher" && !demoMode && activeView === "students" && <section className="invitations-card"><div className="section-head"><div><div className="eyebrow">Приглашения</div><h3>Ожидают регистрации</h3></div><span className="results-count">{studentInvitations.length}</span></div>{studentInvitations.length ? <div className="invitation-list">{studentInvitations.map(invitation => <div className="invitation-row" key={invitation.id}><div><b>{invitation.displayName || invitation.email}</b><small>{invitation.email}</small></div><span className={`tag ${invitation.status === "pending" ? "" : "ready"}`}>{invitation.status === "pending" ? "Приглашён" : invitation.status}</span><small>до {invitation.expiresAt ? new Date(invitation.expiresAt).toLocaleDateString("ru-RU") : "—"}</small><button className="formula-copy" disabled={invitation.status === "accepted"} onClick={async () => { try { const token = await auth.currentUser?.getIdToken(); const response = await fetch("/api/invitations/resend", { method: "POST", headers: { Authorization: `Bearer ${token || ""}`, "Content-Type": "application/json" }, body: JSON.stringify({ invitationId: invitation.id }) }); const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.error || "Не удалось обновить приглашение"); setNotice({ message: `Новое приглашение создано. ${payload.delivery === "accepted" ? "Запрос принят почтовым сервисом." : payload.delivery === "failed" ? "Письмо отправить не удалось." : "Почта не подключена."} Ссылка: ${window.location.origin}${payload.invitePath || ""}`, tone: "error" }); setStudentInvitations(current => current.map(item => item.id === invitation.id ? { ...item, expiresAt: payload.expiresAt, status: "pending" } : item)); } catch (error) { setNotice({ message: error instanceof Error ? error.message : "Не удалось обновить приглашение.", tone: "error" }); } }}>Повторить</button></div>)}</div> : <p className="muted">Созданных приглашений пока нет.</p>}</section>}{role === "teacher" && activeView === "students" && <section className="results-card"><div className="section-head"><h3>Результаты учеников</h3><div><span className="results-count">{results.length} попыток</span><button className="refresh-results" onClick={loadResults}>Обновить</button><button className="refresh-results" onClick={exportResults}>Скачать CSV</button></div></div>{results.length ? results.map((result, index) => <div className="result-row" key={index}><span>👤 {result.user || "Ученик"}</span><b>{Math.round(((result.score || 0) / (result.total || 1)) * 100)}%</b></div>) : <p className="muted">Пока нет завершённых тестов.</p>}</section>}
        {activeView === "formulas" && <FormulaReference account={studioAccount} />}{activeView === "lab" && <PhysicalLab />}
        <section className="theory-library" style={{display: activeView === "theory" ? "block" : "none"}}><div className="section-head"><div><div className="eyebrow">Теоретические материалы</div><h3>Разбирай физику по темам</h3></div><span className="results-count">3 темы</span></div><div className="theory-grid">{theoryTopics.map(topic => <article className="theory-card" key={topic.name}><span className="tag ready">Тема</span><h4>{topic.name}</h4><p>{topic.description}</p><div className="theory-formula">{topic.formula}</div><small><b>Единицы:</b> {topic.units}</small><small><b>Типичная ошибка:</b> {topic.error}</small><button className="task-action-button" onClick={() => { recordStudioActivity(studioAccount, "topic", topic.name); setActiveView("formulas"); setNotice({ message: `Открыта тренировка по теме «${topic.name}»`, tone: "info" }); }}>Перейти к тренировке →</button></article>)}</div><div className="official-resources"><div className="eyebrow">Официальные источники</div><h3>Материалы ФИПИ</h3>{officialResources.map(resource => <a key={resource.url} href={resource.url} target="_blank" rel="noreferrer"><b>{resource.title}</b><small>{resource.description}</small></a>)}</div></section>
        {activeView === "formulas" && <section className="formula-library"><div className="section-head"><div><div className="eyebrow">Тренажёр формул</div><h3>Повторяй формулы по темам</h3></div><span className="results-count">{formulaCorrect} верно из {formulaAttempts}</span></div><FormulaRecallTrainer account={studioAccount} /><div className="formula-checker"><div><div className="eyebrow">Проверка записи</div><h4>Введи формулу с клавиатуры</h4><p className="muted">Можно использовать пробелы, двоеточие вместо деления и менять порядок множителей.</p></div><select value={formulaId} onChange={e => { setFormulaId(e.target.value); setFormulaResult(null); }}><option value="ohm">Закон Ома</option><option value="newton2">Второй закон Ньютона</option><option value="heat">Количество теплоты</option><option value="kinetic">Кинетическая энергия</option><option value="density">Плотность</option><option value="power">Мощность тока</option><option value="speed">Скорость</option><option value="potential">Потенциальная энергия</option><option value="force">Сила упругости</option><option value="lens">Тонкая линза</option></select><input value={formulaInput} onChange={e => { setFormulaInput(e.target.value); setFormulaResult(null); }} placeholder="Например: I = U/R" /><button className="primary" onClick={() => { const result = validateFormula(formulaInput, formulaId); setFormulaResult(result); setFormulaAttempts(value => value + 1); if (result.isValid) setFormulaCorrect(value => value + 1); }}>Проверить формулу</button>{formulaResult && <div className={`answer-feedback ${formulaResult.isValid ? "success" : "error"}`}>{formulaResult.feedback}{formulaResult.matchedFormula && <small> Совпадение: {formulaResult.matchedFormula}</small>}</div>}</div><div className="formula-grid">{formulaCards.map((card) => <article className="formula-card" key={card.name}><span className="tag ready">{card.topic}</span><h4>{card.name}</h4><div className="formula-large">{card.formula}</div><p>{card.meaning}</p><div className="formula-card-actions"><button className="task-action-button" onClick={() => setNotice({ message: `Карточка «${card.name}» добавлена в тренировку`, tone: "info" })}>Тренировать →</button><button className="formula-copy" onClick={() => { navigator.clipboard?.writeText(card.formula); setNotice({ message: `Формула «${card.formula}» скопирована`, tone: "success" }); }} aria-label={`Скопировать формулу ${card.name}`}>Копировать</button></div></article>)}</div></section>}
        {(activeView === "home" || activeView === "progress") && <section className="attempts-card"><div className="section-head"><div><div className="eyebrow">История решений</div><h3>Последние попытки</h3></div><span className="results-count">{historyCount} сохранено</span></div>{historyCount ? <div className="attempts-list">{studentAttempts.slice(-5).reverse().map((attempt, index) => <div className="attempt-row" key={`${attempt.assignment}-${index}`}><span>{attempt.correct ? "✓" : "×"}</span><div><b>{attempt.assignment || "Задание"}</b><small>Ответ: {attempt.answer ?? "—"}</small>{studentReviews.find(review => review.assignment === attempt.assignment)?.comment && <small className="review-note">Комментарий: {studentReviews.find(review => review.assignment === attempt.assignment)?.comment}</small>}{studentReviews.find(review => review.assignment === attempt.assignment)?.score && <small className="review-note">Баллы: {studentReviews.find(review => review.assignment === attempt.assignment)?.score}</small>}</div><strong className={attempt.correct ? "attempt-good" : "attempt-bad"}>{attempt.correct ? "Верно" : "Ошибка"}</strong></div>)}{submittedHistory.slice(-5).reverse().map((submission, index) => <div className="attempt-row" key={`submission-${submission.assignment}-${index}`}><span>⏳</span><div><b>{submission.assignment || "Домашняя работа"}</b><small>{submission.fileName ? `Файл: ${submission.fileName}` : "Работа отправлена на проверку"}</small>{submission.comment && <small className="review-note">Комментарий: {submission.comment}</small>}</div><strong className="attempt-pending">{submission.status || "На проверке"}</strong></div>)}</div> : <p className="muted">{teacher ? "Здесь появятся последние решения учеников." : "Решите первое задание, чтобы увидеть результат."}</p>}</section>}
        {activeView === "errors" && <section className="progress-panel"><div className="section-head"><div><div className="eyebrow">Разбор ошибок</div><h3>Мои ошибки</h3></div><span className="results-count">{failedAttempts.length} найдено</span></div>{failedAttempts.length ? <div className="errors-box"><p className="muted">Повтори задания, в которых ответ оказался неверным.</p><ul>{failedAttempts.slice().reverse().map((attempt, index) => <li key={`error-view-${attempt.assignment}-${index}`}><button className="error-link" onClick={() => { setActiveView("tasks"); setTaskSearch(attempt.assignment || ""); }}>{attempt.assignment || "Задание"} · твой ответ: {attempt.answer ?? "—"}</button></li>)}</ul></div> : <div className="empty-state"><b>Ошибок пока нет</b><span>Заверши тренировку, чтобы увидеть разбор.</span></div>}</section>}
        {activeView === "bank" && <section className="question-bank-panel"><div className="section-head"><div><div className="eyebrow">Новый банк ЕГЭ</div><h3>1 460 задач из сборника</h3><p className="muted">По темам и номерам, с оригинальными рисунками и проверкой ответов.</p></div><Link className="primary" href="/trainer">Открыть тренажёр →</Link></div><div className="section-head"><div><div className="eyebrow">ЕГЭ-тренажёр</div><h3>Тематический банк задач</h3></div><span className="results-count">{filteredBankQuestions.length} найдено · {visibleBankQuestions.length} показано</span></div>{role === "teacher" && <form className="bank-import-form" onSubmit={async e => { e.preventDefault(); if (!newBankPrompt.trim() || !newBankAnswer.trim()) { setNotice({ message: "Заполни условие и правильный ответ", tone: "error" }); return; } const question = { id: `manual-${Date.now()}`, topic: newBankTopic, subtopic: "Импорт преподавателя", exam: "ЕГЭ" as const, answerType: "numeric" as const, prompt: newBankPrompt.trim(), answer: newBankAnswer.trim(), hint: "Проверь единицы измерения и формулу.", solution: newBankSolution.trim() || "Решение будет добавлено преподавателем.", source: "Добавлено преподавателем", verification: "needs_review" as const }; try { await addDoc(collection(db, "questionBank"), { ...question, createdBy: auth.currentUser?.email || "teacher", createdAt: serverTimestamp() }); setBankQuestions(current => [question, ...current]); setNewBankPrompt(""); setNewBankAnswer(""); setNewBankSolution(""); setNotice({ message: "Задача добавлена в тематический банк", tone: "success" }); } catch { setNotice({ message: "Не удалось сохранить задачу в Firestore.", tone: "error" }); } }}><div className="eyebrow">Импорт задачи преподавателем</div><textarea value={newBankPrompt} onChange={e => setNewBankPrompt(e.target.value)} placeholder="Полное условие задачи" required /><div className="bank-import-row"><select value={newBankTopic} onChange={e => setNewBankTopic(e.target.value)}>{egeTopics.map(topic => <option key={topic}>{topic}</option>)}</select><input value={newBankAnswer} onChange={e => setNewBankAnswer(e.target.value)} placeholder="Правильный ответ" required /></div><textarea value={newBankSolution} onChange={e => setNewBankSolution(e.target.value)} placeholder="Решение (необязательно)" /><button className="primary" type="submit">Добавить в черновики</button></form>}<div className="bank-filters"><select value={bankTopic} onChange={e => setBankTopic(e.target.value)}>{bankTopics.map(topic => <option key={topic}>{topic}</option>)}</select><select value={bankLimit} onChange={e => setBankLimit(e.target.value)} aria-label="Количество задач"><option value="5">5 задач</option><option value="10">10 задач</option><option value="all">Все задачи</option></select><input value={bankSearch} onChange={e => setBankSearch(e.target.value)} placeholder="Поиск по условию или подтеме" /></div>{visibleBankQuestions.map(question => <article className="bank-question" key={question.id}><div className="bank-question-meta"><span className="tag ready">{question.exam}</span><span>{question.topic} · {question.subtopic}</span><small>{question.verification === "verified" ? "Проверено" : "Требует проверки"}</small></div>{role === "teacher" && question.verification === "needs_review" && (question as typeof question & {docId?: string}).docId && <button className="task-action-button" onClick={async () => { const id = (question as typeof question & {docId?: string}).docId; if (!id) return; try { await updateDoc(doc(db, "questionBank", id), { verification: "verified", updatedAt: serverTimestamp() }); setBankQuestions(current => current.map(item => item.id === question.id ? { ...item, verification: "verified" as const } : item)); setNotice({ message: "Задача опубликована для учеников", tone: "success" }); } catch { setNotice({ message: "Не удалось опубликовать задачу.", tone: "error" }); } }}>Опубликовать</button>}<h4>{question.prompt}</h4><label className="answer-label">Ответ<input value={bankAnswers[question.id] || ""} onChange={e => { setBankAnswers(current => ({ ...current, [question.id]: e.target.value })); setBankFeedbacks(current => ({ ...current, [question.id]: "" })); }} inputMode="decimal" placeholder="Число" /></label><button className="primary" onClick={() => { const actual = (bankAnswers[question.id] || "").trim().replace(",", "."); setBankFeedbacks(current => ({ ...current, [question.id]: actual === question.answer ? "Верно! Ответ сохранён в текущей тренировке." : "Проверь вычисления и единицы измерения." })); }}>Проверить ответ</button>{bankFeedbacks[question.id] && <div className={`answer-feedback ${bankFeedbacks[question.id].startsWith("Верно") ? "success" : "error"}`}>{bankFeedbacks[question.id]}</div>}{bankFeedbacks[question.id]?.startsWith("Верно") && <div className="solution-box"><b>Разбор</b><p>{question.solution}</p><small>{question.source}</small></div>}</article>)}{!visibleBankQuestions.length && <div className="empty-state"><b>Заданий не найдено</b><span>Измени тему или поисковый запрос.</span></div>}</section>}<section className="exam-panel" style={{display: activeView === "exam" ? "block" : "none"}}><div className="section-head"><div><div className="eyebrow">Тренировочный вариант</div><h3>Физика · {examMode}</h3><div className="exam-mode-tabs"><button className={examMode === "ЕГЭ" ? "selected" : ""} onClick={() => { setExamMode("ЕГЭ"); setExamAnswers({}); setExamSubmitted(false); examResultId.current = null; }}>ЕГЭ</button><button className={examMode === "ОГЭ" ? "selected" : ""} onClick={() => { setExamMode("ОГЭ"); setExamAnswers({}); setExamSubmitted(false); examResultId.current = null; }}>ОГЭ</button></div></div><span className="exam-timer">{Math.floor(examTime / 60)}:{String(examTime % 60).padStart(2,"0")}</span></div><p className="muted">{examMode === "ЕГЭ" ? "Учебный вариант: 12 заданий." : "Тренировочный вариант ОГЭ: 5 заданий."} Ответы сохраняются автоматически, а вариант завершается кнопкой или по таймеру.</p><div className="exam-questions">{activeExamQuestions.map(question => <label className="exam-question" key={question.id}><span><b>Задание {question.id}</b>{question.text}</span><input inputMode="decimal" value={examAnswers[question.id] || ""} disabled={examSubmitted} onChange={e => setExamAnswers({...examAnswers, [question.id]: e.target.value})} placeholder="Числовой ответ" /><button type="button" className="hint-button" onClick={() => setExamHints({...examHints, [question.id]: !examHints[question.id]})}>Подсказка</button>{examHints[question.id] && <small className="hint-text">{question.hint}</small>}</label>)}</div>{!examSubmitted ? <button className="primary" onClick={() => void finishExam()}>Завершить вариант</button> : <div className="exam-result"><b>Результат: {activeExamQuestions.filter(question => gradeNumericAnswer(examAnswers[question.id] || "", Number(question.answer), { tolerance: 0 }).correct).length} из {activeExamQuestions.length}</b><button className="secondary" onClick={() => { setExamSubmitted(false); setExamAnswers({}); setExamTime(15 * 60); examResultId.current = null; }}>Пройти ещё раз</button><div className="exam-review">{activeExamQuestions.map(question => { const actual = examAnswers[question.id] || "—"; const correct = gradeNumericAnswer(actual, Number(question.answer), { tolerance: 0 }).correct; return <div className={`exam-review-row ${correct ? "success" : "error"}`} key={`review-${question.id}`}><b>Задание {question.id}: {correct ? "верно" : "ошибка"}</b><span>Твой ответ: {actual} · Правильный: {question.answer}</span>{!correct && <small>{question.hint}</small>}</div>; })}</div></div>}</section>
        {activeView === "progress" && <section className="progress-panel"><div className="section-head"><div><div className="eyebrow">Твоя динамика</div><h3>Прогресс обучения</h3></div><span className="tag ready">По сохранённым попыткам</span></div><div className="progress-grid"><div className="progress-highlight"><b>{averagePercent}%</b><span>средний результат</span><div className="bar"><i style={{width:`${averagePercent}%`}} /></div></div><div className="progress-highlight"><b>{completedCount}</b><span>проверено заданий</span><div className="bar"><i style={{width:`${completionPercent}%`}} /></div></div><div className="progress-highlight"><b>{studentAttempts.length}</b><span>сохранено попыток</span><div className="streak-dots">{failedAttempts.length ? `${failedAttempts.length} ошибок` : "Ошибок пока нет"}</div></div></div><div className="topic-progress"><h4>Прогресс по темам</h4>{topicStats.map(stat => <div className="topic-progress-row" key={stat.topic}><span>{stat.topic}</span><div className="bar"><i style={{width:`${stat.percent}%`}} /></div><b>{stat.percent}%</b></div>)}</div><div className="errors-box"><h4>Темы для повторения</h4>{failedAttempts.length ? <ul>{failedAttempts.slice(-5).reverse().map((attempt, index) => <li key={`${attempt.assignment}-${index}`}><button className="error-link" onClick={() => { setActiveView("tasks"); setTaskSearch(attempt.assignment || ""); }}>{attempt.assignment || "Задание"} · ответ: {attempt.answer ?? "—"} → открыть</button></li>)}</ul> : <p>Ошибок пока нет — отличная работа!</p>}</div></section>}
        {activeView === "blitz" && <BlitzTrainer key={demoMode ? `demo-${role}` : auth.currentUser?.uid || "guest"} account={demoMode ? `demo-${role}` : auth.currentUser?.uid || "guest"} demo={demoMode}/>}
        {activeView === "tasks" && <div className="section-head task-heading"><div><h3>Задания</h3><div className="task-filters"><button className={taskFilter === "all" ? "selected" : ""} onClick={() => setTaskFilter("all")}>Все</button><button className={taskFilter === "new" ? "selected" : ""} onClick={() => setTaskFilter("new")}>Новые</button><button className={taskFilter === "submitted" ? "selected" : ""} onClick={() => setTaskFilter("submitted")}>На проверке</button><button className={taskFilter === "reviewed" ? "selected" : ""} onClick={() => setTaskFilter("reviewed")}>Проверенные</button><button className={taskFilter === "marked" ? "selected" : ""} onClick={() => setTaskFilter("marked")}>На повторение</button></div></div><input aria-label="Поиск заданий" className="task-search" value={taskSearch} onChange={e => setTaskSearch(e.target.value)} placeholder="Поиск заданий" /></div>}
        <section className="assignments" style={{display: activeView === "tasks" ? "grid" : "none"}}>{visibleItems.length === 0 ? <div className="empty-state"><b>Заданий не найдено</b><span>Измени фильтр или поисковый запрос.</span></div> : visibleItems.map((item) => { const fileUrl = getFileUrl(item.text); return <article className="assignment" key={assignmentKey(item)}><div className={`task-icon ${item.tone}`}>{item.icon}</div><div className="task-copy"><h4>{item.title}</h4>{fileUrl ? <a className="file-link" href={fileUrl} target="_blank" rel="noreferrer">📄 Открыть PDF</a> : <p>{item.text}</p>}<span className={`tag ${statusFor(item) === "Проверено" || item.due === "Можно начать" ? "ready" : ""}`}>{statusFor(item) || (isOverdue(item as typeof item & {dueDate?: string | null}) ? "Просрочено" : item.due)}</span></div><div className="task-action"><small>~{item.time}</small>{teacher && !demoMode && (item as {id?:string}).id && <HomeworkControls id={(item as {id?:string}).id!} title={item.title} description={item.text} dueDate={(item as {dueDate?:string|null}).dueDate} cancelled={(item as {status?:string}).status === "cancelled"} onSaved={patch => setItems(current => current.map(record => (record as {id?:string}).id === (item as {id?:string}).id ? { ...record, ...patch } : record))}/>}<button className="mark-task" title="Отметить для повторения" onClick={() => setMarkedTasks(markedTasks.includes(item.title) ? markedTasks.filter(title => title !== item.title) : [...markedTasks, item.title])}>{markedTasks.includes(item.title) ? "★" : "☆"}</button><button onClick={() => { if (role === "teacher" && !demoMode) { navigate("students"); return; } setAssignmentId((item as {id?: string}).id); setSelected(item.title); }}>{role === "teacher" && statusFor(item) === "На проверке" ? "Проверить" : role === "teacher" ? "Открыть" : statusFor(item) ? "Открыть" : "Решить"}</button></div></article>; })}</section>
      </main>
      {selected && <div className="modal-backdrop" onClick={() => { setSelected(null); setAssignmentId(undefined); }}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="pt-assignment-title" onClick={(e) => e.stopPropagation()}><div className="eyebrow">{(!assignmentId && quizBank[selected || ""]) ? "Мини-тест" : role === "teacher" ? "Проверка задания" : "Задание открыто"}</div><h3 id="pt-assignment-title">{selected}</h3>{structuredUser && assignmentId ? <><p>{selectedAssignment?.text}</p><AssignmentWork key={assignmentId} user={structuredUser} id={assignmentId}/><div className="modal-buttons"><button className="secondary" onClick={() => { setSelected(null); setAssignmentId(undefined); }}>Закрыть</button></div></> : <>{role === "teacher" && !(!assignmentId && quizBank[selected || ""]) && <div className="assignment-details"><b>Условие задания</b><p>{selectedAssignment?.text || "Описание задания не указано."}</p><span>Тема: {(selectedAssignment as typeof items[number] & {topic?: string})?.topic || "—"}</span><span>Дедлайн: {items.find(item => item.title === selected)?.due || "Без дедлайна"}</span><span>Максимум: {(selectedAssignment as typeof items[number] & {maxScore?: number})?.maxScore || 10} баллов</span>{getFileUrl(selectedAssignment?.text || "") && <a href={getFileUrl(selectedAssignment?.text || "") || "#"} target="_blank" rel="noreferrer">📄 Открыть учебный файл</a>}</div>}{!assignmentId && selected === numericQuestion.title && role === "student" ? <div className="numeric-quiz"><p><b>{numericQuestion.prompt}</b></p><label className="answer-label">Ответ в м/с<input value={numericAnswer} onChange={e => { setNumericAnswer(e.target.value); setNumericFeedback(""); }} inputMode="decimal" placeholder="Например, 12" /></label><button className="primary" onClick={async () => { const result = gradeNumericAnswer(numericAnswer, numericQuestion.expected, { tolerance: numericQuestion.tolerance }); if (!result.correct) { setNumericFeedback(result.reason || "Ответ неверный. Попробуй ещё раз."); return; } try { await addDoc(collection(db, "attempts"), { assignment: selected, answer: result.actual, correct: true, user: auth.currentUser?.email || "ученик", createdAt: serverTimestamp() }); setStudentAttempts(current => [...current, { assignment: selected || undefined, answer: result.actual, correct: true }]); recordStudioActivity(studioAccount,"task",selected || "numeric"); setNumericFeedback("Верно! Ответ сохранён."); } catch { setNumericFeedback("Ответ правильный, но сохранить его не удалось. Проверьте вход в Firebase."); } }}>{numericFeedback ? "Проверить ещё раз" : "Проверить ответ"}</button>{numericFeedback && <div className={`answer-feedback ${numericFeedback.startsWith("Верно") ? "success" : "error"}`}>{numericFeedback}</div>}</div> : !assignmentId && quizBank[selected] && role === "student" ? <div className="quiz"><p><b>{quizQuestions[quizIndex]?.q || `Тест завершён: ${Math.round(quizScore / quizQuestions.length * 100)}%`}</b></p>{quizQuestions[quizIndex] && quizQuestions[quizIndex].a.map((answer, i) => <button className="quiz-option" key={answer} onClick={() => { const nextScore = quizScore + (i === quizQuestions[quizIndex].correct ? 1 : 0); setQuizScore(nextScore); if (quizIndex === quizQuestions.length - 1) saveQuizResult(nextScore); setQuizIndex(quizIndex + 1); }}>{answer}</button>)}</div> : <p>{role === "teacher" ? <>{(() => { const submissions = studentReviews.filter(review => review.assignment === selected); return submissions.length ? <div className="submission-list">{submissions.map((submission, index) => <div className="submission-details" key={`${submission.user || "student"}-${index}`}><b>Работа ученика: {submission.user || "Ученик"}</b><span>{submission.status || "Отправлено"}</span>{submission.fileUrl ? <a href={submission.fileUrl} target="_blank" rel="noreferrer">📎 {submission.fileName || "Открыть загруженное решение"}</a> : <span>Файл решения не прикреплён</span>}{submission.fileSize ? <small>{Math.round(submission.fileSize / 1024)} КБ · {submission.fileType || "файл"}</small> : null}{submission.comment && <small>Комментарий: {submission.comment}</small>}{submission.score && <small>Баллы: {submission.score}</small>}</div>)}</div> : <span>Решение ученика ещё не отправлено.</span>; })()}</> : "Откройте условие, решите задачу и прикрепите фото, Word или другой файл решения."}</p>}{role === "student" && assignmentId && <><div className="assignment-details"><p>{selectedAssignment?.text}</p>{getFileUrl(selectedAssignment?.text || "")?.startsWith("https://") && <a href={getFileUrl(selectedAssignment?.text || "")!} target="_blank" rel="noreferrer">Открыть файл задания</a>}</div>{studentReviews.filter(work => work.assignmentId === assignmentId).map((work, index) => <section className="push-assignment-review" key={index}><strong>{work.status}</strong>{work.score !== undefined && work.score !== "" && <p>Результат: {work.score}</p>}{work.comment && <p>Комментарий преподавателя: {work.comment}</p>}</section>)}</>}{role === "student" && (assignmentId || !quizBank[selected]) && <label className="solution-upload">📎 {solutionFile ? solutionFile.name : "Прикрепить решение"}<input type="file" accept=".doc,.docx,.pdf,image/*" onChange={e => setSolutionFile(e.target.files?.[0] || null)} /></label>}{role === "teacher" && statuses[selected] === "На проверке" && <div className="review-box">Решение ученика загружено и ждёт проверки.<br/><label>Результат проверки<select value={reviewStatus} onChange={e => setReviewStatus(e.target.value as "Проверено" | "Возвращено на доработку")}><option>Проверено</option><option>Возвращено на доработку</option></select></label><input value={reviewComment} onChange={e => setReviewComment(e.target.value)} placeholder="Комментарий преподавателя" /><input value={reviewScore} onChange={e => setReviewScore(e.target.value)} inputMode="numeric" placeholder="Баллы, например 8 из 10" /></div>}<div className="modal-buttons"><button className="secondary" onClick={() => { setSelected(null); setAssignmentId(undefined); }}>Закрыть</button>{(assignmentId || !quizBank[selected]) && <button className="primary" disabled={isSubmitting || (selectedAssignment as {status?:string}|undefined)?.status === "cancelled"} onClick={async () => { const nextStatus = role === "teacher" ? reviewStatus : "На проверке";
            setIsSubmitting(true);
            try {
              let solutionUrl = "";
              if (role === "student" && !demoMode) { const validationError = validateUpload(solutionFile); if (validationError) throw new Error(validationError); const body = new FormData(); body.append("file", solutionFile as File); body.append("upload_preset", "physics_homework"); const response = await fetch("https://api.cloudinary.com/v1_1/y3gl6xsx/raw/upload", { method: "POST", body }); const result = await response.json(); if (!response.ok || !result.secure_url) throw new Error(result.error?.message || "Файл не загрузился"); solutionUrl = result.secure_url; }
              const currentUser = auth.currentUser?.email || (role === "teacher" ? "teacher" : "student");
              const assignmentRecord = selectedAssignment as { id?: string; teacherId?: string } | undefined;
              if (!demoMode && (!assignmentRecord?.id || !assignmentRecord.teacherId || !auth.currentUser)) throw new Error("Не удалось определить задание. Обновите страницу.");
              const submission = { assignment: selected, assignmentId: assignmentRecord?.id, teacherId: assignmentRecord?.teacherId || (role === "teacher" ? auth.currentUser?.uid : undefined), assignmentText: selectedAssignment?.text || "", status: nextStatus as import("@/lib/models").AssignmentStatus, fileUrl: solutionUrl, fileName: solutionFile?.name || "", fileType: solutionFile?.type || "", fileSize: solutionFile?.size || 0, user: currentUser, userId: auth.currentUser?.uid || undefined, reviewedBy: role === "teacher" ? "Егор" : null, comment: role === "teacher" ? reviewComment : "", score: role === "teacher" ? reviewScore : "", createdAt: serverTimestamp() };
              let saved: {id:string};
              if (demoMode) saved = { id: `demo-${Date.now()}` };
              else if (role === "teacher") { const candidates = studentReviews.filter(work => work.assignmentId === assignmentRecord?.id); if (candidates.length !== 1) throw new Error("Выберите работу в профиле конкретного ученика."); const work = candidates[0] as typeof candidates[number] & {id?:string}; if (!work.id) throw new Error("Работа не найдена."); saved = await accountRequest("/api/homework", {action:"review",submissionId:work.id,status:reviewStatus,score:reviewScore,comment:reviewComment}); }
              else saved = { id: await createPlatformSubmission(db, submission) };
              if (role === "student") recordStudioActivity(studioAccount,"submission",saved.id);
              setStudentReviews(current => [...current, { ...submission, id: saved.id, createdAt: new Date().toISOString() }]);
              setStatuses(current => ({...current, [assignmentRecord?.id || selected]: nextStatus}));
              setSolutionFile(null); setReviewComment(""); setReviewScore(""); setReviewStatus("Проверено"); setSelected(null); setAssignmentId(undefined); setNotice({ message: role === "teacher" ? "Работа проверена и сохранена" : `Решение отправлено (№ ${saved.id.slice(0, 6)})`, tone: "success" });
            } catch (error) { setNotice({ message: error instanceof Error ? error.message : role === "student" ? "Не удалось сохранить работу. Файл и статус не были отправлены." : "Не удалось сохранить проверку. Повторите попытку.", tone: "error" }); }
            finally { setIsSubmitting(false); }
          }}> {isSubmitting ? "Сохраняем…" : role === "teacher" ? "Сохранить оценку" : "Отправить решение"}</button>}</div></>}</div></div>}
    </div>
  );
}
