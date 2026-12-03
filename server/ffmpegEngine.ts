import { execFile, spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { EXPORTS_DIR, MEDIA_DIR, THUMBS_DIR, db } from './db.ts';

const execFileAsync = promisify(execFile);

const FFMPEG_BIN = '/usr/bin/ffmpeg';
const FFPROBE_BIN = '/usr/bin/ffprobe';

const activeProcesses = new Map<string, ChildProcess>();

export function resolveSafePath(baseDir: string, fileName: string): string {
  const safeName = path.basename(fileName);
  const resolved = path.resolve(baseDir, safeName);
  if (!resolved.startsWith(path.resolve(baseDir) + path.sep)) {
    throw new Error('Invalid file path outside confined directory');
  }
  return resolved;
}

export interface ProbeResult {
  duration: number;
  width: number;
  height: number;
  codec: string;
  hasAudio: boolean;
  hasVideo: boolean;
}

export async function probeMedia(filePath: string): Promise<ProbeResult> {
  try {
    const { stdout } = await execFileAsync(
      FFPROBE_BIN,
      ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', filePath],
      { timeout: 10000 }
    );
    const data = JSON.parse(stdout);
    const streams = Array.isArray(data.streams) ? data.streams : [];
    const videoStream = streams.find((s: { codec_type?: string }) => s.codec_type === 'video');
    const audioStream = streams.find((s: { codec_type?: string }) => s.codec_type === 'audio');
    const duration = Number(data.format?.duration || videoStream?.duration || audioStream?.duration || 0);
    return {
      duration: Number.isFinite(duration) ? Number(duration.toFixed(2)) : 0,
      width: Number(videoStream?.width || 0),
      height: Number(videoStream?.height || 0),
      codec: String(videoStream?.codec_name || audioStream?.codec_name || ''),
      hasAudio: Boolean(audioStream),
      hasVideo: Boolean(videoStream),
    };
  } catch {
    return {
      duration: 0,
      width: 0,
      height: 0,
      codec: '',
      hasAudio: false,
      hasVideo: false,
    };
  }
}

export async function generateVideoThumbnail(videoPath: string, outName: string): Promise<string | null> {
  try {
    const outPath = resolveSafePath(THUMBS_DIR, outName);
    await execFileAsync(
      FFMPEG_BIN,
      ['-y', '-ss', '00:00:00.5', '-i', videoPath, '-vframes', '1', '-vf', 'scale=480:-2', outPath],
      { timeout: 12000 }
    );
    if (fs.existsSync(outPath)) {
      return `/data/thumbnails/${path.basename(outPath)}`;
    }
    return null;
  } catch {
    return null;
  }
}

export function formatSrtTime(sec: number): string {
  const s = Math.max(0, sec);
  const hours = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = Math.floor(s % 60);
  const ms = Math.round((s - Math.floor(s)) * 1000);
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return `${pad(hours)}:${pad(mins)}:${pad(secs)},${pad(ms, 3)}`;
}

export function buildSrtContent(
  subtitles: Array<{ startTime: number; endTime: number; text: string }>
): string {
  return subtitles
    .filter((s) => s.text && s.text.trim().length > 0)
    .map((s, idx) => `${idx + 1}\n${formatSrtTime(s.startTime)} --> ${formatSrtTime(s.endTime)}\n${s.text.trim()}`)
    .join('\n\n');
}

function getResolutionDimensions(
  aspectRatio: string,
  resolution: string
): { width: number; height: number } {
  const baseHeights: Record<string, number> = {
    '480p': 480,
    '720p': 720,
    '1080p': 1080,
    '2k': 1440,
    '4k': 2160,
  };
  const h = baseHeights[resolution] || 720;
  let w = Math.round((h * 16) / 9);
  if (aspectRatio === '9:16') {
    w = h;
    const vh = Math.round((h * 16) / 9);
    return { width: w - (w % 2), height: vh - (vh % 2) };
  }
  if (aspectRatio === '1:1') {
    return { width: h - (h % 2), height: h - (h % 2) };
  }
  if (aspectRatio === '4:5') {
    const vw = Math.round((h * 4) / 5);
    return { width: vw - (vw % 2), height: h - (h % 2) };
  }
  return { width: w - (w % 2), height: h - (h % 2) };
}

function escapeDrawtext(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/\n/g, ' ');
}

function escapeFilterPath(p: string): string {
  return p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

export interface RenderExportOptions {
  format: 'mp4_h264' | 'mp4_h265' | 'mov';
  resolution: '480p' | '720p' | '1080p' | '2k' | '4k';
  fps: number;
  bitrate: string;
  outputName: string;
}

export function cancelExportJob(jobId: string): boolean {
  const proc = activeProcesses.get(jobId);
  if (proc) {
    proc.kill('SIGTERM');
    activeProcesses.delete(jobId);
    db.prepare(`UPDATE export_jobs SET status = 'cancelled', error_message = ? WHERE id = ?`).run(
      'Cancelled by user',
      jobId
    );
    return true;
  }
  return false;
}

export async function startTimelineExport(
  jobId: string,
  project: {
    id: string;
    aspect_ratio: string;
    timeline_json: string;
  },
  options: RenderExportOptions
): Promise<void> {
  const timeline = JSON.parse(project.timeline_json || '{}');
  const clips: Array<{
    id: string;
    trackId: string;
    mediaId: string | null;
    name: string;
    type: string;
    startTime: number;
    duration: number;
    inPoint: number;
    adjustments?: Record<string, number | string>;
    textProps?: {
      text: string;
      fontSize?: number;
      color?: string;
      position?: string;
    };
  }> = Array.isArray(timeline.clips) ? timeline.clips : [];

  const tracks: Array<{ id: string; muted?: boolean; hidden?: boolean }> = Array.isArray(timeline.tracks)
    ? timeline.tracks
    : [];
  const trackMap = new Map(tracks.map((t) => [t.id, t]));

  const subtitles: Array<{ startTime: number; endTime: number; text: string }> = Array.isArray(timeline.subtitles)
    ? timeline.subtitles
    : [];
  const subtitleStyle = timeline.subtitleStyle || {
    fontSize: 26,
    color: '#FFFFFF',
    outlineWidth: 2,
    position: 'bottom',
  };

  const { width, height } = getResolutionDimensions(project.aspect_ratio || '16:9', options.resolution);
  const fps = Math.min(60, Math.max(24, Number(options.fps) || 30));

  const ext = options.format === 'mov' ? 'mov' : 'mp4';
  const cleanBase = options.outputName.replace(/[^a-zA-Z0-9_\-\u00C0-\u1EF9 ]/g, '_').trim() || 'tonyhoaivu_export';
  const fileName = `${cleanBase}_${jobId.slice(-6)}.${ext}`;
  const outPath = resolveSafePath(EXPORTS_DIR, fileName);

  // Compute total duration
  let totalDuration = 0;
  for (const c of clips) {
    totalDuration = Math.max(totalDuration, (c.startTime || 0) + (c.duration || 0));
  }
  for (const s of subtitles) {
    totalDuration = Math.max(totalDuration, s.endTime || 0);
  }
  if (totalDuration <= 0.2) {
    totalDuration = 3;
  }

  // Gather media records from DB
  const mediaRows = db.prepare('SELECT * FROM media_items').all() as Array<{
    id: string;
    file_path: string;
    type: string;
  }>;
  const mediaMap = new Map(mediaRows.map((m) => [m.id, m]));

  // Filter active non-hidden visual & non-muted audio clips
  const trackPriority: Record<string, number> = {
    video1: 1,
    image: 2,
    video2: 3,
    overlay: 4,
  };

  const visualClips = clips
    .filter((c) => ['video', 'image', 'overlay'].includes(c.type) && !trackMap.get(c.trackId)?.hidden)
    .sort((a, b) => (trackPriority[a.trackId] || 2) - (trackPriority[b.trackId] || 2) || a.startTime - b.startTime);

  const audioClips = clips.filter(
    (c) => ['audio', 'video'].includes(c.type) && !trackMap.get(c.trackId)?.muted
  );

  const textClips = clips.filter((c) => c.type === 'text' && !trackMap.get(c.trackId)?.hidden && c.textProps?.text);

  const args: string[] = ['-y'];
  const filterParts: string[] = [];

  // Input 0: base dark canvas
  args.push('-f', 'lavfi', '-i', `color=c=#0D111B:s=${width}x${height}:d=${totalDuration.toFixed(3)}:r=${fps}`);
  // Input 1: silent audio base so export always has a valid stereo audio track
  args.push('-f', 'lavfi', '-i', `anullsrc=channel_layout=stereo:sample_rate=44100:d=${totalDuration.toFixed(3)}`);

  let nextInputIdx = 2;
  let lastVideoLabel = '0:v';
  const audioLabels: string[] = ['1:a'];

  // Probe inputs & attach visual clips
  const clipInputMap = new Map<string, { idx: number; hasAudio: boolean }>();

  for (const c of visualClips) {
    if (!c.mediaId) continue;
    const media = mediaMap.get(c.mediaId);
    if (!media || !fs.existsSync(media.file_path)) continue;

    if (c.type === 'image') {
      args.push('-loop', '1', '-t', String(Math.max(0.2, c.duration)), '-i', media.file_path);
      clipInputMap.set(c.id, { idx: nextInputIdx++, hasAudio: false });
    } else {
      const probe = await probeMedia(media.file_path);
      args.push('-i', media.file_path);
      clipInputMap.set(c.id, { idx: nextInputIdx++, hasAudio: probe.hasAudio });
    }
  }

  for (const c of audioClips) {
    if (clipInputMap.has(c.id)) continue;
    if (!c.mediaId) continue;
    const media = mediaMap.get(c.mediaId);
    if (!media || !fs.existsSync(media.file_path)) continue;
    const probe = await probeMedia(media.file_path);
    if (!probe.hasAudio) continue;
    args.push('-i', media.file_path);
    clipInputMap.set(c.id, { idx: nextInputIdx++, hasAudio: true });
  }

  // Build visual filter chain
  let vStep = 0;
  for (const c of visualClips) {
    const info = clipInputMap.get(c.id);
    if (!info) continue;
    const adj = c.adjustments || {};
    const clipLen = Math.max(0.2, Number(c.duration) || 3);
    const start = Math.max(0, Number(c.startTime) || 0);
    const inPt = Math.max(0, Number(c.inPoint) || 0);
    const speed = Math.min(4, Math.max(0.25, Number(adj.speed) || 1));

    const brightness = Number(adj.brightness || 0) / 200; // -0.5..0.5
    const exposureShift = Number(adj.exposure || 0) / 250;
    const totalBright = Math.max(-0.8, Math.min(0.8, brightness + exposureShift));
    const contrast = 1 + Number(adj.contrast || 0) / 100;
    const saturation = Math.max(0, 1 + Number(adj.saturation || 0) / 100);
    const blur = Math.min(12, Math.max(0, Number(adj.blur || 0)));
    const sharpen = Math.min(5, Math.max(0, Number(adj.sharpen || 0)));
    const opacity = Math.min(1, Math.max(0.05, Number(adj.opacity ?? 100) / 100));
    const fadeIn = Math.max(0, Number(adj.fadeIn || 0));
    const fadeOut = Math.max(0, Number(adj.fadeOut || 0));

    const cropTop = Math.min(40, Math.max(0, Number(adj.cropTop || 0))) / 100;
    const cropBottom = Math.min(40, Math.max(0, Number(adj.cropBottom || 0))) / 100;
    const cropLeft = Math.min(40, Math.max(0, Number(adj.cropLeft || 0))) / 100;
    const cropRight = Math.min(40, Math.max(0, Number(adj.cropRight || 0))) / 100;

    const scalePct = Math.min(250, Math.max(15, Number(adj.scale ?? 100))) / 100;
    const targetW = Math.max(32, Math.round(width * scalePct) - (Math.round(width * scalePct) % 2));
    const targetH = Math.max(32, Math.round(height * scalePct) - (Math.round(height * scalePct) % 2));

    const vChain: string[] = [];
    if (c.type === 'video') {
      vChain.push(`trim=start=${inPt.toFixed(3)}:duration=${(clipLen * speed).toFixed(3)}`);
      vChain.push(`setpts=(PTS-STARTPTS)/${speed.toFixed(3)}`);
    } else {
      vChain.push(`trim=duration=${clipLen.toFixed(3)}`);
      vChain.push('setpts=PTS-STARTPTS');
    }

    if (cropTop > 0 || cropBottom > 0 || cropLeft > 0 || cropRight > 0) {
      const cw = Math.max(0.1, 1 - cropLeft - cropRight);
      const ch = Math.max(0.1, 1 - cropTop - cropBottom);
      vChain.push(`crop=iw*${cw.toFixed(3)}:ih*${ch.toFixed(3)}:iw*${cropLeft.toFixed(3)}:ih*${cropTop.toFixed(3)}`);
    }

    if (c.trackId === 'overlay') {
      vChain.push(`scale=${Math.round(targetW * 0.4)}:-2`);
    } else {
      vChain.push(`scale=${targetW}:${targetH}:force_original_aspect_ratio=decrease`);
      vChain.push(`pad=${targetW}:${targetH}:(ow-iw)/2:(oh-ih)/2:color=#0D111B`);
    }

    if (adj.colorPreset === 'bw') {
      vChain.push('hue=s=0');
    } else if (adj.colorPreset === 'warm' || adj.colorPreset === 'buddhist_gold') {
      vChain.push('colorbalance=rs=0.08:gs=0.04:bs=-0.06');
    } else if (adj.colorPreset === 'cool') {
      vChain.push('colorbalance=rs=-0.06:gs=0.02:bs=0.09');
    } else if (adj.colorPreset === 'cinematic') {
      vChain.push('eq=contrast=1.12:saturation=0.92');
    }

    vChain.push(
      `eq=brightness=${totalBright.toFixed(3)}:contrast=${contrast.toFixed(3)}:saturation=${saturation.toFixed(3)}`
    );

    if (blur > 0.5) {
      vChain.push(`boxblur=${Math.round(blur)}:1`);
    }
    if (sharpen > 0.5) {
      vChain.push(`unsharp=5:5:${(sharpen * 0.3).toFixed(2)}:5:5:0.0`);
    }

    vChain.push('format=rgba');
    if (opacity < 0.99) {
      vChain.push(`colorchannelmixer=aa=${opacity.toFixed(2)}`);
    }
    if (fadeIn > 0) {
      vChain.push(`fade=t=in:st=0:d=${Math.min(fadeIn, clipLen / 2).toFixed(2)}:alpha=1`);
    }
    if (fadeOut > 0) {
      const fadeOutStart = Math.max(0, clipLen - Math.min(fadeOut, clipLen / 2));
      vChain.push(`fade=t=out:st=${fadeOutStart.toFixed(2)}:d=${Math.min(fadeOut, clipLen / 2).toFixed(2)}:alpha=1`);
    }

    // Shift PTS to clip timeline startTime
    vChain.push(`setpts=PTS+${start.toFixed(3)}/TB`);

    const prepLabel = `vc${vStep}`;
    filterParts.push(`[${info.idx}:v]${vChain.join(',')}[${prepLabel}]`);

    const posX =
      c.trackId === 'overlay'
        ? `W-w-36+${Math.round((Number(adj.posX || 0) / 100) * 200)}`
        : `(W-w)/2+${Math.round((Number(adj.posX || 0) / 100) * (width / 2))}`;
    const posY =
      c.trackId === 'overlay'
        ? `36+${Math.round((Number(adj.posY || 0) / 100) * 200)}`
        : `(H-h)/2+${Math.round((Number(adj.posY || 0) / 100) * (height / 2))}`;

    const outLabel = `vstep${vStep}`;
    filterParts.push(
      `[${lastVideoLabel}][${prepLabel}]overlay=x='${posX}':y='${posY}':enable='between(t,${start.toFixed(3)},${(
        start + clipLen
      ).toFixed(3)})':eof_action=pass[${outLabel}]`
    );
    lastVideoLabel = outLabel;
    vStep++;
  }

  // Add Text overlay clips via drawtext
  const fontFile = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
  const hasFontFile = fs.existsSync(fontFile);
  for (const tc of textClips) {
    const start = Math.max(0, Number(tc.startTime) || 0);
    const end = start + Math.max(0.2, Number(tc.duration) || 3);
    const txt = escapeDrawtext(tc.textProps?.text || '');
    const fsize = Math.round(((tc.textProps?.fontSize || 42) * height) / 720);
    const fcolor = tc.textProps?.color || '#FFFFFF';
    let yExpr = '(h-text_h)/2';
    if (tc.textProps?.position === 'top') yExpr = '64';
    if (tc.textProps?.position === 'bottom') yExpr = 'h-text_h-80';

    const outLabel = `vtxt${vStep++}`;
    const fontOpt = hasFontFile ? `fontfile='${fontFile}':` : '';
    filterParts.push(
      `[${lastVideoLabel}]drawtext=${fontOpt}text='${txt}':fontsize=${fsize}:fontcolor=${fcolor}:borderw=2:bordercolor=#000000:x=(w-text_w)/2:y=${yExpr}:enable='between(t,${start.toFixed(
        3
      )},${end.toFixed(3)})'[${outLabel}]`
    );
    lastVideoLabel = outLabel;
  }

  // Burn SRT Subtitles if present
  let srtTempPath: string | null = null;
  if (subtitles.length > 0) {
    const srtContent = buildSrtContent(subtitles);
    if (srtContent.trim().length > 0) {
      srtTempPath = resolveSafePath(EXPORTS_DIR, `tmp_sub_${jobId}.srt`);
      fs.writeFileSync(srtTempPath, srtContent, 'utf-8');
      const align = subtitleStyle.position === 'top' ? 6 : subtitleStyle.position === 'center' ? 10 : 2;
      const fsize = Math.max(14, Math.round((Number(subtitleStyle.fontSize || 24) * 720) / 1080));
      const outLabel = `vsub${vStep++}`;
      filterParts.push(
        `[${lastVideoLabel}]subtitles='${escapeFilterPath(
          srtTempPath
        )}':force_style='FontName=DejaVu Sans,FontSize=${fsize},PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,Outline=${
          subtitleStyle.outlineWidth ?? 2
        },Alignment=${align},MarginV=36'[${outLabel}]`
      );
      lastVideoLabel = outLabel;
    }
  }

  filterParts.push(`[${lastVideoLabel}]format=yuv420p[vout]`);

  // Build Audio mixing graph
  let aStep = 0;
  for (const ac of audioClips) {
    const info = clipInputMap.get(ac.id);
    if (!info || !info.hasAudio) continue;
    const adj = ac.adjustments || {};
    const clipLen = Math.max(0.2, Number(ac.duration) || 3);
    const startMs = Math.max(0, Math.round((Number(ac.startTime) || 0) * 1000));
    const inPt = Math.max(0, Number(ac.inPoint) || 0);
    const vol = Math.min(2, Math.max(0, Number(adj.volume ?? 100) / 100));
    const fadeIn = Math.max(0, Number(adj.fadeIn || 0));
    const fadeOut = Math.max(0, Number(adj.fadeOut || 0));

    const aChain: string[] = [
      `atrim=start=${inPt.toFixed(3)}:duration=${clipLen.toFixed(3)}`,
      'asetpts=PTS-STARTPTS',
      `volume=${vol.toFixed(2)}`,
    ];
    if (fadeIn > 0) aChain.push(`afade=t=in:st=0:d=${Math.min(fadeIn, clipLen / 2).toFixed(2)}`);
    if (fadeOut > 0) {
      aChain.push(
        `afade=t=out:st=${Math.max(0, clipLen - Math.min(fadeOut, clipLen / 2)).toFixed(2)}:d=${Math.min(
          fadeOut,
          clipLen / 2
        ).toFixed(2)}`
      );
    }
    aChain.push(`adelay=${startMs}|${startMs}`);
    const aLabel = `ac${aStep++}`;
    filterParts.push(`[${info.idx}:a]${aChain.join(',')}[${aLabel}]`);
    audioLabels.push(aLabel);
  }

  filterParts.push(
    `${audioLabels.map((l) => `[${l}]`).join('')}amix=inputs=${audioLabels.length}:duration=first:dropout_transition=0[aout]`
  );

  const vCodec = options.format === 'mp4_h265' ? 'libx265' : 'libx264';
  const bitrate = options.bitrate || '4500k';

  args.push(
    '-filter_complex',
    filterParts.join(';'),
    '-map',
    '[vout]',
    '-map',
    '[aout]',
    '-c:v',
    vCodec,
    '-preset',
    'veryfast',
    '-b:v',
    bitrate,
    '-r',
    String(fps),
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-t',
    totalDuration.toFixed(3),
    '-progress',
    'pipe:1',
    '-nostats',
    outPath
  );

  db.prepare(`UPDATE export_jobs SET status = 'rendering', progress = 5 WHERE id = ?`).run(jobId);

  return new Promise((resolve) => {
    const proc = spawn(FFMPEG_BIN, args, { shell: false });
    activeProcesses.set(jobId, proc);

    let stderrLog = '';
    proc.stdout.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      const match = text.match(/out_time_ms=(\d+)/);
      if (match) {
        const outSec = Number(match[1]) / 1_000_000;
        const pct = Math.min(99, Math.max(5, Math.round((outSec / totalDuration) * 100)));
        db.prepare(`UPDATE export_jobs SET progress = ? WHERE id = ? AND status = 'rendering'`).run(pct, jobId);
      }
    });

    proc.stderr.on('data', (chunk: Buffer) => {
      stderrLog += chunk.toString();
      if (stderrLog.length > 4000) stderrLog = stderrLog.slice(-4000);
    });

    proc.on('close', (code) => {
      activeProcesses.delete(jobId);
      if (srtTempPath && fs.existsSync(srtTempPath)) {
        try {
          fs.unlinkSync(srtTempPath);
        } catch {
          // ignore cleanup error
        }
      }

      const current = db.prepare('SELECT status FROM export_jobs WHERE id = ?').get() as { status: string } | undefined;
      if (current?.status === 'cancelled') {
        resolve();
        return;
      }

      if (code === 0 && fs.existsSync(outPath)) {
        const stat = fs.statSync(outPath);
        db.prepare(
          `UPDATE export_jobs SET status = 'completed', progress = 100, output_url = ?, output_path = ?, file_size = ?, completed_at = ? WHERE id = ?`
        ).run(`/data/exports/${fileName}`, outPath, stat.size, new Date().toISOString(), jobId);
      } else {
        db.prepare(`UPDATE export_jobs SET status = 'failed', error_message = ? WHERE id = ?`).run(
          stderrLog.split('\n').slice(-4).join(' | ') || `FFmpeg exited with code ${code}`,
          jobId
        );
      }
      resolve();
    });
  });
}

export interface PhotoToVideoOptions {
  imageMediaIds: string[];
  effect: 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'ken_burns' | 'fade' | 'crossfade' | 'light_motion';
  durationPerImage: number;
  aspectRatio: '16:9' | '9:16' | '1:1' | '4:5';
  fps: number;
  audioMediaId?: string | null;
  voiceMediaId?: string | null;
  logoMediaId?: string | null;
  subtitles?: Array<{ startTime: number; endTime: number; text: string }>;
  outputName: string;
}

export async function renderPhotoToVideo(opts: PhotoToVideoOptions): Promise<{
  mediaItemId: string;
  url: string;
  fileName: string;
  duration: number;
  sizeBytes: number;
}> {
  const mediaRows = db.prepare('SELECT * FROM media_items').all() as Array<{
    id: string;
    file_path: string;
    type: string;
  }>;
  const mediaMap = new Map(mediaRows.map((m) => [m.id, m]));

  const imageFiles = opts.imageMediaIds
    .map((id) => mediaMap.get(id))
    .filter((m): m is { id: string; file_path: string; type: string } => Boolean(m && fs.existsSync(m.file_path)));

  if (imageFiles.length === 0) {
    throw new Error('No valid image files selected for Photo-to-Video');
  }

  const { width, height } = getResolutionDimensions(opts.aspectRatio || '16:9', '720p');
  const fps = Math.min(60, Math.max(24, Number(opts.fps) || 30));
  const durPerImg = Math.min(20, Math.max(2, Number(opts.durationPerImage) || 4));
  const framesPerImg = Math.round(durPerImg * fps);

  const uid = crypto.randomUUID().slice(0, 8);
  const safeBase = opts.outputName.replace(/[^a-zA-Z0-9_\-]/g, '_') || 'photo_video';
  const outName = `${safeBase}_${uid}.mp4`;
  const outPath = resolveSafePath(MEDIA_DIR, outName);

  const args: string[] = ['-y'];
  const filters: string[] = [];

  imageFiles.forEach((img, i) => {
    args.push('-loop', '1', '-t', String(durPerImg), '-i', img.file_path);

    let zp = `zoompan=z='min(zoom+0.0012,1.15)':d=${framesPerImg}:s=${width}x${height}:fps=${fps}`;
    if (opts.effect === 'zoom_out') {
      zp = `zoompan=z='if(lte(zoom,1.0),1.18,max(1.001,zoom-0.0012))':d=${framesPerImg}:s=${width}x${height}:fps=${fps}`;
    } else if (opts.effect === 'pan_left') {
      zp = `zoompan=z='1.12':x='max(0,(iw-iw/zoom)*(1-on/${framesPerImg}))':y='(ih-ih/zoom)/2':d=${framesPerImg}:s=${width}x${height}:fps=${fps}`;
    } else if (opts.effect === 'pan_right') {
      zp = `zoompan=z='1.12':x='min(iw-iw/zoom,(iw-iw/zoom)*(on/${framesPerImg}))':y='(ih-ih/zoom)/2':d=${framesPerImg}:s=${width}x${height}:fps=${fps}`;
    } else if (opts.effect === 'ken_burns') {
      const dir = i % 2 === 0 ? 'min(zoom+0.0014,1.18)' : 'if(lte(zoom,1.0),1.16,max(1.0,zoom-0.0012))';
      zp = `zoompan=z='${dir}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${framesPerImg}:s=${width}x${height}:fps=${fps}`;
    } else if (opts.effect === 'light_motion') {
      zp = `zoompan=z='min(zoom+0.0005,1.06)':d=${framesPerImg}:s=${width}x${height}:fps=${fps}`;
    } else if (opts.effect === 'fade' || opts.effect === 'crossfade') {
      zp = `zoompan=z='1.04':d=${framesPerImg}:s=${width}x${height}:fps=${fps},fade=t=in:st=0:d=0.4,fade=t=out:st=${(
        durPerImg - 0.4
      ).toFixed(2)}:d=0.4`;
    }

    filters.push(
      `[${i}:v]scale=${width * 2}:${height * 2}:force_original_aspect_ratio=increase,crop=${width * 2}:${
        height * 2
      },${zp},setsar=1[v${i}]`
    );
  });

  const concatInputs = imageFiles.map((_, i) => `[v${i}]`).join('');
  filters.push(`${concatInputs}concat=n=${imageFiles.length}:v=1:a=0[vbase]`);

  let currentV = 'vbase';
  let inputOffset = imageFiles.length;

  // Optional logo watermark
  if (opts.logoMediaId) {
    const logo = mediaMap.get(opts.logoMediaId);
    if (logo && fs.existsSync(logo.file_path)) {
      args.push('-i', logo.file_path);
      filters.push(`[${inputOffset}:v]scale=140:-1[logo]`);
      filters.push(`[${currentV}][logo]overlay=W-w-28:28[vlogo]`);
      currentV = 'vlogo';
      inputOffset++;
    }
  }

  // Optional subtitles
  let tmpSrt: string | null = null;
  if (opts.subtitles && opts.subtitles.length > 0) {
    const srt = buildSrtContent(opts.subtitles);
    if (srt.trim()) {
      tmpSrt = resolveSafePath(EXPORTS_DIR, `p2v_sub_${uid}.srt`);
      fs.writeFileSync(tmpSrt, srt, 'utf-8');
      filters.push(
        `[${currentV}]subtitles='${escapeFilterPath(
          tmpSrt
        )}':force_style='FontName=DejaVu Sans,FontSize=24,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,Outline=2,Alignment=2,MarginV=32'[vsub]`
      );
      currentV = 'vsub';
    }
  }

  filters.push(`[${currentV}]format=yuv420p[vout]`);

  const totalDur = imageFiles.length * durPerImg;

  // Audio inputs (voiceover and/or background music)
  const audioStreamLabels: string[] = [];
  const bgAudio = opts.audioMediaId ? mediaMap.get(opts.audioMediaId) : null;
  const voiceAudio = opts.voiceMediaId ? mediaMap.get(opts.voiceMediaId) : null;

  if (bgAudio && fs.existsSync(bgAudio.file_path)) {
    args.push('-stream_loop', '-1', '-i', bgAudio.file_path);
    const vol = voiceAudio ? '0.28' : '0.85';
    filters.push(`[${inputOffset}:a]atrim=duration=${totalDur},volume=${vol}[abg]`);
    audioStreamLabels.push('[abg]');
    inputOffset++;
  }
  if (voiceAudio && fs.existsSync(voiceAudio.file_path)) {
    args.push('-i', voiceAudio.file_path);
    filters.push(`[${inputOffset}:a]atrim=duration=${totalDur},volume=1.0[avo]`);
    audioStreamLabels.push('[avo]');
    inputOffset++;
  }

  if (audioStreamLabels.length === 0) {
    args.push('-f', 'lavfi', '-i', `anullsrc=channel_layout=stereo:sample_rate=44100:d=${totalDur}`);
    filters.push(`[${inputOffset}:a]anull[aout]`);
  } else if (audioStreamLabels.length === 1) {
    filters.push(`${audioStreamLabels[0]}anull[aout]`);
  } else {
    filters.push(`${audioStreamLabels.join('')}amix=inputs=${audioStreamLabels.length}:duration=first[aout]`);
  }

  args.push(
    '-filter_complex',
    filters.join(';'),
    '-map',
    '[vout]',
    '-map',
    '[aout]',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-c:a',
    'aac',
    '-t',
    String(totalDur),
    outPath
  );

  try {
    await execFileAsync(FFMPEG_BIN, args, { timeout: 120000 });
  } finally {
    if (tmpSrt && fs.existsSync(tmpSrt)) {
      try {
        fs.unlinkSync(tmpSrt);
      } catch {
        // ignore
      }
    }
  }

  const probe = await probeMedia(outPath);
  const stat = fs.statSync(outPath);
  const thumbUrl = await generateVideoThumbnail(outPath, `thumb_${uid}.jpg`);
  const mediaItemId = `media-p2v-${uid}`;
  const url = `/data/media/${outName}`;

  db.prepare(`
    INSERT INTO media_items (id, project_id, folder, name, original_name, type, mime_type, file_path, url, thumbnail_url, duration, width, height, size_bytes, codec, created_at)
    VALUES (?, NULL, 'Generated', ?, ?, 'video', 'video/mp4', ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    mediaItemId,
    `${opts.outputName}.mp4`,
    outName,
    outPath,
    url,
    thumbUrl,
    probe.duration || totalDur,
    probe.width || width,
    probe.height || height,
    stat.size,
    probe.codec || 'h264',
    new Date().toISOString()
  );

  return {
    mediaItemId,
    url,
    fileName: outName,
    duration: probe.duration || totalDur,
    sizeBytes: stat.size,
  };
}

export interface AudioProcessOptions {
  mediaId: string;
  secondMediaId?: string | null;
  operation: 'trim' | 'merge' | 'normalize' | 'extract' | 'mix' | 'effect';
  startTime?: number;
  endTime?: number;
  volume?: number; // 0-200
  speed?: number; // 0.5-2.0
  fadeIn?: number;
  fadeOut?: number;
  outputFormat: 'mp3' | 'wav';
  outputName: string;
}

export async function processAudioFile(opts: AudioProcessOptions): Promise<{
  mediaItemId: string;
  url: string;
  duration: number;
  sizeBytes: number;
}> {
  const item = db.prepare('SELECT * FROM media_items WHERE id = ?').get(opts.mediaId) as
    | { id: string; file_path: string; name: string }
    | undefined;
  if (!item || !fs.existsSync(item.file_path)) {
    throw new Error('Source media file not found');
  }

  const uid = crypto.randomUUID().slice(0, 8);
  const ext = opts.outputFormat === 'wav' ? 'wav' : 'mp3';
  const cleanName = (opts.outputName || 'audio_processed').replace(/[^a-zA-Z0-9_\-]/g, '_');
  const outFile = `${cleanName}_${uid}.${ext}`;
  const outPath = resolveSafePath(MEDIA_DIR, outFile);

  const args: string[] = ['-y', '-i', item.file_path];
  const filterChain: string[] = [];

  if ((opts.operation === 'merge' || opts.operation === 'mix') && opts.secondMediaId) {
    const second = db.prepare('SELECT * FROM media_items WHERE id = ?').get(opts.secondMediaId) as
      | { file_path: string }
      | undefined;
    if (!second || !fs.existsSync(second.file_path)) {
      throw new Error('Second audio file not found');
    }
    args.push('-i', second.file_path);
    if (opts.operation === 'merge') {
      args.push('-filter_complex', '[0:a][1:a]concat=n=2:v=0:a=1[aout]', '-map', '[aout]');
    } else {
      args.push('-filter_complex', '[0:a]volume=1.0[a0];[1:a]volume=0.35[a1];[a0][a1]amix=inputs=2:duration=first[aout]', '-map', '[aout]');
    }
  } else {
    if (opts.operation === 'trim' && (opts.startTime !== undefined || opts.endTime !== undefined)) {
      const st = Math.max(0, Number(opts.startTime) || 0);
      const end = Math.max(st + 0.2, Number(opts.endTime) || st + 5);
      filterChain.push(`atrim=start=${st.toFixed(2)}:end=${end.toFixed(2)}`, 'asetpts=PTS-STARTPTS');
    }
    const vol = Math.min(2, Math.max(0.05, Number(opts.volume ?? 100) / 100));
    if (Math.abs(vol - 1) > 0.01) filterChain.push(`volume=${vol.toFixed(2)}`);

    const spd = Math.min(2, Math.max(0.5, Number(opts.speed ?? 1)));
    if (Math.abs(spd - 1) > 0.01) filterChain.push(`atempo=${spd.toFixed(2)}`);

    if (opts.operation === 'normalize') {
      filterChain.push('loudnorm=I=-16:TP=-1.5:LRA=11');
    }
    if ((opts.fadeIn || 0) > 0) {
      filterChain.push(`afade=t=in:st=0:d=${Number(opts.fadeIn).toFixed(2)}`);
    }
    if ((opts.fadeOut || 0) > 0) {
      const probe = await probeMedia(item.file_path);
      const dur = opts.endTime ? opts.endTime - (opts.startTime || 0) : probe.duration || 5;
      const stOut = Math.max(0, dur - Number(opts.fadeOut));
      filterChain.push(`afade=t=out:st=${stOut.toFixed(2)}:d=${Number(opts.fadeOut).toFixed(2)}`);
    }

    args.push('-vn');
    if (filterChain.length > 0) {
      args.push('-af', filterChain.join(','));
    }
  }

  if (ext === 'mp3') {
    args.push('-c:a', 'libmp3lame', '-b:a', '192k');
  } else {
    args.push('-c:a', 'pcm_s16le');
  }
  args.push(outPath);

  await execFileAsync(FFMPEG_BIN, args, { timeout: 60000 });
  const probe = await probeMedia(outPath);
  const stat = fs.statSync(outPath);

  const mediaItemId = `media-aud-${uid}`;
  const url = `/data/media/${outFile}`;
  db.prepare(`
    INSERT INTO media_items (id, project_id, folder, name, original_name, type, mime_type, file_path, url, thumbnail_url, duration, width, height, size_bytes, codec, created_at)
    VALUES (?, NULL, 'Âm Thanh', ?, ?, 'audio', ?, ?, ?, NULL, ?, 0, 0, ?, ?, ?)
  `).run(
    mediaItemId,
    `${opts.outputName}.${ext}`,
    outFile,
    ext === 'mp3' ? 'audio/mpeg' : 'audio/wav',
    outPath,
    url,
    probe.duration,
    stat.size,
    probe.codec || ext,
    new Date().toISOString()
  );

  return {
    mediaItemId,
    url,
    duration: probe.duration,
    sizeBytes: stat.size,
  };
}
