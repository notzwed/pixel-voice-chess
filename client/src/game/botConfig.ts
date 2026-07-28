import type {
  ColorPreference,
  EngineDifficulty,
  InterfaceLanguage
} from "@pixel-voice-chess/shared";

export interface BotGameConfig {
  colorPreference: ColorPreference;
  difficulty: EngineDifficulty;
  moveTimeMs: number;
  explanationsEnabled: boolean;
  explanationLanguage: InterfaceLanguage;
  assistedMode: boolean;
}

const KEY = "pixel-voice-chess:bot-config:v1";

export function defaultBotConfig(
  level: EngineDifficulty,
  language: InterfaceLanguage
): BotGameConfig {
  return {
    colorPreference: "white",
    difficulty: level,
    moveTimeMs: 500,
    explanationsEnabled: true,
    explanationLanguage: language,
    assistedMode: false
  };
}

export function saveBotConfig(config: BotGameConfig): void {
  window.sessionStorage.setItem(KEY, JSON.stringify(config));
  window.localStorage.setItem(
    `${KEY}:preferences`,
    JSON.stringify({
      difficulty: config.difficulty,
      moveTimeMs: config.moveTimeMs,
      explanationsEnabled: config.explanationsEnabled,
      explanationLanguage: config.explanationLanguage,
      assistedMode: config.assistedMode
    })
  );
}

export function loadBotConfig(
  level: EngineDifficulty,
  language: InterfaceLanguage
): BotGameConfig {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return defaultBotConfig(level, language);
    return { ...defaultBotConfig(level, language), ...(JSON.parse(raw) as BotGameConfig) };
  } catch {
    return defaultBotConfig(level, language);
  }
}
