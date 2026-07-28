import {
  Chess,
  type Color,
  type PieceSymbol,
  type Square
} from "chess.js";
import type {
  ExplanationProvider,
  MoveExplanation,
  MoveExplanationInput,
  MoveQuality
} from "./ExplanationProvider";

const pieceValues: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0
};

interface SideFeatures {
  material: number;
  development: number;
  mobility: number;
  doubledPawns: number;
  isolatedPawns: number;
  passedPawns: number;
  hangingPieces: number;
  hangingValue: number;
  kingPressure: number;
  castled: boolean;
}

interface PositionFeatures {
  white: SideFeatures;
  black: SideFeatures;
  centerOccupancy: number;
  sideToMoveInCheck: boolean;
  checkmate: boolean;
}

function opposite(color: Color): Color {
  return color === "w" ? "b" : "w";
}

function squareCoordinates(square: Square): { file: number; rank: number } {
  return {
    file: square.charCodeAt(0) - 97,
    rank: Number(square[1])
  };
}

function squareAt(file: number, rank: number): Square | null {
  if (file < 0 || file > 7 || rank < 1 || rank > 8) return null;
  return `${String.fromCharCode(97 + file)}${rank}` as Square;
}

function mobilityFor(fen: string, color: Color): number {
  const fields = fen.split(" ");
  fields[1] = color;
  fields[3] = "-";
  try {
    return new Chess(fields.join(" ")).moves().length;
  } catch {
    return 0;
  }
}

function features(fen: string): PositionFeatures {
  const chess = new Chess(fen);
  const pieces = chess.board().flat().filter((piece) => piece !== null);
  let centerOccupancy = 0;

  for (const piece of pieces) {
    if (["d4", "e4", "d5", "e5"].includes(piece.square)) {
      centerOccupancy += piece.color === "w" ? 1 : -1;
    }
  }

  const side = (color: Color): SideFeatures => {
    const own = pieces.filter((piece) => piece.color === color);
    const enemy = pieces.filter((piece) => piece.color !== color);
    const pawns = own.filter((piece) => piece.type === "p");
    const enemyPawns = enemy.filter((piece) => piece.type === "p");
    const pawnFiles = Array.from({ length: 8 }, () => 0);

    for (const pawn of pawns) {
      const file = squareCoordinates(pawn.square).file;
      pawnFiles[file] = (pawnFiles[file] ?? 0) + 1;
    }

    const doubledPawns = pawnFiles.reduce(
      (total, count) => total + Math.max(0, count - 1),
      0
    );
    const isolatedPawns = pawns.filter((pawn) => {
      const { file } = squareCoordinates(pawn.square);
      return (pawnFiles[file - 1] ?? 0) === 0 && (pawnFiles[file + 1] ?? 0) === 0;
    }).length;
    const passedPawns = pawns.filter((pawn) => {
      const current = squareCoordinates(pawn.square);
      return !enemyPawns.some((enemyPawn) => {
        const target = squareCoordinates(enemyPawn.square);
        const blocksFile = Math.abs(target.file - current.file) <= 1;
        const liesAhead =
          color === "w" ? target.rank > current.rank : target.rank < current.rank;
        return blocksFile && liesAhead;
      });
    }).length;

    let hangingPieces = 0;
    let hangingValue = 0;
    for (const piece of own) {
      if (piece.type === "k") continue;
      const attacked = chess.isAttacked(piece.square, opposite(color));
      const defended = chess.isAttacked(piece.square, color);
      if (attacked && !defended) {
        hangingPieces += 1;
        hangingValue += pieceValues[piece.type];
      }
    }

    const king = own.find((piece) => piece.type === "k");
    let kingPressure = 0;
    if (king) {
      const origin = squareCoordinates(king.square);
      for (let fileDelta = -1; fileDelta <= 1; fileDelta += 1) {
        for (let rankDelta = -1; rankDelta <= 1; rankDelta += 1) {
          if (fileDelta === 0 && rankDelta === 0) continue;
          const target = squareAt(
            origin.file + fileDelta,
            origin.rank + rankDelta
          );
          if (target && chess.isAttacked(target, opposite(color))) {
            kingPressure += 1;
          }
        }
      }
    }

    const starting =
      color === "w"
        ? new Set(["b1", "g1", "c1", "f1"])
        : new Set(["b8", "g8", "c8", "f8"]);
    const development = own.filter(
      (piece) =>
        (piece.type === "n" || piece.type === "b") &&
        !starting.has(piece.square)
    ).length;

    return {
      material: own.reduce((total, piece) => total + pieceValues[piece.type], 0),
      development,
      mobility: mobilityFor(fen, color),
      doubledPawns,
      isolatedPawns,
      passedPawns,
      hangingPieces,
      hangingValue,
      kingPressure,
      castled:
        king?.square === (color === "w" ? "g1" : "g8") ||
        king?.square === (color === "w" ? "c1" : "c8")
    };
  };

  return {
    white: side("w"),
    black: side("b"),
    centerOccupancy,
    sideToMoveInCheck: chess.inCheck(),
    checkmate: chess.isCheckmate()
  };
}

function primaryLine(input: MoveExplanationInput): {
  depth: number;
  pv: string[];
} {
  if ("bestMove" in input.engineResult) {
    return {
      depth: input.engineResult.depth,
      pv: input.engineResult.principalVariation
    };
  }
  return {
    depth: input.engineResult.depth,
    pv: input.engineResult.lines[0]?.moves ?? []
  };
}

function qualityFromDelta(
  delta: number | null,
  actor: "player" | "engine",
  moverIsWhite: boolean
): MoveQuality {
  if (delta === null) return actor === "engine" ? "best" : "good";
  const loss = moverIsWhite ? Math.max(0, -delta) : Math.max(0, delta);
  if (loss < 20) return actor === "engine" ? "best" : "good";
  if (loss < 70) return "inaccuracy";
  if (loss < 180) return "mistake";
  return "blunder";
}

function localized(
  language: MoveExplanationInput["language"],
  italian: string,
  english: string
): string {
  return language === "it" ? italian : english;
}

export class LocalExplanationProvider implements ExplanationProvider {
  async explainMove(input: MoveExplanationInput): Promise<MoveExplanation> {
    const before = features(input.beforeFen);
    const after = features(input.afterFen);
    const delta =
      input.evaluationBefore === null || input.evaluationAfter === null
        ? null
        : input.evaluationAfter - input.evaluationBefore;
    const { depth, pv } = primaryLine(input);
    const moverIsWhite = new Chess(input.beforeFen).turn() === "w";
    const quality = qualityFromDelta(delta, input.actor, moverIsWhite);
    const moverBefore = moverIsWhite ? before.white : before.black;
    const moverAfter = moverIsWhite ? after.white : after.black;
    const opponentBefore = moverIsWhite ? before.black : before.white;
    const opponentAfter = moverIsWhite ? after.black : after.white;
    const details: string[] = [];

    const materialBefore = before.white.material - before.black.material;
    const materialAfter = after.white.material - after.black.material;
    const moverMaterialChange =
      (materialAfter - materialBefore) * (moverIsWhite ? 1 : -1);
    const centerDelta =
      (after.centerOccupancy - before.centerOccupancy) *
      (moverIsWhite ? 1 : -1);

    if (after.checkmate) {
      details.push(localized(
        input.language,
        "La mossa conclude forzatamente la partita con scacco matto.",
        "The move ends the game by checkmate."
      ));
    } else if (after.sideToMoveInCheck) {
      details.push(localized(
        input.language,
        "La mossa dà scacco e costringe l'avversario a rispondere.",
        "The move gives check and forces a reply."
      ));
    }

    if (moverMaterialChange >= 100) {
      details.push(localized(
        input.language,
        `La sequenza guadagna circa ${Math.round(moverMaterialChange / 100)} punto/i di materiale.`,
        `The sequence gains roughly ${Math.round(moverMaterialChange / 100)} material point(s).`
      ));
    } else if (moverMaterialChange <= -100) {
      details.push(localized(
        input.language,
        `La posizione perde circa ${Math.round(Math.abs(moverMaterialChange) / 100)} punto/i di materiale.`,
        `The position loses roughly ${Math.round(Math.abs(moverMaterialChange) / 100)} material point(s).`
      ));
    }

    if (moverAfter.development > moverBefore.development) {
      details.push(localized(
        input.language,
        "La mossa sviluppa un pezzo leggero e ne migliora probabilmente l'attività.",
        "The move develops a minor piece and probably improves its activity."
      ));
    }
    if (!moverBefore.castled && moverAfter.castled) {
      details.push(localized(
        input.language,
        "L'arrocco mette il re al riparo e collega più rapidamente le torri.",
        "Castling shelters the king and helps connect the rooks."
      ));
    } else if (moverAfter.kingPressure < moverBefore.kingPressure) {
      details.push(localized(
        input.language,
        "La pressione misurata attorno al re diminuisce; la sicurezza del re sembra migliorare.",
        "Measured pressure around the king falls, so king safety appears to improve."
      ));
    }
    if (centerDelta > 0) {
      details.push(localized(
        input.language,
        "La mossa aumenta probabilmente la presenza sulle case centrali.",
        "The move probably increases central influence."
      ));
    }
    if (moverAfter.mobility >= moverBefore.mobility + 4) {
      details.push(localized(
        input.language,
        "Il numero di mosse legali disponibili aumenta, segnale di maggiore attività dei pezzi.",
        "The number of available legal moves rises, indicating greater piece activity."
      ));
    }

    const pawnWeaknessBefore =
      moverBefore.doubledPawns + moverBefore.isolatedPawns;
    const pawnWeaknessAfter =
      moverAfter.doubledPawns + moverAfter.isolatedPawns;
    if (pawnWeaknessAfter < pawnWeaknessBefore) {
      details.push(localized(
        input.language,
        "La struttura pedonale presenta meno pedoni doppiati o isolati.",
        "The pawn structure contains fewer doubled or isolated pawns."
      ));
    } else if (pawnWeaknessAfter > pawnWeaknessBefore) {
      details.push(localized(
        input.language,
        "La mossa crea probabilmente una debolezza strutturale: aumenta il numero di pedoni doppiati o isolati.",
        "The move probably creates a structural weakness by increasing doubled or isolated pawns."
      ));
    }
    if (moverAfter.passedPawns > moverBefore.passedPawns) {
      details.push(localized(
        input.language,
        "La nuova struttura crea un pedone passato potenzialmente pericoloso.",
        "The new structure creates a potentially dangerous passed pawn."
      ));
    }

    if (opponentAfter.hangingValue > opponentBefore.hangingValue) {
      details.push(localized(
        input.language,
        `La mossa lascia sotto attacco e senza difesa circa ${Math.round(opponentAfter.hangingValue / 100)} punto/i di materiale avversario.`,
        `The move leaves roughly ${Math.round(opponentAfter.hangingValue / 100)} opposing material point(s) attacked and undefended.`
      ));
    }
    if (moverAfter.hangingValue > moverBefore.hangingValue) {
      details.push(localized(
        input.language,
        `Attenzione: l'euristica rileva ${moverAfter.hangingPieces} pezzo/i propri attaccati e non protetti.`,
        `Caution: the heuristic detects ${moverAfter.hangingPieces} own piece(s) attacked and undefended.`
      ));
    }

    if (pv.length > 1) {
      details.push(localized(
        input.language,
        `La continuazione principale del motore inizia con ${pv.slice(0, 5).join(" ")}.`,
        `The engine's main continuation starts ${pv.slice(0, 5).join(" ")}.`
      ));
    }
    if (details.length === 0) {
      details.push(localized(
        input.language,
        "La ragione principale sembra essere il miglioramento coordinato dei pezzi secondo la variante calcolata.",
        "The main reason seems to be improved piece coordination in the calculated line."
      ));
    }

    const evaluationText =
      input.evaluationAfter === null
        ? localized(
            input.language,
            "senza una valutazione numerica stabile",
            "without a stable numeric evaluation"
          )
        : localized(
            input.language,
            `con valutazione circa ${(input.evaluationAfter / 100).toFixed(2)}`,
            `at roughly ${(input.evaluationAfter / 100).toFixed(2)}`
          );
    const summary = localized(
      input.language,
      `Secondo l'analisi del motore a profondità ${depth}, ${input.moveSan} è ${evaluationText}.`,
      `According to the engine at depth ${depth}, ${input.moveSan} is evaluated ${evaluationText}.`
    );

    return {
      title: localized(
        input.language,
        `Perché ${input.moveSan}?`,
        `Why ${input.moveSan}?`
      ),
      summary,
      details,
      quality,
      evaluationDelta: delta,
      depth,
      principalVariation: pv
    };
  }
}

export function scoreToCentipawns(
  score: { type: "cp" | "mate"; value: number } | null
): number | null {
  if (!score) return null;
  if (score.type === "cp") return score.value;
  return (
    Math.sign(score.value || 1) *
    (100_000 - Math.min(99, Math.abs(score.value)) * 1_000)
  );
}
