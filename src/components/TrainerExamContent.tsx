import type { TrainerQuestion } from "@/lib/trainer-bank";
import { MathText } from "./MathText";
import SourceScan from "./SourceScan";
import styles from "./TrainerExamContent.module.css";

export function TrainerExamContent({ question, hideOptions = false }: { question: TrainerQuestion; hideOptions?: boolean }) {
  const { options, table } = question.presentation ?? {};
  return <div className={styles.paper} data-exam-task={question.id}>
    <div className={styles.statement}>
      <span className={styles.number} aria-label={`Задание ${question.examNumber}`}>{question.examNumber}</span>
      <p><MathText text={question.prompt} /></p>
    </div>
    {question.assets.filter(asset => asset.role === "diagram").map(asset =>
      <figure className={styles.figure} key={asset.id}><SourceScan src={asset.url} alt={asset.alt} /></figure>)}
    {table && <table className={styles.table} aria-label="Данные задания">
      <thead><tr>{table.headings.map(heading => <th scope="col" key={heading}><MathText text={heading} /></th>)}</tr></thead>
      <tbody>{table.rows.map((row, index) => <tr key={index}>{row.map((cell, column) =>
        <td key={column}><MathText text={cell} /></td>)}</tr>)}</tbody>
    </table>}
    {!hideOptions && options && <ol className={styles.options}>{options.map(option => <li key={option}><MathText text={option} /></li>)}</ol>}
  </div>;
}
