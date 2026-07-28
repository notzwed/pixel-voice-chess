import { useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import { useNavigate } from "../router/Router";
import { loadBotConfig } from "../game/botConfig";
import { useSettings } from "../settings/SettingsContext";
import { useBotGame } from "../hooks/useBotGame";
import {
  GameBoard,
  type BoardMoveRequest
} from "../components/chess/GameBoard";
import { PromotionDialog } from "../components/chess/PromotionDialog";
import { MoveHistory } from "../components/game/MoveHistory";
import { VoiceControls } from "../components/voice/VoiceControls";
import { AnalysisPanel } from "../components/game/AnalysisPanel";
import { PlayerStrip } from "../components/game/PlayerStrip";
import { GameOverDialog } from "../components/game/GameOverDialog";
import { SettingsDialog } from "../components/settings/SettingsDialog";
import { PixelIcon } from "../components/ui/PixelIcon";
import { useGameAudio } from "../hooks/useGameAudio";
import { useLocaleText } from "../hooks/useLocaleText";
import { copyText } from "../utils/clipboard";
import styles from "./GamePage.module.css";

interface PendingPromotion {
  from: BoardMoveRequest["from"];
  to: BoardMoveRequest["to"];
  options: Array<"q" | "r" | "b" | "n">;
}

export function BotGamePage(): React.JSX.Element {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const l = useLocaleText();
  const config = useMemo(
    () => loadBotConfig(settings.stockfishLevel, settings.language),
    []
  );
  const game = useBotGame(config);
  const { state } = game;
  const playSound = useGameAudio();
  const [orientation, setOrientation] = useState<"white" | "black">(
    settings.preferredOrientation === "auto"
      ? state.playerColor
      : settings.preferredOrientation
  );
  const [pendingPromotion, setPendingPromotion] =
    useState<PendingPromotion | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [analysisOpen, setAnalysisOpen] = useState(true);
  const [moveError, setMoveError] = useState("");

  useEffect(() => {
    if (settings.preferredOrientation === "auto") setOrientation(state.playerColor);
  }, [settings.preferredOrientation, state.playerColor]);

  useEffect(() => {
    const move = state.records.at(-1);
    if (!move) return;
    const position = new Chess(move.fenAfter);
    if (position.inCheck()) playSound("check");
    else if (move.promotion) playSound("promotion");
    else if (move.san.startsWith("O-O")) playSound("castle");
    else playSound(move.captured ? "capture" : "move");
  }, [state.records.length]);

  useEffect(() => {
    if (state.result) playSound("gameOver");
  }, [state.result]);

  const submitMove = (uci: string): void => {
    const result = game.makePlayerMove(uci);
    if (!result.ok) {
      setMoveError(result.message);
    } else {
      setMoveError("");
      setPendingPromotion(null);
    }
  };

  const submitVoiceMove = (uci: string): void => {
    if (
      pendingPromotion &&
      !uci.startsWith(`${pendingPromotion.from}${pendingPromotion.to}`)
    ) {
      setMoveError(l(
        "Completa prima la promozione scegliendo donna, torre, alfiere o cavallo.",
        "Complete the promotion first by choosing queen, rook, bishop or knight."
      ));
      return;
    }
    submitMove(uci);
  };

  const handleBoardMove = (move: BoardMoveRequest): void => {
    submitMove(`${move.from}${move.to}${move.promotion ?? ""}`);
  };

  const resign = (): void => {
    if (
      settings.confirmResign &&
      !window.confirm(l(
        "Vuoi davvero abbandonare la partita?",
        "Do you really want to resign?"
      ))
    ) {
      return;
    }
    game.resign();
  };

  const displayedMove =
    state.suggestedMove && config.assistedMode
      ? { from: state.suggestedMove.slice(0, 2), to: state.suggestedMove.slice(2, 4) }
      : state.viewedPly !== null
        ? state.records[state.viewedPly - 1] ?? null
        : state.lastMove;
  const currentTurn = new Chess(state.liveFen).turn() === "w" ? "white" : "black";
  const boardDisabled =
    state.botThinking ||
    !state.engineReady ||
    state.result !== null ||
    state.viewedPly !== null ||
    currentTurn !== state.playerColor;

  return (
    <div className="app-shell">
      <header className={styles.gameHeader}>
        <button className={styles.brand} type="button" onClick={() => navigate("/")}>
          PVC
        </button>
        <div>
          <strong>{l("Contro Stockfish", "Against Stockfish")}</strong>
          <span>
            {l("Livello", "Level")} {config.difficulty} · {state.engineReady
              ? l("Motore pronto", "Engine ready")
              : l("Caricamento WASM…", "Loading WASM…")}
          </span>
        </div>
        <button
          className="pixel-button"
          data-variant="ghost"
          type="button"
          onClick={() => setSettingsOpen(true)}
          aria-label={l("Impostazioni", "Settings")}
        >
          <PixelIcon name="settings" size={22} />
        </button>
      </header>
      <main className={styles.layout}>
        <section className={styles.boardColumn}>
          <PlayerStrip
            name={orientation === state.playerColor ? "Stockfish 18" : l("Tu", "You")}
            color={orientation === "white" ? "black" : "white"}
            active={
              currentTurn ===
              (orientation === state.playerColor
                ? state.playerColor === "white" ? "black" : "white"
                : state.playerColor)
            }
            bot={orientation === state.playerColor}
          />
          <GameBoard
            fen={state.fen}
            orientation={orientation}
            playerColor={state.playerColor}
            lastMove={displayedMove}
            disabled={boardDisabled || pendingPromotion !== null}
            showCoordinates={settings.showCoordinates}
            onMove={handleBoardMove}
            onPromotionRequired={(move, options) =>
              setPendingPromotion({ ...move, options })
            }
          />
          <PlayerStrip
            name={orientation === state.playerColor ? l("Tu", "You") : "Stockfish 18"}
            color={orientation}
            active={
              currentTurn ===
              (orientation === state.playerColor
                ? state.playerColor
                : state.playerColor === "white" ? "black" : "white")
            }
            bot={orientation !== state.playerColor}
          />
          <div className={styles.boardStatus} aria-live="polite">
            {state.botThinking ? (
              <span><i /> {l("Stockfish sta pensando…", "Stockfish is thinking…")}</span>
            ) : state.viewedPly !== null ? (
              <span>{l("Stai osservando la mossa", "You are viewing move")} {state.viewedPly}.</span>
            ) : (
              <span>{currentTurn === state.playerColor
                ? l("Tocca a te.", "Your turn.")
                : l("Turno di Stockfish.", "Stockfish's turn.")}</span>
            )}
            {state.lastMove && (
              <span className="sr-only">
                {l("Ultima mossa", "Last move")} {state.lastMove.san}, {l("da", "from")} {state.lastMove.from} {l("a", "to")} {state.lastMove.to}
              </span>
            )}
          </div>
          {moveError && <p className={styles.error} role="alert">{moveError}</p>}
          {state.engineError && (
            <p className={styles.error} role="alert">{state.engineError}</p>
          )}
        </section>

        <aside className={`${styles.sidebar} pixel-panel`}>
          <MoveHistory
            moves={state.records}
            viewedPly={state.viewedPly}
            onViewPly={game.setViewedPly}
          />
          <VoiceControls
            fen={state.liveFen}
            disabled={boardDisabled}
            onMove={submitVoiceMove}
            onIntent={(intent) => {
              if (intent === "explain_last" || intent === "analyze_mistake") {
                if (!config.explanationsEnabled) {
                  setMoveError(l(
                    "Le spiegazioni sono disattivate per questa partita.",
                    "Explanations are disabled for this game."
                  ));
                  return;
                }
                void game.requestExplanation(
                  intent === "explain_last" ? "engine" : "player"
                );
                return;
              }
              if (config.assistedMode) {
                void game.requestAnalysis(true);
              } else {
                setMoveError(l(
                  "Attiva la modalità assistita per mostrare la mossa migliore.",
                  "Enable assisted mode to show the best move."
                ));
              }
            }}
          />
          {(config.explanationsEnabled || config.assistedMode) && <button
            type="button"
            className={styles.collapse}
            onClick={() => setAnalysisOpen((open) => !open)}
            aria-expanded={analysisOpen}
          >
            {analysisOpen ? l("Nascondi analisi", "Hide analysis") : l("Mostra analisi", "Show analysis")}
          </button>}
          {analysisOpen && (config.explanationsEnabled || config.assistedMode) && (
            <AnalysisPanel
              analysis={state.analysis}
              explanation={state.explanation}
              loading={state.analyzing}
              assistedMode={config.assistedMode}
              explanationsEnabled={config.explanationsEnabled}
              onAnalyze={() => void game.requestAnalysis(false)}
              onExplain={() => void game.requestExplanation("engine")}
              onExplainPlayer={() => void game.requestExplanation("player")}
              onBestMove={() => void game.requestAnalysis(true)}
            />
          )}
          <div className={styles.actions}>
            <button
              className="pixel-button"
              type="button"
              onClick={() =>
                setOrientation((current) => (current === "white" ? "black" : "white"))
              }
            >
              <PixelIcon name="rotate" size={19} />
              {l("Ruota", "Rotate")}
            </button>
            <button
              className="pixel-button"
              data-variant="danger"
              type="button"
              onClick={resign}
              disabled={Boolean(state.result)}
            >
              <PixelIcon name="flag" size={19} />
              {l("Abbandona", "Resign")}
            </button>
          </div>
          <div className={styles.positionTools}>
            <button
              type="button"
              onClick={() => void copyText(state.pgn)}
            >
              {l("Copia PGN", "Copy PGN")}
            </button>
            <button
              type="button"
              onClick={() => void copyText(state.liveFen)}
            >
              {l("Copia FEN", "Copy FEN")}
            </button>
          </div>
        </aside>
      </main>
      {pendingPromotion && (
        <PromotionDialog
          color={state.playerColor === "white" ? "w" : "b"}
          options={pendingPromotion.options}
          onChoose={(promotion) => {
            submitMove(`${pendingPromotion.from}${pendingPromotion.to}${promotion}`);
            setPendingPromotion(null);
          }}
          onCancel={() => {
            setMoveError("");
            setPendingPromotion(null);
          }}
        />
      )}
      {state.result && (
        <GameOverDialog
          result={state.result}
          pgn={state.pgn}
          fen={state.liveFen}
          onRestart={game.restart}
          onMenu={() => navigate("/")}
        />
      )}
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
