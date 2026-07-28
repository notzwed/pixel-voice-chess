export type AudioCue =
  | "move"
  | "capture"
  | "check"
  | "castle"
  | "promotion"
  | "gameOver"
  | "microphone"
  | "recognized"
  | "invalid"
  | "opponentConnected";

interface AudioPreferences {
  masterVolume: number;
  effectsVolume: number;
  muted: boolean;
}

const cueNotes: Record<AudioCue, Array<{ frequency: number; duration: number; offset: number }>> = {
  move: [{ frequency: 260, duration: 0.045, offset: 0 }],
  capture: [
    { frequency: 150, duration: 0.055, offset: 0 },
    { frequency: 110, duration: 0.05, offset: 0.045 }
  ],
  check: [
    { frequency: 440, duration: 0.06, offset: 0 },
    { frequency: 620, duration: 0.07, offset: 0.07 }
  ],
  castle: [
    { frequency: 220, duration: 0.05, offset: 0 },
    { frequency: 330, duration: 0.05, offset: 0.055 },
    { frequency: 440, duration: 0.07, offset: 0.11 }
  ],
  promotion: [
    { frequency: 330, duration: 0.06, offset: 0 },
    { frequency: 494, duration: 0.06, offset: 0.065 },
    { frequency: 660, duration: 0.1, offset: 0.13 }
  ],
  gameOver: [
    { frequency: 390, duration: 0.1, offset: 0 },
    { frequency: 310, duration: 0.1, offset: 0.11 },
    { frequency: 245, duration: 0.16, offset: 0.22 }
  ],
  microphone: [{ frequency: 540, duration: 0.06, offset: 0 }],
  recognized: [
    { frequency: 520, duration: 0.045, offset: 0 },
    { frequency: 700, duration: 0.07, offset: 0.055 }
  ],
  invalid: [
    { frequency: 180, duration: 0.06, offset: 0 },
    { frequency: 145, duration: 0.08, offset: 0.07 }
  ],
  opponentConnected: [
    { frequency: 360, duration: 0.05, offset: 0 },
    { frequency: 540, duration: 0.08, offset: 0.06 }
  ]
};

export class AudioManager {
  #context: AudioContext | null = null;

  play(cue: AudioCue, preferences: AudioPreferences): void {
    if (preferences.muted) return;
    const volume = preferences.masterVolume * preferences.effectsVolume * 0.13;
    if (volume <= 0) return;
    try {
      this.#context ??= new AudioContext();
      const startAt = this.#context.currentTime + 0.006;
      for (const note of cueNotes[cue]) {
        const oscillator = this.#context.createOscillator();
        const gain = this.#context.createGain();
        oscillator.type = "square";
        oscillator.frequency.setValueAtTime(note.frequency, startAt + note.offset);
        gain.gain.setValueAtTime(0.0001, startAt + note.offset);
        gain.gain.exponentialRampToValueAtTime(volume, startAt + note.offset + 0.008);
        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          startAt + note.offset + note.duration
        );
        oscillator.connect(gain);
        gain.connect(this.#context.destination);
        oscillator.start(startAt + note.offset);
        oscillator.stop(startAt + note.offset + note.duration + 0.015);
      }
    } catch {
      // Audio is enhancement-only; browsers may block it before a user gesture.
    }
  }

  dispose(): void {
    void this.#context?.close();
    this.#context = null;
  }
}
