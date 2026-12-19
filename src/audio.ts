import type { Impact } from "./engine/game";

const notes = {
  spin: [550, 275],
  bank: [320],
  spring: [420, 850],
  warp: [330, 494, 660, 988],
  boost: [440, 659, 880],
  splash: [233, 165, 110],
  checkpoint: [587, 880],
  rim: [120, 90],
  putt: [650, 310],
  cup: [784, 988, 1175, 1568],
  click: [880],
};

export class Sound {
  private context?: AudioContext;
  enabled = true;

  unlock() {
    if (!this.enabled || !window.AudioContext) return;
    this.context ??= new AudioContext();
    if (this.context.state === "suspended") void this.context.resume();
  }

  play(effect: Impact | "cup" | "putt" | "click") {
    const c = this.context;
    if (!this.enabled || !c) return;
    const short = ["putt", "bank", "click"].includes(effect);
    notes[effect].forEach((hz, i) => {
      const tone = c.createOscillator(),
        gain = c.createGain();
      const start = c.currentTime + i * (short ? 0.02 : 0.088);
      const end = start + (short ? 0.067 : 0.25);
      tone.type = effect === "cup" ? "sine" : "triangle";
      tone.frequency.setValueAtTime(hz, start);
      if (short) tone.frequency.exponentialRampToValueAtTime(hz * 0.53, end);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.115, start + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      tone.connect(gain).connect(c.destination);
      tone.start(start);
      tone.stop(end);
    });
  }

  close() {
    void this.context?.close();
  }
}
