import type { ComponentType } from 'react';

export interface BottomTab {
  key: string;
  label: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  color: string;
  badge?: number;
  dot?: boolean;
}

/** Phone bottom bar: a floating rounded card. The active tab lifts into a round bubble that sits in a curved cut-out,
 * and both the bubble and the cut-out glide to the next tab. Motion is switched off for people who prefer less of it. */
export function BottomNav({ tabs, activeKey, onPick }: { tabs: BottomTab[]; activeKey: string; onPick: (key: string) => void }) {
  const n = tabs.length;
  const idx = Math.max(0, tabs.findIndex((t) => t.key === activeKey));
  const slot = 100 / n;
  const center = slot * idx + slot / 2;
  const active = tabs[idx];
  const Active = active.icon;
  return (
    <nav aria-label="Main" className="md:hidden fixed bottom-0 inset-x-0 z-30 px-3 pointer-events-none pb-[max(env(safe-area-inset-bottom),0.5rem)]">
      <div className="so-bnav relative h-[66px] pointer-events-auto" style={{ ['--slot' as string]: `${slot}%`, ['--pos' as string]: `${n > 1 ? (idx / (n - 1)) * 100 : 0}%` }}>
        <div aria-hidden="true" className="so-bnav-card absolute inset-0 rounded-[22px] bg-paper-raised border border-slate-700" />
        <span aria-hidden="true" className="so-bnav-bubble absolute -top-[17px] w-[42px] h-[42px] -ml-[21px] rounded-full bg-paper-raised flex items-center justify-center"
          style={{ left: `${center}%`, color: active.color, border: `1.5px solid ${active.color}` }}>
          <span key={active.key} className="so-bnav-pop flex"><Active className="w-[19px] h-[19px]" strokeWidth={2} /></span>
        </span>
        <div className="relative h-full flex">
          {tabs.map((t, i) => {
            const on = i === idx;
            const Icon = t.icon;
            return (
              <button key={t.key} type="button" onClick={() => onPick(t.key)} aria-label={t.label} aria-current={on ? 'page' : undefined}
                className="relative flex-1 min-w-0 flex flex-col items-center justify-end pb-2.5 gap-1 select-none active:scale-95 transition-transform">
                <span className={`so-bnav-icon relative flex ${on ? 'opacity-0 scale-75' : 'opacity-100 scale-100 text-slate-400'}`}>
                  <Icon className="w-[22px] h-[22px]" strokeWidth={1.8} />
                  {!!t.badge && !on && <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rust-500 text-white text-[9px] font-semibold flex items-center justify-center">{t.badge > 99 ? '99+' : t.badge}</span>}
                  {t.dot && !t.badge && !on && <span className="absolute -top-1 -right-1.5 w-2 h-2 rounded-full bg-rust-500" />}
                </span>
                <span className={`so-bnav-label text-[11px] leading-none truncate max-w-full px-0.5 ${on ? 'font-semibold text-ink' : 'font-medium text-slate-400'}`}>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
