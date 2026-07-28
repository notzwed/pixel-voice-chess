import type { Color, PieceSymbol } from "chess.js";
import styles from "./PixelPiece.module.css";

interface PixelPieceProps {
  type: PieceSymbol;
  color: Color;
}

const pieceNames: Record<PieceSymbol, string> = {
  p: "pedone",
  n: "cavallo",
  b: "alfiere",
  r: "torre",
  q: "donna",
  k: "re"
};

function PieceShape({ type }: { type: PieceSymbol }): React.JSX.Element {
  switch (type) {
    case "p":
      return (
        <>
          <rect className={styles.outline} x="12" y="5" width="8" height="8" />
          <rect className={styles.body} x="14" y="7" width="4" height="4" />
          <rect className={styles.outline} x="10" y="13" width="12" height="8" />
          <rect className={styles.body} x="12" y="13" width="8" height="6" />
          <rect className={styles.outline} x="7" y="21" width="18" height="6" />
          <rect className={styles.body} x="9" y="21" width="14" height="4" />
        </>
      );
    case "n":
      return (
        <>
          <rect className={styles.outline} x="11" y="4" width="10" height="4" />
          <rect className={styles.outline} x="8" y="7" width="15" height="6" />
          <rect className={styles.outline} x="6" y="11" width="15" height="10" />
          <rect className={styles.body} x="10" y="8" width="9" height="3" />
          <rect className={styles.body} x="8" y="12" width="9" height="7" />
          <rect className={styles.eye} x="16" y="8" width="3" height="3" />
          <rect className={styles.outline} x="8" y="19" width="14" height="5" />
          <rect className={styles.outline} x="6" y="24" width="19" height="4" />
          <rect className={styles.body} x="9" y="24" width="13" height="2" />
        </>
      );
    case "b":
      return (
        <>
          <rect className={styles.outline} x="14" y="3" width="4" height="4" />
          <rect className={styles.outline} x="10" y="6" width="12" height="12" />
          <rect className={styles.body} x="12" y="8" width="8" height="8" />
          <rect className={styles.cut} x="16" y="6" width="3" height="8" />
          <rect className={styles.outline} x="9" y="17" width="14" height="7" />
          <rect className={styles.body} x="11" y="18" width="10" height="4" />
          <rect className={styles.outline} x="6" y="24" width="20" height="4" />
          <rect className={styles.body} x="9" y="24" width="14" height="2" />
        </>
      );
    case "r":
      return (
        <>
          <rect className={styles.outline} x="6" y="4" width="20" height="7" />
          <rect className={styles.cut} x="10" y="4" width="3" height="4" />
          <rect className={styles.cut} x="19" y="4" width="3" height="4" />
          <rect className={styles.body} x="8" y="8" width="16" height="2" />
          <rect className={styles.outline} x="9" y="11" width="14" height="13" />
          <rect className={styles.body} x="12" y="12" width="8" height="11" />
          <rect className={styles.outline} x="6" y="23" width="20" height="5" />
          <rect className={styles.body} x="9" y="24" width="14" height="2" />
        </>
      );
    case "q":
      return (
        <>
          <rect className={styles.outline} x="5" y="4" width="5" height="5" />
          <rect className={styles.outline} x="14" y="2" width="5" height="5" />
          <rect className={styles.outline} x="23" y="4" width="5" height="5" />
          <rect className={styles.outline} x="7" y="8" width="19" height="13" />
          <rect className={styles.body} x="10" y="9" width="13" height="10" />
          <rect className={styles.cut} x="14" y="9" width="4" height="4" />
          <rect className={styles.outline} x="8" y="20" width="17" height="5" />
          <rect className={styles.outline} x="5" y="25" width="23" height="4" />
          <rect className={styles.body} x="9" y="25" width="15" height="2" />
        </>
      );
    case "k":
      return (
        <>
          <rect className={styles.outline} x="14" y="1" width="4" height="9" />
          <rect className={styles.outline} x="11" y="4" width="10" height="4" />
          <rect className={styles.outline} x="8" y="9" width="16" height="13" />
          <rect className={styles.body} x="11" y="11" width="10" height="9" />
          <rect className={styles.outline} x="9" y="21" width="14" height="5" />
          <rect className={styles.outline} x="5" y="26" width="22" height="4" />
          <rect className={styles.body} x="9" y="26" width="14" height="2" />
        </>
      );
  }
}

export function PixelPiece({ type, color }: PixelPieceProps): React.JSX.Element {
  return (
    <svg
      className={styles.piece}
      data-color={color === "w" ? "white" : "black"}
      viewBox="0 0 32 32"
      role="img"
      aria-label={`${pieceNames[type]} ${color === "w" ? "bianco" : "nero"}`}
      shapeRendering="crispEdges"
    >
      <PieceShape type={type} />
    </svg>
  );
}
