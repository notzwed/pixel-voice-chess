import { useCallback, useEffect, useRef } from "react";
import { AudioManager, type AudioCue } from "../audio/AudioManager";
import { useSettings } from "../settings/SettingsContext";

export function useGameAudio(): (cue: AudioCue) => void {
  const manager = useRef<AudioManager | null>(null);
  const { settings } = useSettings();
  manager.current ??= new AudioManager();

  useEffect(
    () => () => {
      manager.current?.dispose();
      manager.current = null;
    },
    []
  );

  return useCallback(
    (cue: AudioCue) => {
      manager.current?.play(cue, settings);
    },
    [settings]
  );
}
