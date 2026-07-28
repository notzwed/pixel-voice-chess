import type { EngineAnalysis } from "../../engine/types";
import type { MoveExplanation } from "../../analysis/ExplanationProvider";
import { PixelIcon } from "../ui/PixelIcon";
import { useLocaleText } from "../../hooks/useLocaleText";
import styles from "./AnalysisPanel.module.css";

interface AnalysisPanelProps {
  analysis: EngineAnalysis | null;
  explanation: MoveExplanation | null;
  loading: boolean;
  assistedMode: boolean;
  explanationsEnabled: boolean;
  onAnalyze(): void;
  onExplain(): void;
  onExplainPlayer(): void;
  onBestMove(): void;
}

function scoreText(score: { type: "cp" | "mate"; value: number }): string {
  return score.type === "mate"
    ? `M${Math.abs(score.value)}${score.value < 0 ? " −" : ""}`
    : `${score.value >= 0 ? "+" : ""}${(score.value / 100).toFixed(2)}`;
}

function advantagePercent(analysis: EngineAnalysis | null): number {
  const score = analysis?.lines[0]?.score;
  if (!score) return 50;
  if (score.type === "mate") return score.value > 0 ? 98 : 2;
  return Math.max(3, Math.min(97, 50 + score.value / 20));
}

export function AnalysisPanel({
  analysis,
  explanation,
  loading,
  assistedMode,
  explanationsEnabled,
  onAnalyze,
  onExplain,
  onExplainPlayer,
  onBestMove
}: AnalysisPanelProps): React.JSX.Element {
  const l = useLocaleText();
  const primary = analysis?.lines[0];
  return (
    <section className={styles.panel} aria-labelledby="analysis-title">
      <header>
        <div>
          <PixelIcon name="analysis" size={20} />
          <h2 id="analysis-title">{l("Analisi", "Analysis")}</h2>
        </div>
        <span>{loading ? l("Calcolo…", "Calculating…") : primary ? `Depth ${primary.depth}` : l("Pronta", "Ready")}</span>
      </header>
      <div className={styles.eval}>
        <strong>{primary ? scoreText(primary.score) : "—"}</strong>
        <div className={styles.bar} aria-label={l("Barra del vantaggio", "Advantage bar")}>
          <span style={{ width: `${advantagePercent(analysis)}%` }} />
        </div>
      </div>
      {analysis && assistedMode && (
        <ol className={styles.lines}>
          {analysis.lines.slice(0, 3).map((line) => (
            <li key={line.rank}>
              <span>{scoreText(line.score)}</span>
              <code>{line.moves.slice(0, 7).join(" ")}</code>
            </li>
          ))}
        </ol>
      )}
      {explanation && explanationsEnabled && (
        <div className={styles.explanation} aria-live="polite">
          <div>
            <strong>{explanation.title}</strong>
            <span data-quality={explanation.quality}>{explanation.quality}</span>
          </div>
          <p>{explanation.summary}</p>
          <ul>
            {explanation.details.map((detail) => <li key={detail}>{detail}</li>)}
          </ul>
        </div>
      )}
      <div className={styles.actions}>
        {assistedMode && (
          <button className="pixel-button" type="button" onClick={onAnalyze} disabled={loading}>
            {l("Mostra analisi", "Show analysis")}
          </button>
        )}
        {explanationsEnabled && (
          <>
            <button className="pixel-button" type="button" onClick={onExplain} disabled={loading}>
              {l("Spiega", "Explain")}
            </button>
            <button className="pixel-button" type="button" onClick={onExplainPlayer} disabled={loading}>
              {l("Ho fatto un errore?", "Did I make a mistake?")}
            </button>
          </>
        )}
        {assistedMode && (
          <button
            className="pixel-button"
            data-variant="primary"
            type="button"
            onClick={onBestMove}
            disabled={loading}
          >
            {l("Mossa migliore", "Best move")}
          </button>
        )}
      </div>
    </section>
  );
}
