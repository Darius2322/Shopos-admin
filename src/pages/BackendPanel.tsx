import { useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Card } from '../components/ui';

interface SizeInfo { size_bytes: number; limit_bytes: number; used_pct: number }
const fmt = (b: number) => b >= 1073741824 ? `${(b / 1073741824).toFixed(2)} GB` : `${(b / 1048576).toFixed(1)} MB`;
/** How full the database is, with a warning from 70%. The limit is the one set in Platform Settings. */
function SizeCard({ supabase }: { supabase: SupabaseClient }) {
  const [i, setI] = useState<SizeInfo | null>(null);
  useEffect(() => { void supabase.rpc('admin_db_overview').then(({ data }) => { const x = (data as { info?: SizeInfo } | null)?.info; if (x) setI(x); }); }, [supabase]);
  if (!i) return null;
  const pct = Math.min(100, Math.max(0, i.used_pct));
  const level = pct >= 90 ? 'critical' : pct >= 70 ? 'watch' : 'good';
  const bar = level === 'critical' ? 'from-red-600 to-red-400' : level === 'watch' ? 'from-amber-600 to-amber-400' : 'from-teal-600 to-teal-400';
  return (
    <Card className="p-4 space-y-2">
      <div className="flex items-baseline justify-between gap-3"><h3 className="font-medium text-sm">Database size</h3><span className="text-sm tabular-nums">{fmt(i.size_bytes)} of {fmt(i.limit_bytes)} ({pct.toFixed(1)}%)</span></div>
      <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}><div className={`h-full rounded-full bg-gradient-to-r ${bar}`} style={{ width: `${pct}%`, minWidth: 4 }} /></div>
      {level !== 'good' && <p className={`text-xs ${level === 'critical' ? 'text-red-400' : 'text-amber-400'}`}>{level === 'critical' ? 'Almost full.' : 'Passed 70%.'} Raise the disk in Supabase under Project Settings, Compute and Disk, then raise the limit in Platform Settings.</p>}
    </Card>
  );
}

/** Database and server facts, read live from the backend (admins only). */
export default function BackendPanel({ supabase }: { supabase: SupabaseClient }) {
  const [d, setD] = useState<Record<string, any> | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    void supabase.rpc('admin_backend_info').then(({ data, error }) => { if (error) setErr('Could not load backend details.'); else setD(data as Record<string, any>); });
  }, [supabase]);
  if (err) return <p className="text-sm text-rust-500">{err}</p>;
  if (!d) return <p className="text-sm text-slate-400">Loading…</p>;
  const stat: [string, unknown][] = [['Postgres', d.postgres], ['Database size', d.db_size], ['Tables', d.tables], ['Server functions', d.functions], ['Businesses', d.businesses], ['Errors (24 h)', d.errors_24h], ['Warnings (24 h)', d.warns_24h]];
  const migs = ((d.migrations ?? []) as any[]).slice(0, 12);
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-400">One shared backend serves staging and production, so database and server-function changes are live for both the moment they are applied.</p>
      <SizeCard supabase={supabase} />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">{stat.map(([k, v]) => <Card key={k} className="p-3"><div className="text-xs text-slate-500">{k}</div><div className="text-lg font-semibold">{String(v ?? '—')}</div></Card>)}</div>
      <Card className="p-4"><h3 className="font-medium text-sm mb-2">Recent database changes</h3>
        {migs.length === 0 ? <p className="text-sm text-slate-500">None.</p> : <ul className="divide-y divide-slate-700/60 text-sm">{migs.map((m, i) => <li key={i} className="py-1.5 flex justify-between gap-2"><span className="truncate">{typeof m === 'string' ? m : m.name ?? m.version}</span><span className="text-xs text-slate-500 shrink-0">{typeof m === 'object' ? m.version ?? '' : ''}</span></li>)}</ul>}
      </Card>
    </div>
  );
}
