import { useSettings } from "../settings/SettingsContext";

export function useLocaleText(): (italian: string, english: string) => string {
  const { settings } = useSettings();
  return (italian, english) => settings.language === "en" ? english : italian;
}
