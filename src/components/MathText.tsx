import katex from "katex";
import "katex/dist/katex.min.css";
import styles from "./QuestionTrainer.module.css";

export function MathText({ text }: { text: string }) {
  const chunks = text.split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g);
  return <>{chunks.map((chunk, index) => {
    if (!chunk.startsWith("$") || !chunk.endsWith("$")) return <span key={index}>{chunk}</span>;
    const display = chunk.startsWith("$$");
    const latex = chunk.slice(display ? 2 : 1, display ? -2 : -1);
    try {
      const html = katex.renderToString(latex, { displayMode: display, throwOnError: true, trust: false, strict: "error", maxExpand: 200, maxSize: 12, output: "htmlAndMathml" });
      return <span key={index} className={display ? styles.displayMath : styles.math} dangerouslySetInnerHTML={{ __html: html }} />;
    } catch {
      return <span key={index} className={styles.mathError} title="Формула требует проверки">{chunk}</span>;
    }
  })}</>;
}
