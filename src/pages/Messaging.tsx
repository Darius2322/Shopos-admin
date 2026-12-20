import { useCallback, useEffect, useMemo, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Card, EmptyState, ErrorText, Skeleton } from '../components/ui';
import { askPrompt, showAlert } from '../lib/dialog';
import { rpcStep } from '../lib/stepUp';
import { Toggle } from '../components/ApiBits';

const kes = (n: number | string) => `KES ${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const CH: Record<string, string> = { sms: 'SMS', whatsapp_utility: 'WhatsApp (service)', whatsapp_marketing: 'WhatsApp (offers)' };
const PURPOSE = (p: string) => p.replace(/[_-]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
const when = (s: string | null) => (s ? new Date(s).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Never');

function useRpc<T>(supabase: SupabaseClient, fn: string, args?: Record<string, unknown>, every = 30_000) {
  const [d, setD] = useState<T | null>(null);
  const [err, setErr] = useState('');
  const key = JSON.stringify(args ?? {});
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) { setErr(error.message); return; }
    setErr(''); setD(data as T);
  }, [supabase, fn, key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); if (!every) return; const t = setInterval(() => void load(), every); return () => clearInterval(t); }, [load, every]);
  return { d, err, load };
}

const Stat = ({ label, value, sub, warn }: { label: string; value: React.ReactNode; sub?: string; warn?: boolean }) => (
  <Card className="p-3"><div className="text-xs text-slate-400">{label}</div><div className={`text-xl font-semibold tnum ${warn ? 'text-amber-400' : ''}`}>{value}</div>{sub && <div className="text-[11px] text-slate-400 mt-0.5">{sub}</div>}</Card>
);

const StatusChip = ({ s }: { s: string }) => (
  <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${s === 'failed' ? 'bg-red-500/15 text-red-400' : s === 'delivered' || s === 'read' ? 'bg-emerald-500/15 text-emerald-400' : s === 'sent' ? 'bg-sky-500/15 text-sky-300' : 'bg-amber-500/15 text-amber-400'}`}>{PURPOSE(s)}</span>
);

/* ---------------- Overview ---------------- */
interface Ov {
  enabled: boolean; prices: { channel: string; price_kes: number }[]; sent_24h: number; sent_7d: number; sent_30d: number; failed_7d: number; spent_30d: number;
  credit_held: number; shops_with_credit: number; shops_paused: number; low_credit: number; optouts: number;
  by_channel: { channel: string; total: number; failed: number; spent: number }[]; by_purpose: { purpose: string; total: number }[]; by_status: { status: string; total: number }[];
  daily: { day: string; total: number; failed: number }[]; top_shops: { id: string; name: string; total: number; spent: number }[];
}
export function MsgOverview({ supabase }: { supabase: SupabaseClient }) {
  const { d, err } = useRpc<Ov>(supabase, 'admin_msg_overview');
  if (err) return <ErrorText>{err}</ErrorText>;
  if (!d) return <Skeleton rows={5} />;
  const max = Math.max(1, ...d.daily.map((x) => x.total));
  const maxP = Math.max(1, ...d.by_purpose.map((x) => x.total));
  return (
    <div className="space-y-4">
      {!d.enabled && <Card className="p-4 border-amber-500/50"><div className="text-sm font-semibold text-amber-400">Messaging is switched off for every shop</div><p className="text-xs text-slate-400 mt-1">Turn it back on under Settings.</p></Card>}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        <Stat label="Sent in 24 hours" value={d.sent_24h.toLocaleString()} />
        <Stat label="Sent in 7 days" value={d.sent_7d.toLocaleString()} sub={`${d.failed_7d} failed`} warn={d.failed_7d > 0} />
        <Stat label="Sent in 30 days" value={d.sent_30d.toLocaleString()} />
        <Stat label="Paid by shops (30 days)" value={kes(d.spent_30d)} />
        <Stat label="Credit held by shops" value={kes(d.credit_held)} sub={`${d.shops_with_credit} shops have credit`} />
        <Stat label="Low on credit" value={d.low_credit} sub="under KES 50" warn={d.low_credit > 0} />
        <Stat label="Shops paused" value={d.shops_paused} warn={d.shops_paused > 0} />
        <Stat label="Opted out" value={d.optouts} sub="customers who said stop" />
      </div>

      <Card className="p-4">
        <h2 className="font-semibold text-sm mb-3">Messages a day, last 14 days</h2>
        <div className="flex items-end gap-1.5 h-28" role="img" aria-label="Messages sent each day">
          {d.daily.map((x) => (
            <div key={x.day} className="flex-1 flex flex-col justify-end h-full" title={`${new Date(x.day).toLocaleDateString()}: ${x.total} sent, ${x.failed} failed`}>
              <div className="rounded-sm bg-red-500/70" style={{ height: `${(x.failed / max) * 100}%` }} />
              <div className="rounded-sm bg-field-600/80 min-h-[2px]" style={{ height: `${Math.max(2, ((x.total - x.failed) / max) * 100)}%`, opacity: x.total ? 1 : 0.25 }} />
            </div>
          ))}
        </div>
        <div className="flex justify-between text-[11px] text-slate-400 mt-1"><span>14 days ago</span><span>Today</span></div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="font-semibold text-sm mb-1">What shops are messaging about</h2>
          <p className="text-xs text-slate-400 mb-3">The kind of message, never the words in it.</p>
          {d.by_purpose.length === 0 ? <EmptyState message="No messages sent yet." /> : d.by_purpose.map((p) => (
            <div key={p.purpose} className="mb-2.5 last:mb-0">
              <div className="flex justify-between text-sm"><span>{PURPOSE(p.purpose)}</span><span className="tnum text-slate-400">{p.total.toLocaleString()}</span></div>
              <div className="h-1.5 rounded-full bg-slate-800 mt-1"><div className="h-full rounded-full bg-field-600" style={{ width: `${(p.total / maxP) * 100}%` }} /></div>
            </div>
          ))}
        </Card>
        <Card className="p-4">
          <h2 className="font-semibold text-sm mb-3">By channel</h2>
          {d.by_channel.length === 0 ? <EmptyState message="Nothing yet." /> : d.by_channel.map((c) => (
            <div key={c.channel} className="flex items-center justify-between py-2 border-t first:border-t-0 border-slate-700/60 text-sm">
              <div><div>{CH[c.channel] ?? c.channel}</div><div className="text-xs text-slate-400">{c.failed} failed</div></div>
              <div className="text-right"><div className="tnum">{c.total.toLocaleString()}</div><div className="text-xs text-slate-400">{kes(c.spent)}</div></div>
            </div>
          ))}
          <h2 className="font-semibold text-sm mt-4 mb-2">By status</h2>
          <div className="flex flex-wrap gap-2">{d.by_status.map((s) => <span key={s.status} className="flex items-center gap-1.5 text-sm"><StatusChip s={s.status} /> <span className="tnum text-slate-400">{s.total}</span></span>)}</div>
        </Card>
      </div>

      <Card className="p-4">
        <h2 className="font-semibold text-sm mb-2">Busiest shops, 30 days</h2>
        {d.top_shops.length === 0 ? <EmptyState message="No messages yet." /> : d.top_shops.map((s) => (
          <div key={s.id} className="flex items-center justify-between py-2 border-t first:border-t-0 border-slate-700/60 text-sm"><span className="min-w-0 truncate">{s.name}</span><span className="tnum text-slate-400 shrink-0">{s.total} messages · {kes(s.spent)}</span></div>
        ))}
      </Card>
    </div>
  );
}

/* ---------------- Activity ---------------- */
interface Act { id: string; created_at: string; business_id: string; business: string | null; channel: string; purpose: string; status: string; cost_kes: number; to: string; error: string | null }
interface Wallet { business_id: string; name: string; email: string | null; phone: string | null; balance_kes: number; daily_limit: number; paused: boolean; paused_note: string | null; sent_30d: number; spent_30d: number; last_at: string | null }

export function MsgActivity({ supabase }: { supabase: SupabaseClient }) {
  const [shop, setShop] = useState('');
  const [status, setStatus] = useState('');
  const [channel, setChannel] = useState('');
  const [rows, setRows] = useState<Act[] | null>(null);
  const [err, setErr] = useState('');
  const [more, setMore] = useState(false);
  const { d: shops } = useRpc<Wallet[]>(supabase, 'admin_msg_wallets', undefined, 0);
  const args = useMemo(() => ({ p_business: shop || null, p_status: status || null, p_channel: channel || null, p_limit: 50 }), [shop, status, channel]);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_msg_activity', args);
    if (error) { setErr(error.message); return; }
    setErr(''); setRows((data ?? []) as Act[]); setMore(((data ?? []) as Act[]).length >= 50);
  }, [supabase, args]);
  useEffect(() => { setRows(null); void load(); const t = setInterval(() => void load(), 20_000); return () => clearInterval(t); }, [load]);

  async function older() {
    if (!rows?.length) return;
    const { data, error } = await supabase.rpc('admin_msg_activity', { ...args, p_before: rows[rows.length - 1].created_at });
    if (error) { await showAlert(error.message); return; }
    const next = (data ?? []) as Act[];
    setRows([...rows, ...next]); setMore(next.length >= 50);
  }
  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <div className="grid gap-2 sm:grid-cols-3">
          <select className="input" value={shop} onChange={(e) => setShop(e.target.value)} aria-label="Shop"><option value="">All shops</option>{(shops ?? []).map((s) => <option key={s.business_id} value={s.business_id}>{s.name}</option>)}</select>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">Any status</option><option value="failed">Failed</option><option value="sent">Sent</option><option value="delivered">Delivered</option></select>
          <select className="input" value={channel} onChange={(e) => setChannel(e.target.value)} aria-label="Channel"><option value="">Any channel</option>{Object.entries(CH).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </div>
        <p className="text-xs text-slate-400">You see what kind of message went out, to which number (partly hidden), and whether it arrived. The words in a message are never shown here.</p>
      </Card>
      {err ? <ErrorText>{err}</ErrorText> : !rows ? <Skeleton rows={6} /> : rows.length === 0 ? <Card className="p-4"><EmptyState message="No messages match." /></Card> : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead><tr className="text-left text-xs text-slate-400"><th className="px-4 py-2.5 font-medium">When</th><th className="px-2 py-2.5 font-medium">Shop</th><th className="px-2 py-2.5 font-medium">About</th><th className="px-2 py-2.5 font-medium">To</th><th className="px-2 py-2.5 font-medium">Status</th><th className="px-4 py-2.5 font-medium text-right">Cost</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-slate-700/60 align-top">
                    <td className="px-4 py-2.5 whitespace-nowrap text-slate-300">{when(r.created_at)}</td>
                    <td className="px-2 py-2.5">{r.business ?? '—'}</td>
                    <td className="px-2 py-2.5">{PURPOSE(r.purpose)}<div className="text-xs text-slate-400">{CH[r.channel] ?? r.channel}</div></td>
                    <td className="px-2 py-2.5 font-mono text-xs">{r.to}</td>
                    <td className="px-2 py-2.5"><StatusChip s={r.status} />{r.error && <div className="text-xs text-red-400 mt-1 max-w-[16rem]">{r.error}</div>}</td>
                    <td className="px-4 py-2.5 text-right tnum">{r.status === 'failed' ? '—' : kes(r.cost_kes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {more && <div className="flex justify-center"><button onClick={() => void older()} className="btn-secondary text-sm">Show older</button></div>}
    </div>
  );
}

/* ---------------- Shops & limits ---------------- */
export function MsgShops({ supabase }: { supabase: SupabaseClient }) {
  const { d, err, load } = useRpc<Wallet[]>(supabase, 'admin_msg_wallets');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const list = useMemo(() => (d ?? []).filter((w) => !q.trim() || `${w.name} ${w.email ?? ''} ${w.phone ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())), [d, q]);

  async function topup(w: Wallet) {
    const v = await askPrompt(`Add credit for ${w.name} (KES). Use a minus sign to take some away.`);
    if (v === null) return;
    const n = Number(v);
    if (!Number.isFinite(n) || n === 0) { await showAlert('Enter an amount.'); return; }
    const note = await askPrompt('Note, for example the M-Pesa code (optional)');
    if (note === null) return;
    setBusy(w.business_id);
    const { error } = await rpcStep(supabase, 'admin_msg_topup', { p_business: w.business_id, p_amount: n, p_note: note.trim() || null });
    setBusy('');
    if (error) { if (error.message) await showAlert(`Could not save: ${error.message}`); return; }
    void load();
  }
  async function limit(w: Wallet) {
    const v = await askPrompt(`Messages a day for ${w.name} (now ${w.daily_limit})`);
    if (v === null) return;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) { await showAlert('Enter a whole number.'); return; }
    setBusy(w.business_id);
    const { error } = await supabase.rpc('admin_msg_set_limit', { p_business: w.business_id, p_daily: n });
    setBusy('');
    if (error) { await showAlert(`Could not save: ${error.message}`); return; }
    void load();
  }
  async function pause(w: Wallet) {
    let note: string | null = null;
    if (!w.paused) { note = await askPrompt(`Pause messaging for ${w.name}. Reason (optional)`); if (note === null) return; }
    setBusy(w.business_id);
    const { error } = await rpcStep(supabase, 'admin_msg_pause', { p_business: w.business_id, p_paused: !w.paused, p_note: note });
    setBusy('');
    if (error) { if (error.message) await showAlert(`Could not save: ${error.message}`); return; }
    void load();
  }
  if (err) return <ErrorText>{err}</ErrorText>;
  if (!d) return <Skeleton rows={5} />;
  return (
    <div className="space-y-4">
      <input className="input" placeholder="Search shops" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search shops" />
      {list.length === 0 ? <Card className="p-4"><EmptyState message="No shops match." /></Card> : list.map((w) => (
        <Card key={w.business_id} className="p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0"><div className="text-sm font-semibold break-words">{w.name}</div><div className="text-xs text-slate-400">{w.email ?? w.phone ?? ''}</div></div>
            {w.paused ? <span className="rounded-full bg-red-500/15 text-red-400 text-xs font-semibold px-2.5 py-0.5">Paused</span> : <span className="rounded-full bg-emerald-500/15 text-emerald-400 text-xs font-semibold px-2.5 py-0.5">Can send</span>}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div><div className="text-xs text-slate-400">Credit</div><div className={`tnum font-medium ${Number(w.balance_kes) < 50 ? 'text-amber-400' : ''}`}>{kes(w.balance_kes)}</div></div>
            <div><div className="text-xs text-slate-400">Sent, 30 days</div><div className="tnum font-medium">{w.sent_30d}</div></div>
            <div><div className="text-xs text-slate-400">Paid, 30 days</div><div className="tnum font-medium">{kes(w.spent_30d)}</div></div>
            <div><div className="text-xs text-slate-400">Daily limit</div><div className="tnum font-medium">{w.daily_limit}</div></div>
          </div>
          {w.paused && w.paused_note && <p className="text-xs text-slate-400">Reason: {w.paused_note}</p>}
          <div className="text-xs text-slate-400">Last message: {when(w.last_at)}</div>
          <div className="flex flex-wrap gap-2">
            <button disabled={busy === w.business_id} onClick={() => void topup(w)} className="btn-chip btn-chip-primary">Add credit</button>
            <button disabled={busy === w.business_id} onClick={() => void limit(w)} className="btn-chip">Daily limit</button>
            <button disabled={busy === w.business_id} onClick={() => void pause(w)} className={`btn-chip ${w.paused ? '' : 'btn-chip-danger'}`}>{w.paused ? 'Resume messaging' : 'Pause messaging'}</button>
          </div>
        </Card>
      ))}
    </div>
  );
}

/* ---------------- Settings ---------------- */
export function MsgSettings({ supabase }: { supabase: SupabaseClient }) {
  const { d, err, load } = useRpc<Ov>(supabase, 'admin_msg_overview', undefined, 0);
  const [busy, setBusy] = useState(false);
  if (err) return <ErrorText>{err}</ErrorText>;
  if (!d) return <Skeleton rows={3} />;

  async function toggle() {
    setBusy(true);
    const { error } = await rpcStep(supabase, 'admin_msg_platform', { p_on: !d!.enabled });
    setBusy(false);
    if (error) { if (error.message) await showAlert(`Could not save: ${error.message}`); return; }
    void load();
  }
  async function price(channel: string, now: number) {
    const v = await askPrompt(`Price of one ${CH[channel] ?? channel} message in KES (now ${now})`);
    if (v === null) return;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) { await showAlert('Enter a price.'); return; }
    setBusy(true);
    const { error } = await rpcStep(supabase, 'admin_msg_set_price', { p_channel: channel, p_price: n });
    setBusy(false);
    if (error) { if (error.message) await showAlert(`Could not save: ${error.message}`); return; }
    void load();
  }
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0"><div className="text-sm font-semibold">Messaging {d.enabled ? <span className="ml-1.5 text-xs font-medium text-emerald-400">On</span> : <span className="ml-1.5 text-xs font-medium text-red-400">Off</span>}</div>
            <p className="text-xs text-slate-400 mt-1">{d.enabled ? 'Shops with credit can send messages.' : 'No shop can send anything until you switch this on.'} Use it as an emergency stop.</p></div>
          <Toggle on={d.enabled} disabled={busy} onClick={() => void toggle()} label="Messaging" />
        </div>
      </Card>
      <Card className="p-4">
        <h2 className="font-semibold text-sm mb-1">What a message costs the shop</h2>
        <p className="text-xs text-slate-400 mb-2">Each shop pays for what it sends. The price is taken from its credit when a message is sent.</p>
        {d.prices.map((p) => (
          <div key={p.channel} className="flex items-center justify-between gap-3 py-2.5 border-t first:border-t-0 border-slate-700/60">
            <div className="text-sm">{CH[p.channel] ?? p.channel}<div className="text-xs text-slate-400 tnum">{kes(p.price_kes)} each</div></div>
            <button disabled={busy} onClick={() => void price(p.channel, Number(p.price_kes))} className="btn-chip">Change price</button>
          </div>
        ))}
      </Card>
      <p className="text-xs text-slate-400">Changes here ask for your password first.</p>
    </div>
  );
}
