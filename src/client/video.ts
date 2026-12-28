import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality, WebMOutputFormat, canEncodeVideo, type VideoCodec } from 'mediabunny';
import type { Poster } from './affiche';

/** Discord accepte 10 Mo sans abonnement : on vise un peu moins. */
export const LIMIT = 9.9e6;
export interface Format { codec: VideoCodec; ext: 'mp4' | 'webm'; mime: string }
export interface Size { height: number; fps: number }
const width = (h: number) => Math.round((h * 16) / 9);
const rate = (ms: number) => Math.min(6e6, (LIMIT * 0.92 * 8) / (ms / 1000));

/** Le meilleur format que ce navigateur sait vraiment produire à cette taille : MP4 d'abord, WebM sinon. */
export async function formatFor({ height, fps }: Size, ms: number): Promise<Format | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  const can = (codec: VideoCodec) => canEncodeVideo(codec, { width: width(height), height, frameRate: fps, quality: new Quality({ bitrate: Math.round(rate(ms)) }) }).catch(() => false);
  if (await can('avc')) return { codec: 'avc', ext: 'mp4', mime: 'video/mp4' };
  for (const codec of ['vp9', 'vp8'] as const) if (await can(codec)) return { codec, ext: 'webm', mime: 'video/webm' };
  return null;
}

/** Fabrique la vidéo image par image. Elle ne dépend pas de la vitesse de l'appareil : aucune image n'est sautée. */
export async function record(poster: Poster, ms: number, fps: number, format: Format, signal: AbortSignal, progress: (part: number, retry: boolean) => void): Promise<Blob> {
  const frames = Math.max(1, Math.round((ms * fps) / 1000)); let bitrate = rate(ms);
  for (let pass = 0; ; pass++) {
    const target = new BufferTarget(), out = new Output({ format: format.ext === 'mp4' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(), target });
    const source = new CanvasSource(poster.canvas, { codec: format.codec, quality: new Quality({ bitrate: Math.round(bitrate) }), keyFrameInterval: 4, latencyMode: 'quality' });
    out.addVideoTrack(source, { frameRate: fps });
    try {
      await out.start(); let shown = performance.now();
      for (let i = 0; i < frames; i++) {
        signal.throwIfAborted(); poster.draw((i * 1000) / fps); await source.add(i / fps, 1 / fps);
        // Laisse respirer la page : la barre avance et « Annuler » répond.
        if (performance.now() - shown > 60) { progress(i / frames, pass > 0); await new Promise<void>((ok) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); }); shown = performance.now(); }
      }
      await out.finalize();
    } catch (e) { if (out.state !== 'finalized') await out.cancel().catch(() => {}); throw e; }
    const size = target.buffer!.byteLength;
    // Trop lourd pour Discord : on recommence une fois ou deux avec un débit réduit d'autant.
    if (size <= LIMIT || pass === 2) return new Blob([target.buffer!], { type: format.mime });
    bitrate *= (LIMIT / size) * 0.93;
  }
}
