import { useCallback, useEffect, useRef, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { ExternalLink, CheckCircle2, XCircle, Loader2, Clock, Ban, Circle } from 'lucide-react';
import { Card } from '../components/ui';

interface Row { id: number; sha: string; short: string; ref: string; environment: string; state: string; description: string; message: string; author: string; created_at: string; updated_at: string; url: string | null; log_url: string | null; replaced?: boolean }

type Kind = 'queued' | 'building' | 'ready' | 'failed' | 'blocked' | 'old';
function kindOf(r: Row): Kind {
  const s = r.state;
  if (s === 'success') return 'ready';
  if (s === 'in_progress') return 'building';
  if (s === 'queued' || s === 'pending') return 'queued';
  if (s === 'inactive') return 'old';
  if (/block/i.test(r.description)) return 'blocked';
  return 'failed';
}
const META: Record<Kind, { label: string; tone: string; dot: string }> = {
  queued: { label: 'Queued', tone: 'text-slate-300 bg-slate-700/60', dot: 'bg-slate-400' },
  building: { label: 'Building', tone: 'text-amber-300 bg-amber-500/15', dot: 'bg-amber-400' },
  ready: { label: 'Ready', tone: 'text-emerald-300 bg-emerald-500/15', dot: 'bg-emerald-400' },
  failed: { label: 'Failed', tone: 'text-rose-300 bg-rose-500/15', dot: 'bg-rose-400' },
  blocked: { label: 'Blocked', tone: 'text-rose-300 bg-rose-500/15', dot: 'bg-rose-400' },
  old: { label: 'Replaced', tone: 'text-slate-400 bg-slate-700/40', dot: 'bg-slate-500' }
};
const dur = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`; };
const ago = (iso: string, now: number) => { const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000)); return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : `${Math.floor(s / 86400)} d ago`; };

/** Every push, as it happens: queued, building, ready or failed, the way Vercel shows it. */
export default function LiveBuilds({ supabase }: { supabase: SupabaseClient }) {
  const [app, setApp] = useState<'app' | 'admin'>('app');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [lastAt, setLastAt] = useState<number>(0);
  const [mode, setMode] = useState<string>('exact');
  const [flash, setFlash] = useState<string | null>(null);
  const [show, setShow] = useState<'all' | 'failed'>('all');
  const prev = useRef<Map<number, Kind>>(new Map());

  const load = useCallback(async () => {
    const { data, error } = await supabase.functions.invoke('deploy-status', { body: { app } });
    if (error) { setErr('Could not reach the build status service.'); return; }
    const d = data as { rows?: Row[]; error?: string; mode?: string };
    if (d.error === 'token_missing') { setErr('The GitHub access key is not set on the server, so build status cannot be read.'); return; }
    if (d.error === 'token_cannot_read') { setErr('The GitHub access key cannot read deployments. Give it read access to Deployments and Contents, then refresh.'); return; }
    if (d.error || !d.rows) { setErr('Build status is not available right now.'); return; }
    setErr(null);
    for (const r of d.rows) {
      const k = kindOf(r); const p = prev.current.get(r.id);
      if (p && p !== k && (k === 'ready' || k === 'failed' || k === 'blocked')) setFlash(`${r.short} is ${META[k].label.toLowerCase()}`);
      prev.current.set(r.id, k);
    }
    setRows(d.rows); setMode(d.mode ?? 'exact'); setLastAt(Date.now());
  }, [supabase, app]);

  useEffect(() => { setRows(null); prev.current = new Map(); void load(); }, [load]);
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t); }, []);
  const curProdId = rows?.find((r) => kindOf(r) === 'ready' && /production/i.test(r.environment))?.id;
  const curStageId = rows?.find((r) => kindOf(r) === 'ready' && !/production/i.test(r.environment))?.id;
  const failedCount = (rows ?? []).filter((r) => ['failed', 'blocked'].includes(kindOf(r))).length;
  const shown = (rows ?? []).filter((r) => show === 'all' || ['failed', 'blocked'].includes(kindOf(r)));
  const active = !!rows?.some((r) => ['queued', 'building'].includes(kindOf(r)));
  const recent = !!rows?.[0] && now - new Date(rows[0].created_at).getTime() < 180000;
  useEffect(() => {
    const ms = active || recent ? 3000 : 15000;
    const t = window.setInterval(() => { if (!document.hidden) void load(); }, ms);
    return () => window.clearInterval(t);
  }, [active, recent, load]);
  useEffect(() => { if (!flash) return; const t = window.setTimeout(() => setFlash(null), 4500); return () => window.clearTimeout(t); }, [flash]);

  return (
    <div className="space-y-4">
      <style>{`@keyframes lb-slide{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}@keyframes lb-ping{0%{transform:scale(1);opacity:.6}100%{transform:scale(2.4);opacity:0}}@media (prefers-reduced-motion: reduce){.lb-a{animation:none!important}}`}</style>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex gap-1 p-1 rounded-card bg-slate-800/70">
          {([['app', 'Website & owner app'], ['admin', 'Admin portal']] as const).map(([k, l]) => (
            <button key={k} onClick={() => setApp(k)} className={`px-3 min-h-[36px] rounded-card text-sm font-medium ${app === k ? 'bg-slate-700 text-ink' : 'text-slate-400 hover:text-ink'}`}>{l}</button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400" aria-live="polite">
          <span className="relative flex w-2.5 h-2.5"><span className={`lb-a absolute inset-0 rounded-full bg-emerald-400 ${err ? 'hidden' : ''}`} style={{ animation: 'lb-ping 1.6s ease-out infinite' }} /><span className={`relative w-2.5 h-2.5 rounded-full ${err ? 'bg-rose-400' : 'bg-emerald-400'}`} /></span>
          {err ? 'Offline' : lastAt ? `Live · updated ${Math.max(0, Math.round((now - lastAt) / 1000))}s ago` : 'Connecting'}
        </div>
      </div>

      {flash && <div role="status" className="rounded-card border border-slate-600 bg-slate-800 px-4 py-2.5 text-sm" style={{ animation: 'lb-pop .3s ease-out' }}><style>{`@keyframes lb-pop{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}`}</style>{flash}</div>}
      {err && <p className="text-sm text-rose-300">{err}</p>}
      {!err && mode === 'estimated' && <p className="text-xs text-slate-400 rounded-card border border-slate-700 px-3 py-2">Estimated status: worked out from what each site is serving. For exact statuses and build logs, give the GitHub access key read access to Deployments.</p>}
      {!rows && !err && <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-20 rounded-card bg-slate-800/60 animate-pulse" />)}</div>}
      {rows && rows.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">No builds yet. Push to GitHub and it appears here.</Card>}

      {rows && rows.length > 0 && <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-300" aria-label="Colour key">
        {([['bg-amber-400', 'Building now'], ['bg-emerald-400', 'Live in production'], ['bg-sky-400', 'Current on staging'], ['bg-rose-400', 'Failed or blocked'], ['bg-emerald-400/60', 'Ready earlier, since replaced']] as const).map(([c, l]) => <span key={l} className="inline-flex items-center gap-1.5"><span className={`w-2.5 h-2.5 rounded-full ${c}`} />{l}</span>)}
      </div>}

      {rows && rows.length > 0 && (
        <div className="flex gap-1 p-1 rounded-card bg-slate-800/70 w-fit" role="tablist" aria-label="Which builds to show">
          {([['all', `All builds (${rows.length})`], ['failed', `Failed (${failedCount})`]] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={show === k} onClick={() => setShow(k)} className={`px-3 min-h-[36px] rounded-card text-sm font-medium ${show === k ? (k === 'failed' ? 'bg-rose-500/25 text-rose-200' : 'bg-slate-700 text-ink') : 'text-slate-400 hover:text-ink'}`}>{l}</button>
          ))}
        </div>
      )}
      {rows && show === 'failed' && shown.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">No failed builds in the latest {rows.length}. 🎉</Card>}
      <div className="space-y-7">
        {([['Production', 'The live website and app, from the main branch', shown.filter((r) => /production/i.test(r.environment))], ['Staging', 'Where changes are tried first, from the staging branch', shown.filter((r) => !/production/i.test(r.environment))]] as [string, string, Row[]][]).map(([title, hint, list]) => list.length === 0 ? null : (
          <section key={title} className="space-y-2.5" aria-label={title}>
            <div className="flex items-baseline gap-2 flex-wrap"><h2 className="font-display font-semibold text-base">{title}</h2><span className="text-xs text-slate-400">{hint}</span></div>
        {[...list].sort((a, b) => (b.id === curProdId || b.id === curStageId ? 1 : 0) - (a.id === curProdId || a.id === curStageId ? 1 : 0)).map((r) => {
          const k = kindOf(r); const base = META[k];
          const isProdRow = /production/i.test(r.environment);
          const role: 'prod' | 'stage' | null = k === 'ready' ? (r.id === curProdId ? 'prod' : r.id === curStageId ? 'stage' : null) : null;
          const m = role === 'prod' ? { label: 'Live in production', tone: 'text-emerald-950 bg-emerald-400', dot: 'bg-emerald-400' }
            : role === 'stage' ? { label: 'Current on staging', tone: 'text-sky-950 bg-sky-400', dot: 'bg-sky-400' }
            : k === 'ready' ? { label: 'Ready', tone: 'text-emerald-300 bg-emerald-500/15', dot: 'bg-emerald-400' }
            : k === 'building' ? { label: 'Building now', tone: 'text-amber-950 bg-amber-400', dot: 'bg-amber-400' }
            : base;
          const took = k === 'building' || k === 'queued' ? now - new Date(r.created_at).getTime() : new Date(r.updated_at).getTime() - new Date(r.created_at).getTime();
          return (
            <Card key={r.id} className={`p-4 overflow-hidden relative ${role === 'prod' ? 'ring-2 ring-emerald-400/70' : role === 'stage' ? 'ring-2 ring-sky-400/60' : k === 'building' ? 'ring-2 ring-amber-400/70' : k === 'failed' || k === 'blocked' ? 'ring-1 ring-rose-400/50' : ''}`}>
              <div className="flex items-start gap-3">
                <span className={`mt-0.5 w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${m.tone}`}>
                  {k === 'building' ? <Loader2 className="w-4 h-4 animate-spin" /> : k === 'ready' ? <CheckCircle2 className="w-4 h-4" /> : k === 'failed' ? <XCircle className="w-4 h-4" /> : k === 'blocked' ? <Ban className="w-4 h-4" /> : k === 'queued' ? <Clock className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${m.tone}`}>{m.label}</span>
                    <span className="text-xs text-slate-400">{isProdRow ? 'Production' : 'Staging / preview'} · {r.ref}</span>
                    <span className="text-xs text-slate-500 tabular-nums ml-auto">{k === 'building' || k === 'queued' ? dur(took) : k === 'old' ? '' : dur(took)}</span>
                  </div>
                  <div className="text-sm font-medium mt-1.5 truncate">{r.message || 'No message'}</div>
                  <div className="text-xs text-slate-500 mt-0.5 truncate"><span className="font-mono">{r.short}</span>{r.author ? ` · ${r.author}` : ''} · {ago(r.created_at, now)}</div>
                  {k === 'ready' && r.replaced && role === null && <p className="text-xs text-slate-500 mt-1">Built fine. A newer build has since taken its place.</p>}
                  {(k === 'failed' || k === 'blocked') && r.description && <p className="text-xs text-rose-300 mt-1.5">{r.description}</p>}
                  {(r.url || r.log_url) && <div className="flex gap-3 mt-2 text-xs">
                    {r.log_url && <a href={r.log_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-field-500 hover:underline"><ExternalLink className="w-3 h-3" />Build log</a>}
                    {k === 'ready' && r.url && <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-field-500 hover:underline"><ExternalLink className="w-3 h-3" />Open</a>}
                  </div>}
                </div>
              </div>
              {(k === 'building' || k === 'queued') && <div className="absolute left-0 right-0 bottom-0 h-1 bg-slate-700/60 overflow-hidden"><span className="lb-a block h-full w-2/5 bg-amber-400" style={{ animation: 'lb-slide 1.4s ease-in-out infinite' }} /></div>}
            </Card>
          );
        })}
          </section>
        ))}
      </div>
      <p className="text-xs text-slate-500">Updates every few seconds while something is building, and every 15 seconds otherwise.</p>
    </div>
  );
}
