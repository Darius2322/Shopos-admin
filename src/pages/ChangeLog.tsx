import { useCallback, useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Loader2, RefreshCw } from 'lucide-react';
import { Card } from '../components/ui';

interface Note { kind: string; text: string }
interface Item { key: string; subject: string; notes: Note[]; staging: string | null; production: string | null; sha: string; author: string; at: string; state: string }

const KIND: Record<string, string> = {
  New: 'bg-emerald-500/15 text-emerald-300',
  Improved: 'bg-sky-500/15 text-sky-300',
  Fixed: 'bg-amber-500/15 text-amber-200',
  Faster: 'bg-violet-500/20 text-violet-200',
};
const STATE: Record<string, { label: string; tone: string }> = {
  ready: { label: 'Ready', tone: 'text-emerald-300' },
  building: { label: 'Building', tone: 'text-amber-300' },
  queued: { label: 'Queued', tone: 'text-slate-300' },
  failed: { label: 'Failed', tone: 'text-rose-300' },
};
const day = (iso: string) => new Date(iso).toLocaleDateString('en-KE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' });

function where(i: Item): { t: string; c: string } {
  if (i.staging && i.production) return { t: 'Staging and production', c: 'bg-emerald-500/15 text-emerald-300' };
  if (i.production) return { t: 'Production', c: 'bg-violet-500/20 text-violet-200' };
  return { t: 'Staging only', c: 'bg-sky-500/20 text-sky-200' };
}

/** Every change that went to staging and production, newest first, with what each one changed. */
export default function ChangeLog({ supabase }: { supabase: SupabaseClient }) {
  const [app, setApp] = useState<'app' | 'admin'>('app');
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [only, setOnly] = useState<'all' | 'staging' | 'production'>('all');

  const load = useCallback(async () => {
    setBusy(true); setErr('');
    const { data, error } = await supabase.functions.invoke('change-log', { body: { app } });
    setBusy(false);
    if (error || !data) { setErr('Could not load the change log. Check your connection and try again.'); return; }
    if (data.error === 'token_missing') { setErr('The Vercel token is not set up on the server yet.'); return; }
    if (data.error) { setErr('Vercel did not answer. Try again in a minute.'); return; }
    setItems(data.items as Item[]);
  }, [supabase, app]);
  useEffect(() => { setItems(null); void load(); }, [load]);

  const shown = (items ?? []).filter((i) => only === 'all' || (only === 'staging' ? i.staging && !i.production : !!i.production));
  const groups: { d: string; list: Item[] }[] = [];
  for (const i of shown) { const d = day(i.at); const g = groups[groups.length - 1]; if (g && g.d === d) g.list.push(i); else groups.push({ d, list: [i] }); }

  return (
    <div className="space-y-4 max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Change log</h1>
          <p className="text-sm text-slate-400 mt-1">Everything that went to staging and production, with what changed.</p>
        </div>
        <button onClick={() => void load()} disabled={busy} className="btn-secondary min-h-[40px] inline-flex items-center gap-2"><RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} /> Refresh</button>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="flex gap-1 p-1 rounded-card bg-slate-800/70" role="tablist" aria-label="Which project">
          {([['app', 'Web app'], ['admin', 'Admin']] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={app === k} onClick={() => setApp(k)} className={`px-3 min-h-[36px] rounded-card text-sm font-medium ${app === k ? 'bg-slate-700 text-white' : 'text-slate-400'}`}>{l}</button>
          ))}
        </div>
        <div className="flex gap-1 p-1 rounded-card bg-slate-800/70" role="tablist" aria-label="Where it went">
          {([['all', 'All'], ['staging', 'Staging only'], ['production', 'Production']] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={only === k} onClick={() => setOnly(k)} className={`px-3 min-h-[36px] rounded-card text-sm font-medium ${only === k ? 'bg-slate-700 text-white' : 'text-slate-400'}`}>{l}</button>
          ))}
        </div>
      </div>

      {err && <p role="alert" className="text-sm text-rose-300">{err}</p>}
      {!items && !err && <div className="py-10 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>}
      {items && shown.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">Nothing to show here yet.</Card>}

      {groups.map((g) => (
        <section key={g.d} className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">{g.d}</h2>
          {g.list.map((i) => {
            const w = where(i); const st = STATE[i.state] ?? STATE.ready;
            return (
              <Card key={i.key} className="space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium">{i.subject}</div>
                    <div className="text-xs text-slate-400">{time(i.at)} · {i.sha}{i.author ? ` · ${i.author}` : ''}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`text-xs ${st.tone}`}>{st.label}</span>
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${w.c}`}>{w.t}</span>
                  </div>
                </div>
                {i.notes.length > 0 ? (
                  <ul className="space-y-1.5">
                    {i.notes.map((n, k) => (
                      <li key={k} className="flex items-start gap-2 text-sm">
                        <span className={`mt-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${KIND[n.kind] ?? 'bg-slate-700 text-slate-200'}`}>{n.kind}</span>
                        <span className="text-slate-200">{n.text}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-xs text-slate-500">No notes were written for this change.</p>}
              </Card>
            );
          })}
        </section>
      ))}
    </div>
  );
}
