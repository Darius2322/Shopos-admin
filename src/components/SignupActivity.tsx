import { useCallback, useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Bot, UserCheck, Clock, CalendarCheck, Store, RefreshCw } from 'lucide-react';
import { Card } from './ui';

interface Row {
  kind: 'owner' | 'booking'; id: string; name: string; contact: string | null; email: string | null; phone: string | null;
  signed_up_at: string; decided_at: string | null; how: string; account_status: string | null; last_sign_in: string | null;
  sales: number; last_sale: string | null; products: number; customers: number; people: number; ends_at: string | null;
}

const when = (iso: string) => new Date(iso).toLocaleString('en-KE', { timeZone: 'Africa/Nairobi', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const ago = (iso: string) => { const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000); return s < 90 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`; };
const since = (iso: string) => { const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000); return d < 1 ? 'Today' : d === 1 ? '1 day' : `${d} days`; };
const HOW: Record<string, { label: string; tone: string }> = {
  automatic: { label: 'Automatic', tone: 'bg-emerald-500/15 text-emerald-300' },
  approved_by_you: { label: 'Approved by you', tone: 'bg-sky-500/15 text-sky-300' },
  pending: { label: 'Waiting', tone: 'bg-amber-500/15 text-amber-300' },
  rejected: { label: 'Rejected', tone: 'bg-rose-500/15 text-rose-300' },
  info_requested: { label: 'Info asked', tone: 'bg-slate-600/40 text-slate-300' }
};

/** Every sign-up in one list: how it happened (automatic or approved by you), when, and what they have done since. */
export function SignupActivity({ supabase }: { supabase: SupabaseClient }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [filter, setFilter] = useState<'all' | 'automatic' | 'approved_by_you' | 'pending'>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [err, setErr] = useState(false);
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_signup_feed', { p_limit: 100 });
    if (error) { setErr(true); return; }
    setErr(false); setRows((data as Row[]) ?? []);
  }, [supabase]);
  useEffect(() => { void load(); const t = window.setInterval(() => { if (!document.hidden) void load(); }, 30000); return () => window.clearInterval(t); }, [load]);

  const shown = (rows ?? []).filter((r) => filter === 'all' || r.how === filter);
  const auto = (rows ?? []).filter((r) => r.how === 'automatic').length;
  const manual = (rows ?? []).filter((r) => r.how === 'approved_by_you').length;

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <div className="text-sm font-semibold">Sign-up activity</div>
          <p className="text-xs text-slate-400 mt-0.5">{rows ? `${auto} automatic · ${manual} approved by you` : 'Loading…'}</p>
        </div>
        <div className="flex items-center gap-1.5">
          {(['all', 'automatic', 'approved_by_you', 'pending'] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`px-2.5 min-h-[32px] rounded-full text-xs ${filter === f ? 'bg-slate-600 text-ink' : 'bg-slate-800/70 text-slate-400 hover:text-ink'}`}>{f === 'all' ? 'All' : f === 'automatic' ? 'Automatic' : f === 'approved_by_you' ? 'By you' : 'Waiting'}</button>
          ))}
          <button onClick={() => void load()} aria-label="Refresh" className="w-8 h-8 rounded-full bg-slate-800/70 text-slate-400 hover:text-ink flex items-center justify-center"><RefreshCw className="w-3.5 h-3.5" /></button>
        </div>
      </div>
      {err && <p className="text-sm text-rose-300 mt-3">Could not load sign-ups.</p>}
      {rows && shown.length === 0 && <p className="text-sm text-slate-400 mt-4">Nothing here yet.</p>}
      <ul className="mt-3 divide-y divide-slate-700/60">
        {shown.map((r) => {
          const h = HOW[r.how] ?? { label: r.how, tone: 'bg-slate-600/40 text-slate-300' };
          const key = `${r.kind}:${r.id}`; const isOpen = open === key;
          const lastSeen = [r.last_sign_in, r.last_sale].filter(Boolean).sort().pop() ?? null;
          return (
            <li key={key} className="py-2.5">
              <button onClick={() => setOpen(isOpen ? null : key)} aria-expanded={isOpen} className="w-full text-left flex items-start gap-3">
                <span className={`mt-0.5 w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${h.tone}`}>{r.how === 'automatic' ? <Bot className="w-4 h-4" /> : r.how === 'approved_by_you' ? <UserCheck className="w-4 h-4" /> : <Clock className="w-4 h-4" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 flex-wrap"><span className="text-sm font-medium truncate">{r.name}</span><span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${h.tone}`}>{h.label}</span><span className="text-[11px] text-slate-400 inline-flex items-center gap-1">{r.kind === 'booking' ? <CalendarCheck className="w-3 h-3" /> : <Store className="w-3 h-3" />}{r.kind === 'booking' ? 'Booking' : 'Business'}</span></span>
                  <span className="block text-xs text-slate-400 mt-0.5">{r.contact ?? ''}{r.email ? ` · ${r.email}` : ''}</span>
                  <span className="block text-xs text-slate-500 mt-0.5">Signed up {when(r.signed_up_at)} ({ago(r.signed_up_at)}){lastSeen ? ` · last active ${ago(lastSeen)}` : r.account_status ? ' · has not signed in yet' : ''}</span>
                </span>
              </button>
              {isOpen && (
                <div className="mt-2.5 ml-11 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {[[r.kind === 'booking' ? 'Bookings' : 'Sales', r.sales], [r.kind === 'booking' ? 'Services added' : 'Products added', r.products], [r.kind === 'booking' ? 'Staff added' : 'People', r.people], [r.kind === 'booking' ? '' : 'Customers', r.kind === 'booking' ? '' : r.customers]].filter(([l]) => l).map(([l, v]) => (
                    <div key={String(l)} className="rounded-lg bg-slate-800/70 px-3 py-2"><div className="text-slate-400">{l}</div><div className="text-base font-semibold tabular-nums">{String(v)}</div></div>
                  ))}
                  <div className="rounded-lg bg-slate-800/70 px-3 py-2"><div className="text-slate-400">Account age</div><div className="text-base font-semibold">{since(r.signed_up_at)}</div></div>
                  <div className="rounded-lg bg-slate-800/70 px-3 py-2"><div className="text-slate-400">Last sign-in</div><div className="text-sm font-medium">{r.last_sign_in ? when(r.last_sign_in) : 'Never'}</div></div>
                  <div className="rounded-lg bg-slate-800/70 px-3 py-2"><div className="text-slate-400">{r.kind === 'booking' ? 'Last booking' : 'Last sale'}</div><div className="text-sm font-medium">{r.last_sale ? when(r.last_sale) : 'None yet'}</div></div>
                  {r.ends_at && <div className="rounded-lg bg-slate-800/70 px-3 py-2"><div className="text-slate-400">Trial ends</div><div className="text-sm font-medium">{when(r.ends_at)}</div></div>}
                  <div className="rounded-lg bg-slate-800/70 px-3 py-2"><div className="text-slate-400">How</div><div className="text-sm font-medium">{h.label}{r.how === 'approved_by_you' && r.decided_at ? ` · ${when(r.decided_at)}` : ''}</div></div>
                  <div className="rounded-lg bg-slate-800/70 px-3 py-2"><div className="text-slate-400">Status</div><div className="text-sm font-medium capitalize">{(r.account_status ?? 'none').replace('_', ' ')}</div></div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
