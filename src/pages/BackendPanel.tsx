import { useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Card } from '../components/ui';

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
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">{stat.map(([k, v]) => <Card key={k} className="p-3"><div className="text-xs text-slate-500">{k}</div><div className="text-lg font-semibold">{String(v ?? '—')}</div></Card>)}</div>
      <Card className="p-4"><h3 className="font-medium text-sm mb-2">Recent database changes</h3>
        {migs.length === 0 ? <p className="text-sm text-slate-500">None.</p> : <ul className="divide-y divide-slate-700/60 text-sm">{migs.map((m, i) => <li key={i} className="py-1.5 flex justify-between gap-2"><span className="truncate">{typeof m === 'string' ? m : m.name ?? m.version}</span><span className="text-xs text-slate-500 shrink-0">{typeof m === 'object' ? m.version ?? '' : ''}</span></li>)}</ul>}
      </Card>
    </div>
  );
}
