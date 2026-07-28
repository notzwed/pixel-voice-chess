import { useState } from "react";
import { Link } from "../router/Router";
import { Chess } from "chess.js";
import { TopBar } from "../components/layout/TopBar";
import { PixelIcon } from "../components/ui/PixelIcon";
import { SettingsDialog } from "../components/settings/SettingsDialog";
import { VoiceControls } from "../components/voice/VoiceControls";
import { useTranslation } from "../hooks/useTranslation";
import { useLocaleText } from "../hooks/useLocaleText";
import { useSettings } from "../settings/SettingsContext";
import { WebSpeechRecognitionAdapter } from "../voice/WebSpeechRecognitionAdapter";
import styles from "./HomePage.module.css";

export function HomePage(): React.JSX.Element {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceTestOpen, setVoiceTestOpen] = useState(false);
  const { settings, updateSettings } = useSettings();
  const t = useTranslation();
  const l = useLocaleText();
  const speechSupported = new WebSpeechRecognitionAdapter().isSupported();
  const onlineEnabled = import.meta.env.VITE_ONLINE_ENABLED !== "false";

  return (
    <div className="app-shell">
      <TopBar onSettings={() => setSettingsOpen(true)} />
      <main className={`page ${styles.home}`}>
        <section className={styles.hero}>
          <div className={styles.kicker}>
            <span className="status-dot" data-state="ready" />
            CLICK · TYPE · SPEAK
          </div>
          <h1 aria-label="Pixel Voice Chess">
            <span>PIXEL</span>
            <span>VOICE</span>
            <span>CHESS</span>
          </h1>
          <p>{t("subtitle")}</p>
          <div className={styles.actions}>
            <Link className="pixel-button" data-variant="primary" to="/bot">
              <PixelIcon name="bot" size={28} />
              {t("playBot")}
            </Link>
            {onlineEnabled ? (
              <Link className="pixel-button" data-variant="online" to="/online">
                <PixelIcon name="online" size={28} />
                {t("playOnline")}
              </Link>
            ) : (
              <button
                className="pixel-button"
                data-variant="online"
                type="button"
                disabled
                aria-describedby="online-hosting-note"
              >
                <PixelIcon name="online" size={28} />
                {t("playOnline")}
              </button>
            )}
          </div>
          {!onlineEnabled && (
            <p id="online-hosting-note" className={styles.hostingNote}>
              {l(
                "La modalità bot è pronta. Per le stanze online serve collegare un host Node/WebSocket.",
                "Bot mode is ready. Online rooms require a Node/WebSocket host."
              )}
            </p>
          )}
        </section>

        <section className={`${styles.voiceCard} pixel-panel`}>
          <div className={styles.micArt} aria-hidden="true">
            <PixelIcon name="mic" size={64} />
            <i />
            <i />
            <i />
          </div>
          <div>
            <span className={styles.eyebrow}>VOICE READY</span>
            <h2>{l("“Cavallo in effe tre”", "“Knight to F three”")}</h2>
            <p>
              {l(
                "Italiano e inglese condividono lo stesso parser legale. La voce non viene registrata o salvata.",
                "Italian and English share the same legal-move parser. Voice audio is never recorded or stored."
              )}
            </p>
            <div className={styles.availability}>
              <span
                className="status-dot"
                data-state={speechSupported ? "ready" : "warning"}
              />
              {speechSupported ? t("microphoneReady") : t("microphoneUnavailable")}
            </div>
            <button
              className="pixel-button"
              type="button"
              onClick={() => setVoiceTestOpen((open) => !open)}
            >
              <PixelIcon name="mic" size={20} />
              {t("testVoice")}
            </button>
            {voiceTestOpen && (
              <div className={styles.voiceTest}>
                <VoiceControls
                  fen={new Chess().fen()}
                  onMove={() => undefined}
                />
              </div>
            )}
          </div>
        </section>

        <section className={styles.features} aria-label={l("Caratteristiche", "Features")}>
          <article>
            <span>01</span>
            <PixelIcon name="bot" size={30} />
            <h3>{l("Stockfish locale", "Local Stockfish")}</h3>
            <p>{l(
              "Otto livelli, WebAssembly in un worker e spiegazioni deterministiche.",
              "Eight levels, WebAssembly in a worker and deterministic explanations."
            )}</p>
          </article>
          <article>
            <span>02</span>
            <PixelIcon name="online" size={30} />
            <h3>{l("Stanze private", "Private rooms")}</h3>
            <p>{l(
              "Invito via link, stato autorevole sul server e riconnessione sicura.",
              "Link invitations, server-authoritative state and secure reconnection."
            )}</p>
          </article>
          <article>
            <span>03</span>
            <PixelIcon name="keyboard" size={30} />
            <h3>{l("Ogni input vale", "Every input works")}</h3>
            <p>{l(
              "Click, trascinamento, touch, tastiera, SAN, UCI, italiano o inglese.",
              "Click, drag, touch, keyboard, SAN, UCI, Italian or English."
            )}</p>
          </article>
        </section>

        <div className={styles.language}>
          <span>{t("interfaceLanguage")}</span>
          <button
            type="button"
            data-active={settings.language === "it"}
            onClick={() => updateSettings({ language: "it" })}
          >
            IT
          </button>
          <button
            type="button"
            data-active={settings.language === "en"}
            onClick={() => updateSettings({ language: "en" })}
          >
            EN
          </button>
        </div>
      </main>
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
