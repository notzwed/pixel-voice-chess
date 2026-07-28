import type { Color } from "chess.js";
import { PixelPiece } from "./PixelPiece";
import { useLocaleText } from "../../hooks/useLocaleText";
import styles from "./PromotionDialog.module.css";

interface PromotionDialogProps {
  color: Color;
  options: Array<"q" | "r" | "b" | "n">;
  onChoose(piece: "q" | "r" | "b" | "n"): void;
  onCancel(): void;
}

const names = {
  it: { q: "Donna", r: "Torre", b: "Alfiere", n: "Cavallo" },
  en: { q: "Queen", r: "Rook", b: "Bishop", n: "Knight" }
} as const;

export function PromotionDialog({
  color,
  options,
  onChoose,
  onCancel
}: PromotionDialogProps): React.JSX.Element {
  const l = useLocaleText();
  const pieceNames = l("it", "en") === "en" ? names.en : names.it;
  return (
    <div className={styles.backdrop} role="presentation" onMouseDown={onCancel}>
      <section
        className={`${styles.dialog} pixel-panel`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="promotion-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id="promotion-title">{l("Promuovi il pedone", "Promote the pawn")}</h2>
        <div className={styles.options}>
          {options.map((piece) => (
            <button
              key={piece}
              type="button"
              className={styles.option}
              onClick={() => onChoose(piece)}
              aria-label={`${l("Promuovi a", "Promote to")} ${pieceNames[piece]}`}
            >
              <PixelPiece type={piece} color={color} />
              <span>{pieceNames[piece]}</span>
            </button>
          ))}
        </div>
        <button className="pixel-button" type="button" onClick={onCancel}>
          {l("Annulla", "Cancel")}
        </button>
      </section>
    </div>
  );
}
