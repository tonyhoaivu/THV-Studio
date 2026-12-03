# TONYHOAIVU STUDIO
**All-in-One Professional Video Editor & Offline AI Creator**  
Phát triển bởi: **Tony Hoài Vũ**

---

## 1. Kiến trúc & Thư mục

- `/server.ts` — Express full-stack server + Vite middleware + Static media/export routes
- `/server/db.ts` — Cơ sở dữ liệu **SQLite (`node:sqlite`)** lưu dự án, thư viện media, lịch sử export, danh sách model AI, cài đặt và báo cáo QA
- `/server/ffmpegEngine.ts` — Bộ máy xử lý **FFmpeg / FFprobe** thực tế: kiểm tra file, tạo thumbnail, Photo-to-Video, Audio Studio, và Render Timeline đa lớp ra MP4 (H.264/H.265) & MOV
- `/server/system.ts` — Kiểm tra phần cứng thực tế (CPU, RAM, NVIDIA GPU VRAM, FFmpeg, Python, Piper, eSpeak NG, Whisper, ComfyUI, Ollama)
- `/server/qaRunner.ts` — Bộ kiểm thử tự động 12 bước (`TEST 01` – `TEST 12`)
- `/src/modules/` — Các module giao diện chuyên biệt:
  - `DashboardView.tsx`, `MediaLibraryPanel.tsx`, `VideoEditorView.tsx`
  - `AudioStudioView.tsx`, `AIVoiceStudioView.tsx`, `AIImageStudioView.tsx`, `AIVideoStudioView.tsx`
  - `SubtitleStudioView.tsx`, `AutoVideoCreatorView.tsx`, `ExportEngineView.tsx`
  - `AIModelManagerView.tsx`, `SettingsView.tsx`, `QADiagnosticsView.tsx`
- `/electron/main.cjs` & `/electron/preload.cjs` — Vỏ ứng dụng Desktop Windows 10/11 (Electron)

---

## 2. Hướng dẫn cài đặt & Chạy Offline (Windows 10/11 & Linux)

### Yêu cầu hệ thống
- **Node.js 22+** (hỗ trợ sẵn `node:sqlite`)
- **FFmpeg & FFprobe** (đã cài trên hệ thống hoặc trong `PATH`)
- *(Tùy chọn cho AI Local)*: Python 3.10+, Piper TTS, eSpeak NG, Faster-Whisper, ComfyUI (`127.0.0.1:8188`), Ollama (`127.0.0.1:11434`)

### Cài đặt & Khởi chạy
```bash
npm install
npm run dev
```
Mở trình duyệt tại `http://localhost:3000` hoặc chạy dưới dạng Desktop app với Electron:
```bash
npm install -D electron electron-builder
npx electron electron/main.cjs
```

### Đóng gói Windows `.exe`
1. Chạy `npm run build` để build giao diện React vào `dist/`.
2. Thêm cấu hình `electron-builder` (target `nsis` cho Windows x64) và chạy `npx electron-builder --win`.

---

## 3. Hướng dẫn cài đặt AI Model Offline (Không cần API Key)

Phần mềm **không tự động tải model nặng** khi chưa có sự đồng ý và **không giả lập AI** khi model chưa cài:
- **AI Voice (Tiếng Việt)**: Cài `pip install piper-tts` và tải model `vi_VN-vais1000-medium.onnx` đặt vào `data/models/tts/`.
- **AI Image / AI Video**: Cài **ComfyUI Local** chạy tại `http://127.0.0.1:8188` cùng checkpoint SDXL / Wan 2.1 / SVD trên GPU NVIDIA (>= 8GB VRAM).
- **Chế độ không cần GPU / Model**: `Video Editor`, `Audio Studio`, `Subtitle Studio`, `Photo-to-Video (FFmpeg)`, `One Click Video (Template / User Script)` và `Export Engine` hoạt động **100% Offline** ngay lập tức.

---

## 4. Phím tắt Video Editor

- `Space`: Phát / Tạm dừng Preview
- `Ctrl + Z`: Hoàn tác (Undo)
- `Ctrl + Y`: Làm lại (Redo)
- `Ctrl + C` / `Ctrl + V`: Sao chép / Dán clip
- `Delete`: Xóa clip đang chọn
- `Ctrl + S`: Lưu dự án vào SQLite
