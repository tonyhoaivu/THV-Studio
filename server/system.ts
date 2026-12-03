import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { DB_PATH, MODELS_DIR, db } from './db.ts';
import fs from 'node:fs';

const execFileAsync = promisify(execFile);

async function checkCommand(cmd: string, args: string[]): Promise<{ ok: boolean; output: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, { timeout: 3000 });
    return { ok: true, output: (stdout || stderr || '').trim() };
  } catch {
    return { ok: false, output: '' };
  }
}

async function checkLocalHttp(url: string): Promise<boolean> {
  try {
    const parsed = new URL(url);
    if (!['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname)) {
      return false;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 900);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    return res.ok || res.status < 500;
  } catch {
    return false;
  }
}

export async function getSystemDiagnostics() {
  const cpus = os.cpus();
  const totalRamGb = Number((os.totalmem() / (1024 ** 3)).toFixed(2));
  const freeRamGb = Number((os.freemem() / (1024 ** 3)).toFixed(2));

  const [ffmpegCheck, ffprobeCheck, pythonCheck, piperCheck, espeakCheck, whisperCheck, nvidiaCheck] =
    await Promise.all([
      checkCommand('/usr/bin/ffmpeg', ['-version']),
      checkCommand('/usr/bin/ffprobe', ['-version']),
      checkCommand('python3', ['--version']),
      checkCommand('piper', ['--help']),
      checkCommand('espeak-ng', ['--version']),
      checkCommand('whisper', ['--help']),
      checkCommand('nvidia-smi', ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits']),
    ]);

  let gpuDetected = false;
  let gpuName: string | null = null;
  let gpuVramGb = 0;
  if (nvidiaCheck.ok && nvidiaCheck.output) {
    const firstLine = nvidiaCheck.output.split('\n')[0];
    const [name, memMb] = firstLine.split(',').map((s) => s.trim());
    if (name) {
      gpuDetected = true;
      gpuName = name;
      gpuVramGb = memMb ? Number((Number(memMb) / 1024).toFixed(1)) : 0;
    }
  }

  const settingsRows = db.prepare('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>;
  const settingsMap = Object.fromEntries(settingsRows.map((r) => [r.key, JSON.parse(r.value)]));

  const [comfyUiRunning, ollamaRunning] = await Promise.all([
    checkLocalHttp(settingsMap.comfyUiUrl || 'http://127.0.0.1:8188'),
    checkLocalHttp(settingsMap.ollamaUrl || 'http://127.0.0.1:11434'),
  ]);

  // Synchronize actual disk status in ai_models table honestly
  const modelRows = db.prepare('SELECT * FROM ai_models').all() as Array<{
    id: string;
    disk_path: string;
    min_vram_gb: number;
    min_ram_gb: number;
    engine: string;
  }>;

  const updateStmt = db.prepare('UPDATE ai_models SET status = ?, compatibility = ? WHERE id = ?');
  for (const m of modelRows) {
    const existsOnDisk = fs.existsSync(m.disk_path);
    let compat = 'compatible';
    if (m.min_vram_gb > 0 && !gpuDetected) {
      compat = 'needs_gpu';
    } else if (m.min_vram_gb > gpuVramGb && gpuDetected) {
      compat = 'low_vram';
    } else if (m.min_ram_gb > totalRamGb) {
      compat = 'low_vram';
    } else if (m.min_vram_gb === 0) {
      compat = 'cpu_ok';
    }

    let status = 'not_installed';
    if (existsOnDisk) {
      if (m.id === 'espeak-ng-vi' && espeakCheck.ok) {
        status = 'ready';
      } else if (m.engine.includes('ComfyUI') && comfyUiRunning) {
        status = 'running';
      } else if (m.engine.includes('Ollama') && ollamaRunning) {
        status = 'running';
      } else if (m.min_vram_gb > 0 && !gpuDetected) {
        status = 'incompatible';
      } else {
        status = 'ready';
      }
    }
    updateStmt.run(status, compat, m.id);
  }

  return {
    platform: `${os.platform()} ${os.release()}`,
    arch: os.arch(),
    cpuModel: cpus[0]?.model || 'Unknown CPU',
    cpuCores: cpus.length,
    totalRamGb,
    freeRamGb,
    gpuDetected,
    gpuName,
    gpuVramGb,
    ffmpegAvailable: ffmpegCheck.ok,
    ffmpegVersion: ffmpegCheck.ok ? ffmpegCheck.output.split('\n')[0] : null,
    ffprobeAvailable: ffprobeCheck.ok,
    pythonAvailable: pythonCheck.ok,
    pythonVersion: pythonCheck.ok ? pythonCheck.output : null,
    piperAvailable: piperCheck.ok,
    espeakAvailable: espeakCheck.ok,
    whisperAvailable: whisperCheck.ok,
    comfyUiRunning,
    ollamaRunning,
    sqlitePath: DB_PATH,
    modelsDir: MODELS_DIR,
    offlineReady: ffmpegCheck.ok && ffprobeCheck.ok,
  };
}
