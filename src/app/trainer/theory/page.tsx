import type { Metadata } from "next";
import TheoryTrainer from "@/components/theory/TheoryTrainer";

export const metadata: Metadata = {
  title: "Тренажёр утверждений №18 · Physics Tutor",
  description: "Теория ЕГЭ по физике, задания №18, блиц и интервальное повторение.",
};

export default function TheoryPage() {
  return <TheoryTrainer />;
}
