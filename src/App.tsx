import { type FormEvent, type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";

type InfoDialogName = "gratitude" | "songs" | "music";
type DialogName = InfoDialogName | "rsvp" | null;
type RsvpAttendance = "attending" | "maybe" | "declined";

type RsvpRecord = {
  name: string;
  attendance: RsvpAttendance;
  guests: number;
  note: string;
};

type Scene = {
  id: string;
  label: string;
  image: string;
  width: number;
  height: number;
  alt: string;
  dialog: InfoDialogName;
  fullBleed?: boolean;
};

const scenes: Scene[] = [
  {
    id: "gratitude",
    label: "Offering Gratitude",
    image: "/images/celebration-gratitude.webp",
    width: 860,
    height: 623,
    alt: "A Punjabi family gathered around the Lohri bonfire offering til, gur, popcorn, peanuts, and sugarcane.",
    dialog: "gratitude",
  },
  {
    id: "songs",
    label: "Singing Folk Songs",
    image: "/images/celebration-songs.webp",
    width: 860,
    height: 640,
    alt: "Family members and children singing traditional Lohri folk songs around a crackling stone-ringed bonfire.",
    dialog: "songs",
  },
  {
    id: "dhol",
    label: "Dancing to the Dhol",
    image: "/images/celebration-dhol.webp",
    width: 860,
    height: 524,
    alt: "Joyful Punjabi dancers, a smiling dhol drummer, a jumping child, and cheering family dancing in a marigold-lit courtyard.",
    dialog: "music",
    fullBleed: true,
  },
];

const dialogCopy: Record<InfoDialogName, { title: string; body: string }> = {
  gratitude: {
    title: "Offering Gratitude",
    body: "During parikrama around the sacred fire, we offer til, gur, rewri, popcorn and peanuts with grateful hearts for warmth, harvest, and abundance.",
  },
  songs: {
    title: "Singing Folk Songs",
    body: "Gathered around the crackling embers, family and friends sing timeless Lohri folk songs like 'Sundar Mundariye Ho' together under the night sky.",
  },
  music: {
    title: "Dancing to the Dhol",
    body: "A Lohri celebration is never complete without folk songs, the beat of the dhol and joyful bhangra & giddha. Find a tune and join the dance.",
  },
};

const RSVP_STORAGE_KEY = "lohri-invitation-rsvp-v1";

const attendanceMeta: Record<RsvpAttendance, { short: string; optionLabel: string; verb: string }> = {
  attending: {
    short: "Joyfully Attending",
    optionLabel: "Yes, Attending",
    verb: "Attending",
  },
  maybe: {
    short: "Hoping to Join",
    optionLabel: "Maybe",
    verb: "Maybe",
  },
  declined: {
    short: "Warm Wishes Only",
    optionLabel: "With Regret",
    verb: "Unable to Join",
  },
};

const attendanceOptions: RsvpAttendance[] = ["attending", "maybe", "declined"];

function loadSavedRsvp(): RsvpRecord | null {
  try {
    const raw = window.localStorage.getItem(RSVP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RsvpRecord>;
    if (
      typeof parsed.name !== "string" ||
      !parsed.name.trim() ||
      (parsed.attendance !== "attending" && parsed.attendance !== "maybe" && parsed.attendance !== "declined")
    ) {
      return null;
    }
    const guests = typeof parsed.guests === "number" && Number.isFinite(parsed.guests)
      ? Math.min(12, Math.max(1, Math.round(parsed.guests)))
      : 1;
    return {
      name: parsed.name.trim(),
      attendance: parsed.attendance,
      guests,
      note: typeof parsed.note === "string" ? parsed.note.trim() : "",
    };
  } catch {
    return null;
  }
}

function saveRsvp(record: RsvpRecord) {
  try {
    window.localStorage.setItem(RSVP_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage errors in restricted browsing contexts
  }
}

function formatGuestCount(count: number): string {
  return count === 1 ? "1 Guest" : `${count} Guests`;
}

function formatRsvpSummary(record: RsvpRecord): string {
  const status = attendanceMeta[record.attendance].verb;
  if (record.attendance === "declined") {
    return `${status} · ${record.name}`;
  }
  return `${status} (${formatGuestCount(record.guests)}) · ${record.name}`;
}

function buildRsvpWhatsAppUrl(record: RsvpRecord): string {
  const lines = [
    `Happy Lohri! RSVP from ${record.name}`,
    `Status: ${attendanceMeta[record.attendance].short}`,
  ];
  if (record.attendance !== "declined") {
    lines.push(`Guests: ${formatGuestCount(record.guests)}`);
  }
  if (record.note.trim()) {
    lines.push(`Note: ${record.note.trim()}`);
  }
  return `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="m5 5 14 14M19 5 5 19" />
    </svg>
  );
}

function runAudioCue(closeDelayMs: number, schedule: (ctx: AudioContext, now: number) => void) {
  if (typeof window === "undefined") return;
  const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const run = () => schedule(ctx, ctx.currentTime + 0.015);
    if (ctx.state === "suspended") {
      void ctx.resume().then(run);
    } else {
      run();
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, closeDelayMs);
  } catch {
    // Ignore audio errors if Web Audio is unavailable
  }
}

function playNoiseBurst(
  ctx: AudioContext,
  startTime: number,
  durationSec: number,
  decaySec: number,
  filterType: BiquadFilterType,
  freqStart: number,
  qValue: number,
  gainPeak: number,
  freqMid?: number,
  freqEnd?: number,
) {
  const len = Math.floor(ctx.sampleRate * durationSec);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    const t = i / ctx.sampleRate;
    const attack = Math.min(1, t / Math.min(0.012, durationSec * 0.25));
    data[i] = (Math.random() * 2 - 1) * attack * Math.exp(-t / decaySec);
  }

  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freqStart, startTime);
  if (freqMid !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(freqMid, startTime + durationSec * 0.3);
  }
  if (freqEnd !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(freqEnd, startTime + durationSec * 0.95);
  }
  filter.Q.setValueAtTime(qValue, startTime);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainPeak, startTime);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(startTime);
}

function triggerWoodKnock(ctx: AudioContext, startTime: number, pitchScale = 1, gainScale = 1) {
  const bodyOsc = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  bodyOsc.type = "triangle";
  bodyOsc.frequency.setValueAtTime(195 * pitchScale, startTime);
  bodyOsc.frequency.exponentialRampToValueAtTime(86 * pitchScale, startTime + 0.085);
  bodyGain.gain.setValueAtTime(0.001, startTime);
  bodyGain.gain.linearRampToValueAtTime(0.55 * gainScale, startTime + 0.004);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.14);
  bodyOsc.connect(bodyGain);
  bodyGain.connect(ctx.destination);
  bodyOsc.start(startTime);
  bodyOsc.stop(startTime + 0.15);

  const thumpOsc = ctx.createOscillator();
  const thumpGain = ctx.createGain();
  thumpOsc.type = "sine";
  thumpOsc.frequency.setValueAtTime(112 * pitchScale, startTime);
  thumpOsc.frequency.exponentialRampToValueAtTime(52 * pitchScale, startTime + 0.11);
  thumpGain.gain.setValueAtTime(0.001, startTime);
  thumpGain.gain.linearRampToValueAtTime(0.45 * gainScale, startTime + 0.005);
  thumpGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.16);
  thumpOsc.connect(thumpGain);
  thumpGain.connect(ctx.destination);
  thumpOsc.start(startTime);
  thumpOsc.stop(startTime + 0.17);

  playNoiseBurst(ctx, startTime, 0.045, 0.008, "bandpass", 1150 * pitchScale, 2.6, 0.42 * gainScale);
}

function playKnockKnockSound() {
  runAudioCue(850, (ctx, now) => {
    triggerWoodKnock(ctx, now, 1.0, 0.95);
    triggerWoodKnock(ctx, now + 0.16, 0.94, 1.0);
  });
}

function playFireStokeSound() {
  runAudioCue(1000, (ctx, now) => {
    playNoiseBurst(ctx, now, 0.65, 0.22, "bandpass", 260, 1.1, 0.34, 540, 210);
    [0.05, 0.14, 0.27, 0.41].forEach((offset, index) => {
      playNoiseBurst(ctx, now + offset, 0.025, 0.004, "highpass", 1800 + index * 320, 1, 0.14);
    });
  });
}

function triggerDholHit(ctx: AudioContext, startTime: number, type: "dagga" | "chanti", gainScale = 1) {
  if (type === "dagga") {
    const bass = ctx.createOscillator();
    const gain = ctx.createGain();
    bass.type = "sine";
    bass.frequency.setValueAtTime(118, startTime);
    bass.frequency.exponentialRampToValueAtTime(48, startTime + 0.16);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(0.48 * gainScale, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.24);
    bass.connect(gain);
    gain.connect(ctx.destination);
    bass.start(startTime);
    bass.stop(startTime + 0.26);
    playNoiseBurst(ctx, startTime, 0.04, 0.009, "lowpass", 420, 1.2, 0.2 * gainScale);
  } else {
    const snap = ctx.createOscillator();
    const gain = ctx.createGain();
    snap.type = "triangle";
    snap.frequency.setValueAtTime(340, startTime);
    snap.frequency.exponentialRampToValueAtTime(190, startTime + 0.075);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(0.26 * gainScale, startTime + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.1);
    snap.connect(gain);
    gain.connect(ctx.destination);
    snap.start(startTime);
    snap.stop(startTime + 0.12);
    playNoiseBurst(ctx, startTime, 0.045, 0.01, "bandpass", 920, 2.2, 0.22 * gainScale);
  }
}

function playDholBeatSound() {
  runAudioCue(1400, (ctx, now) => {
    const pattern: Array<[number, "dagga" | "chanti", number]> = [
      [0, "dagga", 1.0],
      [0.18, "chanti", 0.72],
      [0.34, "dagga", 0.9],
      [0.52, "chanti", 0.95],
      [0.68, "dagga", 0.85],
      [0.86, "chanti", 0.85],
    ];
    pattern.forEach(([offset, type, scale]) => triggerDholHit(ctx, now + offset, type, scale));
  });
}

function playGiddhaChimeSound() {
  runAudioCue(1100, (ctx, now) => {
    [0, 0.22, 0.44].forEach((offset, step) => {
      playNoiseBurst(ctx, now + offset, 0.032, 0.007, "bandpass", 1250, 1.8, 0.18);
      [2520, 3440, 4180].forEach((freq, idx) => {
        const bell = ctx.createOscillator();
        const gain = ctx.createGain();
        bell.type = "sine";
        bell.frequency.setValueAtTime(freq + step * 95 + idx * 40, now + offset);
        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.linearRampToValueAtTime(0.038 / (idx + 1), now + offset + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.22);
        bell.connect(gain);
        gain.connect(ctx.destination);
        bell.start(now + offset);
        bell.stop(now + offset + 0.24);
      });
    });
  });
}

function playPopcornSprinkleSound() {
  runAudioCue(800, (ctx, now) => {
    [0, 0.08, 0.17, 0.27, 0.36].forEach((offset, idx) => {
      playNoiseBurst(ctx, now + offset, 0.026, 0.005, "bandpass", 1950 + idx * 240, 2.2, 0.09);
    });
  });
}

const LOHRI_MUSIC_SRC = "/audio/lohri-music.mp3";
const LOHRI_MUSIC_VOLUME = 0.75;

function useLohriMusic() {
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wantPlayRef = useRef(false);
  const fadeRafRef = useRef<number | null>(null);
  const delayTimerRef = useRef<number | null>(null);

  const clearAudioTimers = () => {
    if (delayTimerRef.current !== null) {
      window.clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
    if (fadeRafRef.current !== null) {
      window.cancelAnimationFrame(fadeRafRef.current);
      fadeRafRef.current = null;
    }
  };

  const rampVolume = (audio: HTMLAudioElement, target: number, durationMs: number, onDone?: () => void) => {
    if (fadeRafRef.current !== null) {
      window.cancelAnimationFrame(fadeRafRef.current);
      fadeRafRef.current = null;
    }
    const startVolume = audio.volume;
    const startAt = performance.now();

    const step = (now: number) => {
      const progress = durationMs <= 0 ? 1 : Math.min(1, (now - startAt) / durationMs);
      audio.volume = Math.max(0, Math.min(1, startVolume + (target - startVolume) * progress));
      if (progress < 1) {
        fadeRafRef.current = window.requestAnimationFrame(step);
      } else {
        fadeRafRef.current = null;
        onDone?.();
      }
    };

    fadeRafRef.current = window.requestAnimationFrame(step);
  };

  const ensureAudio = () => {
    if (audioRef.current) return audioRef.current;
    if (typeof window === "undefined") return null;

    const audio = new Audio(LOHRI_MUSIC_SRC);
    audio.loop = true;
    audio.preload = "auto";
    audio.volume = 0;

    const syncPlaying = () => setIsPlaying(!audio.paused);
    audio.addEventListener("play", syncPlaying);
    audio.addEventListener("pause", syncPlaying);
    audioRef.current = audio;
    return audio;
  };

  const startMusic = (fadeDelayMs = 0) => {
    const audio = ensureAudio();
    if (!audio) return;

    clearAudioTimers();
    wantPlayRef.current = true;
    setIsPlaying(true);

    const beginFadeIn = () => {
      if (wantPlayRef.current && !audio.paused) {
        rampVolume(audio, LOHRI_MUSIC_VOLUME, 320);
      }
    };

    // Keep volume tiny until the knock sound finishes while still calling play() inside the user tap gesture.
    audio.volume = fadeDelayMs > 0 ? 0.01 : Math.max(0.02, audio.volume);
    const playPromise = audio.play();
    if (playPromise) {
      playPromise
        .then(() => {
          if (!wantPlayRef.current) {
            audio.pause();
            return;
          }
          if (fadeDelayMs > 0) {
            delayTimerRef.current = window.setTimeout(() => {
              delayTimerRef.current = null;
              beginFadeIn();
            }, fadeDelayMs);
          } else {
            beginFadeIn();
          }
        })
        .catch(() => {
          wantPlayRef.current = false;
          setIsPlaying(false);
        });
    } else if (fadeDelayMs > 0) {
      delayTimerRef.current = window.setTimeout(() => {
        delayTimerRef.current = null;
        beginFadeIn();
      }, fadeDelayMs);
    } else {
      beginFadeIn();
    }
  };

  const pauseMusic = () => {
    wantPlayRef.current = false;
    setIsPlaying(false);
    clearAudioTimers();

    const audio = audioRef.current;
    if (!audio || audio.paused) return;

    rampVolume(audio, 0, 140, () => {
      if (!wantPlayRef.current) {
        audio.pause();
      }
    });
  };

  const toggleMusic = () => {
    if (wantPlayRef.current) {
      pauseMusic();
    } else {
      startMusic(0);
    }
  };

  useEffect(() => {
    const onVisibilityChange = () => {
      const audio = audioRef.current;
      if (!audio || !wantPlayRef.current) return;

      if (document.hidden) {
        clearAudioTimers();
        audio.pause();
      } else {
        audio.volume = 0.02;
        void audio.play().then(() => {
          if (wantPlayRef.current) {
            rampVolume(audio, LOHRI_MUSIC_VOLUME, 240);
          }
        }).catch(() => {});
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      clearAudioTimers();
      wantPlayRef.current = false;
      const audio = audioRef.current;
      audioRef.current = null;
      if (audio) {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      }
    };
  }, []);

  return { isPlaying, startMusic, pauseMusic, toggleMusic };
}

interface EmberSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  maxAge: number;
  seed: number;
  burst: boolean;
  streak: boolean;
}

const FIRE_SIN_N = 2048;
const FIRE_SIN_MASK = FIRE_SIN_N - 1;
const FIRE_SIN_K = FIRE_SIN_N / (Math.PI * 2);
const fireSinLut = (() => {
  const table = new Float32Array(FIRE_SIN_N);
  for (let i = 0; i < FIRE_SIN_N; i += 1) {
    table[i] = Math.sin((i / FIRE_SIN_N) * Math.PI * 2);
  }
  return table;
})();

function fastFireSin(angle: number): number {
  return fireSinLut[((angle * FIRE_SIN_K) | 0) & FIRE_SIN_MASK];
}

function fastFireCos(angle: number): number {
  return fireSinLut[(((angle * FIRE_SIN_K) | 0) + 512) & FIRE_SIN_MASK];
}

function createRadialSprite(stops: Array<[number, string]>, size = 64): HTMLCanvasElement {
  const sprite = document.createElement("canvas");
  sprite.width = size;
  sprite.height = size;
  const sctx = sprite.getContext("2d");
  if (!sctx) return sprite;
  const half = size / 2;
  const grad = sctx.createRadialGradient(half, half, 0, half, half, half);
  stops.forEach(([pos, color]) => grad.addColorStop(pos, color));
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, size, size);
  return sprite;
}

function buildFireColorLut(): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256 * 4);
  for (let v = 0; v < 256; v += 1) {
    const o = v * 4;
    if (v < 24) {
      lut[o + 3] = 0;
    } else if (v < 82) {
      const t = (v - 24) / 58;
      lut[o] = Math.round(180 + 68 * t);
      lut[o + 1] = Math.round(22 + 54 * t);
      lut[o + 2] = Math.round(2 + 5 * t);
      lut[o + 3] = Math.round(Math.pow(t, 1.15) * 220);
    } else if (v < 156) {
      const t = (v - 82) / 74;
      lut[o] = Math.round(248 + 7 * t);
      lut[o + 1] = Math.round(76 + 106 * t);
      lut[o + 2] = Math.round(7 + 20 * t);
      lut[o + 3] = Math.round(220 + 35 * t);
    } else if (v < 222) {
      const t = (v - 156) / 66;
      lut[o] = 255;
      lut[o + 1] = Math.round(182 + 54 * t);
      lut[o + 2] = Math.round(27 + 96 * t);
      lut[o + 3] = 255;
    } else {
      const t = (v - 222) / 33;
      lut[o] = 255;
      lut[o + 1] = Math.round(236 + 19 * t);
      lut[o + 2] = Math.round(123 + 115 * t);
      lut[o + 3] = 255;
    }
  }
  return lut;
}

function useInViewport(ref: RefObject<HTMLElement | null>, rootMargin = "140px") {
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) setInView(entry.isIntersecting);
      },
      { rootMargin },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, rootMargin]);

  return inView;
}

function BonfireFireCanvas({ stokeCount, active = true }: { stokeCount: number; active?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stokeEnergyRef = useRef(0);
  const fluxEnergyRef = useRef(0);
  const pendingBurstsRef = useRef(0);

  useEffect(() => {
    if (stokeCount === 0) return;
    stokeEnergyRef.current = 1;
    fluxEnergyRef.current = 1;
    pendingBurstsRef.current = 1;
  }, [stokeCount]);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Compact upscaled render canvas & 80x120 turbulent fire simulation buffer
    const W = 192;
    const H = 288;
    const FW = 80;
    const FH = 120;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);

    const simCanvas = document.createElement("canvas");
    simCanvas.width = FW;
    simCanvas.height = FH;
    const simCtx = simCanvas.getContext("2d");
    if (!simCtx) return;
    const simImg = simCtx.createImageData(FW, FH);

    const lut = buildFireColorLut();
    let heat = new Float32Array(FW * FH);
    let nextHeat = new Float32Array(FW * FH);

    const hearthGlowSprite = createRadialSprite([
      [0, "rgba(255, 212, 104, 0.48)"],
      [0.45, "rgba(255, 114, 18, 0.26)"],
      [1, "rgba(200, 32, 0, 0)"],
    ], 64);

    const center = FW * 0.5;
    const edgeCool = new Float32Array(FW * FH);
    const topCool = new Float32Array(FW * FH);
    for (let y = 0; y < FH; y += 1) {
      const ny = y / FH;
      const widthAllow = 7.5 + 23.1 * Math.pow(ny, 0.92);
      const topBias = Math.pow(Math.max(0, 1 - ny), 1.48) * 3.9 + Math.pow(Math.max(0, 0.48 - ny), 1.75) * 8.8;
      for (let x = 0; x < FW; x += 1) {
        const idx = y * FW + x;
        edgeCool[idx] = Math.pow(Math.min(1.5, Math.abs(x - center) / widthAllow), 2.1) * 5.6;
        topCool[idx] = topBias;
      }
    }

    const hearthX = W * 0.5;
    const hearthY = H * 0.89;

    const makeEmber = (burst: boolean, prewarm = false): EmberSpark => {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * (burst ? 1.25 : 0.72);
      const speed = burst ? 124 + Math.random() * 168 : 59 + Math.random() * 90;
      const maxAge = burst ? 0.9 + Math.random() * 0.95 : 1.15 + Math.random() * 1.45;
      return {
        x: hearthX + (Math.random() - 0.5) * (burst ? 38 : 52),
        y: hearthY - 18 - (prewarm ? Math.random() * 220 : Math.random() * 30),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: burst ? 0.8 + Math.random() * 1.05 : 0.65 + Math.random() * 0.75,
        age: prewarm ? Math.random() * maxAge : 0,
        maxAge,
        seed: Math.random() * Math.PI * 2,
        burst,
        streak: Math.random() < 0.72,
      };
    };

    const embers: EmberSpark[] = Array.from({ length: 110 }, () => makeEmber(false, true));

    const stepFluid = (simTime: number, energy: number, flux: number) => {
      const fluxRipple = flux > 0 ? flux * (0.65 + 0.35 * fastFireSin(simTime * 14)) : 0;
      const fuelBoost = 1 + energy * 0.34 + fluxRipple * 0.28;
      const coolScale = 1 - energy * 0.30 - flux * 0.12;

      // 1. Wide multi-tongue teepee log fuel pockets (rows 82..117)
      for (let y = 82; y < 118; y += 1) {
        const tUp = (117 - y) / 35;
        const span = 24.4 * (1 - 0.50 * tUp);
        const rowOff = y * FW;
        const ty = y * 0.14;
        for (let x = 0; x < FW; x += 1) {
          const dx = Math.abs(x - center);
          if (dx >= span) continue;
          const baseMask = Math.max(0, 1 - Math.pow(dx / span, 1.35));
          const xc = x - center;
          const tongues =
            0.73 +
            0.30 * fastFireSin(xc * 0.46 + simTime * 5.2) +
            0.26 * fastFireCos(xc * 0.91 - simTime * 7.6 + ty) +
            0.22 * fastFireSin(xc * 1.52 + simTime * 11.4);
          const idx = rowOff + x;
          const injected = Math.max(0, baseMask * tongues) * (0.66 + Math.random() * 0.52) * 248 * fuelBoost;
          heat[idx] = Math.min(255, heat[idx] * 0.30 + injected);
        }
      }

      // 2. Fractional bilinear 2D turbulent advection
      for (let y = 1; y < FH - 2; y += 1) {
        const rowOff = y * FW;
        const ny = y / FH;
        const turbScale = 0.28 + 0.59 * (1 - ny);
        const wy1 = y * 0.19 - simTime * 6.0;
        const wy2 = y * 0.41 - simTime * 9.8;
        const inwardDraft = (1 - ny) * 0.016;

        for (let x = 1; x < FW - 1; x += 1) {
          const idx = rowOff + x;
          const hCur = heat[idx];
          const wx1 = x * 0.24;
          const wx2 = x * 0.49;

          const vx =
            (fastFireSin(wy1 + fastFireCos(wx1 * 1.45) * 1.7) * 0.65 +
              fastFireCos(wx2 * 1.1 - wy2 + simTime * 3.4) * 0.52) *
              turbScale -
            (x - center) * inwardDraft +
            (flux > 0 ? flux * 0.36 * fastFireSin(y * 0.22 - simTime * 14 + x * 0.15) : 0);
          const vy =
            0.78 +
            (hCur / 255) * 0.72 +
            fastFireSin(wx2 - wy1 * 0.85) * 0.2 +
            (flux > 0 ? flux * 0.42 * (0.7 + 0.3 * fastFireSin(y * 0.25 - simTime * 16)) : 0);

          const sx = Math.max(0, Math.min(FW - 1.001, x - vx));
          const sy = Math.max(0, Math.min(FH - 1.001, y + vy));
          const x0 = sx | 0;
          const y0 = sy | 0;
          const fx = sx - x0;
          const fy = sy - y0;
          const y0o = y0 * FW;
          const y1o = (y0 + 1) * FW;

          const advected =
            (heat[y0o + x0] * (1 - fx) * (1 - fy) +
              heat[y0o + x0 + 1] * fx * (1 - fy) +
              heat[y1o + x0] * (1 - fx) * fy +
              heat[y1o + x0 + 1] * fx * fy) *
            1.016;

          const pocketCool =
            fastFireSin(x * 0.36 - y * 0.28 + simTime * 6.8) *
              fastFireCos(x * 0.33 + y * 0.4 - simTime * 5.4) *
              4.6 +
            fastFireSin(x * 0.72 + y * 0.57 - simTime * 11.6) * 2.6;

          const cool = (1.46 + edgeCool[idx] + topCool[idx] + Math.max(0, pocketCool) + Math.random() * 2.05) * coolScale;
          const v = advected - cool;
          nextHeat[idx] = v < 0 ? 0 : v > 255 ? 255 : v;
        }
      }

      const tmp = heat;
      heat = nextHeat;
      nextHeat = tmp;
    };

    // Prewarm 56 steps on compact 80x120 grid without stalling mount
    let simElapsed = 0;
    for (let s = 0; s < 56; s += 1) {
      simElapsed += 1 / 34;
      stepFluid(simElapsed, 0, 0);
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isVisibleRef = { current: true };
    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            ([entry]) => {
              isVisibleRef.current = entry?.isIntersecting ?? true;
            },
            { rootMargin: "120px" },
          )
        : null;
    observer?.observe(canvas);

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let simAccumulator = 0;
    const STEP_SEC = 1 / 34;

    const renderFrame = (dt: number) => {
      elapsed += dt;
      if (pendingBurstsRef.current > 0) {
        pendingBurstsRef.current = 0;
        for (let i = 0; i < 45; i += 1) {
          if (embers.length < 165) embers.push(makeEmber(true, false));
        }
      }

      const energy = stokeEnergyRef.current;
      stokeEnergyRef.current = Math.max(0, energy - dt * 0.52);
      const flux = fluxEnergyRef.current;
      fluxEnergyRef.current = Math.max(0, flux - dt * 0.85);

      simAccumulator += dt;
      let steps = 0;
      while (simAccumulator >= STEP_SEC && steps < 2) {
        simAccumulator -= STEP_SEC;
        simElapsed += STEP_SEC;
        stepFluid(simElapsed, energy, flux);
        steps += 1;
      }

      const px = simImg.data;
      for (let i = 0; i < FW * FH; i += 1) {
        const lv = Math.max(0, Math.min(255, heat[i] | 0)) * 4;
        const po = i * 4;
        px[po] = lut[lv];
        px[po + 1] = lut[lv + 1];
        px[po + 2] = lut[lv + 2];
        px[po + 3] = lut[lv + 3];
      }
      simCtx.putImageData(simImg, 0, 0);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const pulse = 0.94 + 0.06 * Math.sin(elapsed * 8.4);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.56;
      ctx.drawImage(hearthGlowSprite, hearthX - 76 * pulse, hearthY - 118 * pulse, 152 * pulse, 152 * pulse);

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "medium";
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.96;
      ctx.drawImage(simCanvas, 0, 0, W, H);

      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.14;
      ctx.drawImage(simCanvas, 0, 0, W, H);

      ctx.lineCap = "round";
      const surge = 1 + energy * 0.55;
      for (let i = embers.length - 1; i >= 0; i -= 1) {
        const e = embers[i];
        e.age += dt;
        if (e.age >= e.maxAge) {
          if (e.burst) {
            embers.splice(i, 1);
          } else {
            embers[i] = makeEmber(false, false);
          }
          continue;
        }
        const t = e.age / e.maxAge;
        const swirl =
          Math.sin(elapsed * 4.8 + e.seed + e.y * 0.052) * (e.burst ? 54 : 27) +
          (e.x - hearthX) * (e.burst ? 0.35 : 0.22);
        e.vx += (swirl - e.vx * (e.burst ? 1.25 : 0.78)) * dt;
        e.vy += (e.burst ? 20 : -15) * dt;
        const px0 = e.x;
        const py0 = e.y;
        e.x += e.vx * dt;
        e.y += e.vy * (e.burst ? 1 : surge * 0.92) * dt;

        const edgeFade = Math.min(1, e.x / 14, (W - e.x) / 14, e.y / 18);
        if (edgeFade <= 0) continue;

        const twinkle = 0.62 + 0.38 * Math.sin(elapsed * 22 + e.seed);
        const alpha = Math.sin(Math.min(1, t / 0.1) * Math.PI * 0.5) * Math.pow(1 - t, 0.82) * twinkle * edgeFade;
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        const sparkColor = t < 0.32 ? "#fff6c6" : t < 0.7 ? "#ffbb3d" : "#ff6b1a";

        if (e.streak) {
          ctx.strokeStyle = sparkColor;
          ctx.lineWidth = e.size * (1.1 - t * 0.42);
          ctx.beginPath();
          ctx.moveTo(px0 - e.vx * 0.028, py0 - e.vy * 0.028);
          ctx.lineTo(e.x, e.y);
          ctx.stroke();
        } else {
          ctx.fillStyle = sparkColor;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.size * (0.95 - t * 0.35), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    renderFrame(0.016);
    if (reducedMotion) {
      observer?.disconnect();
      return;
    }

    const tick = (now: number) => {
      const dt = Math.min(0.04, Math.max(0.008, (now - lastTs) / 1000));
      lastTs = now;
      if (document.visibilityState !== "hidden" && isVisibleRef.current) {
        renderFrame(dt);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      observer?.disconnect();
      window.cancelAnimationFrame(rafId);
    };
  }, [active]);

  return <canvas ref={canvasRef} className="bonfire-fire-canvas" aria-hidden="true" />;
}

function useBonfireStoke() {
  const [isFlaring, setIsFlaring] = useState(false);
  const [stokeCount, setStokeCount] = useState(0);
  const flareTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (flareTimerRef.current !== null) window.clearTimeout(flareTimerRef.current);
  }, []);

  const stokeFire = () => {
    playFireStokeSound();
    setIsFlaring(true);
    setStokeCount((n) => n + 1);
    if (flareTimerRef.current !== null) window.clearTimeout(flareTimerRef.current);
    flareTimerRef.current = window.setTimeout(() => setIsFlaring(false), 1850);
  };

  return { isFlaring, stokeCount, stokeFire };
}

function LohriBonfire({
  className,
  isFlaring,
  stokeCount,
  onStoke,
  lazy = false,
  active = true,
}: {
  className: string;
  isFlaring: boolean;
  stokeCount: number;
  onStoke: () => void;
  lazy?: boolean;
  active?: boolean;
}) {
  const loading = lazy ? "lazy" : undefined;
  const fetchPriority = lazy || !active ? "low" : undefined;

  return (
    <button
      className={`${className} bonfire-trigger${isFlaring ? " is-bonfire-flaring" : ""}`}
      type="button"
      onClick={onStoke}
      aria-label="Tap the Lohri bonfire to stoke the flames"
    >
      <span className="bonfire-ground-shadow" aria-hidden="true" />
      <span className="bonfire-floor-glow" aria-hidden="true" />
      <span className="bonfire-aura" aria-hidden="true" />
      <img
        className="bonfire-art"
        src="/images/lohri-bonfire.webp"
        width={714}
        height={447}
        loading={loading}
        decoding="async"
        fetchPriority={fetchPriority}
        alt=""
      />
      <BonfireFireCanvas stokeCount={stokeCount} active={active} />
      <img
        className="bonfire-front-logs"
        src="/images/lohri-bonfire-front.webp"
        width={714}
        height={447}
        loading={loading}
        decoding="async"
        fetchPriority={fetchPriority}
        alt=""
        aria-hidden="true"
      />
      <span className="bonfire-lick-glow" aria-hidden="true" />
    </button>
  );
}

type DancerConfig = {
  id: "man" | "woman";
  label: string;
  width: number;
  height: number;
  kickImg: string;
  legsImg: string;
  torsoParts: Array<{ src: string; mod: string }>;
};

const dancerConfigs: Record<"man" | "woman", DancerConfig> = {
  man: {
    id: "man",
    label: "Tap the dhol player to play a Bhangra rhythm",
    width: 625,
    height: 1095,
    legsImg: "/images/dancers/man_legs.webp",
    kickImg: "/images/dancers/man_kick_foot.webp",
    torsoParts: [
      { src: "/images/dancers/man_arm_r.webp", mod: "man-arm-r" },
      { src: "/images/dancers/man_torso.webp", mod: "man-torso" },
      { src: "/images/dancers/man_tassels.webp", mod: "man-tassels" },
      { src: "/images/dancers/man_arm_l.webp", mod: "man-arm-l" },
      { src: "/images/dancers/man_head.webp", mod: "man-head" },
    ],
  },
  woman: {
    id: "woman",
    label: "Tap the dancer to celebrate with a Giddha flourish",
    width: 675,
    height: 1180,
    legsImg: "/images/dancers/woman_legs.webp",
    kickImg: "/images/dancers/woman_kick_foot.webp",
    torsoParts: [
      { src: "/images/dancers/woman_dupatta_l.webp", mod: "woman-dup-l" },
      { src: "/images/dancers/woman_dupatta_r.webp", mod: "woman-dup-r" },
      { src: "/images/dancers/woman_arm_up.webp", mod: "woman-arm-up" },
      { src: "/images/dancers/woman_torso.webp", mod: "woman-torso" },
      { src: "/images/dancers/woman_arm_out.webp", mod: "woman-arm-out" },
      { src: "/images/dancers/woman_head.webp", mod: "woman-head" },
    ],
  },
};

function ArticulatedDancer({
  config,
  onTriggerSound,
  active = true,
}: {
  config: DancerConfig;
  onTriggerSound: () => void;
  active?: boolean;
}) {
  const [isSoloing, setIsSoloing] = useState(false);
  const timerRef = useRef<number | null>(null);
  const fetchPriority = active ? undefined : "low";

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleClick = () => {
    onTriggerSound();
    setIsSoloing(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setIsSoloing(false), 1850);
  };

  return (
    <button
      className={`hero-dancer hero-dancer--${config.id}${isSoloing ? " is-soloing" : ""}`}
      type="button"
      onClick={handleClick}
      aria-label={config.label}
    >
      <span className={`dancer-ground-shadow dancer-ground-shadow--${config.id}`} aria-hidden="true" />
      <span className={`dancer-fire-rim dancer-fire-rim--${config.id}`} aria-hidden="true" />
      <span className={`dancer-rig dancer-rig--${config.id}`}>
        <span className={`rig-legs rig-legs--${config.id}`}>
          <img
            className="rig-part"
            src={config.legsImg}
            width={config.width}
            height={config.height}
            decoding="async"
            fetchPriority={fetchPriority}
            alt=""
          />
          <img
            className={`rig-part rig-part--${config.id}-kick`}
            src={config.kickImg}
            width={config.width}
            height={config.height}
            decoding="async"
            fetchPriority={fetchPriority}
            alt=""
          />
        </span>
        <span className={`rig-torso-group rig-torso-group--${config.id}`}>
          {config.torsoParts.map((part) => (
            <img
              className={`rig-part rig-part--${part.mod}`}
              key={part.mod}
              src={part.src}
              width={config.width}
              height={config.height}
              decoding="async"
              fetchPriority={fetchPriority}
              alt=""
            />
          ))}
        </span>
      </span>
    </button>
  );
}

function CourtyardCelebration({ active = true }: { active?: boolean }) {
  const { isFlaring, stokeCount, stokeFire } = useBonfireStoke();

  return (
    <div className={`dance-art${isFlaring ? " is-bonfire-flaring" : ""}`}>
      <div className="courtyard-backdrop" role="img" aria-label="A Punjabi courtyard glowing with festive string lights, lanterns, and a dancing couple beside the Lohri bonfire" />
      <div className="courtyard-hearth-glow" aria-hidden="true" />
      <LohriBonfire className="hero-bonfire" isFlaring={isFlaring} stokeCount={stokeCount} onStoke={stokeFire} active={active} />
      <ArticulatedDancer config={dancerConfigs.man} onTriggerSound={playDholBeatSound} active={active} />
      <ArticulatedDancer config={dancerConfigs.woman} onTriggerSound={playGiddhaChimeSound} active={active} />
    </div>
  );
}

type StarDot = {
  x: number;
  y: number;
  size: number;
  tone: "warm" | "cool" | "pearl";
  bright?: boolean;
  delay: string;
  duration: string;
};

function NightSkyStars({ className, stars }: { className: string; stars: StarDot[] }) {
  return (
    <div className={className} aria-hidden="true">
      {stars.map(({ x, y, size, tone, bright, delay, duration }, idx) => (
        <span
          key={idx}
          className={`sky-dot sky-dot--${tone}${bright ? " is-bright" : ""}`}
          style={{
            left: `${x}%`,
            top: `${y}%`,
            "--star-size": `${size}px`,
            "--star-delay": delay,
            "--star-duration": duration,
          } as React.CSSProperties}
        />
      ))}
    </div>
  );
}

const heroSkyStars: StarDot[] = [
  { x: 6, y: 26, size: 9, tone: "warm", bright: true, delay: "-0.4s", duration: "3.8s" },
  { x: 11, y: 44, size: 3.5, tone: "pearl", delay: "-1.6s", duration: "2.9s" },
  { x: 17, y: 18, size: 4, tone: "cool", delay: "-0.9s", duration: "3.3s" },
  { x: 19, y: 66, size: 8, tone: "cool", bright: true, delay: "-2.3s", duration: "4.1s" },
  { x: 24, y: 39, size: 3.2, tone: "warm", delay: "-1.2s", duration: "2.7s" },
  { x: 27, y: 82, size: 4.5, tone: "pearl", delay: "-2.8s", duration: "3.5s" },
  { x: 31, y: 24, size: 8.5, tone: "pearl", bright: true, delay: "-1.1s", duration: "3.9s" },
  { x: 36, y: 52, size: 3.5, tone: "warm", delay: "-0.6s", duration: "3.1s" },
  { x: 41, y: 31, size: 3, tone: "cool", delay: "-2.1s", duration: "2.6s" },
  { x: 46, y: 16, size: 4.2, tone: "warm", delay: "-1.5s", duration: "3.4s" },
  { x: 49, y: 48, size: 7.5, tone: "warm", bright: true, delay: "-0.8s", duration: "4.3s" },
  { x: 56, y: 28, size: 3.4, tone: "pearl", delay: "-2.4s", duration: "3.0s" },
  { x: 61, y: 56, size: 4.2, tone: "cool", delay: "-1.7s", duration: "3.6s" },
  { x: 66, y: 20, size: 9.5, tone: "cool", bright: true, delay: "-0.5s", duration: "4.0s" },
  { x: 72, y: 42, size: 3.5, tone: "warm", delay: "-2.0s", duration: "2.8s" },
  { x: 76, y: 68, size: 8.5, tone: "warm", bright: true, delay: "-1.3s", duration: "3.7s" },
  { x: 81, y: 25, size: 3.8, tone: "pearl", delay: "-2.7s", duration: "3.2s" },
  { x: 85, y: 51, size: 4.2, tone: "cool", delay: "-0.7s", duration: "3.5s" },
  { x: 89, y: 84, size: 7.5, tone: "pearl", bright: true, delay: "-1.9s", duration: "4.2s" },
  { x: 93, y: 34, size: 3.4, tone: "warm", delay: "-2.5s", duration: "2.9s" },
  { x: 95, y: 63, size: 4, tone: "cool", delay: "-1.0s", duration: "3.4s" },
];

function HeroSky() {
  return (
    <>
      <div className="sky-mist" aria-hidden="true" />
      <NightSkyStars className="hero-sky-stars" stars={heroSkyStars} />
      <div className="temple-water-surface" aria-hidden="true">
        <div className="temple-water-wave temple-water-wave--a" />
        <div className="temple-water-wave temple-water-wave--b" />
        <div className="temple-water-wave temple-water-wave--c" />
        <div className="temple-water-ripples" />
        <div className="temple-water-glints" />
      </div>
      <div className="hero-bunting" aria-hidden="true" />
    </>
  );
}

type IntroPhase = "closed" | "opening" | "revealed";

const INTRO_ANIMATION_MS = 2100;

function HeroPanel({
  onGateOpen,
  onGateRevealedChange,
}: {
  onGateOpen?: () => void;
  onGateRevealedChange?: (revealed: boolean) => void;
}) {
  const [introPhase, setIntroPhase] = useState<IntroPhase>("closed");
  const heroPanelRef = useRef<HTMLElement>(null);
  const heroStageRef = useRef<HTMLDivElement>(null);
  const actionTimerRef = useRef<number | null>(null);
  const onRevealedRef = useRef(onGateRevealedChange);
  onRevealedRef.current = onGateRevealedChange;

  const gateOpen = introPhase !== "closed";
  const scrollLocked = introPhase !== "revealed";
  const isHeroVisible = useInViewport(heroPanelRef, "120px");

  const clearActionTimer = () => {
    if (actionTimerRef.current !== null) {
      window.clearTimeout(actionTimerRef.current);
      actionTimerRef.current = null;
    }
  };

  const resetScrollToTop = () => {
    const root = document.documentElement;
    const prevBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    window.scrollTo(0, 0);
    root.scrollTop = 0;
    document.body.scrollTop = 0;
    root.style.scrollBehavior = prevBehavior;
  };

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      clearActionTimer();
      setIntroPhase("closed");
      resetScrollToTop();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      clearActionTimer();
    };
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!scrollLocked) {
      root.classList.remove("is-scroll-locked");
      root.style.removeProperty("--locked-scrollbar-width");
      return;
    }

    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
    resetScrollToTop();
    const scrollbarWidth = Math.max(0, window.innerWidth - root.clientWidth);
    root.style.setProperty("--locked-scrollbar-width", `${scrollbarWidth}px`);
    root.classList.add("is-scroll-locked");

    const rafId = window.requestAnimationFrame(resetScrollToTop);
    window.addEventListener("load", resetScrollToTop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("load", resetScrollToTop);
      root.classList.remove("is-scroll-locked");
      root.style.removeProperty("--locked-scrollbar-width");
    };
  }, [scrollLocked]);

  useEffect(() => {
    const revealed = introPhase === "revealed";
    onRevealedRef.current?.(revealed);
    if (revealed) {
      heroStageRef.current?.focus({ preventScroll: true });
    }
  }, [introPhase]);

  const prefersReducedMotion = () =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const openGate = () => {
    if (introPhase !== "closed") return;
    clearActionTimer();
    playKnockKnockSound();
    onGateOpen?.();

    if (prefersReducedMotion()) {
      setIntroPhase("revealed");
      return;
    }

    setIntroPhase("opening");
    actionTimerRef.current = window.setTimeout(() => {
      setIntroPhase("revealed");
    }, INTRO_ANIMATION_MS);
  };

  return (
    <section
      ref={heroPanelRef}
      className={`panel hero-panel${gateOpen ? " is-gate-open" : ""}${!isHeroVisible ? " is-offscreen" : ""}`}
      id="hero"
      aria-label="Lohri invitation"
    >
      <div
        ref={heroStageRef}
        className="hero-stage"
        tabIndex={-1}
        inert={!gateOpen}
        aria-hidden={!gateOpen}
      >
        <div className="hero-content">
          <div className="temple-art" role="img" aria-label="The Golden Temple glowing under a festive night sky"><HeroSky /></div>
          <div className="hero-copy">
            <h1><span>LO AA GAYI</span><span>LOHRI VE</span></h1>
            <p>An invitation to join us in celebrating the warmth and joy of Lohri together.</p>
            <strong>You are invited</strong>
          </div>
          <CourtyardCelebration active={gateOpen && isHeroVisible} />
        </div>
      </div>

      <div
        className="intro-overlay"
        id="intro"
        aria-label="Introduction"
        inert={gateOpen}
        aria-hidden={gateOpen}
      >
        <div className="intro-content">
          <div className="gate-canvas">
            <div className="gate-backing" aria-hidden="true" />
            <div className="gate-seam-glow" aria-hidden="true" />
            <div className="gate-doorway" aria-hidden="true">
              <div className="gate-door gate-door--left">
                <img
                  className="gate-layer-img"
                  src="/images/heritage-door-left.webp"
                  width={254}
                  height={1742}
                  decoding="sync"
                  fetchPriority="high"
                  alt=""
                />
                <div className="gate-door-shade" />
              </div>
              <div className="gate-door gate-door--right">
                <img
                  className="gate-layer-img"
                  src="/images/heritage-door-right.webp"
                  width={228}
                  height={1742}
                  decoding="sync"
                  fetchPriority="high"
                  alt=""
                />
                <div className="gate-door-shade" />
              </div>
            </div>
            <div className="gate-arch-frame" aria-hidden="true">
              <img
                className="gate-layer-img"
                src="/images/heritage-arch.webp"
                width={768}
                height={1829}
                decoding="sync"
                fetchPriority="high"
                alt=""
              />
            </div>
            <button className="gate-art" type="button" onClick={openGate} aria-label="Tap anywhere to open the courtyard gate" />
          </div>
          <p className="gate-prompt">Tap anywhere to open</p>
        </div>
      </div>
    </section>
  );
}

function Festoon() {
  // Interpolate fairy-light dots smoothly along the diagonal sweeping curves matching reference
  const sampleQuad = (
    p0: [number, number],
    p1: [number, number],
    p2: [number, number],
    count: number,
  ): Array<[number, number]> =>
    Array.from({ length: count }, (_, i) => {
      const t = i / (count - 1);
      const mt = 1 - t;
      return [
        Math.round((mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0]) * 10) / 10,
        Math.round((mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1]) * 10) / 10,
      ];
    });

  const topBulbs = Array.from({ length: 26 }, (_, i): [number, number] => [8 + i * 13.8, 3.5 + (i % 2) * 1.4]);
  const sweepBulbsA = sampleQuad([0, 114], [148, 76], [286, 4], 23);
  const sweepBulbsB = sampleQuad([0, 134], [170, 92], [326, 5], 25);
  const topArchBulbs = sampleQuad([150, 2], [255, 22], [358, 12], 14);
  const allBulbs = [...topBulbs, ...sweepBulbsA, ...sweepBulbsB, ...topArchBulbs];

  const beadedDrops = [
    [38, 4, 42], [74, 4, 34], [122, 4, 52], [164, 4, 38], [204, 4, 56],
    [252, 4, 48], [298, 4, 40], [336, 4, 58], [350, 4, 36],
  ];

  return (
    <svg className="festoon" viewBox="0 0 360 155" preserveAspectRatio="none" aria-hidden="true">
      {/* Top chord & sweeping diagonal strands */}
      <path className="light-wire" d="M0 3 H360 M0 114 Q148 76 286 4 M0 134 Q170 92 326 5 M150 2 Q255 22 358 12" />

      {/* Vertical beaded crystal strings */}
      {beadedDrops.map(([x, y1, y2]) => (
        <line className="beaded-drop" key={x} x1={x} y1={y1} x2={x} y2={y2} />
      ))}

      {/* Glowing string light bulbs */}
      {allBulbs.map(([cx, cy], index) => {
        const radius = index < 26 ? 1.7 : index % 4 === 0 ? 1.55 : 1.15;
        return (
          <g
            key={index}
            className={index % 3 === 0 ? "fairy-bulb-group fairy-bulb--twinkle" : "fairy-bulb-group"}
            style={index % 3 === 0 ? { animationDelay: `${(index % 9) * -0.32}s` } : undefined}
          >
            <circle cx={cx} cy={cy} r={radius * 2.35} fill="rgba(255, 214, 128, 0.28)" />
            <circle className="fairy-bulb" cx={cx} cy={cy} r={radius} />
          </g>
        );
      })}
    </svg>
  );
}

function CelebrationMandala({ className }: { className: string }) {
  const petals = Array.from({ length: 12 }, (_, idx) => idx * 30);

  return (
    <svg className={className} viewBox="0 0 200 200" fill="none" aria-hidden="true">
      <circle cx="100" cy="100" r="88" stroke="#f0c16e" strokeWidth="0.6" strokeDasharray="2 4" opacity="0.65" />
      <circle cx="100" cy="100" r="74" stroke="#f0c16e" strokeWidth="0.8" opacity="0.55" />
      <circle cx="100" cy="100" r="56" stroke="#f0c16e" strokeWidth="0.6" opacity="0.45" />
      <circle cx="100" cy="100" r="32" stroke="#f0c16e" strokeWidth="0.7" strokeDasharray="1.5 3" opacity="0.6" />
      {petals.map((deg) => (
        <g key={deg} transform={`translate(100 100) rotate(${deg})`}>
          <path d="M0 -34 Q10 -54 0 -72 Q-10 -54 0 -34 Z" stroke="#f2c67a" strokeWidth="0.75" opacity="0.58" />
          <path d="M0 -74 Q5 -81 0 -86 Q-5 -81 0 -74 Z" fill="#f5d18c" opacity="0.48" />
          <circle cx="0" cy="-60" r="1.4" fill="#ffe7b0" opacity="0.7" />
        </g>
      ))}
    </svg>
  );
}

function CelebrationBackdrop() {
  const stars: Array<[number, number, number]> = [
    [28, 124, 1.0], [74, 148, 0.9], [286, 134, 1.0], [332, 152, 1.1],
    [18, 224, 1.1], [344, 210, 1.0], [42, 342, 0.9], [318, 356, 1.2],
    [24, 392, 1.2], [96, 386, 0.9], [268, 388, 1.0], [338, 404, 1.1],
    [52, 434, 0.8], [306, 446, 0.9], [18, 566, 1.0], [342, 578, 1.1],
    [26, 654, 1.1], [82, 668, 0.9], [278, 664, 1.0], [334, 650, 1.2],
    [46, 706, 1.0], [122, 694, 0.8], [238, 700, 0.9], [312, 712, 1.1],
    [14, 738, 0.9], [164, 732, 0.8], [346, 742, 1.0],
  ];

  return (
    <div className="celebration-backdrop" aria-hidden="true">
      <svg className="celebration-stars-svg" viewBox="0 0 360 760" preserveAspectRatio="xMidYMin slice">
        {stars.map(([cx, cy, r], idx) => (
          <circle
            className="sky-star"
            key={idx}
            cx={cx}
            cy={cy}
            r={r}
            fill="#fff3cb"
            style={{ animationDelay: `${(idx % 8) * -0.45}s`, animationDuration: `${2.8 + (idx % 4) * 0.45}s` }}
          />
        ))}
      </svg>

      <CelebrationMandala className="celebration-mandala celebration-mandala--top" />
      <CelebrationMandala className="celebration-mandala celebration-mandala--flank-left" />
      <CelebrationMandala className="celebration-mandala celebration-mandala--flank-right" />
      <CelebrationMandala className="celebration-mandala celebration-mandala--lower-left" />
      <CelebrationMandala className="celebration-mandala celebration-mandala--lower-right" />
    </div>
  );
}

function CelebrationPanel({
  onOpenInfo,
  onOpenRsvp,
  savedRsvp,
}: {
  onOpenInfo: (dialog: InfoDialogName) => void;
  onOpenRsvp: () => void;
  savedRsvp: RsvpRecord | null;
}) {
  const celebrationRef = useRef<HTMLElement>(null);
  const isCelebrationVisible = useInViewport(celebrationRef, "120px");

  return (
    <section
      ref={celebrationRef}
      className={`panel celebration-panel${!isCelebrationVisible ? " is-offscreen" : ""}`}
      id="celebration"
      aria-label="The Sacred Fire, Festivities, and Closing Blessings"
    >
      <div className="celebration-content">
        <CelebrationBackdrop />
        <Festoon />

        <h2 className="celebration-title">
          <span>The Sacred</span>
          <span>Fire &amp; Festivities</span>
        </h2>

        <div className="celebration-scenes">
          {scenes.map((scene) => (
            <button
              key={scene.id}
              type="button"
              className={`celebration-scene${scene.fullBleed ? " celebration-scene--full" : ""}`}
              onClick={() => onOpenInfo(scene.dialog)}
            >
              <img
                className="celebration-scene-img"
                src={scene.image}
                width={scene.width}
                height={scene.height}
                loading="lazy"
                decoding="async"
                alt={scene.alt}
              />
              <span className={`celebration-scene-label${scene.fullBleed ? " celebration-scene-label--overlay" : ""}`}>
                {scene.label}
              </span>
            </button>
          ))}
        </div>

        <ClosingFinale savedRsvp={savedRsvp} onOpenRsvp={onOpenRsvp} />
      </div>
    </section>
  );
}

const closingSkyStars: StarDot[] = [
  { x: 6, y: 6, size: 8.5, tone: "warm", bright: true, delay: "-0.3s", duration: "3.9s" },
  { x: 13, y: 14, size: 3.4, tone: "pearl", delay: "-1.8s", duration: "2.8s" },
  { x: 18, y: 5, size: 4, tone: "cool", delay: "-1.1s", duration: "3.3s" },
  { x: 24, y: 24, size: 3.5, tone: "warm", delay: "-2.4s", duration: "3.1s" },
  { x: 31, y: 9, size: 7.5, tone: "pearl", bright: true, delay: "-0.7s", duration: "4.2s" },
  { x: 38, y: 19, size: 3, tone: "cool", delay: "-1.5s", duration: "2.7s" },
  { x: 54, y: 7, size: 4, tone: "warm", delay: "-2.1s", duration: "3.5s" },
  { x: 63, y: 17, size: 8.5, tone: "cool", bright: true, delay: "-0.9s", duration: "4.0s" },
  { x: 72, y: 8, size: 3.6, tone: "pearl", delay: "-2.6s", duration: "3.0s" },
  { x: 79, y: 22, size: 3.4, tone: "warm", delay: "-1.3s", duration: "3.4s" },
  { x: 87, y: 6, size: 9, tone: "warm", bright: true, delay: "-0.5s", duration: "3.8s" },
  { x: 94, y: 15, size: 3.8, tone: "cool", delay: "-1.9s", duration: "2.9s" },
  { x: 7, y: 36, size: 3.5, tone: "cool", delay: "-2.2s", duration: "3.2s" },
  { x: 15, y: 45, size: 8, tone: "warm", bright: true, delay: "-1.0s", duration: "4.1s" },
  { x: 25, y: 39, size: 3.2, tone: "pearl", delay: "-2.7s", duration: "2.8s" },
  { x: 34, y: 49, size: 3.8, tone: "warm", delay: "-0.6s", duration: "3.6s" },
  { x: 66, y: 47, size: 3.5, tone: "pearl", delay: "-1.4s", duration: "3.1s" },
  { x: 74, y: 37, size: 8.5, tone: "cool", bright: true, delay: "-2.0s", duration: "4.3s" },
  { x: 84, y: 44, size: 3.6, tone: "warm", delay: "-0.8s", duration: "3.0s" },
  { x: 92, y: 34, size: 4, tone: "pearl", delay: "-2.5s", duration: "3.4s" },
  { x: 11, y: 58, size: 4.2, tone: "warm", delay: "-1.6s", duration: "3.5s" },
  { x: 29, y: 63, size: 7.5, tone: "pearl", bright: true, delay: "-0.4s", duration: "3.9s" },
  { x: 44, y: 59, size: 3.2, tone: "cool", delay: "-2.3s", duration: "2.9s" },
  { x: 58, y: 61, size: 3.6, tone: "warm", delay: "-1.2s", duration: "3.3s" },
  { x: 71, y: 56, size: 4, tone: "cool", delay: "-2.9s", duration: "3.7s" },
  { x: 89, y: 60, size: 7.5, tone: "warm", bright: true, delay: "-1.7s", duration: "4.0s" },
];

function ClosingBackdropDecor() {
  const lanterns = [
    { left: "3%", width: "38px", flip: -1, tilt: "-4deg", drift: "7px", duration: "13.5s", delay: "-2.2s", flicker: "2.1s", opacity: 0.94 },
    { left: "16%", width: "22px", flip: 1, tilt: "3deg", drift: "-6px", duration: "17.5s", delay: "-9.4s", flicker: "2.6s", opacity: 0.86 },
    { left: "26%", width: "14px", flip: -1, tilt: "-3deg", drift: "5px", duration: "21s", delay: "-14.2s", flicker: "2.8s", opacity: 0.68 },
    { left: "66%", width: "16px", flip: 1, tilt: "3deg", drift: "-5px", duration: "19.5s", delay: "-6.8s", flicker: "2.9s", opacity: 0.7 },
    { left: "76%", width: "20px", flip: -1, tilt: "-4deg", drift: "6px", duration: "16.5s", delay: "-11.5s", flicker: "2.4s", opacity: 0.84 },
    { left: "84%", width: "40px", flip: 1, tilt: "4deg", drift: "-7px", duration: "14.2s", delay: "-4.6s", flicker: "1.9s", opacity: 0.96 },
  ];

  return (
    <>
      <NightSkyStars className="closing-sky-stars" stars={closingSkyStars} />

      {/* Photorealistic Floating Sky Lanterns */}
      <div className="closing-sky-lanterns" aria-hidden="true">
        {lanterns.map(({ left, width, flip, tilt, drift, duration, delay, flicker, opacity }, idx) => (
          <div
            className="closing-lantern"
            key={idx}
            style={{
              left,
              width,
            }}
          >
            <div
              className="closing-lantern-mover"
              style={{
                animationDelay: delay,
                "--lantern-duration": duration,
                "--lantern-drift": drift,
                "--lantern-opacity": opacity,
              } as React.CSSProperties}
            >
              <div
                className="closing-lantern-body"
                style={{
                  "--lantern-flip": flip,
                  "--lantern-tilt": tilt,
                  "--lantern-flicker": flicker,
                } as React.CSSProperties}
              >
                <span className="closing-lantern-glow" style={{ animationDelay: delay }} />
                <img
                  className="closing-lantern-img"
                  src="/images/sky-lantern.webp"
                  width={294}
                  height={420}
                  loading="lazy"
                  decoding="async"
                  alt=""
                />
                <span className="closing-lantern-flame" style={{ animationDelay: delay }} />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Dusk Village & Gurdwara Horizon Silhouette */}
      <svg className="closing-skyline-svg" viewBox="0 0 360 140" preserveAspectRatio="none" aria-hidden="true">
        <path
          d="M0 90 Q46 58 94 74 Q146 46 212 68 Q272 52 360 78 L360 140 L0 140 Z"
          fill="#26205a"
          opacity="0.7"
        />
        <path
          d="M0 140 L0 94 Q14 78 30 92 L36 92 L36 74 L48 74 L48 64 L54 64 L54 52 Q59 42 64 52 L64 60 L72 60 L72 48 Q84 30 96 48 L96 62 L106 62 L106 50 Q112 42 118 50 L118 70 L126 70 L126 88 L142 88 L142 98 L164 98 L164 90 L196 90 L196 96 L218 96 L218 82 L246 82 L246 74 L256 74 L256 64 Q264 55 272 64 L272 78 L286 78 L286 68 L314 68 L314 84 L328 84 L328 62 L352 62 L352 80 L360 80 L360 140 Z"
          fill="#121338"
        />
      </svg>
    </>
  );
}

function PopcornFloretIcon() {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <circle cx="9" cy="6" r="4.2" fill="#fff7da" />
      <circle cx="5.8" cy="10.2" r="3.6" fill="#ffefc2" />
      <circle cx="12.2" cy="10.4" r="3.5" fill="#fde3a3" />
      <circle cx="9" cy="12" r="3.1" fill="#fff3cf" />
      <circle cx="9" cy="9.2" r="2.2" fill="#d99438" opacity="0.65" />
    </svg>
  );
}

type PopcornSide = "left" | "right";
type PopcornBurst = { id: number; side: PopcornSide };

const popcornDropTemplates: Record<
  PopcornSide,
  Array<{ left: string; delay: string; duration: string; drift: string; drop: string; spin: string; scale: number }>
> = {
  left: [
    { left: "29%", delay: "0.02s", duration: "1.28s", drift: "66px", drop: "136px", spin: "120deg", scale: 1 },
    { left: "31.5%", delay: "0.10s", duration: "1.38s", drift: "58px", drop: "144px", spin: "-95deg", scale: 0.88 },
    { left: "27.5%", delay: "0.18s", duration: "1.22s", drift: "76px", drop: "128px", spin: "145deg", scale: 0.94 },
    { left: "32%", delay: "0.26s", duration: "1.45s", drift: "52px", drop: "150px", spin: "-120deg", scale: 0.82 },
    { left: "29.5%", delay: "0.34s", duration: "1.32s", drift: "70px", drop: "138px", spin: "95deg", scale: 0.9 },
  ],
  right: [
    { left: "69.5%", delay: "0.02s", duration: "1.28s", drift: "-66px", drop: "136px", spin: "-120deg", scale: 1 },
    { left: "67%", delay: "0.10s", duration: "1.38s", drift: "-56px", drop: "144px", spin: "95deg", scale: 0.88 },
    { left: "71%", delay: "0.18s", duration: "1.22s", drift: "-76px", drop: "128px", spin: "-145deg", scale: 0.94 },
    { left: "66.5%", delay: "0.26s", duration: "1.45s", drift: "-50px", drop: "150px", spin: "120deg", scale: 0.82 },
    { left: "69%", delay: "0.34s", duration: "1.32s", drift: "-70px", drop: "138px", spin: "-95deg", scale: 0.9 },
  ],
};

function ClosingFinale({
  savedRsvp,
  onOpenRsvp,
}: {
  savedRsvp: RsvpRecord | null;
  onOpenRsvp: () => void;
}) {
  const closingRef = useRef<HTMLElement>(null);
  const isClosingVisible = useInViewport(closingRef, "140px");
  const closingBonfire = useBonfireStoke();
  const [bursts, setBursts] = useState<PopcornBurst[]>([]);
  const [offeringSide, setOfferingSide] = useState<{ left: boolean; right: boolean }>({ left: false, right: false });
  const burstIdRef = useRef(0);
  const offerTimersRef = useRef<{ left: number | null; right: number | null }>({ left: null, right: null });
  const activeTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      if (offerTimersRef.current.left !== null) window.clearTimeout(offerTimersRef.current.left);
      if (offerTimersRef.current.right !== null) window.clearTimeout(offerTimersRef.current.right);
      activeTimersRef.current.forEach((id) => window.clearTimeout(id));
      activeTimersRef.current = [];
    };
  }, []);

  const triggerHandDrop = (side: PopcornSide) => {
    playPopcornSprinkleSound();

    if (offerTimersRef.current[side] !== null) window.clearTimeout(offerTimersRef.current[side]);
    setOfferingSide((prev) => ({ ...prev, [side]: false }));
    window.requestAnimationFrame(() => {
      setOfferingSide((prev) => ({ ...prev, [side]: true }));
    });
    offerTimersRef.current[side] = window.setTimeout(() => {
      setOfferingSide((prev) => ({ ...prev, [side]: false }));
      offerTimersRef.current[side] = null;
    }, 660);

    const id = ++burstIdRef.current;
    setBursts((prev) => [...prev.slice(-5), { id, side }]);

    const stokeTimer = window.setTimeout(() => {
      closingBonfire.stokeFire();
    }, 540);
    const removeTimer = window.setTimeout(() => {
      setBursts((prev) => prev.filter((item) => item.id !== id));
    }, 1900);
    activeTimersRef.current.push(stokeTimer, removeTimer);
  };

  return (
    <section
      ref={closingRef}
      className={`closing-content${closingBonfire.isFlaring ? " is-bonfire-flaring" : ""}${!isClosingVisible ? " is-offscreen" : ""}`}
      id="closing"
      aria-label="Closing blessings"
    >
      <ClosingBackdropDecor />
      <div className="closing-copy">
        <h2>HAPPY LOHRI</h2>
        <div className="closing-rsvp-actions">
          <button
            type="button"
            className="closing-rsvp-btn"
            aria-haspopup="dialog"
            aria-label={savedRsvp ? "Open saved RSVP card envelope" : "Open RSVP envelope"}
            onClick={onOpenRsvp}
          >
            <img
              className="closing-rsvp-envelope-img"
              src="/images/rsvp-envelope.webp"
              width={640}
              height={430}
              loading="lazy"
              decoding="async"
              alt=""
            />
            <span className="closing-rsvp-caption">
              {savedRsvp ? "RSVP · VIEW CARD" : "TAP TO RSVP"}
            </span>
          </button>
        </div>
        {savedRsvp && (
          <p className="closing-rsvp-status" aria-live="polite">
            {formatRsvpSummary(savedRsvp)}
          </p>
        )}
      </div>
      <div className="closing-popcorn-streams" aria-hidden="true">
        {bursts.flatMap(({ id, side }) =>
          popcornDropTemplates[side].map(({ left, delay, duration, drift, drop, spin, scale }, idx) => (
            <span
              key={`${id}-${idx}`}
              className={`closing-popcorn-piece closing-popcorn-piece--${side}`}
              style={{
                left,
                animationDelay: delay,
                animationDuration: duration,
                "--popcorn-drift": drift,
                "--popcorn-drop": drop,
                "--popcorn-spin": spin,
                "--popcorn-scale": scale,
              } as React.CSSProperties}
            >
              {side === "left" ? (
                <img
                  src="/images/closing-peanut.webp"
                  width={96}
                  height={100}
                  decoding="async"
                  alt=""
                />
              ) : (
                <PopcornFloretIcon />
              )}
            </span>
          )),
        )}
      </div>
      <div className="closing-hands">
        <button
          type="button"
          className={`closing-hand closing-hand--woman${offeringSide.left ? " is-offering" : ""}`}
          onClick={() => triggerHandDrop("left")}
          aria-label="Tap the woman's hand to drop peanuts into the Lohri bonfire"
        >
          <img
            className="closing-hand-img"
            src="/images/closing-hand-woman.webp"
            width={400}
            height={150}
            loading="lazy"
            decoding="async"
            alt=""
          />
        </button>
        <button
          type="button"
          className={`closing-hand closing-hand--man${offeringSide.right ? " is-offering" : ""}`}
          onClick={() => triggerHandDrop("right")}
          aria-label="Tap the man's hand to drop popcorn into the Lohri bonfire"
        >
          <img
            className="closing-hand-img"
            src="/images/closing-hand-man.webp"
            width={400}
            height={145}
            loading="lazy"
            decoding="async"
            alt=""
          />
        </button>
      </div>
      <LohriBonfire
        className="closing-bonfire"
        isFlaring={closingBonfire.isFlaring}
        stokeCount={closingBonfire.stokeCount}
        onStoke={closingBonfire.stokeFire}
        lazy
        active={isClosingVisible}
      />
      <footer className="invitation-footer">
        <a
          className="invitation-credit-link"
          href="https://patrikastudio.com/"
          target="_blank"
          rel="noreferrer"
        >
          Designed by PatrikaStudio
        </a>
      </footer>
    </section>
  );
}

function ModalDialog({
  className = "",
  labelledBy,
  envelope = false,
  onClose,
  children,
}: {
  className?: string;
  labelledBy: string;
  envelope?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useLayoutEffect(() => {
    const root = document.documentElement;
    const savedScrollY = window.scrollY;
    const scrollbarWidth = Math.max(0, window.innerWidth - root.clientWidth);

    root.style.setProperty("--modal-scrollbar-width", `${scrollbarWidth}px`);
    root.style.setProperty("--modal-scroll-top", `${-savedScrollY}px`);
    root.classList.add("is-modal-open");

    return () => {
      root.classList.remove("is-modal-open");
      root.style.removeProperty("--modal-scrollbar-width");
      root.style.removeProperty("--modal-scroll-top");

      const prevBehavior = root.style.scrollBehavior;
      root.style.scrollBehavior = "auto";
      window.scrollTo(0, savedScrollY);
      root.style.scrollBehavior = prevBehavior;
    };
  }, []);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeButton.current?.focus({ preventScroll: true });
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      previouslyFocused?.focus({ preventScroll: true });
    };
  }, []);

  const cardBody = (
    <div
      className={`info-dialog ${className}`.trim()}
      role={envelope ? undefined : "dialog"}
      aria-modal={envelope ? undefined : true}
      aria-labelledby={envelope ? undefined : labelledBy}
      onMouseDown={envelope ? undefined : (event) => event.stopPropagation()}
    >
      <button ref={closeButton} className="dialog-close icon-button" type="button" aria-label="Close dialog" onClick={onClose}>
        <CloseIcon />
      </button>
      {children}
    </div>
  );

  return (
    <div className="dialog-backdrop" onMouseDown={onClose}>
      {envelope ? (
        <div
          className="rsvp-envelope-stage"
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelledBy}
          onMouseDown={(event) => event.stopPropagation()}
        >
          <div className="rsvp-envelope-flap" aria-hidden="true">
            <img
              className="rsvp-envelope-flap-img"
              src="/images/rsvp-envelope-flap.webp"
              width={640}
              height={359}
              decoding="sync"
              alt=""
            />
          </div>
          <div className="rsvp-envelope-cavity">
            {cardBody}
            <div className="rsvp-envelope-pocket" aria-hidden="true" />
          </div>
        </div>
      ) : (
        cardBody
      )}
    </div>
  );
}

function InfoDialog({ dialog, onClose }: { dialog: InfoDialogName; onClose: () => void }) {
  return (
    <ModalDialog labelledBy="dialog-title" onClose={onClose}>
      <span className="dialog-ornament" aria-hidden="true">&diams;</span>
      <h2 id="dialog-title">{dialogCopy[dialog].title}</h2>
      <p>{dialogCopy[dialog].body}</p>
      {(dialog === "music" || dialog === "songs") && (
        <a className="blue-button dialog-link" href="https://www.youtube.com/results?search_query=punjabi+lohri+folk+songs" target="_blank" rel="noreferrer">
          LISTEN TO FOLK SONGS
        </a>
      )}
      <button className="dialog-done" type="button" onClick={onClose}>CLOSE</button>
    </ModalDialog>
  );
}

function RsvpDialog({
  savedRsvp,
  onSave,
  onClose,
}: {
  savedRsvp: RsvpRecord | null;
  onSave: (record: RsvpRecord) => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"view" | "edit">(savedRsvp ? "view" : "edit");
  const [name, setName] = useState(savedRsvp?.name ?? "");
  const [attendance, setAttendance] = useState<RsvpAttendance>(savedRsvp?.attendance ?? "attending");
  const [guests, setGuests] = useState(savedRsvp?.guests ?? 1);
  const [note, setNote] = useState(savedRsvp?.note ?? "");
  const [error, setError] = useState("");
  const nameInputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Please enter your name or family name.");
      nameInputRef.current?.focus();
      return;
    }
    const nextRecord: RsvpRecord = {
      name: trimmedName,
      attendance,
      guests,
      note: note.trim(),
    };
    onSave(nextRecord);
    setError("");
    setMode("view");
  };

  return (
    <ModalDialog className="rsvp-dialog" envelope labelledBy="rsvp-dialog-title" onClose={onClose}>
      <span className="dialog-ornament" aria-hidden="true">&diams;</span>
      <p className="rsvp-kicker">LO AA GAYI LOHRI VE</p>
      <h2 id="rsvp-dialog-title">Lohri RSVP Card</h2>
      <p className="rsvp-subtitle">
        Join us around the sacred bonfire to celebrate warmth, abundance, and festive cheer together.
      </p>

      <div className="rsvp-divider" aria-hidden="true" />

      {mode === "view" && savedRsvp ? (
        <div className="rsvp-summary-card">
          <span className="rsvp-status-pill">{attendanceMeta[savedRsvp.attendance].short}</span>
          <dl className="rsvp-summary-list">
            <div>
              <dt>Guest Name</dt>
              <dd>{savedRsvp.name}</dd>
            </div>
            {savedRsvp.attendance !== "declined" && (
              <div>
                <dt>Party Size</dt>
                <dd>{formatGuestCount(savedRsvp.guests)}</dd>
              </div>
            )}
            {savedRsvp.note && (
              <div>
                <dt>Note</dt>
                <dd>{savedRsvp.note}</dd>
              </div>
            )}
          </dl>

          <div className="rsvp-card-actions">
            <a
              className="blue-button rsvp-whatsapp-link"
              href={buildRsvpWhatsAppUrl(savedRsvp)}
              target="_blank"
              rel="noreferrer"
            >
              SEND VIA WHATSAPP
            </a>
            <button
              type="button"
              className="rsvp-submit-btn"
              onClick={() => setMode("edit")}
            >
              Change RSVP
            </button>
          </div>
          <button className="dialog-done" type="button" onClick={onClose}>CLOSE</button>
        </div>
      ) : (
        <form className="rsvp-form" onSubmit={handleSubmit} noValidate>
          <div className="rsvp-field">
            <label htmlFor="rsvp-name">Guest / Family Name</label>
            <input
              ref={nameInputRef}
              id="rsvp-name"
              type="text"
              placeholder="e.g. Grewal Family"
              value={name}
              maxLength={60}
              onChange={(event) => {
                setName(event.target.value);
                if (error) setError("");
              }}
            />
          </div>

          <fieldset className="rsvp-fieldset">
            <legend>Will You Join Us?</legend>
            <div className="rsvp-options">
              {attendanceOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`rsvp-option-btn${attendance === option ? " is-selected" : ""}`}
                  aria-pressed={attendance === option}
                  onClick={() => setAttendance(option)}
                >
                  {attendanceMeta[option].optionLabel}
                </button>
              ))}
            </div>
          </fieldset>

          {attendance !== "declined" && (
            <div className="rsvp-field rsvp-guests-row">
              <span>Number of Guests</span>
              <div className="rsvp-stepper">
                <button
                  type="button"
                  className="rsvp-step-btn"
                  aria-label="Decrease guests"
                  disabled={guests <= 1}
                  onClick={() => setGuests((count) => Math.max(1, count - 1))}
                >
                  &minus;
                </button>
                <output className="rsvp-guest-value" aria-live="polite">
                  {formatGuestCount(guests)}
                </output>
                <button
                  type="button"
                  className="rsvp-step-btn"
                  aria-label="Increase guests"
                  disabled={guests >= 12}
                  onClick={() => setGuests((count) => Math.min(12, count + 1))}
                >
                  +
                </button>
              </div>
            </div>
          )}

          <div className="rsvp-field">
            <label htmlFor="rsvp-note">Blessings or Song Request (Optional)</label>
            <input
              id="rsvp-note"
              type="text"
              placeholder="e.g. Excited for bhangra by the fire!"
              value={note}
              maxLength={90}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>

          {error && <p className="rsvp-error" role="alert">{error}</p>}

          <div className="rsvp-card-actions">
            <button type="submit" className="rsvp-submit-btn">
              {savedRsvp ? "Save Changes" : "Confirm RSVP"}
            </button>
            {savedRsvp && (
              <button
                type="button"
                className="dialog-done rsvp-cancel-link"
                onClick={() => {
                  setName(savedRsvp.name);
                  setAttendance(savedRsvp.attendance);
                  setGuests(savedRsvp.guests);
                  setNote(savedRsvp.note);
                  setError("");
                  setMode("view");
                }}
              >
                VIEW SAVED CARD
              </button>
            )}
          </div>
        </form>
      )}
    </ModalDialog>
  );
}

function MusicToggleButton({
  isPlaying,
  onToggle,
}: {
  isPlaying: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={`music-fab${isPlaying ? " is-playing" : ""}`}
      aria-label={isPlaying ? "Pause background music" : "Play background music"}
      aria-pressed={isPlaying}
      title={isPlaying ? "Pause Lohri music" : "Play Lohri music"}
      onClick={onToggle}
    >
      <span className="music-fab-ring" aria-hidden="true" />
      <span className="music-fab-core">
        {isPlaying ? (
          <svg className="music-fab-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <rect x="7.4" y="5.6" width="3.5" height="12.8" rx="1.75" />
            <rect x="13.1" y="5.6" width="3.5" height="12.8" rx="1.75" />
          </svg>
        ) : (
          <svg className="music-fab-icon music-fab-icon--play" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8.3 6.8 C8.3 5.2 10 4.3 11.4 5.2 L18.4 9.8 C19.8 10.8 19.8 13.2 18.4 14.2 L11.4 18.8 C10 19.7 8.3 18.8 8.3 17.2 Z" />
          </svg>
        )}
      </span>
    </button>
  );
}

export default function App() {
  const [gateStarted, setGateStarted] = useState(false);
  const [gateRevealed, setGateRevealed] = useState(false);
  const [dialog, setDialog] = useState<DialogName>(null);
  const [savedRsvp, setSavedRsvp] = useState<RsvpRecord | null>(() => loadSavedRsvp());
  const { isPlaying, startMusic, pauseMusic, toggleMusic } = useLohriMusic();

  const handleGateOpen = () => {
    setGateStarted(true);
    startMusic(INTRO_ANIMATION_MS + 200);
  };

  const handleGateRevealedChange = (revealed: boolean) => {
    setGateRevealed(revealed);
    if (!revealed) {
      pauseMusic();
    }
  };

  const handleSaveRsvp = (record: RsvpRecord) => {
    setSavedRsvp(record);
    saveRsvp(record);
  };

  return (
    <>
      <main className="invitation-layout">
        <HeroPanel
          onGateOpen={handleGateOpen}
          onGateRevealedChange={handleGateRevealedChange}
        />
        {gateStarted && (
          <CelebrationPanel
            savedRsvp={savedRsvp}
            onOpenInfo={setDialog}
            onOpenRsvp={() => setDialog("rsvp")}
          />
        )}
      </main>
      {gateRevealed && (
        <MusicToggleButton isPlaying={isPlaying} onToggle={toggleMusic} />
      )}
      {dialog === "rsvp" ? (
        <RsvpDialog
          savedRsvp={savedRsvp}
          onSave={handleSaveRsvp}
          onClose={() => setDialog(null)}
        />
      ) : dialog ? (
        <InfoDialog dialog={dialog} onClose={() => setDialog(null)} />
      ) : null}
    </>
  );
}