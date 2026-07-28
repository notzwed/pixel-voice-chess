import { useState, type FormEvent } from "react";
import { useNavigate } from "../router/Router";
import {
  TIME_CONTROLS,
  type ColorPreference,
  type TimeControl
} from "@pixel-voice-chess/shared";
import { TopBar } from "../components/layout/TopBar";
import { PixelIcon } from "../components/ui/PixelIcon";
import { useLocaleText } from "../hooks/useLocaleText";
import { createOnlineRoom, saveRoomToken } from "../online/OnlineSocketService";
import { onlineErrorMessage } from "../online/onlineErrorMessage";
import styles from "./ConfigPage.module.css";

export function OnlineConfigPage(): React.JSX.Element {
  const navigate = useNavigate();
  const l = useLocaleText();
  const [playerName, setPlayerName] = useState(() => l("Giocatore", "Player"));
  const [colorPreference, setColorPreference] =
    useState<ColorPreference>("random");
  const [timeControl, setTimeControl] = useState<TimeControl>(TIME_CONTROLS[3]!);
  const [customMinutes, setCustomMinutes] = useState(10);
  const [customIncrement, setCustomIncrement] = useState(0);
  const [custom, setCustom] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const chosen = custom
        ? {
            initialMs: Math.max(1, Math.min(1_440, customMinutes)) * 60_000,
            incrementMs: Math.max(0, Math.min(60, customIncrement)) * 1_000,
            label: `${customMinutes}+${customIncrement}`
          }
        : timeControl;
      const session = await createOnlineRoom({
        playerName: playerName.trim() || l("Giocatore", "Player"),
        colorPreference,
        timeControl: chosen
      });
      saveRoomToken(session.snapshot.roomId, session.playerToken);
      void navigate(`/play/${session.snapshot.roomId}`, {
        state: { session, playerName: playerName.trim() || l("Giocatore", "Player") }
      });
    } catch (caught) {
      setError(onlineErrorMessage(
        caught,
        l("it", "en") === "en" ? "en" : "it",
        l("Server non raggiungibile.", "Server unavailable.")
      ));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-shell">
      <TopBar title={l("Partita online", "Online game")} />
      <main className={`page ${styles.page}`}>
        <header className={styles.heading}>
          <span className={styles.icon}><PixelIcon name="online" size={42} /></span>
          <div>
            <span>{l("STANZA PRIVATA", "PRIVATE ROOM")}</span>
            <h1>{l("Crea un invito", "Create an invitation")}</h1>
            <p>{l(
              "Massimo due giocatori. Il link pubblico non contiene il tuo token.",
              "Maximum two players. The public link does not contain your token."
            )}</p>
          </div>
        </header>
        <form className={`${styles.form} pixel-panel`} onSubmit={(event) => void submit(event)}>
          <label className="field">
            <span>{l("Il tuo nome", "Your name")}</span>
            <input
              className="pixel-input"
              value={playerName}
              maxLength={24}
              onChange={(event) => setPlayerName(event.target.value)}
              autoComplete="nickname"
            />
          </label>
          <fieldset>
            <legend>{l("1 · Colore desiderato", "1 · Preferred color")}</legend>
            <div className={styles.segmented}>
              {(["white", "black", "random"] as const).map((color) => (
                <button
                  key={color}
                  type="button"
                  data-active={colorPreference === color}
                  onClick={() => setColorPreference(color)}
                >
                  {color === "white" ? l("Bianco", "White") : color === "black" ? l("Nero", "Black") : l("Casuale", "Random")}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>{l("2 · Controllo del tempo", "2 · Time control")}</legend>
            <div className={styles.levelGrid}>
              {TIME_CONTROLS.map((control) => (
                <button
                  key={control.label}
                  type="button"
                  data-active={!custom && timeControl.label === control.label}
                  onClick={() => {
                    setCustom(false);
                    setTimeControl(control);
                  }}
                >
                  <strong>{control.label}</strong>
                  <small>{control.initialMs === null ? l("Senza orologio", "Unlimited") : l("Orologio server", "Server clock")}</small>
                </button>
              ))}
              <button
                type="button"
                data-active={custom}
                onClick={() => setCustom(true)}
              >
                <strong>{l("Personalizzato", "Custom")}</strong>
                <small>1–1440 min · 0–60 sec</small>
              </button>
            </div>
          </fieldset>
          {custom && (
            <div className={styles.twoColumns}>
              <label className="field">
                <span>{l("Minuti iniziali", "Initial minutes")}</span>
                <input
                  className="pixel-input"
                  type="number"
                  min="1"
                  max="1440"
                  value={customMinutes}
                  onChange={(event) => setCustomMinutes(Number(event.target.value))}
                />
              </label>
              <label className="field">
                <span>{l("Incremento (secondi)", "Increment (seconds)")}</span>
                <input
                  className="pixel-input"
                  type="number"
                  min="0"
                  max="60"
                  value={customIncrement}
                  onChange={(event) => setCustomIncrement(Number(event.target.value))}
                />
              </label>
            </div>
          )}
          <fieldset className={styles.checks}>
            <legend>{l("3 · Classificazione", "3 · Rating")}</legend>
            <label>
              <input type="checkbox" checked={false} disabled readOnly />
              <span>
                <strong>{l("Partita classificata", "Rated game")}</strong>
                <small>{l(
                  "Non disponibile senza un sistema account.",
                  "Unavailable until accounts are implemented."
                )}</small>
              </span>
            </label>
          </fieldset>
          <p className={styles.note}>
            {l(
              "Partita non classificata · niente account · niente chat libera.",
              "Unrated game · no accounts · no free-form chat."
            )}
          </p>
          {error && <p className="error-text" role="alert">{error}</p>}
          <footer className={styles.footer}>
            <button className="pixel-button" type="button" onClick={() => navigate("/")}>
              {l("Indietro", "Back")}
            </button>
            <button
              className="pixel-button"
              data-variant="online"
              type="submit"
              disabled={loading}
            >
              <PixelIcon name="online" size={22} />
              {loading ? l("Connessione…", "Connecting…") : l("Crea stanza privata", "Create private room")}
            </button>
          </footer>
        </form>
      </main>
    </div>
  );
}
