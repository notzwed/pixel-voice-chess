import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent
} from "react";
import { Chess, type Piece, type Square } from "chess.js";
import { PixelPiece } from "./PixelPiece";
import { useLocaleText } from "../../hooks/useLocaleText";
import styles from "./GameBoard.module.css";

const files = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
const ranks = ["1", "2", "3", "4", "5", "6", "7", "8"] as const;

export interface BoardMoveRequest {
  from: Square;
  to: Square;
  promotion?: "q" | "r" | "b" | "n";
}

interface LastMove {
  from: string;
  to: string;
  captured?: boolean;
}

interface GameBoardProps {
  fen: string;
  orientation: "white" | "black";
  playerColor?: "white" | "black" | null;
  lastMove?: LastMove | null;
  disabled?: boolean;
  showCoordinates?: boolean;
  onMove(move: BoardMoveRequest): void;
  onPromotionRequired?(
    move: Omit<BoardMoveRequest, "promotion">,
    options: Array<"q" | "r" | "b" | "n">
  ): void;
}

interface DragState {
  source: Square;
  piece: Piece;
  x: number;
  y: number;
  moved: boolean;
}

function squareName(
  square: Square,
  piece: Piece | null,
  language: "it" | "en"
): string {
  if (!piece) {
    return language === "it" ? `Casella ${square}, vuota` : `Square ${square}, empty`;
  }
  const names = language === "it"
    ? { p: "pedone", n: "cavallo", b: "alfiere", r: "torre", q: "donna", k: "re" }
    : { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
  const color = language === "it"
    ? piece.color === "w" ? "bianco" : "nero"
    : piece.color === "w" ? "white" : "black";
  return language === "it"
    ? `Casella ${square}, ${names[piece.type]} ${color}`
    : `Square ${square}, ${color} ${names[piece.type]}`;
}

export function GameBoard({
  fen,
  orientation,
  playerColor = null,
  lastMove = null,
  disabled = false,
  showCoordinates = true,
  onMove,
  onPromotionRequired
}: GameBoardProps): React.JSX.Element {
  const l = useLocaleText();
  const language = l("it", "en") === "en" ? "en" : "it";
  const chess = useMemo(() => new Chess(fen), [fen]);
  const [selected, setSelected] = useState<Square | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const suppressClick = useRef(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const orderedFiles = orientation === "white" ? files : [...files].reverse();
  const orderedRanks = orientation === "white" ? [...ranks].reverse() : ranks;
  const legalMoves = useMemo(
    () => (selected ? chess.moves({ square: selected, verbose: true }) : []),
    [chess, selected]
  );
  const legalTargets = new Set(legalMoves.map((move) => move.to));

  useEffect(() => {
    setSelected(null);
    setDrag(null);
  }, [fen]);

  const canSelect = (square: Square): boolean => {
    if (disabled) return false;
    const piece = chess.get(square);
    if (!piece || piece.color !== chess.turn()) return false;
    if (!playerColor) return true;
    return piece.color === (playerColor === "white" ? "w" : "b");
  };

  const attemptMove = (from: Square, to: Square): void => {
    const matching = chess
      .moves({ square: from, verbose: true })
      .filter((move) => move.to === to);
    if (matching.length === 0) {
      if (canSelect(to)) setSelected(to);
      else setSelected(null);
      return;
    }
    const promotions = matching
      .map((move) => move.promotion)
      .filter((piece): piece is "q" | "r" | "b" | "n" => Boolean(piece));
    if (promotions.length > 0 && onPromotionRequired) {
      onPromotionRequired({ from, to }, [...new Set(promotions)]);
    } else {
      onMove({ from, to, ...(promotions[0] ? { promotion: promotions[0] } : {}) });
    }
    setSelected(null);
  };

  const handleSquareClick = (square: Square): void => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (selected) {
      attemptMove(selected, square);
      return;
    }
    if (canSelect(square)) setSelected(square);
  };

  const handlePointerDown = (
    event: PointerEvent<HTMLButtonElement>,
    square: Square
  ): void => {
    const piece = chess.get(square);
    if (!piece || !canSelect(square) || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelected(square);
    setDrag({
      source: square,
      piece,
      x: event.clientX,
      y: event.clientY,
      moved: false
    });
  };

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>): void => {
    setDrag((current) => {
      if (!current) return null;
      const distance = Math.hypot(event.clientX - current.x, event.clientY - current.y);
      return {
        ...current,
        x: event.clientX,
        y: event.clientY,
        moved: current.moved || distance > 7
      };
    });
  };

  const handlePointerUp = (event: PointerEvent<HTMLButtonElement>): void => {
    if (!drag) return;
    const target = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-square]")
      ?.dataset.square as Square | undefined;
    if (drag.moved) {
      suppressClick.current = true;
      if (target) attemptMove(drag.source, target);
    }
    setDrag(null);
  };

  const handleKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    square: Square
  ): void => {
    const directions: Partial<Record<string, [number, number]>> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1]
    };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    const fileIndex = orderedFiles.indexOf(square[0] as (typeof files)[number]);
    const rankIndex = orderedRanks.indexOf(square[1] as (typeof ranks)[number]);
    const nextFile = orderedFiles[fileIndex + direction[0]];
    const nextRank = orderedRanks[rankIndex + direction[1]];
    if (!nextFile || !nextRank) return;
    boardRef.current
      ?.querySelector<HTMLButtonElement>(`[data-square="${nextFile}${nextRank}"]`)
      ?.focus();
  };

  const checkedKing = (() => {
    if (!chess.inCheck()) return null;
    const color = chess.turn();
    return chess
      .board()
      .flat()
      .find((piece) => piece?.color === color && piece.type === "k")?.square;
  })();

  return (
    <div
      ref={boardRef}
      className={styles.board}
      data-orientation={orientation}
      aria-label={l("Scacchiera", "Chessboard")}
      role="grid"
    >
      {orderedRanks.flatMap((rank, rowIndex) =>
        orderedFiles.map((file, columnIndex) => {
          const square = `${file}${rank}` as Square;
          const piece = chess.get(square);
          const isLight = (files.indexOf(file) + ranks.indexOf(rank)) % 2 === 1;
          const isLast = lastMove?.from === square || lastMove?.to === square;
          const isLastCapture = Boolean(lastMove?.captured && lastMove.to === square);
          const isSelected = selected === square;
          const isLegal = legalTargets.has(square);
          const legalMove = legalMoves.find((move) => move.to === square);
          return (
            <button
              key={square}
              type="button"
              role="gridcell"
              data-square={square}
              data-light={String(isLight)}
              data-last={String(isLast)}
              data-last-capture={String(isLastCapture)}
              data-selected={String(isSelected)}
              data-legal={String(isLegal)}
              data-capture={String(Boolean(isLegal && legalMove?.isCapture()))}
              data-check={String(checkedKing === square)}
              className={styles.square}
              aria-label={squareName(square, piece ?? null, language)}
              aria-selected={isSelected}
              disabled={disabled && !piece}
              onClick={() => handleSquareClick(square)}
              onKeyDown={(event) => handleKeyDown(event, square)}
              onPointerDown={(event) => handlePointerDown(event, square)}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={() => setDrag(null)}
            >
              {piece && <PixelPiece type={piece.type} color={piece.color} />}
              {showCoordinates && columnIndex === 0 && (
                <span className={styles.rank}>{rank}</span>
              )}
              {showCoordinates && rowIndex === 7 && (
                <span className={styles.file}>{file}</span>
              )}
              {isLegal && <span className={styles.legalMarker} aria-hidden="true" />}
            </button>
          );
        })
      )}
      {drag?.moved && (
        <div
          className={styles.dragGhost}
          style={{ left: drag.x, top: drag.y }}
          aria-hidden="true"
        >
          <PixelPiece type={drag.piece.type} color={drag.piece.color} />
        </div>
      )}
    </div>
  );
}
