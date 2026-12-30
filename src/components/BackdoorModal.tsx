import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { BackdoorApp, ThemeStyle } from '../types/config';
import { MVCCA_BASE_URL } from '../services/configService';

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
  // Primary click ALWAYS launches the fullscreen web app URL (fallback to pageUrl only if url is empty)
  const primaryHref = app.url || app.pageUrl;
  const infoHref = app.pageUrl && app.pageUrl !== primaryHref ? app.pageUrl : '';
  const zoneInfo = app.zone === 'grotta' ? ZONE_META.grotta : ZONE_META.piazza;

  return (
    <article
      data-testid={`backdoor-card-${app.id}`}
      className={`group flex flex-col overflow-hidden transition-transform hover:-translate-y-0.5 ${
        isRiso
          ? 'border-2 border-[#181818] bg-[#FAF7F0] text-[#181818] shadow-[4px_4px_0_#181818] dark:border-[#FAF7F0] dark:bg-[#1E2233] dark:text-[#FAF7F0] dark:shadow-[4px_4px_0_#FF48B0]'
          : 'rounded-2xl border border-[#1E242E]/15 bg-white/90 text-[#1E242E] shadow-sm hover:shadow-md dark:border-white/15 dark:bg-[#1E2233]/95 dark:text-[#FAF7F0]'
      }`}
    >
      {/* Main clickable area -> opens app.url directly fullscreen */}
      <a
        href={primaryHref}
        target="_blank"
        rel="noopener noreferrer"
        data-testid={`backdoor-launch-${app.id}`}
        className="flex flex-1 flex-col cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF48B0]"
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
        <div className="flex flex-1 flex-col justify-between gap-3 p-4 pb-3">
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

          <div className="flex items-center justify-between gap-2 pt-1">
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
              Apri app →
            </span>
          </div>
        </div>
      </a>

      {/* Discrete secondary link to the WordPress info page (app.pageUrl) */}
      {infoHref && (
        <div className="flex items-center justify-end border-t border-current/10 px-4 py-1.5">
          <a
            href={infoHref}
            target="_blank"
            rel="noopener noreferrer"
            data-testid={`backdoor-info-${app.id}`}
            className="text-[11px] font-bold opacity-65 hover:opacity-100 underline underline-offset-2 transition-opacity"
          >
            Scheda info ↗
          </a>
        </div>
      )}
    </article>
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

  // Guard against accidentally showing an empty list when apps exist in another zone
  const effectiveFilter = useMemo<'all' | 'piazza' | 'grotta'>(() => {
    if (zoneFilter === 'piazza' && piazzaCount === 0 && apps.length > 0) return 'all';
    if (zoneFilter === 'grotta' && grottaCount === 0 && apps.length > 0) return 'all';
    return zoneFilter;
  }, [zoneFilter, piazzaCount, grottaCount, apps.length]);

  const filteredApps = useMemo(() => {
    if (effectiveFilter === 'all') return apps;
    return apps.filter((a) => a.zone === effectiveFilter);
  }, [apps, effectiveFilter]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 pointer-events-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Porta sul retro — App Backdoor MVCCA"
        data-testid="backdoor-modal"
        onClick={(e) => e.stopPropagation()}
        className={`${
          isRiso ? 'riso-box' : 'riso-box rounded-2xl'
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
              <span aria-hidden="true">🚪</span>
              <span>Porta sul retro</span>
            </h2>
          </div>
          <button
            type="button"
            data-testid="btn-close-backdoor"
            onClick={onClose}
            aria-label="Chiudi Porta sul retro"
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
              const active = effectiveFilter === tab.id;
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

        {/* Footer link to full WordPress Backdoor archive */}
        <div
          className={`mt-4 pt-3 shrink-0 flex items-center justify-end ${
            isRiso
              ? 'border-t-2 border-[#181818]/20 dark:border-[#FAF7F0]/25'
              : 'border-t border-[#181818]/10 dark:border-white/15'
          }`}
        >
          <a
            href={`${MVCCA_BASE_URL}/backdoor/`}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="backdoor-view-all-link"
            className={`text-xs font-extrabold underline underline-offset-2 hover:opacity-100 opacity-85 transition-opacity ${
              isRiso ? 'text-[#0078BF] dark:text-[#FF48B0]' : 'text-[#E85D4A]'
            }`}
          >
            Vedi tutte su mvcca.it/backdoor ↗
          </a>
        </div>
      </div>
    </div>
  );
};
