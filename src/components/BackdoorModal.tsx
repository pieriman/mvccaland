import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { BackdoorApp, ThemeStyle } from '../types/config';

interface Props {
  themeStyle: ThemeStyle;
  apps: BackdoorApp[];
  initialZoneFilter?: 'all' | 'piazza' | 'grotta';
  onClose: () => void;
}

const ZONE_META: Record<'piazza' | 'grotta', { label: string; emoji: string; accentClass: string }> = {
  piazza: {
    label: 'Piazza',
    emoji: '🎡',
    accentClass: 'bg-[#FFB511] text-[#181818]',
  },
  grotta: {
    label: 'Grotta',
    emoji: '🕳️',
    accentClass: 'bg-[#0078BF] text-[#FAF7F0]',
  },
};

const BackdoorAppCard: React.FC<{
  app: BackdoorApp;
  isRiso: boolean;
}> = ({ app, isRiso }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const href = app.pageUrl || app.url;
  const zoneInfo = app.zone === 'grotta' ? ZONE_META.grotta : ZONE_META.piazza;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-testid={`backdoor-card-${app.id}`}
      className={`group flex flex-col overflow-hidden transition-transform hover:-translate-y-0.5 cursor-pointer ${
        isRiso
          ? 'border-2 border-[#181818] bg-[#FAF7F0] text-[#181818] shadow-[4px_4px_0_#181818] dark:border-[#FAF7F0] dark:bg-[#1E2233] dark:text-[#FAF7F0] dark:shadow-[4px_4px_0_#FF48B0]'
          : 'rounded-2xl border border-[#1E242E]/15 bg-white/90 text-[#1E242E] shadow-sm hover:shadow-md dark:border-white/15 dark:bg-[#1E2233]/95 dark:text-[#FAF7F0]'
      }`}
    >
      {/* Visual header: image (if provided) or bold emoji banner */}
      {app.image && !imgFailed ? (
        <div className="relative h-32 w-full overflow-hidden bg-[#181818]/5 dark:bg-white/5">
          <img
            src={app.image}
            alt={app.title}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <span
            className={`absolute top-2 left-2 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
              isRiso ? 'border border-[#181818]' : 'rounded-full'
            } ${zoneInfo.accentClass}`}
          >
            {zoneInfo.emoji} {zoneInfo.label}
          </span>
          {app.inMuseo3d && (
            <span
              className={`absolute top-2 right-2 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide bg-[#FF48B0] text-[#FAF7F0] ${
                isRiso ? 'border border-[#181818]' : 'rounded-full'
              }`}
            >
              Museo 3D
            </span>
          )}
        </div>
      ) : (
        <div
          className={`flex items-center justify-between gap-2 px-4 py-3 ${
            isRiso
              ? 'border-b-2 border-[#181818] bg-[#FAF7F0] dark:border-[#FAF7F0]/30 dark:bg-[#1A1D2B]'
              : 'border-b border-[#1E242E]/10 bg-[#FBF8F1] dark:border-white/10 dark:bg-[#1A1D2B]'
          }`}
        >
          <span className="text-3xl leading-none" aria-hidden="true">
            {app.emoji || '🕹️'}
          </span>
          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            {app.inMuseo3d && (
              <span
                className={`px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide bg-[#FF48B0] text-[#FAF7F0] ${
                  isRiso ? 'border border-[#181818]' : 'rounded-full'
                }`}
              >
                Museo 3D
              </span>
            )}
            <span
              className={`px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
                isRiso ? 'border border-[#181818]' : 'rounded-full'
              } ${zoneInfo.accentClass}`}
            >
              {zoneInfo.emoji} {zoneInfo.label}
            </span>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-base font-extrabold leading-snug">{app.title}</h3>
            <ExternalLink
              className={`h-4 w-4 shrink-0 mt-0.5 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100 ${
                isRiso ? 'text-[#FF48B0]' : 'text-[#E85D4A]'
              }`}
            />
          </div>
          {app.desc && (
            <p className="mt-1.5 text-xs font-medium leading-relaxed opacity-80 line-clamp-3">
              {app.desc}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-current/10">
          {app.authors.length > 0 ? (
            <span className="text-[11px] font-bold opacity-70 truncate">
              {app.authors.join(', ')}
            </span>
          ) : (
            <span className="text-[11px] font-bold opacity-60">Backdoor Lab</span>
          )}
          <span
            className={`text-[11px] font-extrabold uppercase tracking-wide shrink-0 ${
              isRiso ? 'text-[#0078BF] dark:text-[#FF48B0]' : 'text-[#E85D4A]'
            }`}
          >
            Apri →
          </span>
        </div>
      </div>
    </a>
  );
};

export const BackdoorModal: React.FC<Props> = ({
  themeStyle,
  apps,
  initialZoneFilter = 'all',
  onClose,
}) => {
  const isRiso = themeStyle === 'riso';
  const [zoneFilter, setZoneFilter] = useState<'all' | 'piazza' | 'grotta'>(initialZoneFilter);

  useEffect(() => {
    setZoneFilter(initialZoneFilter);
  }, [initialZoneFilter]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const piazzaCount = useMemo(() => apps.filter((a) => a.zone === 'piazza').length, [apps]);
  const grottaCount = useMemo(() => apps.filter((a) => a.zone === 'grotta').length, [apps]);

  const filteredApps = useMemo(() => {
    if (zoneFilter === 'all') return apps;
    return apps.filter((a) => a.zone === zoneFilter);
  }, [apps, zoneFilter]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 pointer-events-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Backdoor — App e Strumenti MVCCA"
        data-testid="backdoor-modal"
        onClick={(e) => e.stopPropagation()}
        className={`${
          isRiso ? 'riso-box-pink' : 'riso-box rounded-2xl'
        } w-full max-w-3xl max-h-[88dvh] flex flex-col p-5 sm:p-6`}
      >
        {/* Header */}
        <div
          className={`flex items-start justify-between gap-4 pb-3 shrink-0 ${
            isRiso
              ? 'border-b-2 border-[#181818] dark:border-[#FAF7F0]'
              : 'border-b border-[#181818]/15 dark:border-white/15'
          }`}
        >
          <div>
            <p
              className={`text-xs font-extrabold uppercase tracking-wider ${
                isRiso ? 'text-[#FF48B0]' : 'text-[#E85D4A]'
              }`}
            >
              CATALOGO INTERATTIVO · /BACKDOOR/
            </p>
            <h2 className="text-2xl font-extrabold flex items-center gap-2">
              <span aria-hidden="true">🕹️</span>
              <span>Backdoor</span>
            </h2>
          </div>
          <button
            type="button"
            data-testid="btn-close-backdoor"
            onClick={onClose}
            aria-label="Chiudi Backdoor"
            className="riso-btn px-3 py-1.5 text-sm font-bold shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Zone filter chips (when both zones have apps) */}
        {piazzaCount > 0 && grottaCount > 0 && (
          <div
            role="tablist"
            aria-label="Filtra app per zona"
            className="mt-3 flex flex-wrap items-center gap-2 shrink-0"
          >
            {(
              [
                { id: 'all', label: `Tutte (${apps.length})` },
                { id: 'piazza', label: `🎡 Piazza (${piazzaCount})` },
                { id: 'grotta', label: `🕳️ Grotta (${grottaCount})` },
              ] as const
            ).map((tab) => {
              const active = zoneFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`backdoor-filter-${tab.id}`}
                  onClick={() => setZoneFilter(tab.id)}
                  className={`px-3 py-1 text-xs font-extrabold cursor-pointer transition-colors ${
                    active ? 'riso-btn-pink' : 'riso-btn'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Cards grid */}
        <div
          data-testid="backdoor-apps-grid"
          className="mt-4 overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 gap-3.5"
        >
          {filteredApps.length > 0 ? (
            filteredApps.map((app) => (
              <BackdoorAppCard key={app.id} app={app} isRiso={isRiso} />
            ))
          ) : (
            <div className="sm:col-span-2 py-8 text-center text-sm font-bold opacity-70">
              Nessuna app pubblicata per questa zona al momento.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
