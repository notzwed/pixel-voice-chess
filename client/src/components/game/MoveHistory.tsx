import { useLocaleText } from "../../hooks/useLocaleText";
import styles from "./MoveHistory.module.css";

interface HistoryMove {
  san: string;
  ply: number;
}

interface MoveHistoryProps {
  moves: readonly HistoryMove[];
  viewedPly: number | null;
  onViewPly(ply: number | null): void;
}

export function MoveHistory({
  moves,
  viewedPly,
  onViewPly
}: MoveHistoryProps): React.JSX.Element {
  const l = useLocaleText();
  const pairs: Array<{ number: number; white?: HistoryMove; black?: HistoryMove }> = [];
  for (const move of moves) {
    const index = Math.floor((move.ply - 1) / 2);
    const pair = pairs[index] ?? { number: index + 1 };
    if (move.ply % 2 === 1) pair.white = move;
    else pair.black = move;
    pairs[index] = pair;
  }

  return (
    <section className={styles.panel} aria-labelledby="history-title">
      <div className={styles.header}>
        <h2 id="history-title">{l("Cronologia", "Move history")}</h2>
        {viewedPly !== null && (
          <button type="button" onClick={() => onViewPly(null)}>
            {l("Torna alla diretta", "Return to live position")}
          </button>
        )}
      </div>
      <div className={styles.scroll} aria-label={l("Mosse in notazione SAN", "Moves in SAN notation")}>
        {pairs.length === 0 && <p className={styles.empty}>{l("La storia inizia qui.", "The game starts here.")}</p>}
        {pairs.map((pair) => (
          <div key={pair.number} className={styles.row}>
            <span>{pair.number}.</span>
            {pair.white ? (
              <button
                type="button"
                data-active={viewedPly === pair.white.ply}
                onClick={() => onViewPly(pair.white!.ply)}
              >
                {pair.white.san}
              </button>
            ) : (
              <span />
            )}
            {pair.black ? (
              <button
                type="button"
                data-active={viewedPly === pair.black.ply}
                onClick={() => onViewPly(pair.black!.ply)}
              >
                {pair.black.san}
              </button>
            ) : (
              <span />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
