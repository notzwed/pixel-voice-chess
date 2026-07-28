import { useEffect } from "react";
import { PixelIcon } from "../ui/PixelIcon";
import { useSettings } from "../../settings/SettingsContext";
import { useTranslation } from "../../hooks/useTranslation";
import { useLocaleText } from "../../hooks/useLocaleText";
import styles from "./SettingsDialog.module.css";

interface SettingsDialogProps {
  open: boolean;
  onClose(): void;
}

export function SettingsDialog({
  open,
  onClose
}: SettingsDialogProps): React.JSX.Element | null {
  const { settings, updateSettings, resetSettings } = useSettings();
  const t = useTranslation();
  const l = useLocaleText();

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className={styles.backdrop} onMouseDown={onClose}>
      <section
        className={`${styles.dialog} pixel-panel`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <PixelIcon name="settings" size={26} />
            <h2 id="settings-title">{t("settings")}</h2>
          </div>
          <button
            type="button"
            className="pixel-button"
            data-variant="ghost"
            onClick={onClose}
            aria-label={t("close")}
          >
            ×
          </button>
        </header>
        <div className={styles.grid}>
          <label className="field">
            <span>{t("interfaceLanguage")}</span>
            <select
              className="pixel-select"
              value={settings.language}
              onChange={(event) =>
                updateSettings({ language: event.target.value === "en" ? "en" : "it" })
              }
            >
              <option value="it">{t("italian")}</option>
              <option value="en">{t("english")}</option>
            </select>
          </label>
          <label className="field">
            <span>{t("voiceLanguage")}</span>
            <select
              className="pixel-select"
              value={settings.speechLanguage}
              onChange={(event) => {
                const value = event.target.value;
                updateSettings({
                  speechLanguage:
                    value === "it-IT" || value === "en-US" ? value : "auto"
                });
              }}
            >
              <option value="auto">{t("automatic")}</option>
              <option value="it-IT">Italiano · it-IT</option>
              <option value="en-US">English · en-US</option>
            </select>
          </label>
          <label className="field">
            <span>{t("voiceMode")}</span>
            <select
              className="pixel-select"
              value={settings.voiceMode}
              onChange={(event) =>
                updateSettings({
                  voiceMode: event.target.value === "continuous" ? "continuous" : "push"
                })
              }
            >
              <option value="push">{t("pushToTalk")}</option>
              <option value="continuous">{t("continuous")}</option>
            </select>
          </label>
          <label className="field">
            <span>{l("Scorciatoia voce", "Voice shortcut")}</span>
            <select
              className="pixel-select"
              value={settings.voiceShortcut}
              onChange={(event) => {
                const value = event.target.value;
                updateSettings({
                  voiceShortcut:
                    value === "KeyV" || value === "KeyM" ? value : "Space"
                });
              }}
            >
              <option value="Space">{l("Spazio", "Space")}</option>
              <option value="KeyV">V</option>
              <option value="KeyM">M</option>
            </select>
          </label>
          <label className="field">
            <span>{l("Orientamento preferito", "Preferred orientation")}</span>
            <select
              className="pixel-select"
              value={settings.preferredOrientation}
              onChange={(event) => {
                const value = event.target.value;
                updateSettings({
                  preferredOrientation:
                    value === "white" || value === "black" ? value : "auto"
                });
              }}
            >
              <option value="auto">{l("Automatico", "Automatic")}</option>
              <option value="white">{t("white")}</option>
              <option value="black">{t("black")}</option>
            </select>
          </label>
          <label className="field">
            <span>{l("Velocità animazioni", "Animation speed")}</span>
            <select
              className="pixel-select"
              value={settings.animationSpeed}
              onChange={(event) => {
                const value = event.target.value;
                updateSettings({
                  animationSpeed:
                    value === "slow" || value === "fast" ? value : "normal"
                });
              }}
            >
              <option value="slow">{l("Lenta", "Slow")}</option>
              <option value="normal">{l("Normale", "Normal")}</option>
              <option value="fast">{l("Rapida", "Fast")}</option>
            </select>
          </label>
        </div>
        <fieldset className={styles.switches}>
          <legend>{l("Accessibilità e tavolo", "Accessibility and board")}</legend>
          <label>
            <input
              type="checkbox"
              checked={settings.showCoordinates}
              onChange={(event) => updateSettings({ showCoordinates: event.target.checked })}
            />
            {t("showCoordinates")}
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.reduceMotion}
              onChange={(event) => updateSettings({ reduceMotion: event.target.checked })}
            />
            {t("reduceMotion")}
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.theme === "high-contrast"}
              onChange={(event) =>
                updateSettings({ theme: event.target.checked ? "high-contrast" : "night" })
              }
            />
            {t("highContrast")}
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.confirmResign}
              onChange={(event) => updateSettings({ confirmResign: event.target.checked })}
            />
            {l("Conferma prima dell'abbandono", "Confirm before resigning")}
          </label>
        </fieldset>
        <fieldset className={styles.sound}>
          <legend>{t("sound")}</legend>
          <label>
            <span>{t("masterVolume")}</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.masterVolume}
              onChange={(event) =>
                updateSettings({ masterVolume: Number(event.target.value) })
              }
            />
          </label>
          <label>
            <span>{t("effectsVolume")}</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.effectsVolume}
              onChange={(event) =>
                updateSettings({ effectsVolume: Number(event.target.value) })
              }
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.muted}
              onChange={(event) => updateSettings({ muted: event.target.checked })}
            />
            {t("mute")}
          </label>
        </fieldset>
        <footer>
          <button className="pixel-button" type="button" onClick={resetSettings}>
            {t("reset")}
          </button>
          <button
            className="pixel-button"
            data-variant="primary"
            type="button"
            onClick={onClose}
          >
            {t("close")}
          </button>
        </footer>
      </section>
    </div>
  );
}
