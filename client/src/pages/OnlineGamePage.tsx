import { useEffect, useState, type FormEvent } from "react";
import { Chess } from "chess.js";
import {
  useLocation,
  useNavigate,
  useParams,
  withAppBase
} from "../router/Router";
import type { Reaction, RoomSession } from "@pixel-voice-chess/shared";
import { GameBoard, type BoardMoveRequest } from "../components/chess/GameBoard";
import { PromotionDialog } from "../components/chess/PromotionDialog";
import { MoveHistory } from "../components/game/MoveHistory";
import { PlayerStrip } from "../components/game/PlayerStrip";
import { VoiceControls } from "../components/voice/VoiceControls";
import { PixelIcon } from "../components/ui/PixelIcon";
import { SettingsDialog } from "../components/settings/SettingsDialog";
import { GameOverDialog } from "../components/game/GameOverDialog";
import { useOnlineRoom } from "../hooks/useOnlineRoom";
import { formatClock, useServerClock } from "../hooks/useServerClock";
import { useSettings } from "../settings/SettingsContext";
import { useGameAudio } from "../hooks/useGameAudio";
import { useLocaleText } from "../hooks/useLocaleText";
import { copyText } from "../utils/clipboard";
import styles from "./GamePage.module.css";
import onlineStyles from "./OnlineGamePage.module.css";

interface LocationState {
  session?: RoomSession;
  playerName?: string;
}

interface PendingPromotion {
  from: BoardMoveRequest["from"];
  to: BoardMoveRequest["to"];
  options: Array<"q" | "r" | "b" | "n">;
}


function initialFen(): string {
  return new Chess().fen();
}

export function OnlineGamePage(): React.JSX.Element {
  const { roomId: rawRoomId = "" } = useParams();
  const roomId = rawRoomId.trim().toUpperCase();
  const location = useLocation();
  const navigate = useNavigate();
  const locationState = (location.state ?? {}) as LocationState;
  const room = useOnlineRoom(
    roomId,
    locationState.session ?? null,
    locationState.playerName ?? null
  );
  const { settings } = useSettings();
  const l = useLocaleText();
  const reactionLabels: Record<Reaction, string> = settings.language === "en"
    ? { nice_move: "Nice move!", good_game: "Good game!", thanks: "Thanks!" }
    : { nice_move: "Bella mossa!", good_game: "Buona partita!", thanks: "Grazie!" };
  const playSound = useGameAudio();
  const [joinName, setJoinName] = useState(() => l("Ospite", "Guest"));
  const [joining, setJoining] = useState(false);
  const [viewedPly, setViewedPly] = useState<number | null>(null);
  const [orientation, setOrientation] = useState<"white" | "black">(
    settings.preferredOrientation === "black" ? "black" : "white"
  );
  const [pendingPromotion, setPendingPromotion] =
    useState<PendingPromotion | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [promotionError, setPromotionError] = useState("");
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const clocks = useServerClock(room.snapshot?.clock ?? null);
  const previousPlayers = useState(0);

  useEffect(() => {
    if (settings.preferredOrientation === "auto" && room.playerColor) {
      setOrientation(room.playerColor);
    }
  }, [room.playerColor, settings.preferredOrientation]);

  useEffect(() => {
    const players = Number(Boolean(room.snapshot?.players.white)) +
      Number(Boolean(room.snapshot?.players.black));
    if (previousPlayers[0] === 1 && players === 2) playSound("opponentConnected");
    previousPlayers[1](players);
  }, [room.snapshot?.players.white, room.snapshot?.players.black]);

  useEffect(() => {
    if (room.snapshot?.result) playSound("gameOver");
  }, [room.snapshot?.result]);

  useEffect(() => {
    const move = room.snapshot?.moves.at(-1);
    if (!move) return;
    const position = new Chess(move.fenAfter);
    if (position.inCheck()) playSound("check");
    else if (move.uci.length === 5) playSound("promotion");
    else if (move.san.startsWith("O-O")) playSound("castle");
    else playSound(move.san.includes("x") ? "capture" : "move");
  }, [room.snapshot?.moves.length]);

  const inviteUrl = `${window.location.origin}${withAppBase(`/play/${roomId}`)}`;
  const copyInvite = async (): Promise<void> => {
    const copied = await copyText(inviteUrl);
    setCopyStatus(copied ? "copied" : "failed");
    window.setTimeout(() => setCopyStatus("idle"), 1_800);
  };
  const shareInvite = async (): Promise<void> => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: "Pixel Voice Chess",
          text: l("Gioca una partita privata con me.", "Play a private game with me."),
          url: inviteUrl
        });
      } else {
        await copyInvite();
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      await copyInvite();
    }
  };

  const join = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setJoining(true);
    try {
      await room.join(joinName);
    } catch {
      // Error is rendered from the hook.
    } finally {
      setJoining(false);
    }
  };

  if (!/^[A-HJ-NP-Z2-9]{8,12}$/.test(roomId)) {
    return (
      <main className={`page ${onlineStyles.centered}`}>
        <h1>{l("Link d'invito non valido", "Invalid invitation link")}</h1>
        <p>{l(
          "Controlla l'indirizzo o chiedi un nuovo link all'altro giocatore.",
          "Check the address or ask the other player for a new link."
        )}</p>
        <button className="pixel-button" type="button" onClick={() => navigate("/")}>
          {l("Torna al menu", "Back to menu")}
        </button>
      </main>
    );
  }

  if (!room.playerToken || !room.playerColor || !room.snapshot) {
    return (
      <main className={`page ${onlineStyles.centered}`}>
        <section className={`${onlineStyles.joinCard} pixel-panel`}>
          <span>{l("INVITO", "INVITATION")} · {roomId}</span>
          <h1>{l("Accetta la sfida", "Accept the challenge")}</h1>
          <p>{l(
            "Entrerai come secondo e ultimo giocatore attivo.",
            "You will join as the second and final active player."
          )}</p>
          <form onSubmit={(event) => void join(event)}>
            <label className="field">
              <span>{l("Il tuo nome", "Your name")}</span>
              <input
                className="pixel-input"
                value={joinName}
                maxLength={24}
                onChange={(event) => setJoinName(event.target.value)}
              />
            </label>
            <button
              className="pixel-button"
              data-variant="online"
              type="submit"
              disabled={joining}
            >
              {joining ? l("Connessione…", "Connecting…") : l("Accetta invito", "Accept invitation")}
            </button>
          </form>
          {room.error && <p className="error-text" role="alert">{room.error}</p>}
          <button className="pixel-button" type="button" onClick={() => navigate("/")}>
            {l("Torna al menu", "Back to menu")}
          </button>
        </section>
      </main>
    );
  }

  const snapshot = room.snapshot;
  const displayedFen =
    viewedPly === null
      ? snapshot.fen
      : viewedPly === 0
        ? initialFen()
        : snapshot.moves[viewedPly - 1]?.fenAfter ?? snapshot.fen;
  const displayedMove =
    viewedPly === null
      ? snapshot.moves.at(-1) ?? null
      : snapshot.moves[viewedPly - 1] ?? null;
  const opponentColor = room.playerColor === "white" ? "black" : "white";
  const opponent = snapshot.players[opponentColor];
  const boardDisabled =
    snapshot.phase !== "playing" ||
    snapshot.turn !== room.playerColor ||
    viewedPly !== null ||
    !opponent?.connected ||
    room.connection !== "connected";
  const drawFromOpponent =
    snapshot.drawOfferedBy !== null && snapshot.drawOfferedBy !== room.playerColor;

  const move = async (uci: string): Promise<void> => {
    if (
      pendingPromotion &&
      !uci.startsWith(`${pendingPromotion.from}${pendingPromotion.to}`)
    ) {
      setPromotionError(l(
        "Completa prima la promozione scegliendo donna, torre, alfiere o cavallo.",
        "Complete the promotion first by choosing queen, rook, bishop or knight."
      ));
      return;
    }
    const accepted = await room.move(uci);
    if (accepted) {
      setPromotionError("");
      setPendingPromotion(null);
    }
  };

  const topColor = orientation === "white" ? "black" : "white";
  const topPlayer = snapshot.players[topColor];
  const bottomColor = orientation;
  const bottomPlayer = snapshot.players[bottomColor];

  return (
    <div className="app-shell">
      <header className={styles.gameHeader}>
        <button className={styles.brand} type="button" onClick={() => navigate("/")}>
          PVC
        </button>
        <div>
          <strong>{l("Stanza", "Room")} {roomId}</strong>
          <span>
            {room.connection === "connected"
              ? l("Server connesso", "Server connected")
              : l("Riconnessione…", "Reconnecting…")} · {l("non classificata", "unrated")}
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

      {snapshot.phase === "waiting" && (
        <section className={onlineStyles.waiting} aria-live="polite">
          <span><i className="status-dot" data-state="warning" /> {l("In attesa dell'avversario", "Waiting for opponent")}</span>
          <code>{inviteUrl}</code>
          <button className="pixel-button" type="button" onClick={() => void copyInvite()}>
            <PixelIcon name="copy" size={19} /> {copyStatus === "copied"
              ? l("Copiato!", "Copied!")
              : copyStatus === "failed"
                ? l("Copia non riuscita", "Copy failed")
                : l("Copia link", "Copy link")}
          </button>
          <button className="pixel-button" type="button" onClick={() => void shareInvite()}>
            <PixelIcon name="share" size={19} /> {l("Condividi", "Share")}
          </button>
        </section>
      )}

      <main className={styles.layout}>
        <section className={styles.boardColumn}>
          <PlayerStrip
            name={topPlayer?.name ?? l("In attesa…", "Waiting…")}
            color={topColor}
            active={snapshot.turn === topColor && snapshot.phase === "playing"}
            connected={topPlayer?.connected ?? false}
            clock={formatClock(topColor === "white" ? clocks.whiteMs : clocks.blackMs)}
          />
          <GameBoard
            fen={displayedFen}
            orientation={orientation}
            playerColor={room.playerColor}
            lastMove={displayedMove}
            disabled={boardDisabled || pendingPromotion !== null}
            showCoordinates={settings.showCoordinates}
            onMove={(request) =>
              void move(`${request.from}${request.to}${request.promotion ?? ""}`)
            }
            onPromotionRequired={(request, options) =>
              setPendingPromotion({ ...request, options })
            }
          />
          <PlayerStrip
            name={bottomPlayer?.name ?? l("In attesa…", "Waiting…")}
            color={bottomColor}
            active={snapshot.turn === bottomColor && snapshot.phase === "playing"}
            connected={bottomPlayer?.connected ?? false}
            clock={formatClock(bottomColor === "white" ? clocks.whiteMs : clocks.blackMs)}
          />
          <div className={styles.boardStatus} aria-live="polite">
            {!opponent?.connected && snapshot.phase === "playing" ? (
              <span>{l(
                "Avversario disconnesso. In attesa della riconnessione…",
                "Opponent disconnected. Waiting for reconnection…"
              )}</span>
            ) : viewedPly !== null ? (
              <span>{l(
                "Vista storica: lo stato online non è stato modificato.",
                "History view: the live online state was not changed."
              )}</span>
            ) : (
              <span>{snapshot.turn === room.playerColor
                ? l("Tocca a te.", "Your turn.")
                : l("Turno avversario.", "Opponent's turn.")}</span>
            )}
            {snapshot.moves.at(-1) && (
              <span className="sr-only">
                {l("Ultima mossa", "Last move")} {snapshot.moves.at(-1)!.san},
                {" "}{l("da", "from")} {snapshot.moves.at(-1)!.from}
                {" "}{l("a", "to")} {snapshot.moves.at(-1)!.to}
              </span>
            )}
          </div>
          {room.error && <p className={styles.error} role="alert">{room.error}</p>}
          {promotionError && (
            <p className={styles.error} role="alert">{promotionError}</p>
          )}
          {room.reaction && (
            <div className={onlineStyles.reaction} aria-live="polite">
              {reactionLabels[room.reaction.reaction]}
            </div>
          )}
        </section>

        <aside className={`${styles.sidebar} pixel-panel`}>
          <MoveHistory
            moves={snapshot.moves}
            viewedPly={viewedPly}
            onViewPly={(ply) =>
              setViewedPly(ply === null || ply >= snapshot.moves.length ? null : ply)
            }
          />
          <VoiceControls
            fen={snapshot.fen}
            disabled={boardDisabled}
            onMove={(uci) => void move(uci)}
          />
          {drawFromOpponent && (
            <div className={onlineStyles.drawOffer}>
              <strong>{l("L'avversario propone patta.", "Your opponent offers a draw.")}</strong>
              <button type="button" onClick={() => void room.replyDraw(true)}>{l("Accetta", "Accept")}</button>
              <button type="button" onClick={() => void room.replyDraw(false)}>{l("Rifiuta", "Decline")}</button>
            </div>
          )}
          <div className={onlineStyles.inviteTools}>
            <button type="button" onClick={() => void copyInvite()}>
              <PixelIcon name="copy" size={18} /> {l("Copia invito", "Copy invitation")}
            </button>
            <button type="button" onClick={() => void shareInvite()}>
              <PixelIcon name="share" size={18} /> {l("Condividi", "Share")}
            </button>
          </div>
          <div className={onlineStyles.reactions} aria-label={l("Reazioni sicure", "Safe reactions")}>
            {(Object.keys(reactionLabels) as Reaction[]).map((reaction) => (
              <button
                key={reaction}
                type="button"
                onClick={() => void room.sendReaction(reaction)}
              >
                {reactionLabels[reaction]}
              </button>
            ))}
          </div>
          <div className={styles.actions}>
            <button
              className="pixel-button"
              type="button"
              onClick={() =>
                setOrientation((current) => (current === "white" ? "black" : "white"))
              }
            >
              <PixelIcon name="rotate" size={19} /> {l("Ruota", "Rotate")}
            </button>
            <button
              className="pixel-button"
              type="button"
              disabled={snapshot.phase !== "playing" || snapshot.drawOfferedBy !== null}
              onClick={() => void room.offerDraw()}
            >
              <PixelIcon name="draw" size={19} /> {l("Patta", "Draw")}
            </button>
            <button
              className="pixel-button"
              data-variant="danger"
              type="button"
              disabled={snapshot.phase !== "playing"}
              onClick={() => {
                if (
                  !settings.confirmResign ||
                  window.confirm(l(
                    "Vuoi davvero abbandonare la partita?",
                    "Do you really want to resign?"
                  ))
                ) {
                  void room.resign();
                }
              }}
            >
              <PixelIcon name="flag" size={19} /> {l("Abbandona", "Resign")}
            </button>
          </div>
        </aside>
      </main>
      {pendingPromotion && (
        <PromotionDialog
          color={room.playerColor === "white" ? "w" : "b"}
          options={pendingPromotion.options}
          onChoose={(promotion) => {
            void move(`${pendingPromotion.from}${pendingPromotion.to}${promotion}`);
            setPendingPromotion(null);
          }}
          onCancel={() => {
            setPromotionError("");
            setPendingPromotion(null);
          }}
        />
      )}
      {snapshot.result && (
        <GameOverDialog
          result={snapshot.result}
          pgn={snapshot.pgn}
          fen={snapshot.fen}
          onRestart={() => navigate("/online")}
          onMenu={() => navigate("/")}
        />
      )}
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
