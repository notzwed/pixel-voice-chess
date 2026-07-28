import { useCallback } from "react";
import { translate, type TranslationKey } from "../i18n/translations";
import { useSettings } from "../settings/SettingsContext";

export function useTranslation(): (key: TranslationKey) => string {
  const { settings } = useSettings();
  return useCallback((key: TranslationKey) => translate(settings.language, key), [
    settings.language
  ]);
}
