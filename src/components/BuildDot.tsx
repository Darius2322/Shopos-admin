import { useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { dedupe, kindOf, type BuildRow } from '../pages/LiveBuilds';

type Look = { state: 'building' | 'failed' | 'ready'; app: 'app' | 'admin'; id: string; title: string };
const APPS: { key: 'app' | 'admin'; name: string }[] = [{ key: 'app', name: 'Website and owner app' }, { key: 'admin', name: 'Admin portal' }];

/** The newest build of one app: one that is busy wins, then the newest one that finished. */
function pick(all: BuildRow[]): { kind: 'building' | 'failed' | 'ready'; row: BuildRow } | null {
  const rows = dedupe(all);
  const busy = rows.find((r) => ['queued', 'building'].includes(kindOf(r)));
  if (busy) return { kind: 'building', row: busy };
  const newest = [...rows].filter((r) => kindOf(r) !== 'old').sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
  if (!newest) return null;
  const k = kindOf(newest);
  return { kind: k === 'ready' ? 'ready' : 'failed', row: newest };
}

/** A small dot in the top bar: green = the last build passed, blinking amber = building, red = failed. Tap it to open that build. */
export function BuildDot({ supabase, onOpen }: { supabase: SupabaseClient; onOpen: () => void }) {
  const [look, setLook] = useState<Look | null>(null);

  useEffect(() => {
    let stop = false; let timer: number | undefined;
    const check = async () => {
      if (!document.hidden) {
        const found: Look[] = [];
        for (const a of APPS) {
          try {
            const { data } = await supabase.functions.invoke('deploy-status', { body: { app: a.key } });
            const rows = (data as { rows?: BuildRow[] } | null)?.rows;
            const p = rows ? pick(rows) : null;
            if (p) found.push({ state: p.kind, app: a.key, id: String(p.row.id), title: `${a.name}: ${p.kind === 'building' ? 'building now' : p.kind === 'ready' ? 'last build passed' : 'last build failed'}` });
          } catch { /* keep the last look */ }
        }
        if (!stop && found.length) {
          const order = { building: 3, failed: 2, ready: 1 } as const;
          setLook(found.sort((a, b) => order[b.state] - order[a.state])[0]);
        }
      }
      if (!stop) timer = window.setTimeout(() => void check(), 15000);
    };
    void check();
    return () => { stop = true; if (timer) window.clearTimeout(timer); };
  }, [supabase]);

  if (!look) return null;
  const tone = look.state === 'building' ? 'bg-amber-400' : look.state === 'failed' ? 'bg-rose-500' : 'bg-emerald-500';
  const label = look.state === 'building' ? 'Building' : look.state === 'failed' ? 'Build failed' : 'Build passed';
  function open() {
    try { sessionStorage.setItem('shopos.openbuild', JSON.stringify({ app: look!.app, id: look!.id })); } catch { /* ignore */ }
    window.dispatchEvent(new Event('shopos:open-build'));
    onOpen();
  }
  return (
    <button type="button" onClick={open} title={`${look.title}. Tap to open it.`} aria-label={`${look.title}. Tap to open it.`} className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-800">
      <span className="relative flex w-3 h-3">
        {look.state === 'building' && <span className="absolute inset-0 rounded-full bg-amber-400 animate-ping opacity-75" />}
        <span className={`relative w-3 h-3 rounded-full ${tone} ${look.state === 'building' ? 'animate-pulse' : ''}`} />
      </span>
      <span className="hidden lg:inline">{label}</span>
    </button>
  );
}
