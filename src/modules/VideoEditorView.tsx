import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  ClipboardPaste,
  Eye,
  EyeOff,
  Lock,
  Magnet,
  Maximize2,
  Pause,
  Play,
  Redo2,
  Scissors,
  SkipBack,
  SkipForward,
  SplitSquareHorizontal,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Volume2,
  VolumeX,
  Stamp,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AspectRatio,
  ClipAdjustments,
  MediaItem,
  ProjectRecord,
  StudioLanguage,
  TimelineClip,
  TimelineData,
  TrackType,
} from '../types/studio';
import { translations } from '../i18n/translations';
import { MediaLibraryPanel } from './MediaLibraryPanel';

interface VideoEditorViewProps {
  lang: StudioLanguage;
  project: ProjectRecord;
  timeline: TimelineData;
  mediaItems: MediaItem[];
  onChangeTimeline: (next: TimelineData, recordHistory?: boolean) => void;
  onChangeAspectRatio: (ar: AspectRatio) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onSave: () => void;
  onRefreshMedia: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const DEFAULT_ADJUSTMENTS: ClipAdjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  blur: 0,
  sharpen: 0,
  rotate: 0,
  opacity: 100,
  scale: 100,
  posX: 0,
  posY: 0,
  cropTop: 0,
  cropBottom: 0,
  cropLeft: 0,
  cropRight: 0,
  speed: 1,
  volume: 100,
  fadeIn: 0,
  fadeOut: 0,
  colorPreset: 'none',
  transitionIn: 'none',
};

export function VideoEditorView({
  lang,
  project,
  timeline,
  mediaItems,
  onChangeTimeline,
  onChangeAspectRatio,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onSave,
  onRefreshMedia,
  onNotify,
}: VideoEditorViewProps) {
  const t = translations[lang];
  const [selectedClipId, setSelectedClipId] = useState<string | null>(timeline.clips[0]?.id || null);
  const [clipboardClip, setClipboardClip] = useState<TimelineClip | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [masterVolume, setMasterVolume] = useState(100);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [pxPerSec, setPxPerSec] = useState(36);
  const [inspectorTab, setInspectorTab] = useState<'transform' | 'color' | 'audio' | 'text'>('color');
  const [leftTab, setLeftTab] = useState<'media' | 'elements'>('media');

  const previewWrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timelineScrollRef = useRef<HTMLDivElement>(null);

  // Offscreen media element caches for smooth canvas & audio playback
  const videoElementsRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const imageElementsRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const audioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());

  const totalDuration = useMemo(() => {
    let maxT = 15;
    for (const c of timeline.clips) {
      maxT = Math.max(maxT, c.startTime + c.duration + 2);
    }
    for (const s of timeline.subtitles) {
      maxT = Math.max(maxT, s.endTime + 2);
    }
    return Math.ceil(maxT);
  }, [timeline.clips, timeline.subtitles]);

  const selectedClip = useMemo(
    () => timeline.clips.find((c) => c.id === selectedClipId) || null,
    [timeline.clips, selectedClipId]
  );

  // Preload media DOM elements
  useEffect(() => {
    for (const clip of timeline.clips) {
      if (!clip.url) continue;
      if (clip.type === 'video' || (clip.type === 'overlay' && clip.url.endsWith('.mp4'))) {
        if (!videoElementsRef.current.has(clip.url)) {
          const v = document.createElement('video');
          v.src = clip.url;
          v.preload = 'auto';
          v.crossOrigin = 'anonymous';
          v.playsInline = true;
          videoElementsRef.current.set(clip.url, v);
        }
      } else if (clip.type === 'image' || clip.type === 'overlay') {
        if (!imageElementsRef.current.has(clip.url)) {
          const img = new Image();
          img.src = clip.url;
          img.crossOrigin = 'anonymous';
          imageElementsRef.current.set(clip.url, img);
        }
      } else if (clip.type === 'audio') {
        if (!audioElementsRef.current.has(clip.url)) {
          const aud = document.createElement('audio');
          aud.src = clip.url;
          aud.preload = 'auto';
          audioElementsRef.current.set(clip.url, aud);
        }
      }
    }
  }, [timeline.clips]);

  // Playback loop
  useEffect(() => {
    if (!isPlaying) {
      videoElementsRef.current.forEach((v) => v.pause());
      audioElementsRef.current.forEach((a) => a.pause());
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= totalDuration - 0.5) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, totalDuration]);

  // Sync audio & video elements with currentTime
  useEffect(() => {
    const trackMap = new Map(timeline.tracks.map((tr) => [tr.id, tr]));

    // Pause all non-active elements first
    const activeVideoUrls = new Set<string>();
    const activeAudioUrls = new Set<string>();

    for (const clip of timeline.clips) {
      if (!clip.url) continue;
      const tr = trackMap.get(clip.trackId);
      const inside = currentTime >= clip.startTime && currentTime <= clip.startTime + clip.duration;
      if (!inside) continue;

      const localTime = clip.inPoint + (currentTime - clip.startTime) * (clip.adjustments.speed || 1);
      const vol = tr?.muted ? 0 : Math.min(1, ((clip.adjustments.volume ?? 100) / 100) * (masterVolume / 100));

      if (clip.type === 'video') {
        const v = videoElementsRef.current.get(clip.url);
        if (v) {
          activeVideoUrls.add(clip.url);
          v.volume = vol;
          v.playbackRate = clip.adjustments.speed || 1;
          if (Math.abs(v.currentTime - localTime) > 0.25) {
            v.currentTime = Math.max(0, localTime);
          }
          if (isPlaying && v.paused) {
            v.play().catch(() => undefined);
          }
        }
      } else if (clip.type === 'audio') {
        const a = audioElementsRef.current.get(clip.url);
        if (a) {
          activeAudioUrls.add(clip.url);
          a.volume = vol;
          a.playbackRate = clip.adjustments.speed || 1;
          if (Math.abs(a.currentTime - localTime) > 0.25) {
            a.currentTime = Math.max(0, localTime);
          }
          if (isPlaying && a.paused) {
            a.play().catch(() => undefined);
          }
        }
      }
    }

    videoElementsRef.current.forEach((v, url) => {
      if (!activeVideoUrls.has(url) && !v.paused) v.pause();
    });
    audioElementsRef.current.forEach((a, url) => {
      if (!activeAudioUrls.has(url) && !a.paused) a.pause();
    });
  }, [currentTime, isPlaying, timeline.clips, timeline.tracks, masterVolume]);

  // Real-time Canvas 2D Compositor for Preview Engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dims: Record<AspectRatio, { w: number; h: number }> = {
      '16:9': { w: 960, h: 540 },
      '9:16': { w: 405, h: 720 },
      '1:1': { w: 600, h: 600 },
      '4:5': { w: 480, h: 600 },
    };
    const { w, h } = dims[project.aspect_ratio] || dims['16:9'];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    ctx.fillStyle = '#0D111B';
    ctx.fillRect(0, 0, w, h);

    const trackOrder: Record<string, number> = {
      video1: 1,
      image: 2,
      video2: 3,
      overlay: 4,
      text: 5,
    };
    const trackMap = new Map(timeline.tracks.map((tr) => [tr.id, tr]));

    const activeVisuals = timeline.clips
      .filter((c) => {
        if (!['video', 'image', 'overlay', 'text'].includes(c.type)) return false;
        if (trackMap.get(c.trackId)?.hidden) return false;
        return currentTime >= c.startTime && currentTime <= c.startTime + c.duration;
      })
      .sort((a, b) => (trackOrder[a.trackId] || 2) - (trackOrder[b.trackId] || 2));

    for (const clip of activeVisuals) {
      const adj = clip.adjustments || DEFAULT_ADJUSTMENTS;
      const elapsed = currentTime - clip.startTime;
      const remain = clip.startTime + clip.duration - currentTime;

      let alpha = (adj.opacity ?? 100) / 100;
      if (adj.fadeIn > 0 && elapsed < adj.fadeIn) {
        alpha *= Math.max(0, elapsed / adj.fadeIn);
      }
      if (adj.fadeOut > 0 && remain < adj.fadeOut) {
        alpha *= Math.max(0, remain / adj.fadeOut);
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

      if (clip.type === 'text' && clip.textProps) {
        const tp = clip.textProps;
        ctx.font = `700 ${Math.round((tp.fontSize * w) / 960)}px "${tp.fontFamily || 'Plus Jakarta Sans'}", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const tx = w / 2 + (adj.posX / 100) * (w / 2);
        let ty = h / 2;
        if (tp.position === 'top') ty = h * 0.14;
        if (tp.position === 'bottom') ty = h * 0.82;
        ty += (adj.posY / 100) * (h / 2);

        if (tp.backgroundColor && tp.backgroundColor !== 'transparent') {
          const metrics = ctx.measureText(tp.text);
          const padX = 20;
          const padY = 12;
          ctx.fillStyle = tp.backgroundColor;
          ctx.fillRect(tx - metrics.width / 2 - padX, ty - tp.fontSize / 2 - padY, metrics.width + padX * 2, tp.fontSize + padY * 2);
        }
        if (tp.shadow) {
          ctx.shadowColor = 'rgba(0,0,0,0.85)';
          ctx.shadowBlur = 10;
          ctx.shadowOffsetY = 3;
        }
        if (tp.outlineWidth > 0) {
          ctx.strokeStyle = tp.outlineColor || '#000000';
          ctx.lineWidth = tp.outlineWidth * 2;
          ctx.strokeText(tp.text, tx, ty);
        }
        ctx.fillStyle = tp.color || '#FFFFFF';
        ctx.fillText(tp.text, tx, ty);
        ctx.restore();
        continue;
      }

      // Video or Image drawing
      let sourceEl: HTMLVideoElement | HTMLImageElement | null = null;
      let srcW = 1280;
      let srcH = 720;
      if (clip.url && clip.type === 'video') {
        const v = videoElementsRef.current.get(clip.url);
        if (v && v.readyState >= 2) {
          sourceEl = v;
          srcW = v.videoWidth || 1280;
          srcH = v.videoHeight || 720;
        }
      } else if (clip.url) {
        const img = imageElementsRef.current.get(clip.url);
        if (img && img.complete && img.naturalWidth > 0) {
          sourceEl = img;
          srcW = img.naturalWidth;
          srcH = img.naturalHeight;
        }
      }

      if (sourceEl) {
        // Apply color filters
        const bright = 100 + (adj.brightness || 0) + (adj.exposure || 0) * 0.7;
        const cont = 100 + (adj.contrast || 0);
        const sat = 100 + (adj.saturation || 0);
        let extra = '';
        if (adj.colorPreset === 'bw') extra = ' grayscale(100%)';
        else if (adj.colorPreset === 'warm' || adj.colorPreset === 'buddhist_gold') extra = ' sepia(22%) saturate(118%)';
        else if (adj.colorPreset === 'cool') extra = ' hue-rotate(12deg) saturate(110%)';
        else if (adj.colorPreset === 'cinematic') extra = ' contrast(114%) saturate(92%)';

        ctx.filter = `brightness(${Math.max(10, bright)}%) contrast(${Math.max(10, cont)}%) saturate(${Math.max(0, sat)}%) blur(${adj.blur || 0}px)${extra}`;

        const cropL = (adj.cropLeft / 100) * srcW;
        const cropR = (adj.cropRight / 100) * srcW;
        const cropT = (adj.cropTop / 100) * srcH;
        const cropB = (adj.cropBottom / 100) * srcH;
        const sw = Math.max(10, srcW - cropL - cropR);
        const sh = Math.max(10, srcH - cropT - cropB);

        // Transition / Motion scale
        let motionScale = 1;
        let motionX = 0;
        const prog = Math.min(1, Math.max(0, elapsed / Math.max(0.5, clip.duration)));
        if (adj.transitionIn === 'zoom_in' || adj.transitionIn === 'ken_burns') {
          motionScale = 1 + prog * 0.12;
        } else if (adj.transitionIn === 'zoom_out') {
          motionScale = 1.14 - prog * 0.14;
        } else if (adj.transitionIn === 'pan_left') {
          motionScale = 1.12;
          motionX = (0.5 - prog) * 36;
        } else if (adj.transitionIn === 'pan_right') {
          motionScale = 1.12;
          motionX = (prog - 0.5) * 36;
        }

        const baseScale = clip.trackId === 'overlay' ? 0.35 : 1;
        const userScale = ((adj.scale || 100) / 100) * baseScale * motionScale;

        const fitRatio = Math.min(w / sw, h / sh);
        const drawW = sw * fitRatio * userScale;
        const drawH = sh * fitRatio * userScale;

        const cx =
          clip.trackId === 'overlay'
            ? w - drawW / 2 - 24 + (adj.posX / 100) * (w / 2)
            : w / 2 + (adj.posX / 100) * (w / 2) + motionX;
        const cy =
          clip.trackId === 'overlay'
            ? drawH / 2 + 24 + (adj.posY / 100) * (h / 2)
            : h / 2 + (adj.posY / 100) * (h / 2);

        ctx.translate(cx, cy);
        if (adj.rotate) ctx.rotate((adj.rotate * Math.PI) / 180);
        ctx.drawImage(sourceEl, cropL, cropT, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
      }

      ctx.restore();
    }

    // Draw Subtitles
    const subTrack = trackMap.get('subtitle');
    if (!subTrack?.hidden) {
      const activeSub = timeline.subtitles.find((s) => currentTime >= s.startTime && currentTime <= s.endTime);
      if (activeSub && activeSub.text) {
        const st = timeline.subtitleStyle;
        const fsize = Math.round(((st.fontSize || 28) * w) / 960);
        ctx.save();
        ctx.font = `600 ${fsize}px "${st.fontFamily || 'Plus Jakarta Sans'}", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const sy = st.position === 'top' ? h * 0.12 : st.position === 'center' ? h * 0.5 : h * 0.88;
        const metrics = ctx.measureText(activeSub.text);
        ctx.fillStyle = `rgba(13, 17, 27, ${st.backgroundOpacity ?? 0.6})`;
        ctx.fillRect(w / 2 - metrics.width / 2 - 14, sy - fsize * 0.75, metrics.width + 28, fsize * 1.5);
        if (st.outlineWidth > 0) {
          ctx.strokeStyle = st.outlineColor || '#000000';
          ctx.lineWidth = st.outlineWidth * 1.6;
          ctx.strokeText(activeSub.text, w / 2, sy);
        }
        ctx.fillStyle = st.color || '#FFFFFF';
        ctx.fillText(activeSub.text, w / 2, sy);
        ctx.restore();
      }
    }
  }, [currentTime, project.aspect_ratio, timeline]);

  // Add Media Item to Timeline
  const handleAddMediaToTimeline = useCallback(
    (item: MediaItem, targetTrack?: TrackType, atTime?: number) => {
      let trackId: TrackType = targetTrack || 'video1';
      if (!targetTrack) {
        if (item.type === 'audio') trackId = 'audio1';
        else if (item.type === 'image') trackId = 'video1';
        else trackId = 'video1';
      }
      const trackClips = timeline.clips.filter((c) => c.trackId === trackId);
      const endOfTrack = trackClips.reduce((m, c) => Math.max(m, c.startTime + c.duration), 0);
      const startTime = atTime !== undefined ? Math.max(0, atTime) : endOfTrack;
      const newClip: TimelineClip = {
        id: `clip-${crypto.randomUUID().slice(0, 8)}`,
        trackId,
        mediaId: item.id,
        name: item.name,
        type: trackId === 'overlay' ? 'overlay' : item.type,
        startTime: Number(startTime.toFixed(2)),
        duration: item.duration || 5,
        inPoint: 0,
        sourceDuration: item.duration || 10,
        url: item.url,
        thumbnailUrl: item.thumbnail_url,
        adjustments: { ...DEFAULT_ADJUSTMENTS },
      };
      onChangeTimeline({ ...timeline, clips: [...timeline.clips, newClip] }, true);
      setSelectedClipId(newClip.id);
    },
    [timeline, onChangeTimeline]
  );

  const handleAddTextOrWatermark = (isWatermark: boolean) => {
    const newClip: TimelineClip = {
      id: `clip-txt-${crypto.randomUUID().slice(0, 8)}`,
      trackId: 'text',
      mediaId: null,
      name: isWatermark ? 'Watermark Logo' : 'Văn bản mới',
      type: 'text',
      startTime: Number(currentTime.toFixed(2)),
      duration: 5,
      inPoint: 0,
      sourceDuration: 5,
      adjustments: { ...DEFAULT_ADJUSTMENTS },
      textProps: {
        text: isWatermark ? 'TONYHOAIVU STUDIO' : 'Tiêu đề Video',
        fontFamily: 'Plus Jakarta Sans',
        fontSize: isWatermark ? 22 : 46,
        color: isWatermark ? '#00D4FF' : '#FFFFFF',
        backgroundColor: isWatermark ? 'transparent' : 'rgba(13,17,27,0.5)',
        outlineColor: '#000000',
        outlineWidth: 2,
        shadow: true,
        position: isWatermark ? 'top' : 'center',
        isWatermark,
      },
    };
    onChangeTimeline({ ...timeline, clips: [...timeline.clips, newClip] }, true);
    setSelectedClipId(newClip.id);
    setInspectorTab('text');
  };

  // Clip actions
  const handleSplitSelected = useCallback(() => {
    if (!selectedClip) return;
    if (currentTime <= selectedClip.startTime + 0.2 || currentTime >= selectedClip.startTime + selectedClip.duration - 0.2) {
      onNotify(lang === 'vi' ? 'Đặt con trỏ Playhead vào giữa clip để chia' : 'Move playhead inside the clip to split');
      return;
    }
    const leftDur = Number((currentTime - selectedClip.startTime).toFixed(2));
    const rightDur = Number((selectedClip.duration - leftDur).toFixed(2));
    const leftClip: TimelineClip = { ...selectedClip, duration: leftDur };
    const rightClip: TimelineClip = {
      ...selectedClip,
      id: `clip-${crypto.randomUUID().slice(0, 8)}`,
      startTime: Number(currentTime.toFixed(2)),
      duration: rightDur,
      inPoint: Number((selectedClip.inPoint + leftDur).toFixed(2)),
    };
    const nextClips = timeline.clips.flatMap((c) => (c.id === selectedClip.id ? [leftClip, rightClip] : [c]));
    onChangeTimeline({ ...timeline, clips: nextClips }, true);
    setSelectedClipId(rightClip.id);
  }, [selectedClip, currentTime, timeline, onChangeTimeline, lang, onNotify]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedClipId) return;
    onChangeTimeline(
      { ...timeline, clips: timeline.clips.filter((c) => c.id !== selectedClipId) },
      true
    );
    setSelectedClipId(null);
  }, [selectedClipId, timeline, onChangeTimeline]);

  const handleDuplicateSelected = useCallback(() => {
    if (!selectedClip) return;
    const copy: TimelineClip = {
      ...JSON.parse(JSON.stringify(selectedClip)),
      id: `clip-${crypto.randomUUID().slice(0, 8)}`,
      startTime: Number((selectedClip.startTime + selectedClip.duration).toFixed(2)),
    };
    onChangeTimeline({ ...timeline, clips: [...timeline.clips, copy] }, true);
    setSelectedClipId(copy.id);
  }, [selectedClip, timeline, onChangeTimeline]);

  const handleDetachAudio = () => {
    if (!selectedClip || selectedClip.type !== 'video') return;
    const detached: TimelineClip = {
      id: `clip-aud-${crypto.randomUUID().slice(0, 8)}`,
      trackId: 'audio1',
      mediaId: selectedClip.mediaId,
      name: `${selectedClip.name} (Audio)`,
      type: 'audio',
      startTime: selectedClip.startTime,
      duration: selectedClip.duration,
      inPoint: selectedClip.inPoint,
      sourceDuration: selectedClip.sourceDuration,
      url: selectedClip.url,
      adjustments: { ...DEFAULT_ADJUSTMENTS, volume: selectedClip.adjustments.volume },
    };
    const mutedVideo: TimelineClip = {
      ...selectedClip,
      adjustments: { ...selectedClip.adjustments, volume: 0 },
    };
    onChangeTimeline(
      {
        ...timeline,
        clips: [...timeline.clips.map((c) => (c.id === selectedClip.id ? mutedVideo : c)), detached],
      },
      true
    );
    onNotify(lang === 'vi' ? 'Đã tách âm thanh ra track Audio 1' : 'Detached audio to Audio 1');
  };

  // Keyboard shortcuts: Space, Ctrl+Z, Ctrl+Y, Delete, Ctrl+S, Ctrl+C, Ctrl+V
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        onUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        onRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        onSave();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        if (selectedClip) {
          setClipboardClip(JSON.parse(JSON.stringify(selectedClip)));
          onNotify(lang === 'vi' ? 'Đã sao chép clip' : 'Clip copied');
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        if (clipboardClip) {
          const pasted: TimelineClip = {
            ...JSON.parse(JSON.stringify(clipboardClip)),
            id: `clip-${crypto.randomUUID().slice(0, 8)}`,
            startTime: Number(currentTime.toFixed(2)),
          };
          onChangeTimeline({ ...timeline, clips: [...timeline.clips, pasted] }, true);
          setSelectedClipId(pasted.id);
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        handleDeleteSelected();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onUndo, onRedo, onSave, selectedClip, clipboardClip, currentTime, timeline, onChangeTimeline, handleDeleteSelected, lang, onNotify]);

  const updateSelectedClip = (updater: (clip: TimelineClip) => TimelineClip, commit = false) => {
    if (!selectedClipId) return;
    onChangeTimeline(
      {
        ...timeline,
        clips: timeline.clips.map((c) => (c.id === selectedClipId ? updater(c) : c)),
      },
      commit
    );
  };

  // Dragging & Trimming clips on Timeline
  const startClipDrag = (
    e: React.MouseEvent,
    clip: TimelineClip,
    mode: 'move' | 'trim-left' | 'trim-right'
  ) => {
    e.stopPropagation();
    setSelectedClipId(clip.id);
    const track = timeline.tracks.find((tr) => tr.id === clip.trackId);
    if (track?.locked) return;

    const startX = e.clientX;
    const origStart = clip.startTime;
    const origDur = clip.duration;
    const origIn = clip.inPoint;

    const onMove = (ev: MouseEvent) => {
      const dxSec = (ev.clientX - startX) / pxPerSec;
      let nextStart = origStart;
      let nextDur = origDur;
      let nextIn = origIn;

      if (mode === 'move') {
        nextStart = Math.max(0, origStart + dxSec);
        if (snapEnabled && Math.abs(nextStart - currentTime) < 0.25) {
          nextStart = currentTime;
        }
      } else if (mode === 'trim-right') {
        nextDur = Math.max(0.4, origDur + dxSec);
      } else if (mode === 'trim-left') {
        const delta = Math.min(origDur - 0.4, Math.max(-origStart, dxSec));
        nextStart = origStart + delta;
        nextDur = origDur - delta;
        nextIn = Math.max(0, origIn + delta);
      }

      onChangeTimeline(
        {
          ...timeline,
          clips: timeline.clips.map((c) =>
            c.id === clip.id
              ? {
                  ...c,
                  startTime: Number(nextStart.toFixed(2)),
                  duration: Number(nextDur.toFixed(2)),
                  inPoint: Number(nextIn.toFixed(2)),
                }
              : c
          ),
        },
        false
      );
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      onChangeTimeline({ ...timeline }, true);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const formatTimecode = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const ds = Math.floor((sec % 1) * 10);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${ds}`;
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#0D111B] select-none">
      {/* Upper 3-Column Editor Workspace */}
      <div className="flex-1 flex min-h-0 border-b border-[#28364B]">
        {/* Left: Media & Elements */}
        <div className="w-[300px] xl:w-[330px] shrink-0 border-r border-[#28364B] bg-[#141B29] flex flex-col min-h-0">
          <div className="flex border-b border-[#28364B] p-1.5 gap-1">
            <button
              onClick={() => setLeftTab('media')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md ${
                leftTab === 'media' ? 'bg-[#192337] text-white' : 'text-[#A4B1C4] hover:text-white'
              }`}
            >
              {t.media}
            </button>
            <button
              onClick={() => setLeftTab('elements')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md ${
                leftTab === 'elements' ? 'bg-[#192337] text-white' : 'text-[#A4B1C4] hover:text-white'
              }`}
            >
              {lang === 'vi' ? 'Chữ & Logo' : 'Text & Logo'}
            </button>
          </div>

          {leftTab === 'media' ? (
            <MediaLibraryPanel
              lang={lang}
              mediaItems={mediaItems}
              compact
              onRefreshMedia={onRefreshMedia}
              onAddToTimeline={(item) => handleAddMediaToTimeline(item)}
              onNotify={onNotify}
            />
          ) : (
            <div className="p-4 space-y-3 overflow-y-auto">
              <button
                onClick={() => handleAddTextOrWatermark(false)}
                className="w-full flex items-center gap-3 p-3 rounded-lg bg-[#192337] hover:bg-[#22304A] border border-[#28364B] text-left"
              >
                <Type className="w-4 h-4 text-[#00D4FF]" />
                <div>
                  <div className="text-xs font-semibold text-white">
                    {lang === 'vi' ? 'Chèn Tiêu đề / Văn bản' : 'Insert Title / Text'}
                  </div>
                  <div className="text-[11px] text-[#A4B1C4]">Track Text</div>
                </div>
              </button>
              <button
                onClick={() => handleAddTextOrWatermark(true)}
                className="w-full flex items-center gap-3 p-3 rounded-lg bg-[#192337] hover:bg-[#22304A] border border-[#28364B] text-left"
              >
                <Stamp className="w-4 h-4 text-[#168BFF]" />
                <div>
                  <div className="text-xs font-semibold text-white">
                    {lang === 'vi' ? 'Chèn Watermark thương hiệu' : 'Insert Brand Watermark'}
                  </div>
                  <div className="text-[11px] text-[#A4B1C4]">TONYHOAIVU STUDIO</div>
                </div>
              </button>
              <div className="pt-2 border-t border-[#28364B] text-xs text-[#A4B1C4]">
                {lang === 'vi'
                  ? 'Mẹo: Bạn có thể kéo thả ảnh/video từ Media vào bất kỳ Track nào như Overlay để chèn Logo góc màn hình.'
                  : 'Tip: Drag any image onto the Overlay track to place a picture-in-picture logo.'}
              </div>
            </div>
          )}
        </div>

        {/* Center: Live Canvas Preview Engine */}
        <div ref={previewWrapperRef} className="flex-1 flex flex-col min-w-0 bg-[#0D111B]">
          <div className="flex-1 flex items-center justify-center p-4 min-h-0 overflow-hidden">
            <canvas
              ref={canvasRef}
              className="max-w-full max-h-full rounded-lg border border-[#28364B] bg-[#0D111B] shadow-2xl object-contain"
            />
          </div>

          {/* Preview Transport Bar */}
          <div className="h-12 shrink-0 px-4 bg-[#141B29] border-t border-[#28364B] flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentTime((p) => Math.max(0, p - 1))}
                className="p-1.5 text-[#A4B1C4] hover:text-white rounded hover:bg-[#192337]"
                title="-1s"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                onClick={() => setIsPlaying((p) => !p)}
                className="w-8 h-8 flex items-center justify-center rounded-full bg-[#168BFF] hover:bg-[#168BFF]/90 text-white"
                title="Space"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>
              <button
                onClick={() => setCurrentTime((p) => Math.min(totalDuration, p + 1))}
                className="p-1.5 text-[#A4B1C4] hover:text-white rounded hover:bg-[#192337]"
                title="+1s"
              >
                <SkipForward className="w-4 h-4" />
              </button>
              <span className="ml-2 text-xs font-mono-tabular text-white">
                {formatTimecode(currentTime)}{' '}
                <span className="text-[#A4B1C4]">/ {formatTimecode(totalDuration)}</span>
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-[#A4B1C4]" />
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={masterVolume}
                  onChange={(e) => setMasterVolume(Number(e.target.value))}
                  className="w-20 studio-range"
                />
              </div>

              <select
                value={project.aspect_ratio}
                onChange={(e) => onChangeAspectRatio(e.target.value as AspectRatio)}
                className="px-2 py-1 text-xs bg-[#192337] border border-[#28364B] rounded text-white font-mono-tabular"
              >
                <option value="16:9">16:9</option>
                <option value="9:16">9:16</option>
                <option value="1:1">1:1</option>
                <option value="4:5">4:5</option>
              </select>

              <button
                onClick={() => previewWrapperRef.current?.requestFullscreen?.()}
                className="p-1.5 text-[#A4B1C4] hover:text-white rounded hover:bg-[#192337]"
                title={t.fullscreen}
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Inspector Panel */}
        <div className="w-[300px] xl:w-[320px] shrink-0 border-l border-[#28364B] bg-[#141B29] flex flex-col min-h-0">
          <div className="px-3 py-2.5 border-b border-[#28364B] flex items-center justify-between">
            <span className="text-xs font-semibold text-white">{t.inspector}</span>
            {selectedClip && (
              <span className="text-[11px] text-[#00D4FF] truncate max-w-[140px]">{selectedClip.name}</span>
            )}
          </div>

          {!selectedClip ? (
            <div className="flex-1 flex items-center justify-center p-6 text-center text-xs text-[#A4B1C4]">
              {lang === 'vi'
                ? 'Chọn một clip trên Timeline để chỉnh màu sắc, cắt cúp, âm lượng và chuyển cảnh.'
                : 'Select a clip on the Timeline to adjust color, crop, audio, and transitions.'}
            </div>
          ) : (
            <>
              <div className="flex border-b border-[#28364B] p-1 gap-1 text-[11px]">
                {(['color', 'transform', 'audio', 'text'] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setInspectorTab(tab)}
                    className={`flex-1 py-1.5 rounded font-medium capitalize ${
                      inspectorTab === tab ? 'bg-[#192337] text-white' : 'text-[#A4B1C4] hover:text-white'
                    }`}
                  >
                    {tab === 'color'
                      ? lang === 'vi'
                        ? 'Màu & FX'
                        : 'Color'
                      : tab === 'transform'
                      ? lang === 'vi'
                        ? 'Khung hình'
                        : 'Transform'
                      : tab === 'audio'
                      ? lang === 'vi'
                        ? 'Âm & Tốc độ'
                        : 'Audio'
                      : 'Text'}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 text-xs">
                {inspectorTab === 'color' && (
                  <>
                    <div>
                      <label className="block text-[#A4B1C4] mb-1">{t.colorPreset}</label>
                      <select
                        value={selectedClip.adjustments.colorPreset}
                        onChange={(e) =>
                          updateSelectedClip(
                            (c) => ({
                              ...c,
                              adjustments: {
                                ...c.adjustments,
                                colorPreset: e.target.value as ClipAdjustments['colorPreset'],
                              },
                            }),
                            true
                          )
                        }
                        className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white"
                      >
                        <option value="none">Original</option>
                        <option value="cinematic">Cinematic</option>
                        <option value="buddhist_gold">Buddhist Warm Gold</option>
                        <option value="warm">Warm Sunset</option>
                        <option value="cool">Cool Slate</option>
                        <option value="bw">Black & White</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[#A4B1C4] mb-1">{t.motionPreset}</label>
                      <select
                        value={selectedClip.adjustments.transitionIn}
                        onChange={(e) =>
                          updateSelectedClip(
                            (c) => ({
                              ...c,
                              adjustments: {
                                ...c.adjustments,
                                transitionIn: e.target.value as ClipAdjustments['transitionIn'],
                              },
                            }),
                            true
                          )
                        }
                        className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white"
                      >
                        <option value="none">None</option>
                        <option value="fade">Fade</option>
                        <option value="ken_burns">Ken Burns</option>
                        <option value="zoom_in">Zoom In</option>
                        <option value="zoom_out">Zoom Out</option>
                        <option value="pan_left">Pan Left</option>
                        <option value="pan_right">Pan Right</option>
                      </select>
                    </div>

                    {(
                      [
                        ['brightness', t.brightness, -100, 100],
                        ['contrast', t.contrast, -100, 100],
                        ['saturation', t.saturation, -100, 100],
                        ['exposure', t.exposure, -100, 100],
                        ['blur', t.blur, 0, 20],
                        ['sharpen', t.sharpen, 0, 10],
                      ] as const
                    ).map(([field, label, min, max]) => (
                      <div key={field}>
                        <div className="flex justify-between text-[#A4B1C4] mb-1">
                          <span>{label}</span>
                          <span className="font-mono-tabular text-white">{selectedClip.adjustments[field]}</span>
                        </div>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          value={selectedClip.adjustments[field]}
                          onChange={(e) =>
                            updateSelectedClip((c) => ({
                              ...c,
                              adjustments: { ...c.adjustments, [field]: Number(e.target.value) },
                            }))
                          }
                          className="w-full studio-range"
                        />
                      </div>
                    ))}
                  </>
                )}

                {inspectorTab === 'transform' && (
                  <>
                    {(
                      [
                        ['opacity', t.opacity, 0, 100],
                        ['scale', t.scale, 20, 250],
                        ['rotate', t.rotate, -180, 180],
                        ['posX', 'X (%)', -100, 100],
                        ['posY', 'Y (%)', -100, 100],
                        ['cropTop', 'Crop Top %', 0, 40],
                        ['cropBottom', 'Crop Bottom %', 0, 40],
                        ['cropLeft', 'Crop Left %', 0, 40],
                        ['cropRight', 'Crop Right %', 0, 40],
                      ] as const
                    ).map(([field, label, min, max]) => (
                      <div key={field}>
                        <div className="flex justify-between text-[#A4B1C4] mb-1">
                          <span>{label}</span>
                          <span className="font-mono-tabular text-white">{selectedClip.adjustments[field]}</span>
                        </div>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          value={selectedClip.adjustments[field]}
                          onChange={(e) =>
                            updateSelectedClip((c) => ({
                              ...c,
                              adjustments: { ...c.adjustments, [field]: Number(e.target.value) },
                            }))
                          }
                          className="w-full studio-range"
                        />
                      </div>
                    ))}
                  </>
                )}

                {inspectorTab === 'audio' && (
                  <>
                    <div>
                      <div className="flex justify-between text-[#A4B1C4] mb-1">
                        <span>{t.volume} (%)</span>
                        <span className="font-mono-tabular text-white">{selectedClip.adjustments.volume}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={200}
                        value={selectedClip.adjustments.volume}
                        onChange={(e) =>
                          updateSelectedClip((c) => ({
                            ...c,
                            adjustments: { ...c.adjustments, volume: Number(e.target.value) },
                          }))
                        }
                        className="w-full studio-range"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-[#A4B1C4] mb-1">
                        <span>{t.speed} (x)</span>
                        <span className="font-mono-tabular text-white">{selectedClip.adjustments.speed}x</span>
                      </div>
                      <input
                        type="range"
                        min={0.25}
                        max={4}
                        step={0.05}
                        value={selectedClip.adjustments.speed}
                        onChange={(e) =>
                          updateSelectedClip((c) => ({
                            ...c,
                            adjustments: { ...c.adjustments, speed: Number(e.target.value) },
                          }))
                        }
                        className="w-full studio-range"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[#A4B1C4] mb-1">{t.fadeIn}</label>
                        <input
                          type="number"
                          min={0}
                          max={10}
                          step={0.1}
                          value={selectedClip.adjustments.fadeIn}
                          onChange={(e) =>
                            updateSelectedClip((c) => ({
                              ...c,
                              adjustments: { ...c.adjustments, fadeIn: Number(e.target.value) },
                            }))
                          }
                          className="w-full px-2 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white font-mono-tabular"
                        />
                      </div>
                      <div>
                        <label className="block text-[#A4B1C4] mb-1">{t.fadeOut}</label>
                        <input
                          type="number"
                          min={0}
                          max={10}
                          step={0.1}
                          value={selectedClip.adjustments.fadeOut}
                          onChange={(e) =>
                            updateSelectedClip((c) => ({
                              ...c,
                              adjustments: { ...c.adjustments, fadeOut: Number(e.target.value) },
                            }))
                          }
                          className="w-full px-2 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white font-mono-tabular"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[#A4B1C4] mb-1">
                        {lang === 'vi' ? 'Thời lượng Clip (giây)' : 'Clip Duration (s)'}
                      </label>
                      <input
                        type="number"
                        min={0.4}
                        max={600}
                        step={0.2}
                        value={selectedClip.duration}
                        onChange={(e) =>
                          updateSelectedClip((c) => ({ ...c, duration: Math.max(0.4, Number(e.target.value)) }), true)
                        }
                        className="w-full px-2 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white font-mono-tabular"
                      />
                    </div>

                    {selectedClip.type === 'video' && (
                      <button
                        onClick={handleDetachAudio}
                        className="w-full py-2 px-3 bg-[#192337] hover:bg-[#22304A] border border-[#28364B] text-[#00D4FF] rounded-lg font-medium flex items-center justify-center gap-2"
                      >
                        <Scissors className="w-3.5 h-3.5" />
                        <span>{t.detachAudio}</span>
                      </button>
                    )}
                  </>
                )}

                {inspectorTab === 'text' && (
                  <>
                    {selectedClip.type !== 'text' || !selectedClip.textProps ? (
                      <p className="text-[#A4B1C4]">
                        {lang === 'vi'
                          ? 'Chỉ áp dụng cho clip văn bản / watermark trên track Text.'
                          : 'Select a Text or Watermark clip to edit typography.'}
                      </p>
                    ) : (
                      <div className="space-y-3">
                        <div>
                          <label className="block text-[#A4B1C4] mb-1">Nội dung</label>
                          <textarea
                            rows={2}
                            value={selectedClip.textProps.text}
                            onChange={(e) =>
                              updateSelectedClip((c) => ({
                                ...c,
                                textProps: { ...c.textProps!, text: e.target.value },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[#A4B1C4] mb-1">Cỡ chữ</label>
                            <input
                              type="number"
                              min={14}
                              max={120}
                              value={selectedClip.textProps.fontSize}
                              onChange={(e) =>
                                updateSelectedClip((c) => ({
                                  ...c,
                                  textProps: { ...c.textProps!, fontSize: Number(e.target.value) },
                                }))
                              }
                              className="w-full px-2 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[#A4B1C4] mb-1">Màu chữ</label>
                            <input
                              type="color"
                              value={selectedClip.textProps.color}
                              onChange={(e) =>
                                updateSelectedClip((c) => ({
                                  ...c,
                                  textProps: { ...c.textProps!, color: e.target.value },
                                }))
                              }
                              className="w-full h-8 bg-[#0D111B] border border-[#28364B] rounded"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[#A4B1C4] mb-1">Vị trí</label>
                          <select
                            value={selectedClip.textProps.position}
                            onChange={(e) =>
                              updateSelectedClip((c) => ({
                                ...c,
                                textProps: {
                                  ...c.textProps!,
                                  position: e.target.value as 'top' | 'center' | 'bottom',
                                },
                              }))
                            }
                            className="w-full px-2 py-1.5 bg-[#0D111B] border border-[#28364B] rounded text-white"
                          >
                            <option value="top">Top</option>
                            <option value="center">Center</option>
                            <option value="bottom">Bottom</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Bottom: 9-Track Timeline Engine */}
      <div className="h-[310px] shrink-0 bg-[#141B29] flex flex-col">
        {/* Timeline Toolbar */}
        <div className="h-10 shrink-0 px-3 border-b border-[#28364B] flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5">
            <button
              onClick={onUndo}
              disabled={!canUndo}
              className="p-1.5 rounded text-[#A4B1C4] hover:text-white hover:bg-[#192337] disabled:opacity-30"
              title={`${t.undo} (Ctrl+Z)`}
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              onClick={onRedo}
              disabled={!canRedo}
              className="p-1.5 rounded text-[#A4B1C4] hover:text-white hover:bg-[#192337] disabled:opacity-30"
              title={`${t.redo} (Ctrl+Y)`}
            >
              <Redo2 className="w-4 h-4" />
            </button>

            <div className="w-px h-4 bg-[#28364B] mx-1" />

            <button
              onClick={handleSplitSelected}
              disabled={!selectedClip}
              className="flex items-center gap-1 px-2.5 py-1 text-xs rounded bg-[#192337] hover:bg-[#22304A] text-white disabled:opacity-30"
            >
              <SplitSquareHorizontal className="w-3.5 h-3.5 text-[#00D4FF]" />
              <span>{t.split}</span>
            </button>

            <button
              onClick={handleDuplicateSelected}
              disabled={!selectedClip}
              className="p-1.5 rounded text-[#A4B1C4] hover:text-white hover:bg-[#192337] disabled:opacity-30"
              title={t.duplicate}
            >
              <Copy className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => {
                if (clipboardClip) {
                  const pasted: TimelineClip = {
                    ...JSON.parse(JSON.stringify(clipboardClip)),
                    id: `clip-${crypto.randomUUID().slice(0, 8)}`,
                    startTime: Number(currentTime.toFixed(2)),
                  };
                  onChangeTimeline({ ...timeline, clips: [...timeline.clips, pasted] }, true);
                }
              }}
              disabled={!clipboardClip}
              className="p-1.5 rounded text-[#A4B1C4] hover:text-white hover:bg-[#192337] disabled:opacity-30"
              title="Ctrl+V"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={handleDeleteSelected}
              disabled={!selectedClip}
              className="p-1.5 rounded text-[#A4B1C4] hover:text-rose-400 hover:bg-[#192337] disabled:opacity-30"
              title={`${t.delete} (Del)`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setSnapEnabled((s) => !s)}
              className={`flex items-center gap-1 px-2.5 py-1 text-xs rounded border ${
                snapEnabled
                  ? 'bg-[#168BFF]/20 border-[#168BFF] text-[#00D4FF]'
                  : 'bg-[#192337] border-[#28364B] text-[#A4B1C4]'
              }`}
            >
              <Magnet className="w-3.5 h-3.5" />
              <span>{t.snap}</span>
            </button>

            <div className="flex items-center gap-1.5">
              <button onClick={() => setPxPerSec((z) => Math.max(12, z - 8))} className="text-[#A4B1C4] hover:text-white">
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={12}
                max={90}
                value={pxPerSec}
                onChange={(e) => setPxPerSec(Number(e.target.value))}
                className="w-24 studio-range"
              />
              <button onClick={() => setPxPerSec((z) => Math.min(90, z + 8))} className="text-[#A4B1C4] hover:text-white">
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Track Headers + Timeline Scroll Grid */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Track Headers */}
          <div className="w-36 shrink-0 border-r border-[#28364B] bg-[#141B29] overflow-y-hidden">
            <div className="h-6 border-b border-[#28364B] px-2 flex items-center text-[10px] font-mono-tabular text-[#A4B1C4]">
              TRACKS (9)
            </div>
            {timeline.tracks.map((tr) => (
              <div
                key={tr.id}
                className="h-7 border-b border-[#28364B]/60 px-2 flex items-center justify-between text-[11px]"
              >
                <span className="text-white font-medium truncate">{tr.label}</span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() =>
                      onChangeTimeline({
                        ...timeline,
                        tracks: timeline.tracks.map((x) => (x.id === tr.id ? { ...x, muted: !x.muted } : x)),
                      })
                    }
                    className={`p-0.5 ${tr.muted ? 'text-rose-400' : 'text-[#A4B1C4] hover:text-white'}`}
                    title="Mute"
                  >
                    {tr.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                  </button>
                  <button
                    onClick={() =>
                      onChangeTimeline({
                        ...timeline,
                        tracks: timeline.tracks.map((x) => (x.id === tr.id ? { ...x, hidden: !x.hidden } : x)),
                      })
                    }
                    className={`p-0.5 ${tr.hidden ? 'text-amber-400' : 'text-[#A4B1C4] hover:text-white'}`}
                    title="Toggle visibility"
                  >
                    {tr.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  </button>
                  <button
                    onClick={() =>
                      onChangeTimeline({
                        ...timeline,
                        tracks: timeline.tracks.map((x) => (x.id === tr.id ? { ...x, locked: !x.locked } : x)),
                      })
                    }
                    className={`p-0.5 ${tr.locked ? 'text-[#00D4FF]' : 'text-[#A4B1C4] hover:text-white'}`}
                    title="Lock"
                  >
                    {tr.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Scrollable Time Canvas */}
          <div ref={timelineScrollRef} className="flex-1 overflow-auto relative bg-[#0D111B]">
            <div style={{ width: `${Math.max(900, totalDuration * pxPerSec)}px` }} className="relative">
              {/* Time Ruler */}
              <div
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const sec = Math.max(0, (e.clientX - rect.left) / pxPerSec);
                  setCurrentTime(Number(sec.toFixed(2)));
                }}
                className="h-6 border-b border-[#28364B] bg-[#141B29] relative cursor-pointer"
              >
                {Array.from({ length: Math.ceil(totalDuration) + 1 }).map((_, sec) => (
                  <div
                    key={sec}
                    style={{ left: `${sec * pxPerSec}px` }}
                    className="absolute top-0 bottom-0 border-l border-[#28364B] pl-1 text-[10px] font-mono-tabular text-[#A4B1C4]"
                  >
                    {sec % 2 === 0 ? `${sec}s` : ''}
                  </div>
                ))}
              </div>

              {/* Track Lanes */}
              {timeline.tracks.map((tr) => {
                const trackClips = timeline.clips.filter((c) => c.trackId === tr.id);
                const isSubTrack = tr.id === 'subtitle';
                return (
                  <div
                    key={tr.id}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const raw = e.dataTransfer.getData('application/x-tony-media');
                      if (!raw) return;
                      const item = JSON.parse(raw) as MediaItem;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const dropSec = Math.max(0, (e.clientX - rect.left) / pxPerSec);
                      handleAddMediaToTimeline(item, tr.id, dropSec);
                    }}
                    className="h-7 border-b border-[#28364B]/50 relative bg-[#0D111B] hover:bg-[#141B29]/50"
                  >
                    {trackClips.map((clip) => {
                      const isSel = clip.id === selectedClipId;
                      const clipColor =
                        clip.type === 'audio'
                          ? 'bg-emerald-700/70 border-emerald-400/60'
                          : clip.type === 'text'
                          ? 'bg-amber-700/70 border-amber-400/60'
                          : 'bg-[#168BFF]/55 border-[#00D4FF]/70';
                      return (
                        <div
                          key={clip.id}
                          onMouseDown={(e) => startClipDrag(e, clip, 'move')}
                          style={{
                            left: `${clip.startTime * pxPerSec}px`,
                            width: `${Math.max(18, clip.duration * pxPerSec)}px`,
                          }}
                          className={`absolute top-0.5 bottom-0.5 rounded border px-1.5 flex items-center justify-between cursor-grab active:cursor-grabbing overflow-hidden ${clipColor} ${
                            isSel ? 'ring-2 ring-[#00D4FF]' : ''
                          }`}
                        >
                          <div
                            onMouseDown={(e) => startClipDrag(e, clip, 'trim-left')}
                            className="w-1.5 h-full cursor-ew-resize shrink-0 hover:bg-white/40"
                          />
                          <span className="text-[10px] font-medium text-white truncate px-1">{clip.name}</span>
                          <div
                            onMouseDown={(e) => startClipDrag(e, clip, 'trim-right')}
                            className="w-1.5 h-full cursor-ew-resize shrink-0 hover:bg-white/40"
                          />
                        </div>
                      );
                    })}

                    {isSubTrack &&
                      timeline.subtitles.map((sub) => (
                        <div
                          key={sub.id}
                          style={{
                            left: `${sub.startTime * pxPerSec}px`,
                            width: `${Math.max(20, (sub.endTime - sub.startTime) * pxPerSec)}px`,
                          }}
                          className="absolute top-0.5 bottom-0.5 rounded bg-[#192337] border border-[#00D4FF]/40 px-1.5 flex items-center text-[10px] text-[#00D4FF] truncate"
                          title={sub.text}
                        >
                          {sub.text}
                        </div>
                      ))}
                  </div>
                );
              })}

              {/* Playhead Needle */}
              <div
                style={{ left: `${currentTime * pxPerSec}px` }}
                className="absolute top-0 bottom-0 w-0.5 bg-[#00D4FF] pointer-events-none z-20"
              >
                <div className="w-2.5 h-2.5 bg-[#00D4FF] rotate-45 -ml-[4px] -mt-1" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
