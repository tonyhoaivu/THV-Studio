import { useEffect, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Download, Play, XCircle } from 'lucide-react';
import type { QAReport, StudioLanguage, SystemDiagnostics } from '../types/studio';
import { translations } from '../i18n/translations';
import { api } from '../api/client';

interface QADiagnosticsViewProps {
  lang: StudioLanguage;
  diagnostics: SystemDiagnostics | null;
  onNotify: (msg: string) => void;
}

export function QADiagnosticsView({ lang, diagnostics, onNotify }: QADiagnosticsViewProps) {
  const t = translations[lang];
  const [reports, setReports] = useState<QAReport[]>([]);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    api.getQAReports().then(setReports).catch(() => undefined);
  }, []);

  const latest = reports[0] || null;

  const handleRunAll = async () => {
    setRunning(true);
    try {
      const report = await api.runQASuite();
      setReports((prev) => [report, ...prev]);
      onNotify(
        lang === 'vi'
          ? `Hoàn thành 12 bài kiểm thử QA (${report.overall_status})`
          : `Completed 12 QA tests (${report.overall_status})`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'QA suite error');
    } finally {
      setRunning(false);
    }
  };

  const handleExportReport = () => {
    if (!latest) return;
    const mdLines = [
      '# TONYHOAIVU STUDIO — TEST REPORT',
      `Run At: ${latest.run_at}`,
      `Overall Status: ${latest.overall_status}`,
      '',
      '| Test | Name | Status | Error | Root Cause | Fix | Verification | Duration |',
      '| --- | --- | --- | --- | --- | --- | --- | --- |',
      ...latest.results.map(
        (r) =>
          `| ${r.code} | ${r.name} | ${r.status} | ${r.errorDetected || '-'} | ${r.rootCause || '-'} | ${
            r.fixApplied || '-'
          } | ${r.verificationDetail} | ${r.durationMs}ms |`
      ),
    ];
    const blob = new Blob([mdLines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TONYHOAIVU_TEST_REPORT_${latest.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0D111B] p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#28364B]">
        <div>
          <h1 className="text-xl font-bold text-white">Test & Diagnostics — Kiểm thử tự động (TEST 01 – TEST 12)</h1>
          <p className="text-xs text-[#A4B1C4] mt-1">
            {lang === 'vi'
              ? 'Thực thi kiểm thử thực tế trên SQLite, Media FFprobe, Render MP4, bảo mật đường dẫn và trạng thái AI Local.'
              : 'Runs live assertions on SQLite, FFprobe, real MP4 export, path confinement, and local AI model states.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {latest && (
            <button
              onClick={handleExportReport}
              className="px-3.5 py-2 text-xs font-medium bg-[#192337] hover:bg-[#22304A] border border-[#28364B] text-[#00D4FF] rounded-lg flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.exportReport}</span>
            </button>
          )}
          <button
            onClick={handleRunAll}
            disabled={running}
            className="px-4 py-2 text-xs font-semibold bg-[#168BFF] hover:bg-[#168BFF]/90 text-white rounded-lg flex items-center gap-2 disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{running ? 'Running Tests...' : t.runAllTests}</span>
          </button>
        </div>
      </div>

      {/* System Diagnostics Summary */}
      {diagnostics && (
        <div className="p-4 rounded-xl bg-[#141B29] border border-[#28364B] grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          <div>
            <div className="text-[#A4B1C4]">OS / Arch</div>
            <div className="text-white font-mono-tabular mt-1">{diagnostics.platform} ({diagnostics.arch})</div>
          </div>
          <div>
            <div className="text-[#A4B1C4]">FFmpeg / FFprobe</div>
            <div className="text-white font-mono-tabular mt-1">
              {diagnostics.ffmpegAvailable ? 'Available' : 'Missing'} · {diagnostics.ffprobeAvailable ? 'OK' : 'Missing'}
            </div>
          </div>
          <div>
            <div className="text-[#A4B1C4]">Python / TTS / Whisper</div>
            <div className="text-white font-mono-tabular mt-1">
              Py={diagnostics.pythonAvailable ? 'OK' : 'No'} · Piper={diagnostics.piperAvailable ? 'OK' : 'No'} · Whisper=
              {diagnostics.whisperAvailable ? 'OK' : 'No'}
            </div>
          </div>
          <div>
            <div className="text-[#A4B1C4]">SQLite DB</div>
            <div className="text-white font-mono-tabular mt-1 truncate" title={diagnostics.sqlitePath}>
              {diagnostics.sqlitePath}
            </div>
          </div>
        </div>
      )}

      {/* Latest Test Report */}
      {!latest ? (
        <div className="p-10 rounded-xl bg-[#141B29] border border-[#28364B] text-center space-y-3">
          <Activity className="w-8 h-8 text-[#00D4FF] mx-auto" />
          <p className="text-sm text-[#A4B1C4]">
            {lang === 'vi'
              ? 'Nhấn "Chạy toàn bộ 12 bài Test QA" để kiểm tra toàn diện hệ thống và xuất TEST REPORT.'
              : 'Click "Run All 12 QA Tests" to verify all modules and generate a TEST REPORT.'}
          </p>
        </div>
      ) : (
        <div className="bg-[#141B29] border border-[#28364B] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#28364B] flex items-center justify-between text-xs">
            <span className="font-semibold text-white">
              Report {latest.id} · {new Date(latest.run_at).toLocaleString()}
            </span>
            <span className="font-mono-tabular font-semibold text-[#00D4FF]">
              OVERALL: {latest.overall_status}
            </span>
          </div>

          <div className="divide-y divide-[#28364B]">
            {latest.results.map((r) => (
              <div key={r.id} className="p-4 flex flex-col md:flex-row md:items-start justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-semibold text-white">
                    {r.status === 'PASS' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : r.status === 'WARN' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    )}
                    <span className="font-mono-tabular text-[#00D4FF]">{r.code}</span>
                    <span>{r.name}</span>
                  </div>
                  <div className="text-[#A4B1C4] pl-6">{r.verificationDetail}</div>
                  {r.errorDetected && (
                    <div className="text-amber-300 pl-6">
                      Note/Error: {r.errorDetected}
                      {r.fixApplied ? ` · Safeguard: ${r.fixApplied}` : ''}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0 pl-6 md:pl-0 font-mono-tabular">
                  <span className="text-[#A4B1C4]">{r.durationMs}ms</span>
                  <span
                    className={`font-semibold ${
                      r.status === 'PASS'
                        ? 'text-emerald-400'
                        : r.status === 'WARN'
                        ? 'text-amber-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
