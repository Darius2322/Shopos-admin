import { useCallback, useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Card } from './ui';
import { showAlert } from '../lib/dialog';

type Notice = { title?: string | null; message?: string | null };

const PRESETS: [string, string, string][] = [
  ['Back soon', 'Back soon', 'We are fixing a few things and will be back shortly. Thank you for your patience.'],
  ['Making it better', 'Being improved', 'We are making this better for you. It will be back very soon, and your data is safe.'],
  ['Quick update', 'Quick update', 'A short update is running so you are never kept waiting for long. Please try again in a few minutes.'],
  ['Coming soon', 'Coming soon', 'This feature is on its way. We will switch it on as soon as it is ready.'],
];

/** What shops see for each feature when it is closed, plus a "Coming soon" lock that stays until you open it. */
export function PartNoticesCard({ supabase, parts }: { supabase: SupabaseClient; parts: [string, string][] }) {
  const [notices, setNotices] = useState<Record<string, Notice>>({});
  const [soon, setSoon] = useState<string[]>([]);
  const [closed, setClosed] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.rpc('app_status');
    const d = data as { part_notices?: Record<string, Notice>; coming_soon?: string[]; parts?: string[] } | null;
    if (!d) return;
    setNotices(d.part_notices ?? {}); setSoon(d.coming_soon ?? []); setClosed(d.parts ?? []); setDirty(false);
  }, [supabase]);
  useEffect(() => { void load(); }, [load]);

  const edit = (k: string, patch: Notice) => { setNotices((n) => ({ ...n, [k]: { ...n[k], ...patch } })); setDirty(true); };
  const toggleSoon = (k: string) => { setSoon((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k])); setDirty(true); };

  async function save() {
    setBusy(true);
    const { error } = await supabase.rpc('admin_set_part_notices', { p_notices: notices, p_coming_soon: soon });
    setBusy(false);
    if (error) { await showAlert('Could not save. Please try again.'); return; }
    await load();
    await showAlert('Saved. Shops see the new wording within a minute.');
  }

  return (
    <Card className="space-y-3">
      <div>
        <p className="font-medium text-sm">What shops see for each feature</p>
        <p className="text-xs text-slate-400">Write a message for any feature. It shows when you close that feature, instead of the general one. Switch on <b>Coming soon</b> to show a locked screen until you open it.</p>
      </div>
      <ul className="divide-y divide-slate-800">
        {parts.map(([k, label]) => {
          const n = notices[k] ?? {};
          return (
            <li key={k} className="py-3 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm">{label}
                  <span className={`block text-[11px] ${soon.includes(k) ? 'text-sky-400' : closed.includes(k) ? 'text-amber-500' : 'text-slate-500'}`}>{soon.includes(k) ? 'Coming soon (locked)' : closed.includes(k) ? 'Closed now' : 'Open'}</span>
                </span>
                <label className="flex items-center gap-2 text-xs text-slate-300 shrink-0">
                  Coming soon
                  <button role="switch" aria-checked={soon.includes(k)} aria-label={`${label}: coming soon`} onClick={() => toggleSoon(k)}
                    className={`relative inline-flex h-6 w-10 rounded-full transition-colors ${soon.includes(k) ? 'bg-sky-600' : 'bg-slate-600'}`}>
                    <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${soon.includes(k) ? 'translate-x-4' : ''}`} />
                  </button>
                </label>
              </div>
              <input className="input" maxLength={60} placeholder="Heading (optional), e.g. Back soon" value={n.title ?? ''} onChange={(e) => edit(k, { title: e.target.value })} />
              <input className="input" maxLength={200} placeholder="Message shops see (optional)" value={n.message ?? ''} onChange={(e) => edit(k, { message: e.target.value })} />
              <div className="flex flex-wrap gap-1.5">
                {PRESETS.map(([name, title, message]) => (
                  <button key={name} type="button" onClick={() => edit(k, { title, message })} className="text-[11px] rounded-full border border-slate-700 px-2.5 py-1 text-slate-300 hover:bg-slate-800">{name}</button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      <button onClick={() => void save()} disabled={busy || !dirty} className="btn-primary text-sm disabled:opacity-50">{busy ? 'Saving...' : dirty ? 'Save wording' : 'Saved'}</button>
    </Card>
  );
}
