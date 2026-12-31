import { useCallback, useEffect, useRef, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { ExternalLink, CheckCircle2, XCircle, Loader2, Clock, Ban, History, ArrowLeft, ChevronRight, Copy, Check, FileText, Hammer, RotateCcw } from 'lucide-react';
import { Card } from '../components/ui';

type Id = number | string;
export interface BuildRow {
  id: Id; sha: string; short: string; ref: string; environment: string; state: string; description: string; message: string; author: string;
  created_at: string; updated_at: string; url: string | null; log_url: string | null; replaced?: boolean;
  started_at?: string | null; finished_at?: string | null; duration_ms?: number | null; pushed_by?: string | null; can_log?: boolean;
}

type Kind = 'queued' | 'building' | 'ready' | 'failed' | 'blocked' | 'old';
export function kindOf(r: BuildRow): Kind {
  const s = r.state;
  if (s === 'success') return 'ready';
  if (s === 'in_progress') return 'building';
  if (s === 'queued' || s === 'pending') return 'queued';
  if (s === 'inactive') return 'old';
  if (/block/i.test(r.description)) return 'blocked';
  return 'failed';
}
const META: Record<Kind, { label: string; tone: string }> = {
  queued: { label: 'Queued', tone: 'text-slate-200 bg-slate-600/70' },
  building: { label: 'Building', tone: 'text-amber-950 bg-amber-400' },
  ready: { label: 'Ready', tone: 'text-emerald-300 bg-emerald-500/15' },
  failed: { label: 'Failed', tone: 'text-rose-200 bg-rose-500/25' },
  blocked: { label: 'Blocked', tone: 'text-rose-200 bg-rose-500/25' },
  old: { label: 'Replaced', tone: 'text-slate-300 bg-slate-700/60' },
};
const isProd = (r: BuildRow) => /production/i.test(r.environment);
const dur = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`; };
const ago = (iso: string, now: number) => { const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000)); return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : `${Math.floor(s / 86400)} d ago`; };
const stamp = (iso?: string | null) => iso ? new Date(iso).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'medium' }) : '—';
const norm = (m: string) => m.replace(/^release:\s*/i, '').trim().toLowerCase();
/** The same commit can appear several times (a blocked duplicate, a retry). Keep the one that tells the truth. */
const pref: Record<Kind, number> = { building: 5, queued: 4, ready: 3, failed: 2, blocked: 1, old: 0 };
export function dedupe(rows: BuildRow[]): BuildRow[] {
  const best = new Map<string, BuildRow>();
  for (const r of rows) {
    const key = `${isProd(r) ? 'p' : 's'}:${r.sha || norm(r.message) || String(r.id)}`;
    const cur = best.get(key);
    if (!cur) { best.set(key, r); continue; }
    const a = pref[kindOf(r)]; const b = pref[kindOf(cur)];
    if (a > b || (a === b && new Date(r.created_at).getTime() > new Date(cur.created_at).getTime())) best.set(key, r);
  }
  return [...best.values()];
}
/** How the newest build of an app ended: busy, failed or passed. Shown as a coloured dot on its tab. */
function latestKind(all: BuildRow[]): Kind | null {
  const rows = dedupe(all);
  if (rows.some((r) => ['queued', 'building'].includes(kindOf(r)))) return 'building';
  const newest = [...rows].filter((r) => kindOf(r) !== 'old').sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
  return newest ? kindOf(newest) : null;
}
const rank: Record<Kind, number> = { building: 5, queued: 4, failed: 3, blocked: 3, ready: 2, old: 1 };

/** One change, as it went through staging and production. */
interface Item { key: string; prod?: BuildRow; stage?: BuildRow }
const first = (i: Item) => i.prod ?? i.stage!;
const when = (i: Item) => Math.max(...[i.prod, i.stage].filter(Boolean).map((r) => new Date(r!.created_at).getTime()));
const worst = (i: Item): Kind => [i.prod, i.stage].filter(Boolean).map((r) => kindOf(r!)).sort((a, b) => rank[b] - rank[a])[0];

function buildItems(rows: BuildRow[]): Item[] {
  return dedupe(rows)
    .map((r): Item => ({ key: String(r.id), ...(isProd(r) ? { prod: r } : { stage: r }) }))
    .sort((x, y) => when(y) - when(x));
}

function StatusIcon({ k, className = 'w-4 h-4' }: { k: Kind; className?: string }) {
  if (k === 'building') return <Loader2 className={`${className} animate-spin`} />;
  if (k === 'ready') return <CheckCircle2 className={className} />;
  if (k === 'failed') return <XCircle className={className} />;
  if (k === 'blocked') return <Ban className={className} />;
  if (k === 'queued') return <Clock className={className} />;
  return <History className={className} />;
}
function Pill({ r, role }: { r: BuildRow; role?: 'prod' | 'stage' | null }) {
  const k = kindOf(r);
  const m = role === 'prod' ? { label: 'Live in production', tone: 'text-emerald-950 bg-emerald-400' } : role === 'stage' ? { label: 'Current on staging', tone: 'text-sky-950 bg-sky-400' } : META[k];
  return <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full ${m.tone}`}><StatusIcon k={k} className="w-3 h-3" />{m.label}</span>;
}

/** Every push, as it happens: queued, building, ready or failed, the way Vercel shows it. */
export default function LiveBuilds({ supabase }: { supabase: SupabaseClient }) {
  const [app, setApp] = useState<'app' | 'admin'>('app');
  const [rows, setRows] = useState<BuildRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [lastAt, setLastAt] = useState<number>(0);
  const [mode, setMode] = useState<string>('exact');
  const [flash, setFlash] = useState<string | null>(null);
  const [show, setShow] = useState<'all' | 'failed'>('all');
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [otherState, setOtherState] = useState<Kind | null>(null);
  const prev = useRef<Map<string, Kind>>(new Map());

  const load = useCallback(async () => {
    const { data, error } = await supabase.functions.invoke('deploy-status', { body: { app } });
    if (error) { setErr('Could not reach the build status service.'); return; }
    const d = data as { rows?: BuildRow[]; error?: string; mode?: string };
    if (d.error === 'token_missing') { setErr('The GitHub access key is not set on the server, so build status cannot be read.'); return; }
    if (d.error === 'token_cannot_read') { setErr('The GitHub access key cannot read deployments. Give it read access to Deployments and Contents, then refresh.'); return; }
    if (d.error || !d.rows) { setErr('Build status is not available right now.'); return; }
    setErr(null);
    for (const r of d.rows) {
      const k = kindOf(r); const key = String(r.id); const p = prev.current.get(key);
      if (p && p !== k && (k === 'ready' || k === 'failed' || k === 'blocked')) setFlash(`${r.short || 'Build'} is ${META[k].label.toLowerCase()}`);
      prev.current.set(key, k);
    }
    setRows(d.rows); setMode(d.mode ?? 'exact'); setLastAt(Date.now());
  }, [supabase, app]);

  useEffect(() => { setRows(null); setOpenKey(null); prev.current = new Map(); void load(); }, [load]);
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t); }, []);

  // Is the other app building? Shown as a pulsing dot on its tab.
  useEffect(() => {
    const other = app === 'app' ? 'admin' : 'app';
    let stop = false;
    const check = async () => {
      if (document.hidden) return;
      const { data } = await supabase.functions.invoke('deploy-status', { body: { app: other } });
      const d = data as { rows?: BuildRow[] } | null;
      if (!stop && d?.rows) setOtherState(latestKind(d.rows));
    };
    void check();
    const t = window.setInterval(check, 15000);
    return () => { stop = true; window.clearInterval(t); };
  }, [supabase, app]);

  const items = buildItems(rows ?? []);
  // Opened from the build dot in the top bar: switch to that app and open that build.
  const wanted = useRef<string | null>(null);
  const [wantTick, setWantTick] = useState(0);
  useEffect(() => {
    const read = () => { try { const raw = sessionStorage.getItem('shopos.openbuild'); if (!raw) return; const w = JSON.parse(raw) as { app: 'app' | 'admin'; id: string }; wanted.current = String(w.id); setApp(w.app); setWantTick((t) => t + 1); } catch { /* ignore */ } };
    read(); window.addEventListener('shopos:open-build', read);
    return () => window.removeEventListener('shopos:open-build', read);
  }, []);
  useEffect(() => {
    if (!wanted.current || !rows) return;
    const hit = items.find((i) => String(i.prod?.id) === wanted.current || String(i.stage?.id) === wanted.current);
    if (hit) { setOpenKey(hit.key); wanted.current = null; try { sessionStorage.removeItem('shopos.openbuild'); } catch { /* ignore */ } }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, wantTick]);
  const clean = dedupe(rows ?? []).sort((x, y) => new Date(y.created_at).getTime() - new Date(x.created_at).getTime());
  const curProdId = clean.find((r) => kindOf(r) === 'ready' && isProd(r))?.id;
  const curStageId = clean.find((r) => kindOf(r) === 'ready' && !isProd(r))?.id;
  const failedItems = items.filter((i) => ['failed', 'blocked'].includes(worst(i)));
  const shown = show === 'all' ? items : failedItems;
  const buildingRows = clean.filter((r) => ['queued', 'building'].includes(kindOf(r)));
  const active = buildingRows.length > 0;
  const recent = !!clean[0] && now - new Date(clean[0].created_at).getTime() < 180000;
  useEffect(() => {
    const ms = active || recent ? 3000 : 15000;
    const t = window.setInterval(() => { if (!document.hidden) void load(); }, ms);
    return () => window.clearInterval(t);
  }, [active, recent, load]);
  useEffect(() => { if (!flash) return; const t = window.setTimeout(() => setFlash(null), 4500); return () => window.clearTimeout(t); }, [flash]);
  const [starting, setStarting] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  /** Starts a new build: the newest commit of a branch (Build now), or one specific commit (Retry). */
  const rebuild = useCallback(async (branch: 'staging' | 'main', sha?: string) => {
    const what = branch === 'main' ? 'production' : 'staging';
    if (branch === 'main' && !window.confirm(sha ? 'Retry this build for production? The live site is replaced when it succeeds.' : 'Build production from the latest commit? The live site is replaced when it succeeds.')) return;
    setStarting(sha ?? branch); setMenu(false);
    const { data, error } = await supabase.functions.invoke('deploy-rebuild', { body: { app, branch, ...(sha ? { sha } : {}) } });
    setStarting(null);
    const d = data as { ok?: boolean; error?: string; why?: string; sha?: string } | null;
    if (error || !d) { setFlash('Could not reach the build service.'); return; }
    if (d.ok) { setFlash(`Build started for ${what}${d.sha ? ` (${d.sha})` : ''}`); window.setTimeout(() => void load(), 1500); return; }
    setFlash(d.error === 'no_token' ? 'The Vercel access key is not set on the server.' : d.error === 'no_commit_found' ? 'No commit found on that branch yet.' : `The build could not start${d.why ? `: ${d.why}` : '.'}`);
  }, [supabase, app, load]);
  const branchOf = (r: BuildRow): 'staging' | 'main' => (r.ref === 'main' || isProd(r) ? 'main' : 'staging');

  const curProd = clean.find((r) => r.id === curProdId); const curStage = clean.find((r) => r.id === curStageId);
  const sameLive = !!curProd && !!curStage && (norm(curProd.message) === norm(curStage.message) || (!!curProd.sha && curProd.sha === curStage.sha));

  const openItem = openKey ? items.find((i) => i.key === openKey) : undefined;
  if (openItem) return <Detail item={openItem} app={app} supabase={supabase} now={now} curProdId={curProdId} curStageId={curStageId} onBack={() => setOpenKey(null)} onRetry={(r) => void rebuild(branchOf(r), r.sha || undefined)} starting={starting} />;

  return (
    <div className="space-y-4">
      <style>{`@keyframes lb-slide{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}@keyframes lb-ping{0%{transform:scale(1);opacity:.6}100%{transform:scale(2.4);opacity:0}}@keyframes lb-pop{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){.lb-a{animation:none!important}}`}</style>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex gap-1 p-1 rounded-card bg-slate-800/70">
          {([['app', 'Website & owner app'], ['admin', 'Admin portal']] as const).map(([k, l]) => {
            const st: Kind | null = app === k ? (rows ? latestKind(rows) : null) : otherState;
            return (
              <button key={k} onClick={() => setApp(k)} className={`px-3 min-h-[36px] rounded-card text-sm font-medium inline-flex items-center gap-2 ${app === k ? 'bg-slate-700 text-ink' : 'text-slate-400 hover:text-ink'}`}>
                {l}
                {st && (
                  <span className="relative flex w-2.5 h-2.5" title={st === 'building' ? 'Building now' : st === 'ready' ? 'Last build passed' : st === 'queued' ? 'Queued' : 'Last build failed'}>
                    {st === 'building' && <span className="lb-a absolute inset-0 rounded-full bg-amber-400" style={{ animation: 'lb-ping 1.4s ease-out infinite' }} />}
                    <span className={`relative w-2.5 h-2.5 rounded-full ${st === 'building' || st === 'queued' ? 'bg-amber-400' : st === 'ready' ? 'bg-emerald-400' : 'bg-rose-500'}`} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="relative">
          <button type="button" onClick={() => (app === 'app' ? setMenu((v) => !v) : void rebuild('main'))} disabled={starting !== null} aria-haspopup={app === 'app' ? 'menu' : undefined} aria-expanded={app === 'app' ? menu : undefined}
            className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-card bg-field-600 text-paper text-sm font-medium hover:bg-field-500 disabled:opacity-60">
            {starting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Hammer className="w-4 h-4" />}Build now
          </button>
          {menu && app === 'app' && (
            <>
              <button type="button" aria-label="Close" className="fixed inset-0 z-30 cursor-default" onClick={() => setMenu(false)} />
              <div role="menu" className="absolute left-0 mt-1.5 z-40 w-60 rounded-card border border-slate-600 bg-paper shadow-xl p-1.5">
                <button role="menuitem" type="button" onClick={() => void rebuild('staging')} className="w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-slate-800"><div className="font-medium">Staging</div><div className="text-xs text-slate-400">Build the newest staging commit</div></button>
                <button role="menuitem" type="button" onClick={() => void rebuild('main')} className="w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-slate-800"><div className="font-medium">Production</div><div className="text-xs text-slate-400">Build the newest live commit</div></button>
              </div>
            </>
          )}
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400" aria-live="polite">
          <span className="relative flex w-2.5 h-2.5"><span className={`lb-a absolute inset-0 rounded-full bg-emerald-400 ${err ? 'hidden' : ''}`} style={{ animation: 'lb-ping 1.6s ease-out infinite' }} /><span className={`relative w-2.5 h-2.5 rounded-full ${err ? 'bg-rose-400' : 'bg-emerald-400'}`} /></span>
          {err ? 'Offline' : lastAt ? `Live · updated ${Math.max(0, Math.round((now - lastAt) / 1000))}s ago` : 'Connecting'}
        </div>
      </div>

      {flash && <div role="status" className="rounded-card border border-slate-600 bg-slate-800 px-4 py-2.5 text-sm" style={{ animation: 'lb-pop .3s ease-out' }}>{flash}</div>}
      {err && <p className="text-sm text-rose-300">{err}</p>}
      {!err && mode !== 'vercel' && <p className="text-xs text-slate-400 rounded-card border border-slate-700 px-3 py-2">{mode === 'estimated' ? 'Estimated status: worked out from what each site is serving.' : 'Status from GitHub.'} For the exact result, build time and build logs, add a Vercel access token to the server (secret name VERCEL_TOKEN).</p>}
      {!rows && !err && <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-20 rounded-card bg-slate-800/60 animate-pulse" />)}</div>}
      {rows && rows.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">No builds yet. Push to GitHub and it appears here.</Card>}

      {rows && rows.length > 0 && (active ? (
        <div role="status" className="relative overflow-hidden rounded-card border border-amber-400/50 bg-amber-500/10 px-4 py-3 flex items-center gap-3">
          <Loader2 className="w-5 h-5 text-amber-300 animate-spin shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-amber-200">Building now{buildingRows.length > 1 ? ` (${buildingRows.length})` : ''}</div>
            <div className="text-xs text-amber-100/80 truncate">{buildingRows[0].message || buildingRows[0].short} · {isProd(buildingRows[0]) ? 'Production' : 'Staging'} · {dur(now - new Date(buildingRows[0].created_at).getTime())}</div>
          </div>
          <span className="lb-a absolute left-0 bottom-0 h-0.5 w-2/5 bg-amber-400" style={{ animation: 'lb-slide 1.4s ease-in-out infinite' }} />
        </div>
      ) : (
        <div role="status" className="rounded-card border border-slate-700 px-4 py-2.5 text-sm text-slate-300 flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />Nothing is building right now.</div>
      ))}

      {rows && rows.length > 0 && curProd && curStage && sameLive && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${sameLive ? 'bg-emerald-500/15 text-emerald-300' : 'bg-sky-500/15 text-sky-300'}`}>Staging and production</span>
          <span className="text-xs text-slate-400">The live site and staging run the same version.</span>
        </div>
      )}

      {rows && rows.length > 0 && (
        <div className="flex gap-1 p-1 rounded-card bg-slate-800/70 w-fit" role="tablist" aria-label="Which builds to show">
          {([['all', `All builds (${items.length})`], ['failed', `Failed (${failedItems.length})`]] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={show === k} onClick={() => setShow(k)} className={`px-3 min-h-[36px] rounded-card text-sm font-medium ${show === k ? (k === 'failed' ? 'bg-rose-500/25 text-rose-200' : 'bg-slate-700 text-ink') : 'text-slate-400 hover:text-ink'}`}>{l}</button>
          ))}
        </div>
      )}
      {rows && show === 'failed' && shown.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">No failed builds in the latest {items.length}.</Card>}

      <div className="space-y-2.5">
        {shown.map((it) => {
          const r = first(it); const k = worst(it);
          const role: 'prod' | 'stage' | null = it.prod && it.prod.id === curProdId ? 'prod' : it.stage && it.stage.id === curStageId ? 'stage' : null;
          const shownRow = k === 'building' || k === 'queued' || k === 'failed' || k === 'blocked' ? ([it.prod, it.stage].find((x) => x && kindOf(x) === k) ?? r) : r;
          const took = k === 'building' || k === 'queued' ? now - new Date(shownRow.created_at).getTime() : shownRow.duration_ms ?? new Date(shownRow.updated_at).getTime() - new Date(shownRow.created_at).getTime();
          const tag = it.prod && it.stage ? { t: 'Staging and production', c: 'bg-emerald-500/15 text-emerald-300' } : it.prod ? { t: 'Production', c: 'bg-violet-500/20 text-violet-200' } : { t: 'Staging', c: 'bg-sky-500/20 text-sky-200' };
          return (
            <div key={it.key} role="button" tabIndex={0} onClick={() => setOpenKey(it.key)} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setOpenKey(it.key); } }} className="block w-full text-left rounded-card cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-field-500">
              <Card className={`p-4 overflow-hidden relative transition-colors hover:bg-slate-800/60 ${role === 'prod' ? 'ring-2 ring-emerald-400/70' : role === 'stage' ? 'ring-2 ring-sky-400/60' : k === 'building' ? 'ring-2 ring-amber-400/70' : k === 'failed' || k === 'blocked' ? 'ring-1 ring-rose-400/50' : ''}`}>
                <div className="flex items-start gap-3">
                  <span className={`mt-0.5 w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${role === 'prod' ? 'bg-emerald-400 text-emerald-950' : role === 'stage' ? 'bg-sky-400 text-sky-950' : META[k].tone}`}><StatusIcon k={k} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Pill r={shownRow} role={k === 'ready' ? role : null} />
                      <span className={`text-xs px-2 py-0.5 rounded-full ${tag.c}`}>{tag.t}</span>
                      <span className="text-xs text-slate-500 tabular-nums ml-auto">{k === 'old' ? '' : dur(took)}</span>
                    </div>
                    <div className="text-sm font-medium mt-1.5 flex items-center gap-2 min-w-0">
                      <span aria-label={k === 'failed' || k === 'blocked' ? 'Failed' : k === 'ready' ? 'Passed' : META[k].label} title={k === 'failed' || k === 'blocked' ? 'Failed' : k === 'ready' ? 'Passed' : META[k].label} className={`w-2.5 h-2.5 rounded-full shrink-0 ${k === 'failed' || k === 'blocked' ? 'bg-rose-500' : k === 'ready' ? 'bg-emerald-400' : k === 'building' || k === 'queued' ? 'bg-amber-400' : 'bg-slate-500'}`} />
                      <span className="truncate">{r.message || 'No message'}</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 truncate"><span className="font-mono">{r.short || '—'}</span>{shownRow.author ? ` · ${shownRow.author}` : ''} · {ago(r.created_at, now)}</div>
                    {(k === 'failed' || k === 'blocked') && shownRow.description && <p className="text-xs text-rose-300 mt-1.5">{shownRow.description}</p>}
                    {(k === 'failed' || k === 'blocked') && shownRow.sha && (
                      <button type="button" disabled={starting !== null} onClick={(e) => { e.stopPropagation(); void rebuild(branchOf(shownRow), shownRow.sha); }}
                        className="mt-2.5 inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-card bg-rose-600 text-white hover:bg-rose-700 text-sm font-semibold shadow-sm disabled:opacity-60">
                        {starting === shownRow.sha ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}Retry build
                      </button>
                    )}
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 mt-2 shrink-0" aria-hidden />
                </div>
                {(k === 'building' || k === 'queued') && <div className="absolute left-0 right-0 bottom-0 h-1 bg-slate-700/60 overflow-hidden"><span className="lb-a block h-full w-2/5 bg-amber-400" style={{ animation: 'lb-slide 1.4s ease-in-out infinite' }} /></div>}
              </Card>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-slate-500">Newest first, one row per build. Tap a build for its details and log. Updates every few seconds while something is building, and every 15 seconds otherwise.</p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0"><div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div><div className="text-sm mt-0.5 break-words">{children}</div></div>;
}

function Detail({ item, app, supabase, now, curProdId, curStageId, onBack, onRetry, starting }: { item: Item; app: 'app' | 'admin'; supabase: SupabaseClient; now: number; curProdId?: Id; curStageId?: Id; onBack: () => void; onRetry: (r: BuildRow) => void; starting: string | null }) {
  const r0 = first(item);
  const [copied, setCopied] = useState(false);
  const [log, setLog] = useState<{ id: Id; lines: string[] | null; loading: boolean } | null>(null);
  const loadLog = async (r: BuildRow) => {
    setLog({ id: r.id, lines: null, loading: true });
    const { data } = await supabase.functions.invoke('deploy-status', { body: { app, log: String(r.id) } });
    const d = data as { lines?: string[] } | null;
    setLog({ id: r.id, lines: d?.lines ?? null, loading: false });
  };
  const copy = async () => { try { await navigator.clipboard.writeText(r0.sha); setCopied(true); window.setTimeout(() => setCopied(false), 1500); } catch { /* clipboard blocked */ } };
  const rows = [item.prod, item.stage].filter(Boolean) as BuildRow[];
  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm text-slate-300 hover:text-ink min-h-[40px]"><ArrowLeft className="w-4 h-4" />Back to builds</button>
      <div>
        <h2 className="font-display font-semibold text-lg leading-snug">{r0.message || 'No message'}</h2>
        <div className="flex items-center gap-2 mt-1.5 flex-wrap text-xs text-slate-400">
          <button type="button" onClick={copy} className="inline-flex items-center gap-1 font-mono px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700" title="Copy the commit id">{copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}{r0.short || 'no commit'}</button>
          <span>{item.prod && item.stage ? 'Staging and production' : item.prod ? 'Production' : 'Staging'}</span>
        </div>
      </div>
      {rows.map((r) => {
        const k = kindOf(r); const prod = isProd(r);
        const role: 'prod' | 'stage' | null = k === 'ready' ? (r.id === curProdId ? 'prod' : r.id === curStageId ? 'stage' : null) : null;
        const took = k === 'building' || k === 'queued' ? now - new Date(r.created_at).getTime() : r.duration_ms ?? null;
        return (
          <Card key={String(r.id)} className={`p-4 space-y-4 ${k === 'failed' || k === 'blocked' ? 'ring-1 ring-rose-400/50' : k === 'building' ? 'ring-2 ring-amber-400/70' : ''}`}>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-display font-semibold">{prod ? 'Production' : 'Staging'}</span>
              <Pill r={r} role={role} />
              {r.replaced && k === 'ready' && role === null && <span className="text-xs text-slate-500">A newer build has taken its place.</span>}
            </div>
            {r.description && <p className={`text-sm ${k === 'failed' || k === 'blocked' ? 'text-rose-300' : 'text-slate-400'}`}>{r.description}</p>}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
              <Field label="Result">{META[k].label}</Field>
              <Field label="Build time">{took != null ? dur(took) : k === 'old' ? 'Not recorded' : '—'}</Field>
              <Field label="Branch">{r.ref || '—'}</Field>
              <Field label="Pushed">{stamp(r.created_at)}</Field>
              <Field label="Build started">{stamp(r.started_at ?? r.created_at)}</Field>
              <Field label="Build finished">{k === 'building' || k === 'queued' ? 'Still running' : stamp(r.finished_at ?? (k === 'old' ? null : r.updated_at))}</Field>
              <Field label="Commit author">{r.author || '—'}</Field>
              <Field label="Built by">{r.pushed_by || r.author || '—'}</Field>
              <Field label="Commit"><span className="font-mono">{r.short || '—'}</span></Field>
            </div>
            <div className="flex flex-wrap gap-2">
              {(k === 'failed' || k === 'blocked') && r.sha && <button type="button" disabled={starting !== null} onClick={() => onRetry(r)} className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-card bg-rose-600 text-white hover:bg-rose-700 text-sm font-semibold shadow-sm disabled:opacity-60">{starting === r.sha ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}Retry build</button>}
              {r.can_log ? <button type="button" onClick={() => loadLog(r)} className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-card bg-slate-700 hover:bg-slate-600 text-sm font-medium"><FileText className="w-4 h-4" />Build log</button> : null}
              {r.log_url && <a href={r.log_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-card border border-slate-600 hover:bg-slate-800 text-sm"><ExternalLink className="w-4 h-4" />{r.can_log ? 'Open in Vercel' : 'Build log'}</a>}
              {k === 'ready' && r.url && <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-card border border-slate-600 hover:bg-slate-800 text-sm"><ExternalLink className="w-4 h-4" />Open site</a>}
            </div>
            {log && log.id === r.id && (
              <div className="rounded-card bg-slate-950 border border-slate-700 overflow-hidden">
                <div className="px-3 py-1.5 text-xs text-slate-400 border-b border-slate-800">Build log</div>
                <pre className="p-3 text-[11px] leading-relaxed font-mono text-slate-300 overflow-auto max-h-[60vh] whitespace-pre-wrap break-words">{log.loading ? 'Loading…' : log.lines && log.lines.length ? log.lines.join('\n') : 'The log is not available. Open it in Vercel with the button above.'}</pre>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
