import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChangeUserEmail } from '../components/ChangeUserEmail';
import { SupabaseClient } from '@supabase/supabase-js';
import { Loader2, RefreshCw, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { Card, Skeleton, ErrorText } from '../components/ui';
import { friendlyError } from '../lib/friendlyError';

interface TableRow { name: string; rows: number; bytes: number; dead: number; row_bytes: number; scoped: boolean; last_maintained: string | null }
interface Overview {
  info: { version: string; started_at: string; size_bytes: number; limit_bytes: number; used_pct: number; extensions: number; tables: number; timezone: string; app_events: number; expired_link_requests: number; stale_rate_limits: number; soft_deleted: number; soft_deleted_overdue: number };
  health: { status: 'good' | 'watch' | 'critical'; notes: string[]; cache_hit_pct: number; connections: number; max_connections: number; long_queries: number; idle_in_transaction: number; tables_without_rls: number; dead_rows: number; live_rows: number };
  capacity: { remaining_bytes: number; bytes_per_sale: number; bytes_per_product: number; bytes_per_customer: number; bytes_per_business_actual: number; businesses: number };
  tables: TableRow[];
}

type Sub = 'overview' | 'perbiz' | 'capacity' | 'health' | 'events' | 'actions' | 'details';
const SUBS: [Sub, string][] = [['overview', 'Overview'], ['perbiz', 'Per business'], ['capacity', 'Capacity'], ['health', 'Health'], ['events', 'Events'], ['actions', 'Quick actions'], ['details', 'Details']];

const bytes = (b: number) => b >= 1073741824 ? `${(b / 1073741824).toFixed(2)} GB` : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : b >= 1024 ? `${Math.round(b / 1024)} KB` : `${Math.round(b)} B`;
const num = (v: number) => Math.floor(v).toLocaleString();
const ago = (iso: string | null) => { if (!iso) return 'never'; const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000); return s < 3600 ? `${Math.max(1, Math.floor(s / 60))}m ago` : s < 86400 ? `${Math.floor(s / 3600)}h ago` : `${Math.floor(s / 86400)}d ago`; };

function Meter({ pct }: { pct: number }) {
  const tone = pct >= 90 ? 'from-red-600 to-red-400' : pct >= 75 ? 'from-amber-600 to-amber-400' : 'from-teal-600 to-teal-400';
  return <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}><div className={`h-full rounded-full bg-gradient-to-r ${tone}`} style={{ width: `${Math.min(100, Math.max(pct > 0 ? 1.5 : 0, pct))}%` }} /></div>;
}
function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return <div className="rounded-xl bg-slate-800/70 p-3 min-w-0"><div className="text-[11px] text-slate-400">{label}</div><div className="text-xl font-semibold tnum mt-0.5 break-words">{value}</div>{sub && <div className="text-[11px] text-slate-500 mt-0.5">{sub}</div>}</div>;
}

type EvKind = 'app' | 'errors' | 'migrations';
interface Ev { at: string | null; level: string; source: string; kind: string; message: string; path?: string | null; app_version?: string | null; version?: string }
/** Events: buttons that show what has been happening in the database and app, newest first. */
function EventsPanel({ supabase }: { supabase: SupabaseClient }) {
  const [kind, setKind] = useState<EvKind>('app');
  const [rows, setRows] = useState<Ev[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const load = useCallback(async (k: EvKind) => {
    setKind(k); setRows(null); setErr(null);
    const { data, error } = await supabase.rpc('admin_db_events', { p_kind: k, p_limit: 150 });
    if (error) setErr(friendlyError(error, 'Could not load events.')); else setRows((data ?? []) as Ev[]);
  }, [supabase]);
  useEffect(() => { void load('app'); }, [load]);
  const BTN: [EvKind, string][] = [['app', 'App events'], ['errors', 'Errors only'], ['migrations', 'Database changes']];
  const shown = (rows ?? []).filter((r) => !q || `${r.message} ${r.source} ${r.kind} ${r.path ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  const tone = (l: string) => /error|fatal|critical/.test(l) ? 'text-red-400' : /warn/.test(l) ? 'text-amber-400' : 'text-slate-400';
  return (
    <Card className="p-4 space-y-3">
      <div className="flex flex-wrap gap-2">{BTN.map(([k, l]) => <button key={k} onClick={() => void load(k)} className={`text-sm px-3.5 min-h-[36px] rounded-full ${kind === k ? 'bg-field-600 text-white' : 'bg-slate-800 text-slate-300'}`}>{l}</button>)}
        <button onClick={() => void load(kind)} className="btn-secondary inline-flex items-center gap-1.5 text-xs min-h-[36px] px-3"><RefreshCw className="w-3.5 h-3.5" />Refresh</button></div>
      <input className="input w-full" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter these events" />
      <ErrorText>{err}</ErrorText>
      {rows === null && !err && <Skeleton rows={3} />}
      {rows && shown.length === 0 && <p className="text-sm text-slate-500">Nothing to show.</p>}
      <ul className="divide-y divide-slate-700/60 text-sm">
        {shown.map((r, i) => (
          <li key={i} className="py-2 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 text-xs"><span className={`font-semibold uppercase ${tone(r.level)}`}>{r.level}</span><span className="text-slate-400">{r.source}{r.kind ? ` · ${r.kind}` : ''}</span><span className="text-slate-500 ml-auto">{r.at ? new Date(r.at).toLocaleString() : r.version ?? ''}</span></div>
            <div className="break-words">{r.message}</div>
            {(r.path || r.app_version) && <div className="text-xs text-slate-500">{[r.path, r.app_version && `v${r.app_version}`].filter(Boolean).join(' · ')}</div>}
          </li>))}
      </ul>
    </Card>
  );
}

/** Database: how full it is, how many more businesses and transactions fit, health, safe maintenance jobs and table details.
 * Capacity figures are ESTIMATES built from the real average row sizes in your database (including a margin for indexes). */
export default function DatabasePage({ supabase }: { supabase: SupabaseClient }) {
  const [sub, setSub] = useState<Sub>('overview');
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    const { data: d, error: e } = await supabase.rpc('admin_db_overview');
    if (e) setError(friendlyError(e, 'Could not read the database details.')); else setData(d as Overview);
    setLoading(false);
  }, [supabase]);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display font-semibold text-lg">Database</h2>
          <p className="text-xs text-slate-400">Space, capacity and health of the ShopOS database. Figures are read live; capacity numbers are estimates.</p>
        </div>
        <button onClick={() => void load()} disabled={loading} className="btn-secondary inline-flex items-center gap-1.5 text-xs min-h-[36px] px-3 shrink-0"><RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh</button>
      </div>
      <div className="flex gap-1 overflow-x-auto pb-1" role="tablist">
        {SUBS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={sub === k} onClick={() => setSub(k)} className={`text-sm px-3.5 min-h-[36px] rounded-full whitespace-nowrap ${sub === k ? 'bg-field-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>{l}</button>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
      {loading && !data ? <Skeleton /> : data && (
        <>
          {sub === 'overview' && <Overview d={data} />}
          {sub === 'perbiz' && <PerBusiness supabase={supabase} />}
          {sub === 'capacity' && <Capacity d={data} supabase={supabase} onChanged={load} />}
          {sub === 'health' && <Health d={data} />}
          {sub === 'actions' && <Actions d={data} supabase={supabase} onDone={load} />}
          {sub === 'events' && <EventsPanel supabase={supabase} />}
      {sub === 'details' && <Details d={data} />}
        </>
      )}
    </div>
  );
}

function Overview({ d }: { d: Overview }) {
  const { info, health, capacity } = d;
  const StatusIcon = health.status === 'good' ? CheckCircle2 : health.status === 'watch' ? AlertTriangle : XCircle;
  const tone = health.status === 'good' ? 'text-emerald-400' : health.status === 'watch' ? 'text-amber-400' : 'text-red-400';
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-baseline justify-between gap-3 mb-2"><div className="text-sm font-medium">Space used</div><div className="text-sm tnum">{bytes(info.size_bytes)} of {bytes(info.limit_bytes)}</div></div>
        <Meter pct={Number(info.used_pct)} />
        <p className="text-xs text-slate-400 mt-2">{Number(info.used_pct)}% used · {bytes(capacity.remaining_bytes)} free on the plan size set under Capacity.</p>
      </Card>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Tile label="Businesses" value={num(capacity.businesses)} sub="not deleted" />
        <Tile label="Tables" value={num(info.tables)} />
        <Tile label="Live rows" value={num(health.live_rows)} />
        <Tile label="Soft-deleted" value={num(info.soft_deleted)} sub={info.soft_deleted_overdue ? `${info.soft_deleted_overdue} past 30 days` : undefined} />
      </div>
      <Card>
        <div className={`flex items-center gap-2 text-sm font-medium ${tone}`}><StatusIcon className="w-4 h-4" /> {health.status === 'good' ? 'Healthy' : health.status === 'watch' ? 'Worth watching' : 'Needs attention'}</div>
        {health.notes.length > 0 ? <ul className="text-xs text-slate-300 mt-2 space-y-1 list-disc pl-4">{health.notes.map((n) => <li key={n}>{n}</li>)}</ul> : <p className="text-xs text-slate-400 mt-1">No problems found.</p>}
      </Card>
    </div>
  );
}

function Capacity({ d, supabase, onChanged }: { d: Overview; supabase: SupabaseClient; onChanged: () => Promise<void> }) {
  const { info, capacity: c } = d;
  const [limitMb, setLimitMb] = useState(String(Math.round(info.limit_bytes / 1048576)));
  const [planMb, setPlanMb] = useState(() => String(Math.max(1, Math.round((c.bytes_per_business_actual || 5 * 1048576) / 1048576 * 10) / 10)));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const free = c.remaining_bytes;
  const perBiz = Math.max(1, Number(planMb) || 0) * 1048576;
  const moreBiz = Math.floor(free / perBiz);
  const perSaleKb = c.bytes_per_sale, perProd = c.bytes_per_product;
  const moreSales = Math.floor(free / Math.max(1, perSaleKb));
  const moreProducts = Math.floor(free / Math.max(1, perProd));

  async function saveLimit() {
    setBusy(true); setErr(null); setMsg(null);
    const { error } = await supabase.rpc('admin_set_db_limit', { p_mb: Math.round(Number(limitMb)) });
    if (error) setErr(friendlyError(error, 'Could not save the plan size. Enter a number between 100 and 1,000,000.')); else { setMsg('Plan size saved.'); await onChanged(); }
    setBusy(false);
  }

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <div className="text-sm font-medium">How much room is left</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <Tile label="More businesses" value={num(moreBiz)} sub={`at ${planMb || 0} MB each`} />
          <Tile label="More transactions" value={num(moreSales)} sub={`about ${bytes(perSaleKb)} each`} />
          <Tile label="More products" value={num(moreProducts)} sub={`about ${bytes(perProd)} each`} />
        </div>
        <p className="text-[11px] text-slate-500">Each number assumes ALL the free space goes to that one thing, so they are not additive. Estimates use the real average size of rows in your tables plus a margin for indexes. Treat them as a guide, not a guarantee.</p>
      </Card>

      <Card className="space-y-2">
        <div className="text-sm font-medium">Planning size per business</div>
        <p className="text-xs text-slate-400">Today the {c.businesses} business{c.businesses === 1 ? '' : 'es'} use about {c.bytes_per_business_actual ? bytes(c.bytes_per_business_actual) : 'no measurable space'} each on average. Busy shops grow over time, so plan with a larger figure.</p>
        <label className="flex items-center gap-2 text-sm">
          <input type="number" min={0.1} step={0.1} value={planMb} onChange={(e) => setPlanMb(e.target.value)} className="input w-28" aria-label="Planning size per business in megabytes" /> MB per business
        </label>
        <div className="flex flex-wrap gap-1.5">
          {[5, 20, 50, 100].map((m) => <button key={m} onClick={() => setPlanMb(String(m))} className="text-xs px-2.5 min-h-[30px] rounded-full bg-slate-800 text-slate-300 hover:bg-slate-700">{m} MB</button>)}
        </div>
      </Card>

      <Card className="space-y-2">
        <div className="text-sm font-medium">Plan size</div>
        <p className="text-xs text-slate-400">The database size your Supabase plan includes. Set it so the percentages above are right. Supabase's own dashboard is the final word on billing.</p>
        <div className="flex items-center gap-2">
          <input type="number" min={100} value={limitMb} onChange={(e) => setLimitMb(e.target.value)} className="input w-32" aria-label="Plan size in megabytes" /> <span className="text-sm">MB</span>
          <button onClick={() => void saveLimit()} disabled={busy} className="btn-primary inline-flex items-center gap-1.5 min-h-[40px] px-4">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Save</button>
        </div>
        {msg && <p className="text-xs text-emerald-400">{msg}</p>}<ErrorText>{err}</ErrorText>
      </Card>
    </div>
  );
}

function Health({ d }: { d: Overview }) {
  const { health: h } = d;
  const rows: [string, string, boolean][] = [
    ['Cache hit rate', `${h.cache_hit_pct}%`, Number(h.cache_hit_pct) >= 90],
    ['Connections', `${h.connections} of ${h.max_connections}`, h.connections / Math.max(1, h.max_connections) <= 0.8],
    ['Queries running over 5 min', String(h.long_queries), h.long_queries === 0],
    ['Stuck transactions', String(h.idle_in_transaction), h.idle_in_transaction === 0],
    ['Tables without row-level security', String(h.tables_without_rls), h.tables_without_rls === 0],
    ['Dead rows', `${num(h.dead_rows)} of ${num(h.live_rows + h.dead_rows)}`, !(h.live_rows > 1000 && h.dead_rows / Math.max(1, h.live_rows + h.dead_rows) > 0.2)],
  ];
  return (
    <Card className="divide-y divide-slate-800">
      {rows.map(([l, v, ok]) => (
        <div key={l} className="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0">
          <span className="text-slate-300">{l}</span>
          <span className={`tnum inline-flex items-center gap-1.5 ${ok ? 'text-emerald-400' : 'text-amber-400'}`}>{ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}{v}</span>
        </div>
      ))}
    </Card>
  );
}

const ACTIONS: { key: string; title: string; text: string; count?: (d: Overview) => number | null }[] = [
  { key: 'analyze', title: 'Refresh statistics', text: 'Updates the numbers the database uses to plan queries and these estimates. Safe at any time.' },
  { key: 'purge_events', title: 'Clear old monitor events', text: 'Removes monitor events older than 30 days.', count: (d) => d.info.app_events },
  { key: 'purge_rate_limits', title: 'Clear stale rate-limit counters', text: 'Removes request counters older than a day.', count: (d) => d.info.stale_rate_limits },
  { key: 'purge_link_requests', title: 'Clear expired device-link codes', text: 'Removes device-link codes older than a day. They expire after 2 minutes anyway.', count: (d) => d.info.expired_link_requests },
  { key: 'purge_site_visits', title: 'Clear old visit records', text: 'Removes website visit records older than 180 days. Older traffic charts will shrink.' },
];

function Actions({ d, supabase, onDone }: { d: Overview; supabase: SupabaseClient; onDone: () => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  async function run(key: string) {
    setBusy(key); setResult(null);
    const { data, error } = await supabase.rpc('admin_db_action', { p_action: key });
    if (error) setResult({ ok: false, text: friendlyError(error, 'That did not work. Please try again.') });
    else { setResult({ ok: true, text: String((data as { message?: string })?.message ?? 'Done.') }); await onDone(); }
    setBusy(null);
  }
  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-400">A fixed list of safe maintenance jobs. None of them touch business data (sales, products, customers). Each run is written to the audit log.</p>
      {result && <p className={`text-sm rounded-xl p-3 ${result.ok ? 'bg-emerald-500/10 text-emerald-300' : 'bg-red-500/10 text-red-300'}`} role="status">{result.text}</p>}
      {ACTIONS.map((a) => (
        <Card key={a.key} className="flex items-center justify-between gap-3">
          <div className="min-w-0"><p className="text-sm font-medium">{a.title}</p><p className="text-xs text-slate-400 mt-0.5">{a.text}</p>{a.count && <p className="text-[11px] text-slate-500 mt-0.5 tnum">{num(a.count(d) ?? 0)} on record</p>}</div>
          <button onClick={() => void run(a.key)} disabled={!!busy} className="btn-secondary shrink-0 inline-flex items-center gap-1.5 min-h-[40px] px-4 text-sm">{busy === a.key && <Loader2 className="w-4 h-4 animate-spin" />} Run</button>
        </Card>
      ))}
    </div>
  );
}

function Details({ d }: { d: Overview }) {
  const { info } = d;
  const [q, setQ] = useState('');
  const tables = useMemo(() => d.tables.filter((t) => t.name.includes(q.trim().toLowerCase())), [d.tables, q]);
  const total = d.tables.reduce((s, t) => s + t.bytes, 0) || 1;
  return (
    <div className="space-y-4">
      <Card className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        {([['Engine', info.version], ['Time zone', info.timezone], ['Running since', new Date(info.started_at).toLocaleString()], ['Extensions', String(info.extensions)], ['Tables', String(info.tables)], ['Total size', bytes(info.size_bytes)]] as [string, string][]).map(([l, v]) => (
          <div key={l} className="min-w-0"><div className="text-[11px] text-slate-500">{l}</div><div className="truncate" title={v}>{v}</div></div>
        ))}
      </Card>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a table" className="input w-full" aria-label="Find a table" />
      <Card className="p-0 overflow-x-auto">
        <table className="w-full text-xs min-w-[520px]">
          <thead><tr className="text-left text-slate-500"><th className="p-3 font-medium">Table</th><th className="p-3 font-medium text-right">Rows</th><th className="p-3 font-medium text-right">Size</th><th className="p-3 font-medium w-28">Share</th><th className="p-3 font-medium text-right">Maintained</th></tr></thead>
          <tbody>
            {tables.map((t) => (
              <tr key={t.name} className="border-t border-slate-800">
                <td className="p-3 font-mono">{t.name}</td><td className="p-3 text-right tnum">{num(t.rows)}</td><td className="p-3 text-right tnum">{bytes(t.bytes)}</td>
                <td className="p-3"><div className="h-1 rounded-full bg-slate-800"><div className="h-full rounded-full bg-teal-500" style={{ width: `${Math.max(2, (t.bytes / total) * 100)}%` }} /></div></td>
                <td className="p-3 text-right text-slate-400">{ago(t.last_maintained)}</td>
              </tr>
            ))}
            {!tables.length && <tr><td colSpan={5} className="p-4 text-center text-slate-500">No table matches.</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

interface BizUsage { id: string; name: string; status: string; created_at: string; rows: number; bytes: number; top: { table: string; rows: number; bytes: number }[] }
interface Usage { businesses: BizUsage[]; db_bytes: number; limit_bytes: number; free_bytes: number; scoped_bytes: number; shared_bytes: number }

interface BizFull {
  business: Record<string, string | number | boolean | null>;
  tables: { table: string; rows: number; bytes: number; last_at: string | null }[];
  staff: { user_id?: string | null; name: string | null; role: string | null; status: string | null; last_login_at: string | null }[];
}
const when = (iso: unknown) => (typeof iso === 'string' && iso ? new Date(iso).toLocaleString() : 'Never');
/** A whole page for one business: who they are, how much space they use, every table, and their team. Opens in place of the list, with a Back button. */
function BusinessFull({ supabase, b, dbBytes, onBack }: { supabase: SupabaseClient; b: BizUsage; dbBytes: number; onBack: () => void }) {
  const [d, setD] = useState<BizFull | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [emailFor, setEmailFor] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => {
    let live = true;
    void supabase.rpc('admin_db_business_detail', { p_id: b.id }).then(({ data, error }) => {
      if (!live) return;
      if (error) setErr(friendlyError(error, 'Could not load this business.')); else setD(data as BizFull);
    });
    return () => { live = false; };
  }, [supabase, b.id]);
  const biz = d?.business;
  const facts: [string, string][] = biz ? [
    ['Status', String(biz.status ?? '').replace(/_/g, ' ') || 'Unknown'],
    ['Type', String(biz.business_type ?? 'Not set')],
    ['Phone', String(biz.phone ?? 'Not set')],
    ['Email', String(biz.email ?? 'Not set')],
    ['Address', String(biz.address ?? 'Not set')],
    ['Currency', String(biz.currency ?? 'Not set')],
    ['Joined', when(biz.created_at)],
    ['Last active', `${when(biz.last_active_at)}${biz.last_activity_kind ? ` (${biz.last_activity_kind})` : ''}`],
    ['Branches', biz.branches_enabled ? `On, up to ${biz.branch_limit ?? 'unlimited'}` : 'Off'],
    ['Set-up finished', biz.onboarding_completed ? 'Yes' : 'No'],
    ['Plan expires', biz.activation_expires_at ? when(biz.activation_expires_at) : 'Not set'],
    ['Paused', biz.paused_at ? `${when(biz.paused_at)}${biz.pause_reason ? `: ${biz.pause_reason}` : ''}` : 'No'],
    ['Link name', String(biz.slug ?? 'Not set')],
  ] : [];
  return (
    <div className="space-y-4">
      <button onClick={onBack} className="btn-secondary inline-flex items-center gap-1.5 text-sm min-h-[40px] px-3">← Back to all businesses</button>
      <Card className="space-y-1">
        <h2 className="font-display text-xl font-semibold break-words">{b.name}</h2>
        <p className="text-xs text-slate-400">{bytes(b.bytes)} used · {num(b.rows)} records · {dbBytes ? ((b.bytes / dbBytes) * 100).toFixed(1) : '0'}% of the database</p>
      </Card>
      <ErrorText>{err}</ErrorText>
      {!d && !err && <Skeleton rows={4} />}
      {emailFor && <ChangeUserEmail supabase={supabase} userId={emailFor.id} name={emailFor.name} onClose={() => setEmailFor(null)} />}
      {d && (
        <>
          <Card className="space-y-2">
            <div className="text-sm font-medium">Business details</div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
              {facts.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-[11px] text-slate-400">{k}</dt><dd className="break-words">{v}</dd></div>)}
            </dl>
          </Card>
          <Card className="space-y-2">
            <div className="text-sm font-medium">Team ({d.staff.length})</div>
            {d.staff.length === 0 ? <p className="text-xs text-slate-500">No team members found.</p> : (
              <ul className="divide-y divide-slate-800 text-sm">
                {d.staff.map((m, i) => <li key={i} className="py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5"><span className="min-w-0 truncate">{m.name || 'Unnamed'} <span className="text-xs text-slate-400">· {m.role ?? 'staff'}{m.status && m.status !== 'active' ? ` · ${m.status}` : ''}</span></span><span className="text-xs text-slate-500 flex items-center gap-2">Last sign-in: {when(m.last_login_at)}{m.user_id && <button type="button" onClick={() => setEmailFor({ id: m.user_id as string, name: m.name || 'Unnamed' })} className="underline underline-offset-2 text-field-500 hover:text-field-600 min-h-[32px]">Change email</button>}</span></li>)}
              </ul>
            )}
          </Card>
          <Card className="space-y-2">
            <div className="text-sm font-medium">Where the space goes ({d.tables.length} tables)</div>
            {d.tables.length === 0 ? <p className="text-xs text-slate-500">No records yet.</p> : (
              <ul className="divide-y divide-slate-800 text-sm">
                {d.tables.map((t) => (
                  <li key={t.table} className="py-2">
                    <div className="flex justify-between gap-3"><span className="font-mono text-xs truncate">{t.table}</span><span className="tnum text-xs text-slate-300 shrink-0">{num(t.rows)} rows · {bytes(t.bytes)}</span></div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden mt-1"><div className="h-full rounded-full bg-gradient-to-r from-teal-600 to-teal-400" style={{ width: `${b.bytes ? Math.min(100, (t.bytes / b.bytes) * 100) : 0}%`, minWidth: 4 }} /></div>
                    {t.last_at && <p className="text-[11px] text-slate-500 mt-0.5">Latest record: {when(t.last_at)}</p>}
                  </li>))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

/** How much of the database each business is using, how fast it is growing, and a rough guide to how many more businesses fit.
 * Sizes are the real stored row sizes per business plus 35% for indexes, so they are estimates, not exact bytes. */
function PerBusiness({ supabase }: { supabase: SupabaseClient }) {
  const [u, setU] = useState<Usage | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => {
    void supabase.rpc('admin_db_by_business').then(({ data, error }) => { if (error) setErr(friendlyError(error, 'Could not read per-business usage.')); else setU(data as Usage); });
  }, [supabase]);
  const calc = useMemo(() => {
    if (!u) return null;
    const list = u.businesses;
    const totalBiz = list.reduce((s, b) => s + b.bytes, 0);
    const avg = list.length ? totalBiz / list.length : 0;
    const days = (b: BizUsage) => Math.max(1, (Date.now() - new Date(b.created_at).getTime()) / 86400000);
    const perDay = list.reduce((s, b) => s + b.bytes / days(b), 0);
    const fixed = u.shared_bytes;
    const room = Math.max(0, u.free_bytes);
    return { totalBiz, avg, perDay, room, fixed, daysLeft: perDay > 0 ? Math.floor(room / perDay) : null };
  }, [u]);
  if (err) return <Card><ErrorText>{err}</ErrorText></Card>;
  if (!u || !calc) return <Skeleton />;
  const openBiz = open ? u.businesses.find((x) => x.id === open) : null;
  if (openBiz) return <BusinessFull supabase={supabase} b={openBiz} dbBytes={u.db_bytes} onBack={() => setOpen(null)} />;
  const max = Math.max(1, ...u.businesses.map((b) => b.bytes));
  const shown = u.businesses.filter((b) => b.name.toLowerCase().includes(q.trim().toLowerCase()));
  const scenarios = [1, 5, 20, 50];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Tile label="Database total" value={bytes(u.db_bytes)} sub={`of ${bytes(u.limit_bytes)}`} />
        <Tile label="Free space" value={bytes(u.free_bytes)} />
        <Tile label="All businesses" value={bytes(calc.totalBiz)} sub={`${u.businesses.length} business${u.businesses.length === 1 ? '' : 'es'}`} />
        <Tile label="Shared / system" value={bytes(u.shared_bytes)} sub="tables not owned by one business, indexes, logs" />
      </div>
      <Card className="space-y-2">
        <div className="text-sm font-medium">How many more businesses can I add?</div>
        <p className="text-xs text-slate-400">Today a business uses {bytes(calc.avg)} on average. The table shows how many more fit in the {bytes(calc.room)} that is free, if each one grows to the size on the left.</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {scenarios.map((m) => <div key={m} className="rounded-xl bg-slate-800/70 p-3"><div className="text-[11px] text-slate-400">If each uses {m} MB</div><div className="text-lg font-semibold tnum">{num(Math.floor(calc.room / (m * 1048576)))}</div><div className="text-[11px] text-slate-500">more businesses</div></div>)}
        </div>
        <p className="text-xs text-slate-300">{calc.perDay > 0 ? <>At today's pace the businesses together add about <b>{bytes(calc.perDay)}</b> a day, so the free space would last roughly <b>{calc.daysLeft !== null && calc.daysLeft > 3650 ? 'more than 10 years' : `${num(calc.daysLeft ?? 0)} days`}</b> with no new businesses. New businesses and busier months shorten that.</> : 'There is not enough activity yet to measure growth.'}</p>
      </Card>
      <input className="input w-full" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a business" aria-label="Find a business" />
      <div className="space-y-2">
        {shown.length === 0 && <Card><p className="text-sm text-slate-500 text-center">No business matches.</p></Card>}
        {shown.map((b) => (
          <Card key={b.id} className="space-y-2">
            <button onClick={() => setOpen(b.id)} className="w-full text-left" aria-label={`Open ${b.name}`}>
              <div className="flex items-baseline justify-between gap-3"><span className="font-medium truncate">{b.name}</span><span className="tnum text-sm shrink-0">{bytes(b.bytes)}</span></div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden mt-1.5"><div className="h-full rounded-full bg-gradient-to-r from-teal-600 to-teal-400" style={{ width: `${(b.bytes / max) * 100}%`, minWidth: b.bytes ? 6 : 0 }} /></div>
              <p className="text-[11px] text-slate-500 mt-1">{num(b.rows)} records · {u.db_bytes ? ((b.bytes / u.db_bytes) * 100).toFixed(1) : '0'}% of the database · since {new Date(b.created_at).toLocaleDateString()} · {b.status.replace(/_/g, ' ')}</p>
            </button>
          </Card>
        ))}
      </div>
      <p className="text-[11px] text-slate-500">Sizes count each business's own records. Line items that belong to a sale (not tagged with a business) are in "Shared / system". Supabase's dashboard is the final word on billing.</p>
    </div>
  );
}
