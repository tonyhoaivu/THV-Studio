import { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Database, Film } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { StudioLanguage, SystemDiagnostics } from '../types/studio';
import { translations } from '../i18n/translations';

interface SplashScreenProps {
  lang: StudioLanguage;
  diagnostics: SystemDiagnostics | null;
  onComplete: () => void;
}

export function SplashScreen({ lang, diagnostics, onComplete }: SplashScreenProps) {
  const t = translations[lang];
  const [progress, setProgress] = useState(25);

  useEffect(() => {
    const t1 = setTimeout(() => setProgress(65), 250);
    const t2 = setTimeout(() => setProgress(100), 650);
    const t3 = setTimeout(() => onComplete(), 1100);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [onComplete]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D111B] px-6">
      <div className="w-full max-w-lg border border-[#28364B] bg-[#141B29] rounded-xl p-8 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <BrandLogo />
          <span className="text-xs font-mono-tabular text-[#A4B1C4]">{t.developer}</span>
        </div>

        <h1 className="text-xl font-semibold text-white mb-2 text-balance">{t.appName}</h1>
        <p className="text-sm text-[#A4B1C4] mb-6">{t.splashSubtitle}</p>

        <div className="space-y-3 mb-6 text-xs text-[#A4B1C4]">
          <div className="flex items-center justify-between py-2 border-b border-[#28364B]">
            <span className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#00D4FF]" />
              SQLite Local Storage
            </span>
            <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {t.statusReady}
            </span>
          </div>
          <div className="flex items-center justify-between py-2 border-b border-[#28364B]">
            <span className="flex items-center gap-2">
              <Film className="w-4 h-4 text-[#168BFF]" />
              FFmpeg Video Engine
            </span>
            <span className="text-white font-mono-tabular">
              {diagnostics?.ffmpegAvailable ? t.statusReady : '...'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2">
            <span className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#00D4FF]" />
              Hardware
            </span>
            <span className="text-white font-mono-tabular">
              {diagnostics ? `${diagnostics.cpuCores} Cores · ${diagnostics.totalRamGb} GB RAM` : '...'}
            </span>
          </div>
        </div>

        <div className="w-full h-1.5 bg-[#0D111B] rounded-full overflow-hidden mb-5">
          <div
            className="h-full bg-gradient-to-r from-[#168BFF] to-[#00D4FF] transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="flex items-center justify-between">
          <span className="text-xs text-[#A4B1C4]">{t.splashInit}</span>
          <button
            onClick={onComplete}
            className="px-4 py-2 text-xs font-medium bg-[#168BFF] hover:bg-[#168BFF]/90 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {t.skipSplash}
          </button>
        </div>
      </div>
    </div>
  );
}
