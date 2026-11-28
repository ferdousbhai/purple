/**
 * Background layers: steady noise and rain mixed under the music, each with
 * its own level. Everything is synthesized from one looping buffer of white
 * noise on the context playback already runs on, so the layers need no
 * samples, start with the transport, and stop with it.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { isJsonNumber, jsonMembers, type JsonValue } from "@purple/core/json";

export const AMBIENT_LAYERS = [
  { id: "rain", label: "RAIN" },
  { id: "brown", label: "BROWN NOISE" },
  { id: "pink", label: "PINK NOISE" },
  { id: "white", label: "WHITE NOISE" },
] as const;

export type AmbientLayerId = (typeof AMBIENT_LAYERS)[number]["id"];
/** One 0..1 slider position per layer. */
export interface AmbientLevels {
  readonly rain: number;
  readonly brown: number;
  readonly pink: number;
  readonly white: number;
}

const SILENT_LEVELS: AmbientLevels = { rain: 0, brown: 0, pink: 0, white: 0 };
const LEVELS_KEY = "purple.ambient-layers.v1";
const NOISE_SECONDS = 4;
/** Level changes and transport starts glide, so nothing clicks. */
const GLIDE_SECONDS = 0.4;
/** A layer at full level sits under the music, not on top of it. */
const LAYER_HEADROOM = 0.5;

export function parseAmbientLevels(value: JsonValue): AmbientLevels {
  const fields = jsonMembers(value);
  const level = (id: AmbientLayerId): number => {
    const stored = fields?.get(id);
    return isJsonNumber(stored) ? Math.min(1, Math.max(0, stored)) : 0;
  };
  return { rain: level("rain"), brown: level("brown"), pink: level("pink"), white: level("white") };
}

function loadLevels(): AmbientLevels {
  try {
    const raw = window.localStorage.getItem(LEVELS_KEY);
    if (raw === null) return SILENT_LEVELS;
    const parsed: JsonValue = JSON.parse(raw);
    return parseAmbientLevels(parsed);
  } catch {
    return SILENT_LEVELS;
  }
}

/** Slider position to gain: squared, so the quiet end has room to move. */
function levelGain(level: number): number {
  return level * level * LAYER_HEADROOM;
}

interface LayerGraph {
  context: AudioContext;
  master: GainNode;
  gains: { rain: GainNode; brown: GainNode; pink: GainNode; white: GainNode };
  stop(): void;
}

/** One pole per stage: y[n] = pole * y[n-1] + gain * x[n]. */
function onePole(context: AudioContext, pole: number, gain: number): IIRFilterNode {
  return context.createIIRFilter([gain], [1, -pole]);
}

function buildGraph(context: AudioContext): LayerGraph {
  const frames = Math.floor(context.sampleRate * NOISE_SECONDS);
  const buffer = context.createBuffer(2, frames, context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let frame = 0; frame < frames; frame++) samples[frame] = Math.random() * 2 - 1;
  }
  // White noise has no memory, so the loop point is inaudible; every colour
  // below is filtered live from it and inherits that seamlessness.
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;

  const master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);
  const layer = (): GainNode => {
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(master);
    return gain;
  };
  const gains = { rain: layer(), brown: layer(), pink: layer(), white: layer() };

  const white = context.createGain();
  white.gain.value = 0.25;
  source.connect(white).connect(gains.white);

  // Brown: a leaky integrator, 6 dB per octave down.
  source.connect(onePole(context, 0.995, 0.02)).connect(gains.brown);

  // Pink: Paul Kellet's economy filter, three poles and a little direct
  // signal, about 3 dB per octave down.
  const pink = context.createGain();
  pink.gain.value = 0.11;
  source.connect(onePole(context, 0.99765, 0.099046)).connect(pink);
  source.connect(onePole(context, 0.963, 0.2965164)).connect(pink);
  source.connect(onePole(context, 0.57, 1.0526913)).connect(pink);
  const direct = context.createGain();
  direct.gain.value = 0.1848;
  source.connect(direct).connect(pink);
  pink.connect(gains.pink);

  // Rain: a soft, dark hiss for the fall over a wider mid wash for the
  // surface it lands on, with a slow swell so it never sits perfectly still.
  // Measured, it peaks between 1 and 4 kHz; white noise peaks above that.
  const hiss = context.createBiquadFilter();
  hiss.type = "highpass";
  hiss.frequency.value = 700;
  hiss.Q.value = 0.5;
  const air = context.createBiquadFilter();
  air.type = "lowpass";
  air.frequency.value = 3_500;
  const wash = context.createBiquadFilter();
  wash.type = "bandpass";
  wash.frequency.value = 450;
  wash.Q.value = 0.6;
  const washLevel = context.createGain();
  washLevel.gain.value = 1.6;
  const rain = context.createGain();
  rain.gain.value = 0.4;
  source.connect(hiss).connect(air).connect(rain);
  source.connect(wash).connect(washLevel).connect(rain);
  const swell = context.createOscillator();
  swell.frequency.value = 0.11;
  const swellDepth = context.createGain();
  swellDepth.gain.value = 0.08;
  swell.connect(swellDepth).connect(rain.gain);
  rain.connect(gains.rain);

  source.start();
  swell.start();
  return {
    context,
    master,
    gains,
    stop() {
      source.stop();
      swell.stop();
      master.disconnect();
    },
  };
}

function glide(param: AudioParam, value: number, context: AudioContext): void {
  param.setTargetAtTime(value, context.currentTime, GLIDE_SECONDS / 3);
}

export function useAmbientLayers(transport: {
  audible: boolean;
  getAudioContext(): AudioContext | null;
}) {
  const [levels, setLevels] = useState(loadLevels);
  const graphRef = useRef<LayerGraph | null>(null);
  const { audible, getAudioContext } = transport;
  const wanted = audible && Object.values(levels).some((level) => level > 0);

  useEffect(() => {
    const context = getAudioContext();
    let graph = graphRef.current;
    if (graph && graph.context !== context) {
      // Playback moved to a fresh context; the old nodes died with theirs.
      graph = null;
      graphRef.current = null;
    }
    if (!wanted) {
      if (graph) glide(graph.master.gain, 0, graph.context);
      return;
    }
    if (!context || context.state === "closed") return;
    try {
      graph ??= buildGraph(context);
    } catch (error) {
      console.warn("[Layers] Background layers unavailable:", error);
      return;
    }
    graphRef.current = graph;
    for (const { id } of AMBIENT_LAYERS) {
      glide(graph.gains[id].gain, levelGain(levels[id]), context);
    }
    glide(graph.master.gain, 1, context);
  }, [getAudioContext, levels, wanted]);

  useEffect(
    () => () => {
      try {
        graphRef.current?.stop();
      } catch {
        // The context already closed and took the nodes with it.
      }
    },
    [],
  );

  const setLevel = useCallback((id: AmbientLayerId, level: number) => {
    setLevels((current) => {
      const next = { ...current, [id]: Math.min(1, Math.max(0, level)) };
      try {
        window.localStorage.setItem(LEVELS_KEY, JSON.stringify(next));
      } catch {
        // Storage unavailable; the mix holds for this visit.
      }
      return next;
    });
  }, []);

  return { levels, setLevel };
}

export type AmbientLayerControls = ReturnType<typeof useAmbientLayers>;
