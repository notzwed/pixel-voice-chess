import { useState, type FormEvent } from "react";
import { useNavigate } from "../router/Router";
import {
  ENGINE_DIFFICULTIES
} from "@pixel-voice-chess/shared";
import { TopBar } from "../components/layout/TopBar";
import { PixelIcon } from "../components/ui/PixelIcon";
import { useSettings } from "../settings/SettingsContext";
import { useLocaleText } from "../hooks/useLocaleText";
import {
  defaultBotConfig,
  saveBotConfig,
  type BotGameConfig
} from "../game/botConfig";
import styles from "./ConfigPage.module.css";

const difficultyNames = {
  it: ["Principiante", "Facile", "Normale", "Intermedio", "Avanzato", "Esperto", "Maestro", "Massima forza"],
  en: ["Beginner", "Easy", "Normal", "Intermediate", "Advanced", "Expert", "Master", "Maximum strength"]
} as const;

export function BotConfigPage(): React.JSX.Element {
  const navigate = useNavigate();
  const { settings, updateSettings } = useSettings();
  const l = useLocaleText();
  const [config, setConfig] = useState<BotGameConfig>(() =>
    defaultBotConfig(settings.stockfishLevel, settings.language)
  );
  const selected = ENGINE_DIFFICULTIES.find(
    (difficulty) => difficulty.level === config.difficulty
  )!;

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    saveBotConfig(config);
    updateSettings({ stockfishLevel: config.difficulty });
    void navigate("/game/bot");
  };

  return (
    <div className="app-shell">
      <TopBar title={l("Configura Stockfish", "Configure Stockfish")} />
      <main className={`page ${styles.page}`}>
        <header className={styles.heading}>
          <span className={styles.icon}><PixelIcon name="bot" size={42} /></span>
          <div>
            <span>{l("MODALITÀ LOCALE", "LOCAL MODE")}</span>
            <h1>{l("Sfida Stockfish", "Challenge Stockfish")}</h1>
            <p>{l(
              "Il motore lavora nel browser. Nessuna posizione lascia il dispositivo.",
              "The engine runs in your browser. No position leaves your device."
            )}</p>
          </div>
        </header>
        <form className={`${styles.form} pixel-panel`} onSubmit={submit}>
          <fieldset>
            <legend>{l("1 · Scegli il tuo colore", "1 · Choose your color")}</legend>
            <div className={styles.segmented}>
              {(["white", "black", "random"] as const).map((color) => (
                <button
                  key={color}
                  type="button"
                  data-active={config.colorPreference === color}
                  onClick={() => setConfig((current) => ({ ...current, colorPreference: color }))}
                >
                  {color === "white" ? l("Bianco", "White") : color === "black" ? l("Nero", "Black") : l("Casuale", "Random")}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>{l("2 · Livello del motore", "2 · Engine level")}</legend>
            <div className={styles.levelGrid}>
              {ENGINE_DIFFICULTIES.map((difficulty, index) => (
                <button
                  key={difficulty.level}
                  type="button"
                  data-active={config.difficulty === difficulty.level}
                  onClick={() =>
                    setConfig((current) => ({
                      ...current,
                      difficulty: difficulty.level
                    }))
                  }
                >
                  <span>{difficulty.level}</span>
                  <strong>{difficultyNames[settings.language][index]}</strong>
                  <small>{difficulty.approximateElo}</small>
                </button>
              ))}
            </div>
            <p className={styles.note}>
              {l(
                `Skill ${selected.skillLevel}/20 · profondità ${selected.depth}. L'Elo è solo indicativo e dipende da browser, hardware e tempo.`,
                `Skill ${selected.skillLevel}/20 · depth ${selected.depth}. Elo is indicative only and depends on browser, hardware and time.`
              )}
            </p>
          </fieldset>
          <div className={styles.twoColumns}>
            <label className="field">
              <span>{l("Tempo massimo per mossa", "Maximum time per move")}</span>
              <select
                className="pixel-select"
                value={config.moveTimeMs}
                onChange={(event) =>
                  setConfig((current) => ({
                    ...current,
                    moveTimeMs: Number(event.target.value)
                  }))
                }
              >
                <option value="100">{l("0,1 secondi", "0.1 seconds")}</option>
                <option value="300">{l("0,3 secondi", "0.3 seconds")}</option>
                <option value="500">{l("0,5 secondi", "0.5 seconds")}</option>
                <option value="1000">{l("1 secondo", "1 second")}</option>
                <option value="2000">{l("2 secondi", "2 seconds")}</option>
                <option value="3000">{l("3 secondi", "3 seconds")}</option>
              </select>
            </label>
            <label className="field">
              <span>{l("Lingua spiegazioni", "Explanation language")}</span>
              <select
                className="pixel-select"
                value={config.explanationLanguage}
                onChange={(event) =>
                  setConfig((current) => ({
                    ...current,
                    explanationLanguage: event.target.value === "en" ? "en" : "it"
                  }))
                }
              >
                <option value="it">Italiano</option>
                <option value="en">English</option>
              </select>
            </label>
          </div>
          <fieldset className={styles.checks}>
            <legend>{l("3 · Assistenza", "3 · Assistance")}</legend>
            <label>
              <input
                type="checkbox"
                checked={config.explanationsEnabled}
                onChange={(event) =>
                  setConfig((current) => ({
                    ...current,
                    explanationsEnabled: event.target.checked
                  }))
                }
              />
              <span>
                <strong>{l("Spiegazioni locali", "Local explanations")}</strong>
                <small>{l(
                  "Usa valutazione, variante e caratteristiche della posizione.",
                  "Uses evaluation, variation and position features."
                )}</small>
              </span>
            </label>
            <label>
              <input
                type="checkbox"
                checked={config.assistedMode}
                onChange={(event) =>
                  setConfig((current) => ({
                    ...current,
                    assistedMode: event.target.checked
                  }))
                }
              />
              <span>
                <strong>{l("Modalità assistita", "Assisted mode")}</strong>
                <small>{l(
                  "Permette suggerimenti durante la partita.",
                  "Allows hints during the game."
                )}</small>
              </span>
            </label>
          </fieldset>
          <footer className={styles.footer}>
            <button className="pixel-button" type="button" onClick={() => navigate("/")}>
              {l("Indietro", "Back")}
            </button>
            <button className="pixel-button" data-variant="primary" type="submit">
              <PixelIcon name="bot" size={22} />
              {l("Inizia la partita", "Start game")}
            </button>
          </footer>
        </form>
      </main>
    </div>
  );
}
