import type { GameResult } from "@pixel-voice-chess/shared";
import { copyText } from "../../utils/clipboard";
import { useLocaleText } from "../../hooks/useLocaleText";
import styles from "./GameOverDialog.module.css";

interface GameOverDialogProps {
  result: GameResult;
  pgn: string;
  fen: string;
  onRestart(invert: boolean): void;
  onMenu(): void;
}

const reasonLabels: Record<
  "it" | "en",
  Record<GameResult["reason"], string>
> = {
  it: {
    checkmate: "Scacco matto",
    stalemate: "Stallo",
    threefold_repetition: "Triplice ripetizione",
    fifty_move_rule: "Regola delle cinquanta mosse",
    insufficient_material: "Materiale insufficiente",
    agreement: "Patta d'accordo",
    resignation: "Abbandono",
    timeout: "Tempo esaurito",
    aborted: "Partita annullata"
  },
  en: {
    checkmate: "Checkmate",
    stalemate: "Stalemate",
    threefold_repetition: "Threefold repetition",
    fifty_move_rule: "Fifty-move rule",
    insufficient_material: "Insufficient material",
    agreement: "Draw by agreement",
    resignation: "Resignation",
    timeout: "Time expired",
    aborted: "Game aborted"
  }
};

function downloadPgn(pgn: string): void {
  const blob = new Blob([pgn], { type: "application/x-chess-pgn;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `pixel-voice-chess-${new Date().toISOString().slice(0, 10)}.pgn`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function GameOverDialog({
  result,
  pgn,
  fen,
  onRestart,
  onMenu
}: GameOverDialogProps): React.JSX.Element {
  const l = useLocaleText();
  const language = l("it", "en") === "en" ? "en" : "it";
  const title =
    result.winner === "white"
      ? l("Vince il Bianco", "White wins")
      : result.winner === "black"
        ? l("Vince il Nero", "Black wins")
        : l("Patta", "Draw");
  return (
    <div className={styles.backdrop}>
      <section
        className={`${styles.dialog} pixel-panel`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-over-title"
      >
        <span>{l("PARTITA CONCLUSA", "GAME OVER")} · {result.outcome}</span>
        <h2 id="game-over-title">{title}</h2>
        <p>{reasonLabels[language][result.reason]}</p>
        <div className={styles.export}>
          <button
            className="pixel-button"
            type="button"
            onClick={() => void copyText(pgn)}
          >
            {l("Copia PGN", "Copy PGN")}
          </button>
          <button className="pixel-button" type="button" onClick={() => downloadPgn(pgn)}>
            {l("Scarica PGN", "Download PGN")}
          </button>
          <button
            className="pixel-button"
            type="button"
            onClick={() => void copyText(fen)}
          >
            {l("Copia FEN", "Copy FEN")}
          </button>
        </div>
        <div className={styles.actions}>
          <button className="pixel-button" type="button" onClick={onMenu}>
            Menu
          </button>
          <button className="pixel-button" type="button" onClick={() => onRestart(true)}>
            {l("Colori invertiti", "Swap colors")}
          </button>
          <button
            className="pixel-button"
            data-variant="primary"
            type="button"
            onClick={() => onRestart(false)}
          >
            {l("Rivincita", "Rematch")}
          </button>
        </div>
      </section>
    </div>
  );
}
