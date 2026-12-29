"use client";
import PoemResponses from "../../components/PoemResponses";


import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import type { Poem } from "../../../lib/poetry";
import "../poetry.css";
import "./humming.css";

type Movement =
  | "observation"
  | "stained-glass"
  | "other-strings"
  | "prism-marks"
  | "intrusion"
  | "escalation"
  | "storm"
  | "collapse"
  | "reunion"
  | "stillness";

type PrismHue =
  | "dusk"
  | "gold"
  | "maroon"
  | "blue"
  | "white"
  | "red"
  | "marks"
  | "split"
  | "crimson"
  | "storm"
  | "ash"
  | "reunion"
  | "diamond";

type Speaker = "narrator" | "boy" | "scribe" | "rubric";
type OpeningPhase = "thread" | "awaken" | "story" | "revealed";
type FlashKind = "crimson" | "electric" | "fracture" | "gold" | "prism";

interface ParsedLine {
  text: string;
  globalIndex: number;
  speaker: Speaker;
  isTurnStart: boolean;
  isLoud: boolean;
  isEllipsis: boolean;
  isHelveticaLine: boolean;
  isIntrusionStart: boolean;
  isFinaleLast: boolean;
  isStormStart: boolean;
  isStormEnd: boolean;
  isStormCut: boolean;
  flashKind: FlashKind | null;
}

interface ParsedStanza {
  stanzaIndex: number;
  movement: Movement;
  hue: PrismHue;
  stormRank: number;
  isFractureStanza: boolean;
  kind:
    | "normal"
    | "rubric"
    | "ellipsis"
    | "dialogue"
    | "weave"
    | "finale";
  hasMovementShift: boolean;
  lines: ParsedLine[];
}

interface HeroHueSpec {
  id: string;
  line: string;
  stroke: string;
  rgb: [number, number, number];
  glow: string;
  tint: string;
  freqs: [number, number, number]; // Upper, center, lower resonant pitches (Hz)
}

const HERO_HUES: HeroHueSpec[] = [
  {
    id: "white",
    line: "I saw the woman.",
    stroke: "#f3ece0",
    rgb: [243, 236, 224],
    glow: "rgba(238, 230, 214, 0.56)",
    tint: "rgba(238, 230, 214, 0.14)",
    freqs: [329.63, 220.0, 146.83], // E4, A3, D3 (open D sus2)
  },
  {
    id: "blue",
    line: "I saw the kids.",
    stroke: "#8ec0f2",
    rgb: [142, 192, 242],
    glow: "rgba(116, 174, 236, 0.58)",
    tint: "rgba(96, 154, 218, 0.2)",
    freqs: [329.63, 196.0, 130.81], // E4, G3, C3 (spacious Cmaj7)
  },
  {
    id: "gold",
    line: "He saw me.",
    stroke: "#ecc97e",
    rgb: [236, 201, 126],
    glow: "rgba(236, 201, 126, 0.62)",
    tint: "rgba(236, 201, 126, 0.2)",
    freqs: [369.99, 220.0, 146.83], // F#4, A3, D3 (warm D major)
  },
  {
    id: "maroon",
    line: "I thought I saw him.",
    stroke: "#df7d86",
    rgb: [223, 125, 134],
    glow: "rgba(212, 92, 104, 0.58)",
    tint: "rgba(196, 78, 90, 0.2)",
    freqs: [293.66, 185.0, 123.47], // D4, F#3, B2 (melancholic Bm)
  },
  {
    id: "green",
    line: "We all felt it.",
    stroke: "#8fd0af",
    rgb: [143, 208, 175],
    glow: "rgba(122, 196, 160, 0.55)",
    tint: "rgba(104, 176, 142, 0.19)",
    freqs: [329.63, 246.94, 138.59], // E4, B3, C#3 (ethereal Lydian)
  },
  {
    id: "diamond",
    line: "It’s…",
    stroke: "#f8ecd2",
    rgb: [248, 236, 210],
    glow: "rgba(248, 226, 176, 0.72)",
    tint: "rgba(248, 226, 176, 0.22)",
    freqs: [440.0, 293.66, 146.83], // A4, D4, D3 (open cathedral D5 resolution)
  },
];

// Spectral rays fanned out the right side of the optical prism
const SPECTRAL_BANDS: { rgb: [number, number, number]; offset: number; width: number }[] = [
  { rgb: [130, 186, 244], offset: -0.26, width: 0.11 }, // padded blue
  { rgb: [138, 206, 172], offset: -0.12, width: 0.1 },  // cherished green
  { rgb: [242, 234, 218], offset: 0.0, width: 0.12 },   // indifferent white
  { rgb: [236, 198, 118], offset: 0.13, width: 0.11 },  // opulent gold
  { rgb: [214, 96, 108], offset: 0.27, width: 0.11 },   // rust maroon
];

/* ------------------------------------------------------------------
   PURE WEB AUDIO CATHEDRAL "HUM" SYNTHESIZER (ZERO EXTERNAL ASSETS)
   ------------------------------------------------------------------ */

const AMBIENT_HUE_FREQS: Record<PrismHue, [number, number, number]> = {
  dusk: [73.42, 146.83, 220.0],      // D2, D3, A3 (open cathedral D5)
  white: [73.42, 146.83, 220.0],     // D2, D3, A3
  blue: [65.41, 130.81, 196.0],      // C2, C3, G3 (spacious C5)
  gold: [73.42, 146.83, 185.0],      // D2, D3, F#3 (warm D major)
  maroon: [61.74, 123.47, 185.0],    // B1, B2, F#3 (melancholic Bm)
  red: [61.74, 123.47, 185.0],       // B1, B2, F#3
  marks: [69.3, 138.59, 207.65],     // C#2, C#3, G#3
  split: [65.41, 130.81, 196.0],     // C2, C3, G3
  crimson: [61.74, 123.47, 174.61],  // B1, B2, F3 (tense dusk)
  storm: [73.42, 110.0, 146.83],     // D2, A2, D3 (deep storm anchor)
  ash: [65.41, 130.81, 196.0],       // C2, C3, G3 (quiet aftermath)
  reunion: [73.42, 146.83, 220.0],   // D2, D3, A3 (warm resolution)
  diamond: [73.42, 146.83, 220.0],   // D2, D3, A3
};

class HummingAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbIn: GainNode | null = null;
  private ambientNodes: {
    oscSub: OscillatorNode;
    oscRoot: OscillatorNode;
    oscFifth: OscillatorNode;
    oscWarm: OscillatorNode;
    lfoFilter: OscillatorNode;
    lfoAmp: OscillatorNode;
    filter: BiquadFilterNode;
    gain: GainNode;
  } | null = null;
  private currentAmbientHue: PrismHue = "dusk";
  private droneNodes: {
    oscA: OscillatorNode;
    oscB: OscillatorNode;
    oscSub: OscillatorNode;
    gain: GainNode;
    filter: BiquadFilterNode;
  } | null = null;
  private stormNodes: {
    oscSub: OscillatorNode;
    oscFifth: OscillatorNode;
    oscTension: OscillatorNode;
    tensionGain: GainNode;
    gain: GainNode;
    filter: BiquadFilterNode;
  } | null = null;
  private enabled = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0.28;

      const warmth = ctx.createBiquadFilter();
      warmth.type = "lowpass";
      warmth.frequency.value = 2100;
      warmth.Q.value = 0.6;

      // Lush cathedral stereo feedback delay network
      const reverbIn = ctx.createGain();
      reverbIn.gain.value = 0.42;

      const delayL = ctx.createDelay(1.2);
      delayL.delayTime.value = 0.29;
      const delayR = ctx.createDelay(1.2);
      delayR.delayTime.value = 0.43;

      const fbL = ctx.createGain();
      fbL.gain.value = 0.48;
      const fbR = ctx.createGain();
      fbR.gain.value = 0.46;

      const dampL = ctx.createBiquadFilter();
      dampL.type = "lowpass";
      dampL.frequency.value = 1350;
      const dampR = ctx.createBiquadFilter();
      dampR.type = "lowpass";
      dampR.frequency.value = 1200;

      reverbIn.connect(delayL);
      reverbIn.connect(delayR);
      delayL.connect(dampL);
      dampL.connect(fbL);
      fbL.connect(delayR);
      delayR.connect(dampR);
      dampR.connect(fbR);
      fbR.connect(delayL);

      dampL.connect(master);
      dampR.connect(master);

      master.connect(warmth);
      warmth.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.reverbIn = reverbIn;
    }

    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(next: boolean) {
    this.enabled = next;
    if (next) {
      const ctx = this.ensureContext();
      if (ctx && this.masterGain) {
        this.masterGain.gain.cancelScheduledValues(ctx.currentTime);
        this.masterGain.gain.setTargetAtTime(0.28, ctx.currentTime, 0.06);
      }
      this.startAmbientHum(this.currentAmbientHue);
    } else {
      this.stopAmbientHum();
      this.stopDrone();
      this.stopStormDrone();
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      }
    }
  }

  startAmbientHum(hue: PrismHue = "dusk") {
    this.currentAmbientHue = hue;
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.reverbIn) return;

    if (this.ambientNodes) {
      this.setAmbientHue(hue);
      return;
    }

    const now = ctx.currentTime;
    const [subF, rootF, fifthF] = AMBIENT_HUE_FREQS[hue] ?? AMBIENT_HUE_FREQS.dusk;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.145, now + 1.4);

    // Slow breathing volume modulation so the hum feels organic and alive
    const ampBreath = ctx.createGain();
    ampBreath.gain.setValueAtTime(1.0, now);
    const lfoAmp = ctx.createOscillator();
    lfoAmp.type = "sine";
    lfoAmp.frequency.setValueAtTime(0.09, now); // ~11s breath cycle
    const lfoAmpDepth = ctx.createGain();
    lfoAmpDepth.gain.setValueAtTime(0.22, now);
    lfoAmp.connect(lfoAmpDepth);
    lfoAmpDepth.connect(ampBreath.gain);

    // Velvet lowpass filter with slow harmonic swell
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(460, now);
    filter.Q.value = 0.85;

    const lfoFilter = ctx.createOscillator();
    lfoFilter.type = "sine";
    lfoFilter.frequency.setValueAtTime(0.13, now); // ~7.7s shimmer cycle
    const lfoFilterDepth = ctx.createGain();
    lfoFilterDepth.gain.setValueAtTime(185, now);
    lfoFilter.connect(lfoFilterDepth);
    lfoFilterDepth.connect(filter.frequency);

    const oscSub = ctx.createOscillator();
    oscSub.type = "sine";
    oscSub.frequency.setValueAtTime(subF, now);

    const oscRoot = ctx.createOscillator();
    oscRoot.type = "triangle";
    oscRoot.frequency.setValueAtTime(rootF, now);

    // Slightly detuned twin for warm bowed-string chorus shimmer
    const oscWarm = ctx.createOscillator();
    oscWarm.type = "sine";
    oscWarm.frequency.setValueAtTime(rootF * 1.003, now);

    const oscFifth = ctx.createOscillator();
    oscFifth.type = "sine";
    oscFifth.frequency.setValueAtTime(fifthF, now);

    const subGain = ctx.createGain();
    subGain.gain.value = 0.42;
    const rootGain = ctx.createGain();
    rootGain.gain.value = 0.34;
    const warmGain = ctx.createGain();
    warmGain.gain.value = 0.28;
    const fifthGain = ctx.createGain();
    fifthGain.gain.value = 0.22;

    oscSub.connect(subGain).connect(filter);
    oscRoot.connect(rootGain).connect(filter);
    oscWarm.connect(warmGain).connect(filter);
    oscFifth.connect(fifthGain).connect(filter);

    filter.connect(ampBreath);
    ampBreath.connect(gain);
    gain.connect(this.masterGain);
    gain.connect(this.reverbIn);

    oscSub.start(now);
    oscRoot.start(now);
    oscWarm.start(now);
    oscFifth.start(now);
    lfoFilter.start(now);
    lfoAmp.start(now);

    this.ambientNodes = {
      oscSub,
      oscRoot,
      oscFifth,
      oscWarm,
      lfoFilter,
      lfoAmp,
      filter,
      gain,
    };
  }

  setAmbientHue(hue: PrismHue) {
    this.currentAmbientHue = hue;
    if (!this.ambientNodes || !this.ctx) return;
    const now = this.ctx.currentTime;
    const [subF, rootF, fifthF] = AMBIENT_HUE_FREQS[hue] ?? AMBIENT_HUE_FREQS.dusk;
    const { oscSub, oscRoot, oscWarm, oscFifth } = this.ambientNodes;
    oscSub.frequency.setTargetAtTime(subF, now, 1.35);
    oscRoot.frequency.setTargetAtTime(rootF, now, 1.35);
    oscWarm.frequency.setTargetAtTime(rootF * 1.003, now, 1.35);
    oscFifth.frequency.setTargetAtTime(fifthF, now, 1.35);
  }

  stopAmbientHum() {
    if (!this.ambientNodes || !this.ctx) return;
    const { oscSub, oscRoot, oscFifth, oscWarm, lfoFilter, lfoAmp, gain } =
      this.ambientNodes;
    const now = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

    const stopAt = now + 0.62;
    try {
      oscSub.stop(stopAt);
      oscRoot.stop(stopAt);
      oscWarm.stop(stopAt);
      oscFifth.stop(stopAt);
      lfoFilter.stop(stopAt);
      lfoAmp.stop(stopAt);
    } catch {
      // already stopped
    }
    this.ambientNodes = null;
  }

  pluck(freq: number, intensity = 0.7) {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.reverbIn) return;

    const now = ctx.currentTime;
    const amp = Math.min(0.32, Math.max(0.06, intensity * 0.24));

    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(0.0001, now);
    voiceGain.gain.linearRampToValueAtTime(amp, now + 0.022);
    voiceGain.gain.exponentialRampToValueAtTime(0.0008, now + 2.75);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(Math.min(3200, freq * 7.5), now);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(320, freq * 2.1),
      now + 2.2
    );

    // Warm bowed/plucked harmonic pair (fundamental triangle + gently detuned sine + glass octave)
    const osc1 = ctx.createOscillator();
    osc1.type = "triangle";
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(freq * 1.0025, now);

    const oscOver = ctx.createOscillator();
    oscOver.type = "sine";
    oscOver.frequency.setValueAtTime(freq * 2, now);

    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(amp * 0.28, now);
    overGain.gain.exponentialRampToValueAtTime(0.0005, now + 1.4);

    osc1.connect(filter);
    osc2.connect(filter);
    oscOver.connect(overGain);
    overGain.connect(filter);

    filter.connect(voiceGain);
    voiceGain.connect(this.masterGain);
    voiceGain.connect(this.reverbIn);

    osc1.start(now);
    osc2.start(now);
    oscOver.start(now);

    const stopAt = now + 2.9;
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    oscOver.stop(stopAt);
  }

  startDrone(baseFreq: number) {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.reverbIn) return;
    if (this.droneNodes) return;

    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 1.15);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.linearRampToValueAtTime(1250, now + 1.6);

    const oscSub = ctx.createOscillator();
    oscSub.type = "sine";
    oscSub.frequency.setValueAtTime(baseFreq * 0.5, now);

    const oscA = ctx.createOscillator();
    oscA.type = "triangle";
    oscA.frequency.setValueAtTime(baseFreq, now);

    const oscB = ctx.createOscillator();
    oscB.type = "sine";
    oscB.frequency.setValueAtTime(baseFreq * 1.498, now); // resonant fifth

    oscSub.connect(filter);
    oscA.connect(filter);
    oscB.connect(filter);

    filter.connect(gain);
    gain.connect(this.masterGain);
    gain.connect(this.reverbIn);

    oscSub.start(now);
    oscA.start(now);
    oscB.start(now);

    this.droneNodes = { oscA, oscB, oscSub, gain, filter };
  }

  stopDrone() {
    if (!this.droneNodes || !this.ctx) return;
    const { oscA, oscB, oscSub, gain } = this.droneNodes;
    const now = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

    const stopAt = now + 0.72;
    try {
      oscA.stop(stopAt);
      oscB.stop(stopAt);
      oscSub.stop(stopAt);
    } catch {
      // already stopped
    }
    this.droneNodes = null;
  }

  playChordBloom(freqs: [number, number, number]) {
    if (!this.enabled) return;
    this.pluck(freqs[2], 0.85);
    window.setTimeout(() => this.pluck(freqs[1], 0.75), 65);
    window.setTimeout(() => this.pluck(freqs[0], 0.68), 140);
  }

  setStormIntensity(level: number) {
    const clamped = Math.max(0, Math.min(1, level));
    if (!this.enabled || clamped < 0.03) {
      this.stopStormDrone();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.reverbIn) return;
    const now = ctx.currentTime;

    if (!this.stormNodes) {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(190, now);
      filter.Q.value = 1.4;

      const oscSub = ctx.createOscillator();
      oscSub.type = "sawtooth";
      oscSub.frequency.setValueAtTime(73.42, now); // deep D2 cello/organ pedal

      const oscFifth = ctx.createOscillator();
      oscFifth.type = "triangle";
      oscFifth.frequency.setValueAtTime(110.0, now); // resonant A2 fifth

      const oscTension = ctx.createOscillator();
      oscTension.type = "sine";
      oscTension.frequency.setValueAtTime(155.56, now); // haunting Eb3 tension overtone

      const tensionGain = ctx.createGain();
      tensionGain.gain.setValueAtTime(0.0001, now);

      oscSub.connect(filter);
      oscFifth.connect(filter);
      oscTension.connect(tensionGain);
      tensionGain.connect(filter);

      filter.connect(gain);
      gain.connect(this.masterGain);
      gain.connect(this.reverbIn);

      oscSub.start(now);
      oscFifth.start(now);
      oscTension.start(now);

      this.stormNodes = {
        oscSub,
        oscFifth,
        oscTension,
        tensionGain,
        gain,
        filter,
      };
    }

    const { gain, filter, tensionGain } = this.stormNodes;
    const targetGain = 0.028 + Math.pow(clamped, 1.35) * 0.21;
    const targetCutoff = 190 + Math.pow(clamped, 1.2) * 860;
    const targetTension = clamped > 0.45 ? (clamped - 0.45) * 0.48 : 0.0001;

    gain.gain.setTargetAtTime(targetGain, now, 0.24);
    filter.frequency.setTargetAtTime(targetCutoff, now, 0.24);
    tensionGain.gain.setTargetAtTime(targetTension, now, 0.28);
  }

  stopStormDrone() {
    if (!this.stormNodes || !this.ctx) return;
    const { oscSub, oscFifth, oscTension, gain } = this.stormNodes;
    const now = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

    const stopAt = now + 0.62;
    try {
      oscSub.stop(stopAt);
      oscFifth.stop(stopAt);
      oscTension.stop(stopAt);
    } catch {
      // already stopped
    }
    this.stormNodes = null;
  }

  dispose() {
    this.stopAmbientHum();
    this.stopDrone();
    this.stopStormDrone();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

/* ------------------------------------------------------------------
   POEM STRUCTURE & SIDE-STRING HELPERS (PRESERVED VERBATIM)
   ------------------------------------------------------------------ */

function countLines(poem: Poem): number {
  return poem.stanzas.reduce((sum, stanza) => sum + stanza.length, 0);
}

function readingTime(poem: Poem): number {
  const words = poem.stanzas
    .flat()
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;

  return Math.max(1, Math.round(words / 150));
}

function isLoudLine(text: string): boolean {
  const letters = text.replace(/[^A-Za-z]/g, "");
  if (letters.length < 4) return false;
  const upper = letters.replace(/[^A-Z]/g, "").length;
  return upper / letters.length >= 0.78;
}

function isEllipsisLine(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.length >= 4 && /^[.…\s]+$/.test(trimmed);
}

function classifyMovement(lineIdx: number): {
  movement: Movement;
  hue: PrismHue;
} {
  if (lineIdx < 75) {
    return { movement: "observation", hue: "dusk" };
  }
  if (lineIdx < 130) {
    return { movement: "stained-glass", hue: lineIdx < 105 ? "gold" : "maroon" };
  }
  if (lineIdx < 274) {
    return { movement: "other-strings", hue: "blue" };
  }
  if (lineIdx < 583) {
    if (lineIdx < 349) return { movement: "prism-marks", hue: "white" };
    if (lineIdx < 355) return { movement: "prism-marks", hue: "red" };
    if (lineIdx < 487) return { movement: "prism-marks", hue: "blue" };
    return { movement: "prism-marks", hue: "marks" };
  }
  if (lineIdx < 702) {
    return { movement: "intrusion", hue: "split" };
  }
  if (lineIdx < 913) {
    return { movement: "escalation", hue: "crimson" };
  }
  if (lineIdx < 1167) {
    return { movement: "storm", hue: "storm" };
  }
  if (lineIdx < 1179) {
    return { movement: "reunion", hue: "reunion" };
  }
  return { movement: "stillness", hue: "diamond" };
}

function detectPeakFlash(text: string): FlashKind | null {
  const t = text.trim();
  if (t === "“LOUDER.”") return "crimson";
  if (t.startsWith("“ALL OF THEM, I DON’T THINK ANY OF IT IS TRUE")) {
    return "electric";
  }
  if (t.startsWith("MY FABLE’S BROKEN")) return "fracture";
  if (t.startsWith("BECAUSE ETHEREALNESS NEVER ASKED FOR REALISM")) {
    return "gold";
  }
  if (t.startsWith("THE PRISM KEPT CHANGING THE HUES")) return "prism";
  return null;
}

function parsePoemStructure(stanzas: string[][]): ParsedStanza[] {
  let globalIdx = 0;
  let dialogueStarted = false;
  let inQuote = false;
  let prevMovement: Movement | null = null;

  return stanzas.map((rawLines, stanzaIndex) => {
    const startIdx = globalIdx;
    const { movement, hue } = classifyMovement(startIdx);
    const hasMovementShift =
      prevMovement !== null && prevMovement !== movement;
    prevMovement = movement;

    const stormRank =
      movement === "storm"
        ? Number(
            Math.min(
              1,
              Math.max(0.12, 0.12 + ((startIdx - 913) / (1136 - 913)) * 0.88)
            ).toFixed(3)
          )
        : 0;
    const isFractureStanza = startIdx >= 1020 && startIdx < 1065;

    const firstLine = rawLines[0] ?? "";
    const isRubricStanza = firstLine.startsWith("Quoted: Mystery Scribe");
    const isWeaveStanza =
      rawLines.length === 7 &&
      rawLines[0].trim() === "“It”" &&
      rawLines[6].trim() === "“Once”";
    const isFinaleStanza =
      rawLines.length === 3 &&
      rawLines[0].trim() === "I feel it." &&
      rawLines[2].trim() === "Your humming.";
    const isPureEllipsis =
      rawLines.length === 1 && isEllipsisLine(rawLines[0]);

    let prevSpeaker: Speaker | null = null;

    const lines: ParsedLine[] = rawLines.map((text) => {
      const idx = globalIdx;
      globalIdx += 1;

      const isIntrusionStart = text.trim() === "“Am I intruding?”";
      if (isIntrusionStart) {
        dialogueStarted = true;
      }

      let speaker: Speaker = "narrator";
      if (isRubricStanza) {
        speaker = "rubric";
      } else if (dialogueStarted) {
        const opens = (text.match(/“/g) || []).length;
        const closes = (text.match(/”/g) || []).length;

        if (opens > 0 && !inQuote) {
          speaker = "scribe";
          if (closes < opens) {
            inQuote = true;
          }
        } else if (inQuote) {
          speaker = "scribe";
          if (closes > opens) {
            inQuote = false;
          }
        } else {
          speaker = "boy";
        }
      }

      const isTurnStart =
        dialogueStarted &&
        prevSpeaker !== null &&
        prevSpeaker !== speaker;
      prevSpeaker = speaker;

      return {
        text,
        globalIndex: idx,
        speaker,
        isTurnStart,
        isLoud:
          movement !== "stillness" &&
          dialogueStarted &&
          isLoudLine(text),
        isEllipsis: isEllipsisLine(text),
        isHelveticaLine: text.includes(
          "Helvetica bold turned into Times smooth"
        ),
        isIntrusionStart,
        isFinaleLast: isFinaleStanza && text.trim() === "Your humming.",
        isStormStart: text.trim().startsWith("NO, NO, NO, I DON’T"),
        isStormEnd: text.trim().includes("NOT KNOW WHERE TO END"),
        isStormCut: text.trim() === "“THEN DON’T.”",
        flashKind: detectPeakFlash(text),
      };
    });

    const kind: ParsedStanza["kind"] = isRubricStanza
      ? "rubric"
      : isPureEllipsis
        ? "ellipsis"
        : isWeaveStanza
          ? "weave"
          : isFinaleStanza
            ? "finale"
            : dialogueStarted
              ? "dialogue"
              : "normal";

    return {
      stanzaIndex,
      movement,
      hue,
      stormRank,
      isFractureStanza,
      kind,
      hasMovementShift,
      lines,
    };
  });
}

function renderSpecialLineText(line: ParsedLine) {
  if (!line.isHelveticaLine) {
    return line.text;
  }

  const parts = line.text.split(/(Helvetica bold|Times smooth)/);
  return parts.map((part, i) => {
    if (part === "Helvetica bold") {
      return (
        <span key={i} className="humming-helvetica-bold">
          {part}
        </span>
      );
    }
    if (part === "Times smooth") {
      return (
        <span key={i} className="humming-times-smooth">
          {part}
        </span>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function buildSideStringPath(
  baseX: number,
  amp: number,
  phase: number,
  frequency: number,
  knotPull: number,
  stormOverdrive = 0
): string {
  const steps = stormOverdrive > 0.15 ? 96 : 64;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = t * 1000;
    const env = Math.sin(Math.PI * t);
    const wave = Math.sin(t * Math.PI * frequency + phase) * amp * env;
    const jaggedOvertone =
      stormOverdrive > 0.04
        ? Math.sin(t * Math.PI * (frequency * 2.35) - phase * 1.85) *
          (stormOverdrive * 8.5) *
          env
        : 0;
    const crossBell = Math.exp(-Math.pow((t - 0.52) / 0.19, 2));
    const x = baseX + wave + jaggedOvertone + knotPull * crossBell;
    pts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(" ");
}

/* ------------------------------------------------------------------
   HERO CANVAS SIMULATION TYPES
   ------------------------------------------------------------------ */

interface StarMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  twinklePhase: number;
  tintMix: number;
}

interface AcousticRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  lineWidth: number;
  rgb: [number, number, number];
}

interface StringSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  rgb: [number, number, number];
}

interface PlayableString {
  yOffsetRatio: number; // relative to hero center Y
  amp: number;
  phase: number;
  freqSpeed: number;
  pluckX: number; // 0..1
  grabbed: boolean;
  grabX: number;
  grabY: number;
  lastPluckMs: number;
}

export default function HummingClient({ poem }: { poem: Poem }) {
  const parsedStanzas = useMemo(
    () => parsePoemStructure(poem.stanzas),
    [poem.stanzas]
  );

  const [progress, setProgress] = useState(0);
  const [activeMovement, setActiveMovement] =
    useState<Movement>("observation");
  const [activeHue, setActiveHue] = useState<PrismHue>("dusk");
  const [heroHueIndex, setHeroHueIndex] = useState(0);
  const [heroVibrating, setHeroVibrating] = useState(false);
  const [isHolding, setIsHolding] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [openingPhase, setOpeningPhase] = useState<OpeningPhase>("thread");
  const [introRunId, setIntroRunId] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [stormTier, setStormTier] = useState(0);
  const [activeFlash, setActiveFlash] = useState<{
    kind: FlashKind;
    id: number;
  } | null>(null);
  const [pastHero, setPastHero] = useState(false);

  const readerRootRef = useRef<HTMLDivElement | null>(null);
  const heroSectionRef = useRef<HTMLElement | null>(null);
  const heroBackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const heroStringsCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prismObjRef = useRef<HTMLDivElement | null>(null);
  const prismPhotoRef = useRef<HTMLImageElement | null>(null);
  const prismSheenRef = useRef<HTMLSpanElement | null>(null);
  const backdropPhotoRef = useRef<HTMLImageElement | null>(null);

  const leftStringRef = useRef<SVGPathElement | null>(null);
  const rightStringRef = useRef<SVGPathElement | null>(null);
  const leftEchoStringRef = useRef<SVGPathElement | null>(null);
  const rightEchoStringRef = useRef<SVGPathElement | null>(null);
  const stanzaRefs = useRef<(HTMLDivElement | null)[]>([]);
  const stormStartLineRef = useRef<HTMLParagraphElement | null>(null);
  const stormEndLineRef = useRef<HTMLParagraphElement | null>(null);
  const stormCutLineRef = useRef<HTMLParagraphElement | null>(null);
  const flashLineRefs = useRef<Map<number, HTMLParagraphElement>>(new Map());
  const lastFlashAtRef = useRef(0);
  const flashClearTimeoutRef = useRef(0);
  const stormTierRef = useRef(0);

  const audioRef = useRef<HummingAudioEngine | null>(null);
  const heroHueRef = useRef(0);
  const openingPhaseRef = useRef<OpeningPhase>("thread");
  const heroInViewRef = useRef(true);
  const vibrateTimeoutRef = useRef<number>(0);

  // Physics state for the living hero instrument (kept in ref for 60fps zero-re-render frames)
  const heroSimRef = useRef({
    width: 1200,
    height: 760,
    centerX: 600,
    centerY: 320,
    stringSpacing: 58,
    pointerX: 0.5,
    pointerY: 0.44,
    smoothX: 0.5,
    smoothY: 0.44,
    prevPointerY: -1,
    pointerActive: false,
    isPointerDown: false,
    downTime: 0,
    downX: 0,
    downY: 0,
    holdCharge: 0, // 0..1 resonance buildup while holding
    holdActive: false,
    lastHoldPulseMs: 0,
    lastBeatAdvanceMs: 0,
    beamReveal: 0, // 0..1 smooth fade-in of refracted beams
    motes: [] as StarMote[],
    ripples: [] as AcousticRipple[],
    sparks: [] as StringSpark[],
    strings: [
      {
        yOffsetRatio: -1,
        amp: 0,
        phase: 0,
        freqSpeed: 0.48,
        pluckX: 0.5,
        grabbed: false,
        grabX: 0.5,
        grabY: 0,
        lastPluckMs: 0,
      },
      {
        yOffsetRatio: 0,
        amp: 0,
        phase: 0,
        freqSpeed: 0.41,
        pluckX: 0.5,
        grabbed: false,
        grabX: 0.5,
        grabY: 0,
        lastPluckMs: 0,
      },
      {
        yOffsetRatio: 1,
        amp: 0,
        phase: 0,
        freqSpeed: 0.35,
        pluckX: 0.5,
        grabbed: false,
        grabX: 0.5,
        grabY: 0,
        lastPluckMs: 0,
      },
    ] as PlayableString[],
  });

  const scrollWaveRef = useRef({
    amp: 2,
    phase: 0,
    lastScrollY: 0,
    rafId: 0,
    movement: "observation" as Movement,
    storm: 0,
  });

  const currentHeroHue = HERO_HUES[heroHueIndex];
  const effectiveOpeningPhase: OpeningPhase = reducedMotion
    ? "revealed"
    : openingPhase;

  useEffect(() => {
    heroHueRef.current = heroHueIndex;
  }, [heroHueIndex]);

  useEffect(() => {
    openingPhaseRef.current = effectiveOpeningPhase;
    if (effectiveOpeningPhase === "revealed") {
      heroSimRef.current.beamReveal = 1;
    }
  }, [effectiveOpeningPhase]);

  // Initialize & dispose Web Audio synthesizer cleanly
  useEffect(() => {
    const engine = new HummingAudioEngine();
    audioRef.current = engine;
    return () => {
      engine.dispose();
      audioRef.current = null;
    };
  }, []);

  // Respect prefers-reduced-motion
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setReducedMotion(mq.matches);
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Keep movement synced into ref for scroll string physics
  useEffect(() => {
    scrollWaveRef.current.movement = activeMovement;
  }, [activeMovement]);

  // Spawn an expanding acoustic ripple + glowing sparks in the hero canvas
  const spawnRipple = useCallback(
    (
      x: number,
      y: number,
      maxRadius: number,
      rgb: [number, number, number],
      lineWidth = 1.4
    ) => {
      const sim = heroSimRef.current;
      sim.ripples.push({
        x,
        y,
        radius: 10,
        maxRadius,
        alpha: 0.72,
        lineWidth,
        rgb,
      });
      if (sim.ripples.length > 16) {
        sim.ripples.shift();
      }
    },
    []
  );

  const spawnSparks = useCallback(
    (
      x: number,
      y: number,
      count: number,
      rgb: [number, number, number]
    ) => {
      const sim = heroSimRef.current;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.6 + Math.random() * 2.2;
        sim.sparks.push({
          x: x + (Math.random() - 0.5) * 44,
          y: y + (Math.random() - 0.5) * 10,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.35,
          life: 0,
          maxLife: 28 + Math.random() * 34,
          size: 1.1 + Math.random() * 1.9,
          rgb,
        });
      }
      if (sim.sparks.length > 110) {
        sim.sparks.splice(0, sim.sparks.length - 110);
      }
    },
    []
  );

  const pulseTitleResonance = useCallback((durationMs = 900) => {
    setHeroVibrating(true);
    if (vibrateTimeoutRef.current) {
      window.clearTimeout(vibrateTimeoutRef.current);
    }
    vibrateTimeoutRef.current = window.setTimeout(() => {
      setHeroVibrating(false);
    }, durationMs);
  }, []);

  // Pluck a specific string (0 = upper, 1 = center hero, 2 = lower)
  const pluckString = useCallback(
    (
      stringIdx: number,
      amplitude = 26,
      xNorm = 0.5,
      advanceHue = false,
      playAudio = true
    ) => {
      const sim = heroSimRef.current;
      const str = sim.strings[stringIdx];
      if (!str) return;

      let nextHueIdx = heroHueRef.current;
      if (advanceHue) {
        nextHueIdx = (heroHueRef.current + 1) % HERO_HUES.length;
        heroHueRef.current = nextHueIdx;
        setHeroHueIndex(nextHueIdx);
      }

      const hueSpec = HERO_HUES[nextHueIdx];
      const now = performance.now();
      str.lastPluckMs = now;
      str.pluckX = Math.max(0.08, Math.min(0.92, xNorm));
      str.amp = Math.min(44, Math.max(str.amp + amplitude * 0.45, amplitude));

      // Gentle sympathetic vibration on sibling strings
      sim.strings.forEach((other, idx) => {
        if (idx !== stringIdx) {
          other.amp = Math.min(24, Math.max(other.amp, amplitude * 0.28));
        }
      });

      const cx = sim.width * str.pluckX;
      const cy = sim.centerY + str.yOffsetRatio * sim.stringSpacing;

      if (!reducedMotion) {
        spawnRipple(
          cx,
          cy,
          Math.min(sim.width, sim.height) * (0.34 + amplitude * 0.008),
          hueSpec.rgb,
          stringIdx === 1 ? 1.55 : 1.05
        );
        spawnSparks(cx, cy, stringIdx === 1 ? 10 : 6, hueSpec.rgb);
        pulseTitleResonance(950);
      }

      if (playAudio && audioRef.current) {
        audioRef.current.pluck(
          hueSpec.freqs[stringIdx],
          Math.min(1, amplitude / 30)
        );
      }
    },
    [pulseTitleResonance, reducedMotion, spawnRipple, spawnSparks]
  );

  // Cycle prism hue + strum full chord (used by hue button & hold release)
  const triggerFullStrum = useCallback(
    (advanceHue = true) => {
      let nextHueIdx = heroHueRef.current;
      if (advanceHue) {
        nextHueIdx = (heroHueRef.current + 1) % HERO_HUES.length;
        heroHueRef.current = nextHueIdx;
        setHeroHueIndex(nextHueIdx);
      }

      const hueSpec = HERO_HUES[nextHueIdx];
      const sim = heroSimRef.current;
      const cx = sim.centerX;
      const cy = sim.centerY;

      sim.strings[1].amp = 32;
      sim.strings[1].pluckX = 0.5;
      sim.strings[0].amp = 21;
      sim.strings[0].pluckX = 0.46;
      sim.strings[2].amp = 22;
      sim.strings[2].pluckX = 0.54;

      if (!reducedMotion) {
        spawnRipple(
          cx,
          cy,
          Math.max(sim.width, sim.height) * 0.56,
          hueSpec.rgb,
          1.8
        );
        spawnRipple(
          cx,
          cy,
          Math.max(sim.width, sim.height) * 0.34,
          [245, 238, 224],
          1.1
        );
        spawnSparks(cx, cy, 18, hueSpec.rgb);
        pulseTitleResonance(1250);
      }

      if (audioRef.current) {
        audioRef.current.playChordBloom(hueSpec.freqs);
      }
    },
    [pulseTitleResonance, reducedMotion, spawnRipple, spawnSparks]
  );

  // Toggle Web Audio Cathedral Hum
  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (audioRef.current) {
        audioRef.current.setEnabled(next);
        if (next) {
          const hueSpec = HERO_HUES[heroHueRef.current];
          audioRef.current.playChordBloom(hueSpec.freqs);
          // Visual resonance confirmation when enabling sound
          pluckString(1, 20, 0.5, false, false);
        }
      }
      return next;
    });
  }, [pluckString]);

  // Auto-Playing Cinematic Title Sequence:
  // Prism awakens -> 6 beats play automatically -> "It's…" drops directly into the big "Humming" title
  useEffect(() => {
    if (reducedMotion) {
      heroHueRef.current = HERO_HUES.length - 1;
      heroSimRef.current.beamReveal = 1;
      return;
    }

    const timers: number[] = [];
    const schedule = (ms: number, fn: () => void) => {
      timers.push(window.setTimeout(fn, ms));
    };

    heroSimRef.current.beamReveal = 0;

    // 0.38s — Single thread self-plucks and fractures into the faceted optical prism
    schedule(380, () => {
      setOpeningPhase("awaken");
      heroHueRef.current = 0;
      setHeroHueIndex(0);
      pluckString(1, 24, 0.5, false, false);
    });

    // 1.35s — Beat 1: "I saw the woman."
    schedule(1350, () => {
      setOpeningPhase("story");
      heroHueRef.current = 0;
      setHeroHueIndex(0);
      pluckString(0, 13, 0.44, false, true);
    });

    // 2.90s — Beat 2: "I saw the kids."
    schedule(2900, () => {
      heroHueRef.current = 1;
      setHeroHueIndex(1);
      pluckString(2, 14, 0.56, false, true);
    });

    // 4.45s — Beat 3: "He saw me."
    schedule(4450, () => {
      heroHueRef.current = 2;
      setHeroHueIndex(2);
      pluckString(1, 16, 0.5, false, true);
    });

    // 6.00s — Beat 4: "I thought I saw him."
    schedule(6000, () => {
      heroHueRef.current = 3;
      setHeroHueIndex(3);
      pluckString(0, 15, 0.46, false, true);
    });

    // 7.65s — Beat 5: "We all felt it."
    schedule(7650, () => {
      heroHueRef.current = 4;
      setHeroHueIndex(4);
      pluckString(2, 18, 0.52, false, true);
      pluckString(1, 14, 0.48, false, false);
    });

    // 9.30s — Beat 6: "It’s…" (suspense breath right before the reveal)
    schedule(9300, () => {
      heroHueRef.current = 5;
      setHeroHueIndex(5);
      pluckString(1, 20, 0.5, false, true);
    });

    // 10.70s — THE REVEAL: Full chord & diamond ripple drop straight into "Humming"
    schedule(10700, () => {
      setOpeningPhase("revealed");
      triggerFullStrum(false);
    });

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      if (vibrateTimeoutRef.current) {
        window.clearTimeout(vibrateTimeoutRef.current);
      }
    };
  }, [reducedMotion, introRunId, pluckString, triggerFullStrum]);

  const skipToReveal = useCallback(() => {
    heroHueRef.current = HERO_HUES.length - 1;
    setHeroHueIndex(HERO_HUES.length - 1);
    setOpeningPhase("revealed");
    heroSimRef.current.beamReveal = 1;
    triggerFullStrum(false);
  }, [triggerFullStrum]);

  const replayIntro = useCallback(() => {
    if (reducedMotion) return;
    heroHueRef.current = 0;
    setHeroHueIndex(0);
    setOpeningPhase("thread");
    setIntroRunId((n) => n + 1);
  }, [reducedMotion]);

  // Pause hero canvas when scrolled below the hero so reading stays 60fps effortless
  useEffect(() => {
    const heroEl = heroSectionRef.current;
    if (!heroEl) return;

    const io = new IntersectionObserver(
      (entries) => {
        const inView = entries[0]?.isIntersecting ?? true;
        heroInViewRef.current = inView;
        setPastHero(!inView);
      },
      { threshold: 0.01 }
    );
    io.observe(heroEl);
    return () => io.disconnect();
  }, []);

  // Main Hero Living Canvas Loop: Optical Prism Beams + Stardust + Ripples + 3 Elastic Strings
  useEffect(() => {
    const heroEl = heroSectionRef.current;
    const backCanvas = heroBackCanvasRef.current;
    const strCanvas = heroStringsCanvasRef.current;
    if (!heroEl || !backCanvas || !strCanvas) return;

    const backCtx = backCanvas.getContext("2d");
    const strCtx = strCanvas.getContext("2d");
    if (!backCtx || !strCtx) return;

    const sim = heroSimRef.current;

    const initMotes = (w: number, h: number) => {
      const count = w < 640 ? 48 : 88;
      const motes: StarMote[] = [];
      for (let i = 0; i < count; i++) {
        motes.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.24,
          vy: -0.06 - Math.random() * 0.18,
          size: 0.8 + Math.random() * 1.9,
          alpha: 0.18 + Math.random() * 0.55,
          twinklePhase: Math.random() * Math.PI * 2,
          tintMix: Math.random(),
        });
      }
      sim.motes = motes;
    };

    const resize = () => {
      const rect = heroEl.getBoundingClientRect();
      const w = Math.max(320, rect.width);
      const h = Math.max(520, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      sim.width = w;
      sim.height = h;

      if (prismObjRef.current) {
        const pRect = prismObjRef.current.getBoundingClientRect();
        sim.centerX = pRect.left - rect.left + pRect.width * 0.5;
        sim.centerY = pRect.top - rect.top + pRect.height * 0.48;
        sim.stringSpacing = Math.max(38, pRect.height * 0.19);
      } else {
        sim.centerX = w * 0.5;
        sim.centerY = h * 0.4;
        sim.stringSpacing = 56;
      }

      backCanvas.width = Math.round(w * dpr);
      backCanvas.height = Math.round(h * dpr);
      backCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      strCanvas.width = Math.round(w * dpr);
      strCanvas.height = Math.round(h * dpr);
      strCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (sim.motes.length === 0) {
        initMotes(w, h);
      }
    };

    resize();
    window.addEventListener("resize", resize);
    const ro = new ResizeObserver(() => resize());
    ro.observe(heroEl);

    let rafId = 0;
    let time = 0;

    const renderFrame = (now: number) => {
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }

      if (!heroInViewRef.current && !reducedMotion) {
        return;
      }

      time += 0.016;
      const w = sim.width;
      const h = sim.height;
      const cx = sim.centerX;
      const cy = sim.centerY;
      const hueSpec = HERO_HUES[heroHueRef.current];
      const [hr, hg, hb] = hueSpec.rgb;
      const phase = openingPhaseRef.current;

      // Smooth pointer damping
      sim.smoothX += (sim.pointerX - sim.smoothX) * 0.075;
      sim.smoothY += (sim.pointerY - sim.smoothY) * 0.075;

      const tiltX = (sim.smoothX - 0.5) * 2; // -1..1
      const tiltY = (sim.smoothY - 0.5) * 2; // -1..1

      // Smooth reveal of optical beams during opening sequence
      const targetBeam =
        phase === "thread"
          ? 0.04
          : phase === "awaken"
            ? 0.45
            : 1;
      sim.beamReveal += (targetBeam - sim.beamReveal) * 0.045;

      // Hold-to-Hum resonance build-up
      if (sim.isPointerDown && !reducedMotion) {
        const heldMs = now - sim.downTime;
        if (heldMs > 230) {
          if (!sim.holdActive) {
            sim.holdActive = true;
            setIsHolding(true);
            audioRef.current?.startDrone(hueSpec.freqs[1]);
          }
          sim.holdCharge = Math.min(1, sim.holdCharge + 0.017);
          // Lock all 3 strings into shimmering harmonic resonance
          sim.strings[0].amp = Math.max(sim.strings[0].amp, 8 + sim.holdCharge * 12);
          sim.strings[1].amp = Math.max(sim.strings[1].amp, 12 + sim.holdCharge * 16);
          sim.strings[2].amp = Math.max(sim.strings[2].amp, 8 + sim.holdCharge * 12);

          if (now - sim.lastHoldPulseMs > 340) {
            sim.lastHoldPulseMs = now;
            spawnRipple(
              cx,
              cy,
              Math.min(w, h) * (0.28 + sim.holdCharge * 0.34),
              hueSpec.rgb,
              1.15 + sim.holdCharge * 0.8
            );
          }
        }
      } else {
        sim.holdCharge = Math.max(0, sim.holdCharge - 0.045);
      }

      // Apply live 3D perspective tilt + parallax to prism & backdrop (GPU-composited)
      if (!reducedMotion) {
        const rotY = tiltX * 11.5;
        const rotX = -tiltY * 9.5;
        const scaleBoost = 1 + sim.holdCharge * 0.055;

        if (prismObjRef.current) {
          prismObjRef.current.style.transform = `perspective(1100px) rotateX(${rotX.toFixed(
            2
          )}deg) rotateY(${rotY.toFixed(2)}deg) scale(${scaleBoost.toFixed(4)})`;
        }
        if (prismPhotoRef.current) {
          const px = -tiltX * 12;
          const py = -tiltY * 10;
          const pScale = 1.09 + sim.holdCharge * 0.06;
          prismPhotoRef.current.style.transform = `translate3d(${px.toFixed(
            1
          )}px, ${py.toFixed(1)}px, 0) scale(${pScale.toFixed(3)})`;
        }
        if (prismSheenRef.current) {
          const sx = 50 + tiltX * 38;
          const sy = 50 + tiltY * 38;
          prismSheenRef.current.style.background = `radial-gradient(circle at ${sx.toFixed(
            1
          )}% ${sy.toFixed(
            1
          )}%, rgba(255,250,238,0.28) 0%, rgba(${hr},${hg},${hb},0.16) 24%, transparent 62%)`;
        }
        if (backdropPhotoRef.current) {
          const bx = tiltX * 16;
          const by = tiltY * 12;
          const bScale = 1.34 + sim.holdCharge * 0.05;
          backdropPhotoRef.current.style.transform = `translate3d(${bx.toFixed(
            1
          )}px, ${by.toFixed(1)}px, 0) scale(${bScale.toFixed(3)})`;
        }
      }

      /* ---------------- BACK CANVAS: BEAMS + STARDUST + RIPPLES ---------------- */
      backCtx.clearRect(0, 0, w, h);

      // 1. Incoming Indifferent White Light Beam (left edge -> prism center)
      if (sim.beamReveal > 0.02) {
        backCtx.save();
        backCtx.globalCompositeOperation = "screen";

        const inStartY = cy + tiltY * h * 0.14;
        const beamAlpha =
          (0.24 + sim.holdCharge * 0.22) * sim.beamReveal;

        // Soft wide outer cone
        const inGrad = backCtx.createLinearGradient(0, inStartY, cx, cy);
        inGrad.addColorStop(0, `rgba(244, 238, 226, 0)`);
        inGrad.addColorStop(0.45, `rgba(244, 238, 226, ${(beamAlpha * 0.52).toFixed(3)})`);
        inGrad.addColorStop(1, `rgba(255, 250, 240, ${(beamAlpha * 1.15).toFixed(3)})`);

        backCtx.fillStyle = inGrad;
        backCtx.beginPath();
        backCtx.moveTo(0, inStartY - 12);
        backCtx.lineTo(cx, cy - 34);
        backCtx.lineTo(cx, cy + 34);
        backCtx.lineTo(0, inStartY + 12);
        backCtx.closePath();
        backCtx.fill();

        // Crisp luminous core ray
        const coreGrad = backCtx.createLinearGradient(0, inStartY, cx, cy);
        coreGrad.addColorStop(0, "rgba(255,252,245,0)");
        coreGrad.addColorStop(0.6, `rgba(255,252,245,${(beamAlpha * 0.9).toFixed(3)})`);
        coreGrad.addColorStop(1, `rgba(255,252,245,${Math.min(0.85, beamAlpha * 1.8).toFixed(3)})`);
        backCtx.strokeStyle = coreGrad;
        backCtx.lineWidth = 1.6 + sim.holdCharge * 1.4;
        backCtx.beginPath();
        backCtx.moveTo(0, inStartY);
        backCtx.lineTo(cx, cy);
        backCtx.stroke();

        // 2. Five Live Cursor-Bent Refracted Spectral Light Rays (prism -> right edge)
        const baseBend = -tiltY * 0.24 + Math.sin(time * 0.55) * 0.025;
        const spreadFactor = 1 + Math.abs(tiltX) * 0.35 + sim.holdCharge * 0.42;
        const rayLen = w * 0.62;

        for (let i = 0; i < SPECTRAL_BANDS.length; i++) {
          const band = SPECTRAL_BANDS[i];
          const [br, bg, bb] = band.rgb;
          const angle = baseBend + band.offset * spreadFactor;
          const halfSpread = band.width * (0.88 + sim.holdCharge * 0.35);

          const x1 = cx + Math.cos(angle - halfSpread) * rayLen;
          const y1 = cy + Math.sin(angle - halfSpread) * rayLen;
          const x2 = cx + Math.cos(angle + halfSpread) * rayLen;
          const y2 = cy + Math.sin(angle + halfSpread) * rayLen;
          const xm = cx + Math.cos(angle) * rayLen;
          const ym = cy + Math.sin(angle) * rayLen;

          // Brighter if this band matches the active prism hue
          const isDominant =
            (hueSpec.id === "blue" && i === 0) ||
            (hueSpec.id === "green" && i === 1) ||
            ((hueSpec.id === "white" || hueSpec.id === "diamond") && i === 2) ||
            ((hueSpec.id === "gold" || hueSpec.id === "diamond") && i === 3) ||
            (hueSpec.id === "maroon" && i === 4);

          const bandAlpha =
            (isDominant ? 0.23 : 0.11) *
            (1 + sim.holdCharge * 0.85) *
            sim.beamReveal;

          const rayGrad = backCtx.createLinearGradient(cx, cy, xm, ym);
          rayGrad.addColorStop(0, `rgba(${br},${bg},${bb},${(bandAlpha * 1.35).toFixed(3)})`);
          rayGrad.addColorStop(0.55, `rgba(${br},${bg},${bb},${(bandAlpha * 0.55).toFixed(3)})`);
          rayGrad.addColorStop(1, `rgba(${br},${bg},${bb},0)`);

          backCtx.fillStyle = rayGrad;
          backCtx.beginPath();
          backCtx.moveTo(cx, cy - 10 + i * 5);
          backCtx.lineTo(x1, y1);
          backCtx.lineTo(x2, y2);
          backCtx.closePath();
          backCtx.fill();
        }

        // Subtle warm bloom behind the crystal heart
        const heartRadius = Math.min(w, h) * (0.29 + sim.holdCharge * 0.12);
        const heartGrad = backCtx.createRadialGradient(
          cx,
          cy,
          12,
          cx,
          cy,
          heartRadius
        );
        heartGrad.addColorStop(
          0,
          `rgba(${hr},${hg},${hb},${((0.24 + sim.holdCharge * 0.22) * sim.beamReveal).toFixed(3)})`
        );
        heartGrad.addColorStop(0.55, `rgba(${hr},${hg},${hb},${(0.07 * sim.beamReveal).toFixed(3)})`);
        heartGrad.addColorStop(1, "rgba(0,0,0,0)");
        backCtx.fillStyle = heartGrad;
        backCtx.beginPath();
        backCtx.arc(cx, cy, heartRadius, 0, Math.PI * 2);
        backCtx.fill();

        backCtx.restore();
      }

      // 3. Expanding Concentric Acoustic Ripples + Physics Push on Motes
      for (let i = sim.ripples.length - 1; i >= 0; i--) {
        const rp = sim.ripples[i];
        rp.radius += (rp.maxRadius - rp.radius) * 0.045 + 2.6;
        rp.alpha *= 0.962;

        if (rp.alpha < 0.015 || rp.radius >= rp.maxRadius) {
          sim.ripples.splice(i, 1);
          continue;
        }

        const [rr, rg, rb] = rp.rgb;
        backCtx.save();
        backCtx.strokeStyle = `rgba(${rr},${rg},${rb},${rp.alpha.toFixed(3)})`;
        backCtx.lineWidth = rp.lineWidth;
        backCtx.beginPath();
        backCtx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
        backCtx.stroke();
        backCtx.restore();
      }

      // 4. Reactive Stardust Motes (drift + pushed gently by passing acoustic waves)
      for (let i = 0; i < sim.motes.length; i++) {
        const m = sim.motes[i];
        if (!reducedMotion) {
          m.x += m.vx + tiltX * 0.14;
          m.y += m.vy + tiltY * 0.08;

          // Acoustic wave impulse when a ripple ring passes across this mote
          for (let r = 0; r < sim.ripples.length; r++) {
            const rp = sim.ripples[r];
            const dx = m.x - rp.x;
            const dy = m.y - rp.y;
            const dist = Math.hypot(dx, dy);
            if (Math.abs(dist - rp.radius) < 22 && dist > 1) {
              const push = rp.alpha * 1.15;
              m.x += (dx / dist) * push;
              m.y += (dy / dist) * push;
            }
          }

          if (m.y < -12) {
            m.y = h + 12;
            m.x = Math.random() * w;
          }
          if (m.x < -12) m.x = w + 12;
          if (m.x > w + 12) m.x = -12;
        }

        const twinkle =
          0.62 + 0.38 * Math.sin(time * 1.6 + m.twinklePhase);
        const alpha = m.alpha * twinkle * (0.4 + 0.6 * sim.beamReveal);
        const mr = Math.round(235 * (1 - m.tintMix * 0.45) + hr * m.tintMix * 0.45);
        const mg = Math.round(228 * (1 - m.tintMix * 0.45) + hg * m.tintMix * 0.45);
        const mb = Math.round(214 * (1 - m.tintMix * 0.45) + hb * m.tintMix * 0.45);

        backCtx.fillStyle = `rgba(${mr},${mg},${mb},${alpha.toFixed(3)})`;
        backCtx.beginPath();
        backCtx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
        backCtx.fill();
      }

      /* ---------------- FOREGROUND CANVAS: 3 PLAYABLE ELASTIC STRINGS ---------------- */
      strCtx.clearRect(0, 0, w, h);

      const visibleStrings =
        phase === "thread" ? [1] : [0, 1, 2];

      for (const idx of visibleStrings) {
        const str = sim.strings[idx];
        const baseY = cy + str.yOffsetRatio * sim.stringSpacing;
        const isMain = idx === 1;

        if (!reducedMotion) {
          str.phase += str.freqSpeed + sim.holdCharge * 0.16;
          if (!str.grabbed) {
            str.amp *= sim.holdActive ? 0.985 : 0.958;
            if (str.amp < 0.08) str.amp = 0;
          }
        }

        const stringAlpha = isMain
          ? 0.92
          : phase === "awaken"
            ? 0.25
            : 0.48 + Math.min(0.42, str.amp * 0.018);

        // Harmonic overtone ghost line when vibrating
        if (str.amp > 1.2 && !str.grabbed) {
          strCtx.save();
          strCtx.strokeStyle = isMain
            ? `rgba(140, 192, 242, ${(Math.min(0.55, str.amp * 0.022)).toFixed(3)})`
            : `rgba(${hr},${hg},${hb},${(Math.min(0.35, str.amp * 0.015)).toFixed(3)})`;
          strCtx.lineWidth = isMain ? 1 : 0.75;
          strCtx.beginPath();
          const steps = 42;
          for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const x = t * w;
            const env = Math.sin(Math.PI * t);
            const focus = Math.exp(-Math.pow((t - str.pluckX) / 0.36, 2));
            const y =
              baseY +
              Math.sin(str.phase - 0.65) * env * str.amp * 0.66 * (0.55 + 0.45 * focus);
            if (s === 0) strCtx.moveTo(x, y);
            else strCtx.lineTo(x, y);
          }
          strCtx.stroke();
          strCtx.restore();
        }

        // Main tensioned string path (elastic bend if grabbed, standing wave if vibrating)
        strCtx.save();
        const lineGrad = strCtx.createLinearGradient(0, baseY, w, baseY);
        const sColor = isMain
          ? `${hr},${hg},${hb}`
          : idx === 0
            ? "162,202,242"
            : "234,202,142";

        lineGrad.addColorStop(0, `rgba(${sColor},0)`);
        lineGrad.addColorStop(0.12, `rgba(${sColor},${(stringAlpha * 0.52).toFixed(3)})`);
        lineGrad.addColorStop(0.5, `rgba(${sColor},${stringAlpha.toFixed(3)})`);
        lineGrad.addColorStop(0.88, `rgba(${sColor},${(stringAlpha * 0.52).toFixed(3)})`);
        lineGrad.addColorStop(1, `rgba(${sColor},0)`);

        strCtx.strokeStyle = lineGrad;
        strCtx.lineWidth = isMain ? 1.45 + sim.holdCharge * 0.7 : 0.95;
        strCtx.shadowColor = `rgba(${sColor},${isMain ? 0.68 : 0.35})`;
        strCtx.shadowBlur = isMain ? 10 + str.amp * 0.35 : 5;

        strCtx.beginPath();
        if (str.grabbed) {
          // Real elastic bowstring pull toward user's pointer
          const gx = str.grabX * w;
          const pull = Math.max(-68, Math.min(68, str.grabY - baseY));
          strCtx.moveTo(0, baseY);
          strCtx.quadraticCurveTo(gx, baseY + pull * 1.45, w, baseY);
        } else if (str.amp > 0.08) {
          const steps = 48;
          for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const x = t * w;
            const env = Math.sin(Math.PI * t);
            const focus = Math.exp(-Math.pow((t - str.pluckX) / 0.34, 2));
            const fundamental =
              Math.sin(str.phase) * env * str.amp * (0.62 + 0.38 * focus);
            const secondHarmonic =
              Math.sin(str.phase * 2.08 + 0.5) *
              Math.sin(Math.PI * 2 * t) *
              str.amp *
              0.22;
            const thirdHarmonic =
              Math.sin(str.phase * 3.12 + 1.1) *
              Math.sin(Math.PI * 3 * t) *
              str.amp *
              0.08;
            const y = baseY + fundamental + secondHarmonic + thirdHarmonic;
            if (s === 0) strCtx.moveTo(x, y);
            else strCtx.lineTo(x, y);
          }
        } else {
          // Subtle resting hum breath on center string during initial thread phase
          const breath =
            phase === "thread" ? Math.sin(time * 3.2) * 2.2 : 0;
          strCtx.moveTo(0, baseY);
          strCtx.quadraticCurveTo(cx, baseY + breath, w, baseY);
        }
        strCtx.stroke();
        strCtx.restore();
      }

      // Luminous light sparks shed from plucked strings
      for (let i = sim.sparks.length - 1; i >= 0; i--) {
        const sp = sim.sparks[i];
        sp.life += 1;
        if (sp.life >= sp.maxLife) {
          sim.sparks.splice(i, 1);
          continue;
        }
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vx *= 0.97;
        sp.vy *= 0.97;
        const alpha = (1 - sp.life / sp.maxLife) * 0.85;
        const [sr, sg, sb] = sp.rgb;
        strCtx.fillStyle = `rgba(${sr},${sg},${sb},${alpha.toFixed(3)})`;
        strCtx.beginPath();
        strCtx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        strCtx.fill();
      }
    };

    if (reducedMotion) {
      renderFrame(performance.now());
    } else {
      rafId = window.requestAnimationFrame(renderFrame);
    }

    return () => {
      window.removeEventListener("resize", resize);
      ro.disconnect();
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [reducedMotion, spawnRipple]);

  /* ---------------- INTERACTIVE HERO POINTER HANDLERS ---------------- */

  const handleHeroPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const heroEl = heroSectionRef.current;
    if (!heroEl) return;
    const rect = heroEl.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const xNorm = Math.max(0, Math.min(1, x / rect.width));
    const yNorm = Math.max(0, Math.min(1, y / rect.height));

    const sim = heroSimRef.current;
    const prevY = sim.prevPointerY;
    sim.pointerX = xNorm;
    sim.pointerY = yNorm;
    sim.pointerActive = true;

    if (!reducedMotion) {
      // Update any elastically grabbed string
      let anyGrabbed = false;
      sim.strings.forEach((str, idx) => {
        if (str.grabbed) {
          anyGrabbed = true;
          const baseY = sim.centerY + str.yOffsetRatio * sim.stringSpacing;
          str.grabX = xNorm;
          str.grabY = y;
          // Auto-snap free if pulled beyond elastic limit
          if (Math.abs(y - baseY) > 64) {
            str.grabbed = false;
            pluckString(idx, 34, xNorm, idx === 1, true);
          }
        }
      });

      // Swipe-to-Strum: simply crossing any string with cursor or finger plucks it immediately!
      if (!anyGrabbed && prevY >= 0) {
        const now = performance.now();
        const dy = Math.abs(y - prevY);
        const velocityAmp = Math.min(32, Math.max(13, dy * 1.45));

        sim.strings.forEach((str, idx) => {
          const baseY = sim.centerY + str.yOffsetRatio * sim.stringSpacing;
          const crossed =
            (prevY <= baseY && y >= baseY) || (prevY >= baseY && y <= baseY);
          if (crossed && now - str.lastPluckMs > 140) {
            const shouldAdvance =
              openingPhaseRef.current === "revealed" &&
              idx === 1 &&
              now - sim.lastBeatAdvanceMs > 520;
            if (shouldAdvance) {
              sim.lastBeatAdvanceMs = now;
            }
            pluckString(idx, velocityAmp, xNorm, shouldAdvance, true);
          }
        });
      }
    }

    sim.prevPointerY = y;
  };

  const handleHeroPointerLeave = () => {
    const sim = heroSimRef.current;
    sim.pointerActive = false;
    sim.prevPointerY = -1;
    sim.pointerX = 0.5;
    sim.pointerY = 0.44;
    if (sim.isPointerDown) {
      releasePointerInteraction();
    }
  };

  const handleHeroPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    // Ignore clicks on buttons/links inside hero controls
    if ((e.target as HTMLElement).closest("button, a")) return;

    const heroEl = heroSectionRef.current;
    if (!heroEl) return;
    const rect = heroEl.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const xNorm = Math.max(0, Math.min(1, x / rect.width));

    const sim = heroSimRef.current;
    sim.isPointerDown = true;
    sim.downTime = performance.now();
    sim.downX = x;
    sim.downY = y;
    sim.prevPointerY = y;

    // Grab nearest string if within 26px for elastic pull-and-snap
    let closestIdx = -1;
    let closestDist = 28;
    sim.strings.forEach((str, idx) => {
      const baseY = sim.centerY + str.yOffsetRatio * sim.stringSpacing;
      const d = Math.abs(y - baseY);
      if (d < closestDist) {
        closestDist = d;
        closestIdx = idx;
      }
    });

    if (closestIdx >= 0 && !reducedMotion) {
      sim.strings[closestIdx].grabbed = true;
      sim.strings[closestIdx].grabX = xNorm;
      sim.strings[closestIdx].grabY = y;
    }
  };

  const releasePointerInteraction = useCallback(() => {
    const sim = heroSimRef.current;
    if (!sim.isPointerDown) return;
    const heldMs = performance.now() - sim.downTime;
    const wasHolding = sim.holdActive;

    sim.isPointerDown = false;
    sim.holdActive = false;
    setIsHolding(false);
    audioRef.current?.stopDrone();

    // Release any grabbed elastic strings
    let snappedGrabbed = false;
    sim.strings.forEach((str, idx) => {
      if (str.grabbed) {
        str.grabbed = false;
        const baseY = sim.centerY + str.yOffsetRatio * sim.stringSpacing;
        const pull = Math.abs(str.grabY - baseY);
        if (pull > 8) {
          snappedGrabbed = true;
          pluckString(
            idx,
            Math.min(38, Math.max(18, pull * 0.72)),
            str.grabX,
            idx === 1,
            true
          );
        }
      }
    });

    if (wasHolding) {
      // Release Hold-to-Hum into a full luminous spectral chord burst!
      triggerFullStrum(true);
    } else if (!snappedGrabbed && heldMs < 260) {
      // Quick click/tap anywhere on the prism refracts to the next hue & strums!
      triggerFullStrum(true);
    }
  }, [pluckString, triggerFullStrum]);

  // Scroll progress + continuously alive humming margin strings (gentle ambient hum at rest,
  // amplified standing waves while scrolling — never freezes across movement transitions!)
  useEffect(() => {
    const updateStaticStrings = (mv: Movement) => {
      const knot =
        mv === "other-strings" ? 135 : mv === "reunion" ? 68 : 0;
      const freq =
        mv === "storm"
          ? 9.0
          : mv === "escalation"
            ? 6.5
            : mv === "reunion"
              ? 4.8
              : 2.4;
      if (leftStringRef.current) {
        leftStringRef.current.setAttribute(
          "d",
          buildSideStringPath(64, 4, 0, freq, knot)
        );
      }
      if (rightStringRef.current) {
        rightStringRef.current.setAttribute(
          "d",
          buildSideStringPath(936, 4, 1.2, freq, -knot)
        );
      }
    };

    updateStaticStrings(scrollWaveRef.current.movement);

    const runAmbientAndScrollLoop = () => {
      const sw = scrollWaveRef.current;
      const mv = sw.movement;
      const storm = sw.storm;
      const baseAmp =
        storm > 0.04
          ? 9.5 + storm * 21.5
          : mv === "reunion"
            ? 13.5
            : mv === "escalation"
              ? 10.5
              : mv === "intrusion"
                ? 7.2
                : mv === "other-strings"
                  ? 6.5
                  : mv === "stillness"
                    ? 3.8
                    : 5.0;
      const freq =
        storm > 0.04
          ? 5.8 + storm * 6.8
          : mv === "escalation"
            ? 7.5
            : mv === "reunion"
              ? 5.4
              : mv === "intrusion"
                ? 4.2
                : mv === "stillness"
                  ? 1.8
                  : 2.5;
      const speed =
        storm > 0.04
          ? 0.21 + storm * 0.34
          : mv === "escalation"
            ? 0.22
            : mv === "reunion"
              ? 0.18
              : mv === "stillness"
                ? 0.055
                : 0.095;
      const knot =
        mv === "other-strings"
          ? 148
          : mv === "reunion"
            ? 74
            : storm > 0.55
              ? (storm - 0.55) * 90
              : 0;

      sw.phase += speed;
      sw.amp = sw.amp * 0.94 + baseAmp * 0.06;

      if (leftStringRef.current) {
        leftStringRef.current.setAttribute(
          "d",
          buildSideStringPath(64, sw.amp, sw.phase, freq, knot, storm)
        );
      }
      if (rightStringRef.current) {
        rightStringRef.current.setAttribute(
          "d",
          buildSideStringPath(
            936,
            sw.amp *
              (mv === "storm" || mv === "escalation" || mv === "reunion"
                ? 1.14
                : 0.92),
            sw.phase * 1.12 + 1.1,
            freq,
            -knot,
            storm
          )
        );
      }

      if (storm > 0.04) {
        const echoSpread = 8 + storm * 24;
        if (leftEchoStringRef.current) {
          leftEchoStringRef.current.setAttribute(
            "d",
            buildSideStringPath(
              64 + echoSpread,
              sw.amp * (0.78 + storm * 0.34),
              sw.phase * 1.38 + 0.9,
              freq * 1.16,
              knot * 0.85,
              storm * 0.9
            )
          );
        }
        if (rightEchoStringRef.current) {
          rightEchoStringRef.current.setAttribute(
            "d",
            buildSideStringPath(
              936 - echoSpread,
              sw.amp * (0.82 + storm * 0.36),
              sw.phase * 1.44 + 2.2,
              freq * 1.18,
              -knot * 0.85,
              storm * 0.9
            )
          );
        }
      }

      sw.rafId = window.requestAnimationFrame(runAmbientAndScrollLoop);
    };

    const onScroll = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight - doc.clientHeight;
      const top = doc.scrollTop;

      setProgress(total > 0 ? (top / total) * 100 : 0);

      const startEl = stormStartLineRef.current;
      const endEl = stormEndLineRef.current;
      const cutEl = stormCutLineRef.current;
      let nextStorm = 0;

      if (startEl && endEl) {
        const focalY = top + window.innerHeight * 0.44;
        const startY = startEl.getBoundingClientRect().top + top;
        const endY = endEl.getBoundingClientRect().bottom + top;
        const cutY = cutEl
          ? cutEl.getBoundingClientRect().top + top
          : endY + window.innerHeight * 0.95;

        if (focalY < startY - 120) {
          nextStorm = 0;
        } else if (focalY < startY) {
          nextStorm = ((focalY - (startY - 120)) / 120) * 0.08;
        } else if (focalY <= endY) {
          const raw = (focalY - startY) / Math.max(1, endY - startY);
          nextStorm = 0.08 + Math.min(1, Math.max(0, raw)) * 0.92;
        } else if (focalY < cutY) {
          const release = (focalY - endY) / Math.max(1, cutY - endY);
          nextStorm = Math.max(0, (1 - release) * 0.55);
        } else {
          nextStorm = 0;
        }
      }

      const sw = scrollWaveRef.current;
      sw.storm = nextStorm;

      if (readerRootRef.current) {
        readerRootRef.current.style.setProperty("--storm", nextStorm.toFixed(3));
        const peakGlow =
          nextStorm > 0.72 ? Math.min(1, (nextStorm - 0.72) / 0.28) : 0;
        readerRootRef.current.style.setProperty(
          "--storm-peak",
          peakGlow.toFixed(3)
        );
      }

      const nextTier =
        nextStorm < 0.05
          ? 0
          : nextStorm < 0.34
            ? 1
            : nextStorm < 0.64
              ? 2
              : nextStorm < 0.86
                ? 3
                : 4;
      if (nextTier !== stormTierRef.current) {
        stormTierRef.current = nextTier;
        setStormTier(nextTier);
      }

      audioRef.current?.setStormIntensity(nextStorm);

      if (reducedMotion) return;

      const delta = Math.abs(top - sw.lastScrollY);
      sw.lastScrollY = top;

      const boost = Math.min(32, delta * (0.42 + nextStorm * 0.32));
      sw.amp = Math.min(48, Math.max(sw.amp, 6 + nextStorm * 16 + boost));
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    const scrollWave = scrollWaveRef.current;
    if (!reducedMotion && !scrollWave.rafId) {
      scrollWave.rafId = window.requestAnimationFrame(
        runAmbientAndScrollLoop
      );
    }

    return () => {
      window.removeEventListener("scroll", onScroll);
      if (scrollWave.rafId) {
        window.cancelAnimationFrame(scrollWave.rafId);
        scrollWave.rafId = 0;
      }
    };
  }, [reducedMotion]);

  // Glide the continuous ambient cathedral hum smoothly as the poem's prism hue shifts
  useEffect(() => {
    audioRef.current?.setAmbientHue(activeHue);
  }, [activeHue]);

  // Single IntersectionObserver to anchor movements and hues directly to the text
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        if (visible.length === 0) return;

        visible.sort(
          (a, b) =>
            Math.abs(a.boundingClientRect.top - window.innerHeight * 0.35) -
            Math.abs(b.boundingClientRect.top - window.innerHeight * 0.35)
        );

        const el = visible[0].target as HTMLElement;
        const mv = el.dataset.movement as Movement | undefined;
        const hue = el.dataset.hue as PrismHue | undefined;
        if (mv) setActiveMovement(mv);
        if (hue) setActiveHue(hue);
      },
      {
        rootMargin: "-22% 0px -48% 0px",
        threshold: 0.01,
      }
    );

    stanzaRefs.current.forEach((node) => {
      if (node) observer.observe(node);
    });

    return () => observer.disconnect();
  }, [parsedStanzas]);

  // Sweeping Stained-Glass "Lightning" Flashes on Exact Peak Lines
  useEffect(() => {
    if (reducedMotion) return;

    const flashObserver = new IntersectionObserver(
      (entries) => {
        const now = performance.now();
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          if (now - lastFlashAtRef.current < 1150) continue;
          const el = entry.target as HTMLElement;
          const kind = el.dataset.flashKind as FlashKind | undefined;
          if (!kind) continue;

          lastFlashAtRef.current = now;
          setActiveFlash({ kind, id: Math.round(now) });
          scrollWaveRef.current.amp = Math.max(scrollWaveRef.current.amp, 44);

          if (audioRef.current) {
            const pitchMap: Record<FlashKind, number> = {
              crimson: 220.0,
              electric: 293.66,
              fracture: 155.56,
              gold: 369.99,
              prism: 440.0,
            };
            audioRef.current.pluck(pitchMap[kind], 0.72);
          }

          if (flashClearTimeoutRef.current) {
            window.clearTimeout(flashClearTimeoutRef.current);
          }
          flashClearTimeoutRef.current = window.setTimeout(() => {
            setActiveFlash(null);
          }, 960);
          break;
        }
      },
      {
        rootMargin: "-26% 0px -36% 0px",
        threshold: 0.25,
      }
    );

    flashLineRefs.current.forEach((node) => {
      flashObserver.observe(node);
    });

    return () => {
      flashObserver.disconnect();
      if (flashClearTimeoutRef.current) {
        window.clearTimeout(flashClearTimeoutRef.current);
      }
    };
  }, [parsedStanzas, reducedMotion]);

  const coverSrc = poem.coverImage || "/poetry/humming.jpeg";

  return (
    <div
      ref={readerRootRef}
      className={`poem-reader poem-reader-humming humming-mv-${activeMovement} humming-hue-${activeHue}`}
      data-movement={activeMovement}
      data-hue={activeHue}
      data-storm-tier={stormTier}
    >
      {/* Prismatic Reading Progress Filament */}
      <div
        className="reading-progress humming-progress"
        style={{ width: `${progress}%` }}
      />

      {/* Living Cathedral Prism Light & Ink-Dust Atmosphere */}
      <div className="humming-atmosphere" aria-hidden="true">
        <div className="humming-prism-wash wash-primary" />
        <div className="humming-prism-wash wash-secondary" />
        <div className="humming-storm-backdrop" />
        <div className="humming-prism-storm-cycle" />
        <div className="humming-storm-peak-swell" />
        <div className="humming-storm-scrim" />
        <div className="humming-prism-beam" />
        <div className="humming-storm-vignette" />
        {activeFlash && (
          <div
            key={activeFlash.id}
            className={`humming-lightning-flash flash-${activeFlash.kind}`}
          />
        )}
        <div className="humming-grain" />

        <div className="humming-dust">
          {Array.from({ length: 8 }).map((_, i) => (
            <span key={i} className={`humming-mote mote-${i + 1}`} />
          ))}
        </div>

        {/* Lightweight Living SVG String System for the Poem Body */}
        <svg
          className="humming-strings-svg"
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
        >
          <path
            ref={leftEchoStringRef}
            className="humming-svg-string string-echo string-boy-echo"
            d="M78,0 L78,1000"
          />
          <path
            ref={rightEchoStringRef}
            className="humming-svg-string string-echo string-scribe-echo"
            d="M922,0 L922,1000"
          />
          <path
            ref={leftStringRef}
            className="humming-svg-string string-boy"
            d="M64,0 L64,1000"
          />
          <path
            ref={rightStringRef}
            className="humming-svg-string string-scribe"
            d="M936,0 L936,1000"
          />
          <circle
            className="humming-knot-glow"
            cx="500"
            cy="520"
            r="3.2"
          />
        </svg>
      </div>

      {/* Top Navigation (matching existing site conventions) */}
      <nav className="reader-nav humming-nav">
        <Link href="/poetry" className="realm-back">
          ← All poems
        </Link>

        <Link href="/?hub=1" className="realm-back">
          NEXUS
        </Link>
      </nav>

      {/* FULL-BLEED INTERACTIVE HERO: LIVING OPTICAL PRISM & PLAYABLE STRINGS */}
      <header
        ref={heroSectionRef}
        className={[
          "poem-hero",
          "humming-hero",
          `opening-${effectiveOpeningPhase}`,
          heroVibrating ? "is-vibrating" : "",
          isHolding ? "is-holding" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        style={
          {
            "--hero-stroke": currentHeroHue.stroke,
            "--hero-glow": currentHeroHue.glow,
            "--hero-tint": currentHeroHue.tint,
          } as React.CSSProperties
        }
        onPointerMove={handleHeroPointerMove}
        onPointerLeave={handleHeroPointerLeave}
        onPointerDown={handleHeroPointerDown}
        onPointerUp={releasePointerInteraction}
        onPointerCancel={releasePointerInteraction}
      >
        {/* Layer 1: Full-Bleed Atmospheric Cover Art Backdrop (fills the viewport richly) */}
        <div className="humming-hero-backdrop" aria-hidden="true">
          <img
            ref={backdropPhotoRef}
            src={coverSrc}
            alt=""
            className="humming-backdrop-photo"
          />
          <div className="humming-backdrop-tint" />
          <div className="humming-backdrop-vignette" />
        </div>

        {/* Layer 2: Background Canvas — Live Cursor-Bent Spectral Beams, Stardust & Ripples */}
        <canvas
          ref={heroBackCanvasRef}
          className="humming-hero-canvas humming-hero-back-canvas"
          aria-hidden="true"
        />

        {/* Layer 3: Large 3D-Tilting Faceted Optical Prism Focal Window */}
        <div className="humming-prism-stage">
          <div className="humming-prism-halos" aria-hidden="true">
            <span className="humming-halo halo-outer" />
            <span className="humming-halo halo-inner" />
          </div>

          <div
            ref={prismObjRef}
            className="humming-prism-object"
            role="button"
            tabIndex={0}
            aria-label="Interactive prism cover: click to refract light, swipe strings to strum, or hold to hum"
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                triggerFullStrum(true);
              }
            }}
          >
            <span className="humming-prism-frame">
              <img
                ref={prismPhotoRef}
                src={coverSrc}
                alt="Humming cover art — luminous figure suspended in radiating prism light"
                className="humming-prism-photo"
              />
              <span className="humming-prism-tint" aria-hidden="true" />
              <span className="humming-prism-vignette" aria-hidden="true" />
              <span
                ref={prismSheenRef}
                className="humming-prism-sheen"
                aria-hidden="true"
              />
              <span className="humming-prism-edge" aria-hidden="true" />
            </span>

            {/* Animated Crystal Wireframe Facets (draws itself during the 2.5s opening) */}
            <svg
              className="humming-prism-wireframe"
              viewBox="0 0 200 200"
              aria-hidden="true"
            >
              <polygon
                className="wire-outer"
                points="100,2 178,28 198,104 170,178 100,198 30,178 2,104 22,28"
              />
              <polygon
                className="wire-inner"
                points="100,14 166,38 184,104 160,166 100,184 40,166 16,104 34,38"
              />
            </svg>
          </div>
        </div>

        {/* Layer 4: Foreground Canvas — 3 Playable Elastic Strings + Light Sparks */}
        <canvas
          ref={heroStringsCanvasRef}
          className="humming-hero-canvas humming-hero-strings-canvas"
          aria-hidden="true"
        />

        {/* Layer 5: Editorial Title, Controls, Whispered Line & Optional Web Audio Toggle */}
        <div className="humming-hero-overlay">
          {/* Cinematic 6-beat opening subtitle ("I saw the woman." -> ... -> "It's…") */}
          <p
            key={`${introRunId}-${currentHeroHue.id}`}
            className={`humming-hero-whisper ${
              effectiveOpeningPhase === "story" ? "is-story-stage" : ""
            } ${
              currentHeroHue.id === "diamond" ||
              effectiveOpeningPhase === "revealed"
                ? "is-climax"
                : ""
            }`}
            aria-live="polite"
          >
            {effectiveOpeningPhase === "revealed"
              ? "It’s…"
              : currentHeroHue.line}
          </p>

          {/* Main Title — veiled during the 6-beat buildup, revealed dramatically right after "It's…" */}
          <h1
            className={`poem-hero-title humming-title ${
              effectiveOpeningPhase === "revealed"
                ? "is-revealed"
                : "is-veiled"
            } ${
              heroVibrating || isHolding ? "humming-title-resonating" : ""
            }`}
            data-text={poem.title}
          >
            {poem.title}
          </h1>

          {/* Quiet controls: during intro shows sound + skip; once revealed shows full instrument controls + replay */}
          <div className="humming-hero-controls">
            {effectiveOpeningPhase === "revealed" ? (
              <button
                type="button"
                className="humming-pluck-cue"
                onClick={() => triggerFullStrum(true)}
              >
                <span className="humming-cue-line" />
                <span>
                  {isHolding
                    ? "resonating…"
                    : "swipe the strings · hold to hum"}
                </span>
                <span className="humming-cue-arrow">∿</span>
              </button>
            ) : (
              <button
                type="button"
                className="humming-skip-btn"
                onClick={skipToReveal}
              >
                skip intro →
              </button>
            )}

            <button
              type="button"
              className={`humming-sound-toggle ${soundEnabled ? "is-on" : ""}`}
              onClick={toggleSound}
              aria-pressed={soundEnabled}
              title={
                soundEnabled
                  ? "Mute cathedral hum audio"
                  : "Enable interactive cathedral hum audio"
              }
            >
              <span className="sound-icon" aria-hidden="true">
                ♪
              </span>
              <span>{soundEnabled ? "hum on" : "enable hum"}</span>
            </button>

            {effectiveOpeningPhase === "revealed" && !reducedMotion && (
              <button
                type="button"
                className="humming-replay-btn"
                onClick={replayIntro}
                title="Replay opening title sequence"
                aria-label="Replay opening title sequence"
              >
                ↻ replay
              </button>
            )}
          </div>

          <div
            className={`poem-hero-meta humming-meta ${
              effectiveOpeningPhase === "revealed" ? "is-visible" : ""
            }`}
          >
            <span>{poem.date}</span>
            <span className="meta-dot">·</span>
            <span>{countLines(poem)} lines</span>
            <span className="meta-dot">·</span>
            <span>{readingTime(poem)} min read</span>
          </div>

          <div
            className={`hero-rule humming-rule ${
              effectiveOpeningPhase === "revealed" ? "is-visible" : ""
            }`}
          />
        </div>
      </header>

      {/* The Poem Body — 1,221 Verbatim Lines across 7 Evolving Movements */}
      <article className="poem-article humming-article">
        {parsedStanzas.map((stanza) => (
          <div
            key={stanza.stanzaIndex}
            ref={(el) => {
              stanzaRefs.current[stanza.stanzaIndex] = el;
            }}
            data-movement={stanza.movement}
            data-hue={stanza.hue}
            style={
              stanza.stormRank > 0
                ? ({
                    "--stanza-storm": stanza.stormRank,
                  } as React.CSSProperties)
                : undefined
            }
            className={[
              "poem-stanza",
              "inked",
              "humming-stanza",
              `humming-stanza-${stanza.kind}`,
              `humming-stanza-mv-${stanza.movement}`,
              stanza.stormRank > 0 ? "humming-stanza-storm" : "",
              stanza.isFractureStanza ? "humming-stanza-fracture" : "",
              stanza.hasMovementShift ? "humming-movement-start" : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {stanza.hasMovementShift &&
              stanza.movement !== "intrusion" &&
              stanza.movement !== "stillness" && (
                <div className="humming-movement-divider" aria-hidden="true">
                  <span className="humming-divider-thread" />
                </div>
              )}

            {stanza.lines.map((line) => (
              <div key={line.globalIndex} className="humming-line-wrap">
                {line.isIntrusionStart && (
                  <div
                    className="humming-intrusion-threshold"
                    aria-hidden="true"
                  >
                    <span className="threshold-line left" />
                    <span className="threshold-prism">◇</span>
                    <span className="threshold-line right" />
                  </div>
                )}

                <p
                  ref={(el) => {
                    if (line.isStormStart) stormStartLineRef.current = el;
                    if (line.isStormEnd) stormEndLineRef.current = el;
                    if (line.isStormCut) stormCutLineRef.current = el;
                    if (line.flashKind) {
                      if (el) {
                        flashLineRefs.current.set(line.globalIndex, el);
                      } else {
                        flashLineRefs.current.delete(line.globalIndex);
                      }
                    }
                  }}
                  data-flash-kind={line.flashKind ?? undefined}
                  className={[
                    "stanza-line",
                    "humming-line",
                    `speaker-${line.speaker}`,
                    line.isTurnStart ? "speaker-turn" : "",
                    line.isLoud ? "line-loud" : "",
                    line.isEllipsis ? "line-ellipsis" : "",
                    line.isIntrusionStart ? "line-intrusion-first" : "",
                    line.isFinaleLast ? "line-finale-last" : "",
                    line.flashKind ? `line-peak-${line.flashKind}` : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {renderSpecialLineText(line)}
                </p>
              </div>
            ))}

            {stanza.kind === "finale" && (
              <div className="humming-finale-pulse" aria-hidden="true">
                <svg
                  viewBox="0 0 320 40"
                  className="humming-finale-svg"
                  preserveAspectRatio="none"
                >
                  <path
                    className="humming-finale-wave"
                    d="M0,20 Q80,14 160,20 T320,20"
                  />
                </svg>
              </div>
            )}
          </div>
        ))}
      </article>
      <PoemResponses slug="humming" accent="#a78bfa" />

      {/* Quiet Restraint Footer */}
      <footer className="poem-end humming-end">
        <div className="end-flourish humming-end-flourish">∿</div>

        <p className="end-note humming-end-note">
          Thank you for listening. Carry whatever frequency stayed with you.
        </p>

        <Link href="/poetry" className="end-back humming-end-back">
          Return to the collection
        </Link>
      </footer>

      {pastHero && (
        <button
          type="button"
          className={`humming-floating-sound ${soundEnabled ? "is-on" : ""}`}
          onClick={toggleSound}
          aria-pressed={soundEnabled}
          title={
            soundEnabled
              ? "Mute cathedral hum audio"
              : "Enable cathedral hum audio"
          }
        >
          <span aria-hidden="true">♪</span>
          <span>{soundEnabled ? "hum on" : "hum"}</span>
        </button>
      )}
    </div>
  );
}
