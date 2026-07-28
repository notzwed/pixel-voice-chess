import type {
  EngineDifficulty,
  InterfaceLanguage,
  SpeechLanguage
} from "@pixel-voice-chess/shared";

export interface AppSettings {
  language: InterfaceLanguage;
  masterVolume: number;
  effectsVolume: number;
  muted: boolean;
  theme: "night" | "high-contrast";
  preferredOrientation: "auto" | "white" | "black";
  voiceMode: "push" | "continuous";
  speechLanguage: SpeechLanguage;
  stockfishLevel: EngineDifficulty;
  animationSpeed: "slow" | "normal" | "fast";
  showCoordinates: boolean;
  reduceMotion: boolean;
  confirmResign: boolean;
  voiceShortcut: "Space" | "KeyV" | "KeyM";
}

export const DEFAULT_SETTINGS: AppSettings = {
  language: "it",
  masterVolume: 0.7,
  effectsVolume: 0.65,
  muted: false,
  theme: "night",
  preferredOrientation: "auto",
  voiceMode: "push",
  speechLanguage: "auto",
  stockfishLevel: 3,
  animationSpeed: "normal",
  showCoordinates: true,
  reduceMotion: false,
  confirmResign: true,
  voiceShortcut: "Space"
};

const SETTINGS_KEY = "pixel-voice-chess:settings:v1";

function numberInRange(value: unknown, fallback: number): number {
  return typeof value === "number" && value >= 0 && value <= 1 ? value : fallback;
}

export function loadSettings(storage: Pick<Storage, "getItem">): AppSettings {
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      masterVolume: numberInRange(parsed.masterVolume, DEFAULT_SETTINGS.masterVolume),
      effectsVolume: numberInRange(parsed.effectsVolume, DEFAULT_SETTINGS.effectsVolume),
      stockfishLevel:
        typeof parsed.stockfishLevel === "number" &&
        parsed.stockfishLevel >= 1 &&
        parsed.stockfishLevel <= 8
          ? parsed.stockfishLevel
          : DEFAULT_SETTINGS.stockfishLevel
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(
  storage: Pick<Storage, "setItem">,
  settings: AppSettings
): void {
  storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
