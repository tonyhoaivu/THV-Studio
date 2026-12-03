import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  DATA_DIR,
  EXPORTS_DIR,
  MEDIA_DIR,
  MODELS_DIR,
  PROJECTS_DIR,
  ROOT_DIR,
  THUMBS_DIR,
  db,
  initDatabase,
} from './server/db.ts';
import { getSystemDiagnostics } from './server/system.ts';
import {
  cancelExportJob,
  generateVideoThumbnail,
  probeMedia,
  processAudioFile,
  renderPhotoToVideo,
  resolveSafePath,
  startTimelineExport,
} from './server/ffmpegEngine.ts';
import { runFullQASuite } from './server/qaRunner.ts';

const execFileAsync = promisify(execFile);

initDatabase();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '20mb' }));

// Confined static serving for local media, thumbnails, and exports
app.use('/data/media', express.static(MEDIA_DIR));
app.use('/data/thumbnails', express.static(THUMBS_DIR));
app.use('/data/exports', express.static(EXPORTS_DIR));
app.use('/src/assets/images', express.static(path.join(ROOT_DIR, 'src', 'assets', 'images')));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, MEDIA_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uid = crypto.randomUUID().slice(0, 8);
    const base = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_\-\u00C0-\u1EF9]/g, '_');
    cb(null, `${base}_${uid}${ext}`);
  },
});

const ALLOWED_EXTS = new Set([
  '.mp4', '.mov', '.mkv', '.webm',
  '.jpg', '.jpeg', '.png', '.webp',
  '.mp3', '.wav', '.aac',
]);

const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_EXTS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file extension: ${ext}`));
    }
  },
});

// ==================== SYSTEM & SETTINGS ====================
app.get('/api/system/diagnostics', async (_req, res) => {
  try {
    const diag = await getSystemDiagnostics();
    res.json(diag);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed diagnostics' });
  }
});

app.get('/api/settings', (_req, res) => {
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>;
  const obj = Object.fromEntries(rows.map((r) => [r.key, JSON.parse(r.value)]));
  res.json(obj);
});

app.put('/api/settings', (req, res) => {
  const body = req.body as Record<string, unknown>;
  const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(body)) {
    if (typeof k === 'string' && k.length < 64) {
      stmt.run(k, JSON.stringify(v));
    }
  }
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>;
  res.json(Object.fromEntries(rows.map((r) => [r.key, JSON.parse(r.value)])));
});

app.post('/api/settings/reset', (_req, res) => {
  db.prepare('DELETE FROM settings').run();
  initDatabase();
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>;
  res.json(Object.fromEntries(rows.map((r) => [r.key, JSON.parse(r.value)])));
});

// ==================== PROJECTS ====================
app.get('/api/projects', (_req, res) => {
  const rows = db.prepare('SELECT * FROM projects ORDER BY updated_at DESC').all();
  res.json(rows);
});

app.post('/api/projects', (req, res) => {
  const { name, description, aspect_ratio, fps } = req.body as {
    name?: string;
    description?: string;
    aspect_ratio?: string;
    fps?: number;
  };
  const id = `proj-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const ar = ['16:9', '9:16', '1:1', '4:5'].includes(aspect_ratio || '') ? aspect_ratio! : '16:9';
  const dims: Record<string, { w: number; h: number }> = {
    '16:9': { w: 1920, h: 1080 },
    '9:16': { w: 1080, h: 1920 },
    '1:1': { w: 1080, h: 1080 },
    '4:5': { w: 1080, h: 1350 },
  };
  const { w, h } = dims[ar];
  const folder = resolveSafePath(PROJECTS_DIR, id);
  fs.mkdirSync(folder, { recursive: true });

  const defaultTimeline = {
    tracks: [
      { id: 'video1', label: 'Video 1', kind: 'visual', muted: false, locked: false, hidden: false },
      { id: 'video2', label: 'Video 2', kind: 'visual', muted: false, locked: false, hidden: false },
      { id: 'overlay', label: 'Overlay', kind: 'visual', muted: false, locked: false, hidden: false },
      { id: 'image', label: 'Image', kind: 'visual', muted: false, locked: false, hidden: false },
      { id: 'text', label: 'Text', kind: 'text', muted: false, locked: false, hidden: false },
      { id: 'subtitle', label: 'Subtitle', kind: 'text', muted: false, locked: false, hidden: false },
      { id: 'audio1', label: 'Audio 1', kind: 'audio', muted: false, locked: false, hidden: false },
      { id: 'audio2', label: 'Audio 2', kind: 'audio', muted: false, locked: false, hidden: false },
      { id: 'voice', label: 'Voice', kind: 'audio', muted: false, locked: false, hidden: false },
    ],
    clips: [],
    subtitles: [],
    subtitleStyle: {
      fontFamily: 'DejaVu Sans',
      fontSize: 28,
      color: '#FFFFFF',
      outlineColor: '#0D111B',
      outlineWidth: 2,
      shadow: true,
      position: 'bottom',
      backgroundOpacity: 0.55,
    },
  };

  db.prepare(`
    INSERT INTO projects (id, name, description, aspect_ratio, fps, width, height, thumbnail_url, timeline_json, subtitles_json, folder_path, size_bytes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, '[]', ?, 4096, ?, ?)
  `).run(
    id,
    (name || 'Dự án mới').trim(),
    description || '',
    ar,
    Number(fps) || 30,
    w,
    h,
    JSON.stringify(defaultTimeline),
    folder,
    now,
    now
  );

  const created = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  res.status(201).json(created);
});

app.put('/api/projects/:id', (req, res) => {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as
    | { id: string; timeline_json: string; aspect_ratio: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }
  const { name, description, aspect_ratio, fps, timeline_json, thumbnail_url } = req.body as {
    name?: string;
    description?: string;
    aspect_ratio?: string;
    fps?: number;
    timeline_json?: string;
    thumbnail_url?: string | null;
  };
  const now = new Date().toISOString();
  const nextTimeline = timeline_json ?? existing.timeline_json;
  const byteSize = Buffer.byteLength(nextTimeline, 'utf-8') + 1024;

  db.prepare(`
    UPDATE projects
    SET name = COALESCE(?, name),
        description = COALESCE(?, description),
        aspect_ratio = COALESCE(?, aspect_ratio),
        fps = COALESCE(?, fps),
        timeline_json = ?,
        thumbnail_url = COALESCE(?, thumbnail_url),
        size_bytes = ?,
        updated_at = ?
    WHERE id = ?
  `).run(
    name ?? null,
    description ?? null,
    aspect_ratio ?? null,
    fps ?? null,
    nextTimeline,
    thumbnail_url ?? null,
    byteSize,
    now,
    id
  );

  const updated = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  res.json(updated);
});

app.delete('/api/projects/:id', (req, res) => {
  const { id } = req.params;
  db.prepare('DELETE FROM projects WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.post('/api/projects/restore', (req, res) => {
  const payload = req.body as {
    name?: string;
    description?: string;
    aspect_ratio?: string;
    fps?: number;
    timeline_json?: string;
    thumbnail_url?: string | null;
  };
  const id = `proj-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const folder = resolveSafePath(PROJECTS_DIR, id);
  fs.mkdirSync(folder, { recursive: true });
  db.prepare(`
    INSERT INTO projects (id, name, description, aspect_ratio, fps, width, height, thumbnail_url, timeline_json, subtitles_json, folder_path, size_bytes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 1920, 1080, ?, ?, '[]', ?, 8192, ?, ?)
  `).run(
    id,
    `${payload.name || 'Restored Project'} (Restored)`,
    payload.description || '',
    payload.aspect_ratio || '16:9',
    Number(payload.fps) || 30,
    payload.thumbnail_url || null,
    payload.timeline_json || '{"tracks":[],"clips":[],"subtitles":[]}',
    folder,
    now,
    now
  );
  res.status(201).json(db.prepare('SELECT * FROM projects WHERE id = ?').get(id));
});

app.get('/api/projects/:id/check-missing', (req, res) => {
  const proj = db.prepare('SELECT timeline_json FROM projects WHERE id = ?').get(req.params.id) as
    | { timeline_json: string }
    | undefined;
  if (!proj) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }
  const tl = JSON.parse(proj.timeline_json || '{}');
  const clips: Array<{ id: string; mediaId: string | null; name: string }> = tl.clips || [];
  const missing: Array<{ clipId: string; mediaId: string | null; name: string }> = [];
  for (const c of clips) {
    if (!c.mediaId) continue;
    const media = db.prepare('SELECT file_path FROM media_items WHERE id = ?').get(c.mediaId) as
      | { file_path: string }
      | undefined;
    if (!media || !fs.existsSync(media.file_path)) {
      missing.push({ clipId: c.id, mediaId: c.mediaId, name: c.name });
    }
  }
  res.json({ missingCount: missing.length, missing });
});

// ==================== MEDIA LIBRARY ====================
app.get('/api/media', (_req, res) => {
  const rows = db.prepare('SELECT * FROM media_items ORDER BY created_at DESC').all() as Array<{
    id: string;
    file_path: string;
    [k: string]: unknown;
  }>;
  const enriched = rows.map((r) => ({
    ...r,
    missing: !fs.existsSync(r.file_path),
  }));
  res.json(enriched);
});

app.post('/api/media/upload', upload.array('files', 20), async (req, res) => {
  try {
    const files = (req.files as Express.Multer.File[]) || [];
    const folder = typeof req.body.folder === 'string' && req.body.folder.trim() ? req.body.folder.trim() : 'General';
    const projectId = typeof req.body.projectId === 'string' ? req.body.projectId : null;
    const inserted = [];

    for (const file of files) {
      const ext = path.extname(file.originalname).toLowerCase();
      let type: 'video' | 'image' | 'audio' = 'image';
      if (['.mp4', '.mov', '.mkv', '.webm'].includes(ext)) type = 'video';
      else if (['.mp3', '.wav', '.aac'].includes(ext)) type = 'audio';

      const probe = await probeMedia(file.path);
      let thumbUrl: string | null = null;
      const url = `/data/media/${file.filename}`;
      if (type === 'image') {
        thumbUrl = url;
      } else if (type === 'video') {
        thumbUrl = await generateVideoThumbnail(file.path, `thumb_${path.parse(file.filename).name}.jpg`);
      }

      const id = `media-${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      const duration = type === 'image' ? 5 : probe.duration || 5;

      db.prepare(`
        INSERT INTO media_items (id, project_id, folder, name, original_name, type, mime_type, file_path, url, thumbnail_url, duration, width, height, size_bytes, codec, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        projectId,
        folder,
        file.originalname,
        file.originalname,
        type,
        file.mimetype,
        file.path,
        url,
        thumbUrl,
        duration,
        probe.width,
        probe.height,
        file.size,
        probe.codec,
        now
      );
      inserted.push(db.prepare('SELECT * FROM media_items WHERE id = ?').get(id));
    }

    res.status(201).json(inserted);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed' });
  }
});

// Save a client-rendered PNG (e.g. Thumbnail Maker / Studio Card) into Media Library
app.post('/api/media/save-canvas', async (req, res) => {
  try {
    const { dataUrl, name, folder } = req.body as { dataUrl: string; name: string; folder?: string };
    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      res.status(400).json({ error: 'Invalid image data' });
      return;
    }
    const base64 = dataUrl.split(',')[1];
    const buf = Buffer.from(base64, 'base64');
    const uid = crypto.randomUUID().slice(0, 8);
    const safeName = (name || 'studio_card').replace(/[^a-zA-Z0-9_\-]/g, '_');
    const fileName = `${safeName}_${uid}.png`;
    const filePath = resolveSafePath(MEDIA_DIR, fileName);
    fs.writeFileSync(filePath, buf);

    const probe = await probeMedia(filePath);
    const id = `media-card-${uid}`;
    const url = `/data/media/${fileName}`;
    db.prepare(`
      INSERT INTO media_items (id, project_id, folder, name, original_name, type, mime_type, file_path, url, thumbnail_url, duration, width, height, size_bytes, codec, created_at)
      VALUES (?, NULL, ?, ?, ?, 'image', 'image/png', ?, ?, ?, 5, ?, ?, ?, 'png', ?)
    `).run(
      id,
      folder || 'Generated',
      `${name || 'Studio Card'}.png`,
      fileName,
      filePath,
      url,
      url,
      probe.width || 1280,
      probe.height || 720,
      buf.length,
      new Date().toISOString()
    );
    res.status(201).json(db.prepare('SELECT * FROM media_items WHERE id = ?').get(id));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Save failed' });
  }
});

app.delete('/api/media/:id', (req, res) => {
  // Note requirement: "Không xóa file gốc khi xóa khỏi dự án" — remove DB library reference only!
  db.prepare('DELETE FROM media_items WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ==================== AUDIO STUDIO ====================
app.post('/api/audio/process', async (req, res) => {
  try {
    const result = await processAudioFile(req.body);
    const item = db.prepare('SELECT * FROM media_items WHERE id = ?').get(result.mediaItemId);
    res.status(201).json({ ...result, mediaItem: item });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Audio processing failed' });
  }
});

// ==================== AI VOICE OFFLINE ====================
app.post('/api/ai/voice/generate', async (req, res) => {
  try {
    const { text, engine, modelId, speed, outputFormat, outputName } = req.body as {
      text: string;
      engine: 'piper' | 'espeak-ng';
      modelId?: string;
      speed?: number;
      outputFormat?: 'mp3' | 'wav';
      outputName?: string;
    };

    if (!text || !text.trim()) {
      res.status(400).json({ error: 'Text is required' });
      return;
    }

    const diag = await getSystemDiagnostics();
    const uid = crypto.randomUUID().slice(0, 8);
    const wavPath = resolveSafePath(MEDIA_DIR, `voice_${uid}.wav`);

    if (engine === 'piper') {
      const model = db.prepare('SELECT * FROM ai_models WHERE id = ?').get(modelId || 'piper-vi-vais1000') as
        | { disk_path: string; name: string }
        | undefined;
      if (!diag.piperAvailable || !model || !fs.existsSync(model.disk_path)) {
        res.status(400).json({
          error:
            'Piper TTS hoặc file model tiếng Việt (.onnx) chưa được cài đặt trên máy. Vui lòng vào Quản lý Model AI để cài đặt Piper TTS offline.',
          missingModel: true,
        });
        return;
      }

      await new Promise<void>((resolve, reject) => {
        const proc = execFile(
          'piper',
          ['--model', model.disk_path, '--length_scale', String(1 / (speed || 1)), '--output_file', wavPath],
          { timeout: 60000 },
          (err) => (err ? reject(err) : resolve())
        );
        proc.stdin?.write(text);
        proc.stdin?.end();
      });
    } else if (engine === 'espeak-ng') {
      if (!diag.espeakAvailable) {
        res.status(400).json({
          error: 'eSpeak NG chưa được cài đặt trên hệ điều hành. Hãy cài espeak-ng hoặc Piper TTS.',
          missingModel: true,
        });
        return;
      }
      const rate = Math.round(160 * (speed || 1));
      await execFileAsync('espeak-ng', ['-v', 'vi', '-s', String(rate), '-w', wavPath, text], { timeout: 30000 });
    } else {
      res.status(400).json({ error: 'Unsupported offline TTS engine' });
      return;
    }

    let finalPath = wavPath;
    let finalName = `${outputName || 'voice_offline'}_${uid}.wav`;
    let mime = 'audio/wav';
    if (outputFormat === 'mp3') {
      finalName = `${outputName || 'voice_offline'}_${uid}.mp3`;
      finalPath = resolveSafePath(MEDIA_DIR, finalName);
      await execFileAsync('/usr/bin/ffmpeg', ['-y', '-i', wavPath, '-c:a', 'libmp3lame', '-b:a', '192k', finalPath], {
        timeout: 30000,
      });
      fs.unlinkSync(wavPath);
      mime = 'audio/mpeg';
    }

    const probe = await probeMedia(finalPath);
    const stat = fs.statSync(finalPath);
    const id = `media-voice-${uid}`;
    const url = `/data/media/${path.basename(finalPath)}`;

    db.prepare(`
      INSERT INTO media_items (id, project_id, folder, name, original_name, type, mime_type, file_path, url, thumbnail_url, duration, width, height, size_bytes, codec, created_at)
      VALUES (?, NULL, 'Voice', ?, ?, 'audio', ?, ?, ?, NULL, ?, 0, 0, ?, ?, ?)
    `).run(
      id,
      finalName,
      finalName,
      mime,
      finalPath,
      url,
      probe.duration,
      stat.size,
      probe.codec || outputFormat || 'wav',
      new Date().toISOString()
    );

    res.status(201).json({ mediaItem: db.prepare('SELECT * FROM media_items WHERE id = ?').get(id) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Voice generation failed' });
  }
});

// ==================== AI IMAGE & AI VIDEO LOCAL ====================
app.post('/api/ai/image/generate', async (req, res) => {
  try {
    const diag = await getSystemDiagnostics();
    if (!diag.comfyUiRunning) {
      res.status(400).json({
        error: !diag.gpuDetected
          ? 'Không phát hiện GPU NVIDIA CUDA hoặc ComfyUI Local (127.0.0.1:8188). Không thể chạy model tạo ảnh Stable Diffusion / SDXL trên phần cứng hiện tại.'
          : 'ComfyUI Local chưa được bật tại http://127.0.0.1:8188. Vui lòng khởi chạy ComfyUI hoặc dùng trình tạo Thumbnail Studio.',
        hardwareInsufficient: !diag.gpuDetected,
      });
      return;
    }

    const { prompt, negativePrompt, width, height, steps } = req.body as {
      prompt: string;
      negativePrompt?: string;
      width?: number;
      height?: number;
      steps?: number;
    };

    const settingsRow = db.prepare(`SELECT value FROM settings WHERE key = 'comfyUiUrl'`).get() as
      | { value: string }
      | undefined;
    const comfyUrl = settingsRow ? JSON.parse(settingsRow.value) : 'http://127.0.0.1:8188';

    // Dispatch real ComfyUI prompt API workflow
    const workflow = {
      prompt: {
        '3': {
          class_type: 'KSampler',
          inputs: {
            seed: Math.floor(Math.random() * 999999999),
            steps: steps || 20,
            cfg: 7,
            sampler_name: 'euler',
            scheduler: 'normal',
            denoise: 1,
            model: ['4', 0],
            positive: ['6', 0],
            negative: ['7', 0],
            latent_image: ['5', 0],
          },
        },
        '4': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'sd_xl_base_1.0.safetensors' } },
        '5': {
          class_type: 'EmptyLatentImage',
          inputs: { width: width || 1024, height: height || 1024, batch_size: 1 },
        },
        '6': { class_type: 'CLIPTextEncode', inputs: { text: prompt, clip: ['4', 1] } },
        '7': { class_type: 'CLIPTextEncode', inputs: { text: negativePrompt || 'blurry, low quality', clip: ['4', 1] } },
        '8': { class_type: 'VAEDecode', inputs: { samples: ['3', 0], vae: ['4', 2] } },
        '9': { class_type: 'SaveImage', inputs: { filename_prefix: 'tonyhoaivu_sd', images: ['8', 0] } },
      },
    };

    const comfyRes = await fetch(`${comfyUrl}/prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(workflow),
    });

    if (!comfyRes.ok) {
      throw new Error(`ComfyUI rejected workflow (${comfyRes.status})`);
    }
    const comfyJson = await comfyRes.json();
    res.json({ queued: true, promptId: comfyJson.prompt_id, comfyUrl });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Local AI Image dispatch failed' });
  }
});

app.post('/api/ai/video/photo-to-video', async (req, res) => {
  try {
    const result = await renderPhotoToVideo(req.body);
    const item = db.prepare('SELECT * FROM media_items WHERE id = ?').get(result.mediaItemId);
    res.status(201).json({ ...result, mediaItem: item });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Photo-to-Video failed' });
  }
});

app.post('/api/ai/video/local-ai-check', async (req, res) => {
  const { mode } = req.body as { mode: 'text_to_video' | 'image_to_video' };
  const diag = await getSystemDiagnostics();
  const minVram = mode === 'image_to_video' ? 12 : 8;
  if (!diag.gpuDetected || diag.gpuVramGb < minVram || !diag.comfyUiRunning) {
    res.status(400).json({
      error: `Không đủ tài nguyên hoặc chưa cài model AI Video cục bộ. Yêu cầu: GPU >= ${minVram}GB VRAM + ComfyUI đang chạy. Máy hiện tại: GPU=${
        diag.gpuName || 'Không có'
      } (${diag.gpuVramGb}GB VRAM), ComfyUI=${diag.comfyUiRunning ? 'Đang chạy' : 'Chưa bật'}. Vui lòng dùng chế độ Photo-to-Video (FFmpeg Offline) hoặc cài đặt phần cứng đạt chuẩn.`,
    });
    return;
  }
  res.json({ ok: true, message: 'Hardware and ComfyUI Local ready for video workflow.' });
});

// ==================== AI MODEL MANAGER ====================
app.get('/api/models', async (_req, res) => {
  await getSystemDiagnostics();
  const rows = db.prepare('SELECT * FROM ai_models ORDER BY category, is_default DESC').all();
  res.json(rows);
});

app.post('/api/models/:id/set-default', (req, res) => {
  const target = db.prepare('SELECT category FROM ai_models WHERE id = ?').get(req.params.id) as
    | { category: string }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'Model not found' });
    return;
  }
  db.prepare('UPDATE ai_models SET is_default = 0 WHERE category = ?').run(target.category);
  db.prepare('UPDATE ai_models SET is_default = 1 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.delete('/api/models/:id/uninstall', (req, res) => {
  const model = db.prepare('SELECT disk_path FROM ai_models WHERE id = ?').get(req.params.id) as
    | { disk_path: string }
    | undefined;
  if (model && model.disk_path.startsWith(MODELS_DIR) && fs.existsSync(model.disk_path)) {
    fs.rmSync(model.disk_path, { recursive: true, force: true });
  }
  db.prepare(`UPDATE ai_models SET status = 'not_installed', installed_at = NULL WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

// ==================== EXPORT ENGINE ====================
app.get('/api/exports', (_req, res) => {
  const rows = db.prepare('SELECT * FROM export_jobs ORDER BY created_at DESC LIMIT 30').all();
  res.json(rows);
});

app.get('/api/exports/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM export_jobs WHERE id = ?').get(req.params.id);
  if (!row) {
    res.status(404).json({ error: 'Export job not found' });
    return;
  }
  res.json(row);
});

app.post('/api/exports/start', (req, res) => {
  const { projectId, format, resolution, fps, bitrate, outputName } = req.body as {
    projectId: string;
    format: 'mp4_h264' | 'mp4_h265' | 'mov';
    resolution: '480p' | '720p' | '1080p' | '2k' | '4k';
    fps: number;
    bitrate: string;
    outputName: string;
  };
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as
    | { id: string; aspect_ratio: string; timeline_json: string }
    | undefined;
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  const jobId = `exp-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO export_jobs (id, project_id, output_name, format, resolution, fps, bitrate, status, progress, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'queued', 0, ?)
  `).run(jobId, projectId, outputName || 'TONYHOAIVU_Export', format || 'mp4_h264', resolution || '720p', Number(fps) || 30, bitrate || '4500k', now);

  // Fire async FFmpeg job
  startTimelineExport(jobId, project, {
    format: format || 'mp4_h264',
    resolution: resolution || '720p',
    fps: Number(fps) || 30,
    bitrate: bitrate || '4500k',
    outputName: outputName || 'TONYHOAIVU_Export',
  }).catch((err) => {
    db.prepare(`UPDATE export_jobs SET status = 'failed', error_message = ? WHERE id = ?`).run(
      err instanceof Error ? err.message : 'Export error',
      jobId
    );
  });

  res.status(202).json(db.prepare('SELECT * FROM export_jobs WHERE id = ?').get(jobId));
});

app.post('/api/exports/:id/cancel', (req, res) => {
  const ok = cancelExportJob(req.params.id);
  res.json({ ok });
});

// ==================== QA DIAGNOSTICS ====================
app.get('/api/qa/reports', (_req, res) => {
  const rows = db.prepare('SELECT * FROM qa_reports ORDER BY run_at DESC LIMIT 10').all() as Array<{
    id: string;
    run_at: string;
    overall_status: string;
    summary_json: string;
  }>;
  res.json(
    rows.map((r) => ({
      id: r.id,
      run_at: r.run_at,
      overall_status: r.overall_status,
      results: JSON.parse(r.summary_json),
    }))
  );
});

app.post('/api/qa/run', async (_req, res) => {
  try {
    const report = await runFullQASuite();
    res.json(report);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'QA suite error' });
  }
});

// ==================== VITE / STATIC ENTRY ====================
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TONYHOAIVU STUDIO running on http://0.0.0.0:${PORT}`);
    console.log(`Data directory: ${DATA_DIR}`);
  });
}

startServer();
