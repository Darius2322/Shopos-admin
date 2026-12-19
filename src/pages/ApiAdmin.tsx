import { useCallback, useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Check, KeyRound, X } from 'lucide-react';
import { Card, EmptyState, ErrorText, Skeleton } from '../components/ui';
import { askConfirm, askPrompt, showAlert } from '../lib/dialog';
import { CopyBtn, SCOPE, SecretField, Toggle, curlFor } from '../components/ApiBits';

interface Key { id: string; name: string; prefix: string; created_at: string; last_used_at: string | null; revoked_at: string | null; expires_at: string | null; allowed_ips: string[] | null; rate_per_min: number; requests_today: number; requests_7d: number }
interface App {
  id: string; business_id: string | null; business_name: string | null; applicant_name: string; applicant_email: string; business_email: string | null;
  company: string | null; purpose: string; scopes: string[]; source: string; status: string; created_at: string; decision_note: string | null; keys: Key[];
}
interface Overview { mode: 'manual' | 'auto'; enabled: boolean; default_rate: number; max_keys: number; apps: App[] }
interface Biz { id: string; name: string; email: string | null }

function useOverview(supabase: SupabaseClient) {
  const [d, setD] = useState<Overview | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_api_overview');
    if (error) { setErr(error.message); return; }
    setErr(''); setD(data as Overview);
  }, [supabase]);
  useEffect(() => { void load(); const t = setInterval(() => void load(), 30_000); return () => clearInterval(t); }, [load]);
  return { d, err, load };
}
const keyState = (k: Key) => k.revoked_at ? 'Revoked' : k.expires_at && new Date(k.expires_at) < new Date() ? 'Expired' : 'Active';
const day = (s: string) => new Date(s).toLocaleDateString();

/* ---------------- Applications ---------------- */
export function ApiApplications({ supabase }: { supabase: SupabaseClient }) {
  const { d, err, load } = useOverview(supabase);
  const [biz, setBiz] = useState<Biz[]>([]);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { void supabase.from('businesses').select('id,name,email').is('deleted_at', null).order('name').limit(1000).then(({ data }) => setBiz((data ?? []) as Biz[])); }, [supabase]);

  async function decide(a: App, approve: boolean) {
    let note: string | null = null;
    const business = a.business_id ?? pick[a.id] ?? null;
    if (approve && !business) { await showAlert('Choose the shop this access belongs to first.'); return; }
    if (!approve) { note = await askPrompt(a.status === 'approved' ? 'Reason for withdrawing access (optional)' : 'Reason to show the applicant (optional)'); if (note === null) return; }
    setBusy(a.id);
    const { error } = await supabase.rpc('admin_api_decide', { p_id: a.id, p_approve: approve, p_business: a.business_id ? null : business, p_note: note });
    setBusy(null);
    if (error) { await showAlert(`Could not save: ${error.message}`); return; }
    void load();
  }
  if (err) return <ErrorText>{err}</ErrorText>;
  if (!d) return <Skeleton rows={4} />;
  const pending = d.apps.filter((a) => a.status === 'pending');
  const rest = d.apps.filter((a) => a.status !== 'pending');
  const suggest = (a: App) => a.business_email ? biz.filter((b) => (b.email ?? '').toLowerCase() === a.business_email!.toLowerCase()) : [];
  const card = (a: App) => (
    <div key={a.id} className="py-3 border-t first:border-t-0 border-slate-700/60 space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium">{a.business_name ?? 'No shop linked yet'} <span className="text-xs text-slate-400">· {a.source === 'website' ? 'from the website' : 'from the app'}</span></div>
          <div className="text-xs text-slate-400 mt-0.5">{a.applicant_name} · {a.applicant_email}{a.company ? ` · ${a.company}` : ''}{a.business_email ? ` · account ${a.business_email}` : ''}</div>
        </div>
        <span className={`text-xs font-medium ${a.status === 'approved' ? 'text-emerald-400' : a.status === 'rejected' ? 'text-rose-400' : 'text-amber-400'}`}>{a.status === 'approved' ? 'Approved' : a.status === 'rejected' ? 'Declined' : 'Waiting'}</span>
      </div>
      <p className="text-sm text-slate-300">{a.purpose}</p>
      <div className="text-xs text-slate-400">Reads: {a.scopes.map((s) => SCOPE[s] ?? s).join(', ')} · {day(a.created_at)}{a.decision_note ? ` · ${a.decision_note}` : ''}</div>
      {a.status === 'pending' && (
        <div className="flex flex-wrap items-center gap-2">
          {!a.business_id && (
            <select className="input max-w-xs text-sm" value={pick[a.id] ?? ''} onChange={(e) => setPick({ ...pick, [a.id]: e.target.value })} aria-label="Shop this access belongs to">
              <option value="">Choose the shop…</option>
              {suggest(a).map((b) => <option key={`s${b.id}`} value={b.id}>Match: {b.name}</option>)}
              {biz.map((b) => <option key={b.id} value={b.id}>{b.name}{b.email ? ` (${b.email})` : ''}</option>)}
            </select>
          )}
          <button disabled={busy === a.id} onClick={() => void decide(a, true)} className="btn-primary text-xs px-3 py-1.5 flex items-center gap-1"><Check className="w-3.5 h-3.5" /> Approve</button>
          <button disabled={busy === a.id} onClick={() => void decide(a, false)} className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1"><X className="w-3.5 h-3.5" /> Decline</button>
        </div>
      )}
      {a.status === 'approved' && <button onClick={() => void decide(a, false)} className="text-xs text-rose-400 px-1 py-1">Withdraw access (also revokes its keys)</button>}
    </div>
  );
  return (
    <div className="space-y-4">
      <Card className="p-4"><h2 className="font-semibold text-sm mb-1">Waiting ({pending.length})</h2>{pending.length === 0 ? <EmptyState message="No applications waiting." /> : pending.map(card)}</Card>
      {rest.length > 0 && <Card className="p-4"><h2 className="font-semibold text-sm mb-1">Approved and declined</h2>{rest.map(card)}</Card>}
    </div>
  );
}

/* ---------------- Keys & usage ---------------- */
export function ApiKeys({ supabase }: { supabase: SupabaseClient }) {
  const { d, err, load } = useOverview(supabase);
  const [fresh, setFresh] = useState<{ value: string; name: string } | null>(null);
  const [form, setForm] = useState<Record<string, { name: string; days: string; ips: string }>>({});
  const f = (id: string) => form[id] ?? { name: '', days: '', ips: '' };
  const setF = (id: string, patch: Partial<{ name: string; days: string; ips: string }>) => setForm((s) => ({ ...s, [id]: { ...f(id), ...patch } }));

  async function make(a: App) {
    const v = f(a.id);
    const ips = v.ips.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
    const { data, error } = await supabase.rpc('admin_api_key_issue', { p_application: a.id, p_name: v.name.trim() || 'Key', p_expiry_days: v.days ? Number(v.days) : null, p_ips: ips.length ? ips : null });
    if (error) { await showAlert(`Could not create the key: ${error.message}`); return; }
    setFresh({ value: data as string, name: v.name.trim() || 'Key' });
    setForm((s) => ({ ...s, [a.id]: { name: '', days: '', ips: '' } })); void load();
  }
  async function revoke(k: Key) {
    if (!(await askConfirm(`Revoke the key "${k.name}"? Anything using it stops working straight away.`))) return;
    const { error } = await supabase.rpc('admin_api_key_revoke', { p_key: k.id });
    if (error) { await showAlert(`Could not revoke: ${error.message}`); return; }
    void load();
  }
  async function rate(k: Key) {
    const v = await askPrompt(`Requests a minute for "${k.name}" (5 to 1200)`);
    if (v === null) return;
    const n = Number(v);
    if (!Number.isInteger(n)) { await showAlert('Enter a whole number.'); return; }
    const { error } = await supabase.rpc('admin_api_key_update', { p_key: k.id, p_rate: n });
    if (error) { await showAlert(`Could not save: ${error.message}`); return; }
    void load();
  }
  if (err) return <ErrorText>{err}</ErrorText>;
  if (!d) return <Skeleton rows={4} />;
  const approved = d.apps.filter((a) => a.status === 'approved');
  const total7 = approved.reduce((n, a) => n + a.keys.reduce((m, k) => m + Number(k.requests_7d), 0), 0);
  const today = approved.reduce((n, a) => n + a.keys.reduce((m, k) => m + Number(k.requests_today), 0), 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {[['Approved shops', approved.length], ['Requests today', today], ['Last 7 days', total7]].map(([l, v]) => <Card key={l as string} className="p-3"><div className="text-xs text-slate-400">{l}</div><div className="text-xl font-semibold tabular-nums">{Number(v).toLocaleString()}</div></Card>)}
      </div>
      {fresh && (
        <Card className="p-4 space-y-2">
          <div className="text-sm font-semibold">New key “{fresh.name}”. Copy it now: it will not be shown again.</div>
          <SecretField value={fresh.value} />
          <div className="flex gap-2"><CopyBtn text={curlFor(fresh.value)} label="Copy test command" /><button onClick={() => setFresh(null)} className="btn-secondary text-xs px-3 py-1.5">Done</button></div>
        </Card>
      )}
      {approved.length === 0 ? <Card className="p-4"><EmptyState message="No approved applications yet." /></Card> : approved.map((a) => {
        const v = f(a.id); const active = a.keys.filter((k) => keyState(k) === 'Active').length;
        return (
          <Card key={a.id} className="p-4 space-y-3">
            <div className="text-sm font-medium">{a.business_name ?? 'Shop'} <span className="text-xs text-slate-400">· {a.applicant_name} · {a.scopes.map((s) => SCOPE[s] ?? s).join(', ')}</span></div>
            {a.keys.length === 0 && <p className="text-xs text-slate-400">No keys yet.</p>}
            {a.keys.map((k) => (
              <div key={k.id} className="rounded-lg bg-slate-800/60 px-3 py-2 space-y-1">
                <div className="flex items-center justify-between gap-3 text-sm"><span className={keyState(k) === 'Active' ? '' : 'line-through text-slate-500'}>{k.name} <span className="text-xs text-slate-400">{k.prefix}…</span></span><span className={`text-xs ${keyState(k) === 'Active' ? 'text-emerald-400' : 'text-slate-400'}`}>{keyState(k)}</span></div>
                <div className="text-xs text-slate-400">Today {k.requests_today} · 7 days {k.requests_7d} · {k.rate_per_min}/min · {k.expires_at ? `expires ${day(k.expires_at)}` : 'never expires'}{k.allowed_ips?.length ? ` · IPs ${k.allowed_ips.join(', ')}` : ''}{k.last_used_at ? ` · last used ${day(k.last_used_at)}` : ' · never used'}</div>
                {keyState(k) === 'Active' && <div className="flex gap-3"><button onClick={() => void rate(k)} className="text-xs text-slate-300">Change limit</button><button onClick={() => void revoke(k)} className="text-xs text-rose-400">Revoke</button></div>}
              </div>
            ))}
            {active < d.max_keys && (
              <div className="grid gap-2 sm:grid-cols-[1fr_9rem_auto]">
                <input className="input" placeholder="Key name" maxLength={40} value={v.name} onChange={(e) => setF(a.id, { name: e.target.value })} aria-label="Key name" />
                <select className="input" value={v.days} onChange={(e) => setF(a.id, { days: e.target.value })} aria-label="Expiry"><option value="">Never expires</option><option value="30">30 days</option><option value="90">90 days</option><option value="365">1 year</option></select>
                <button onClick={() => void make(a)} className="btn-secondary text-xs px-3 py-1.5 inline-flex items-center justify-center gap-1"><KeyRound className="w-3.5 h-3.5" /> Create key</button>
                <input className="input sm:col-span-3" placeholder="Only allow these IP addresses (optional, separate with commas)" value={v.ips} onChange={(e) => setF(a.id, { ips: e.target.value })} aria-label="Allowed IP addresses" />
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

/* ---------------- Settings ---------------- */
export function ApiSettings({ supabase }: { supabase: SupabaseClient }) {
  const { d, err, load } = useOverview(supabase);
  const [rate, setRate] = useState('');
  const [max, setMax] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (d) { setRate(String(d.default_rate)); setMax(String(d.max_keys)); } }, [d?.default_rate, d?.max_keys]); // eslint-disable-line react-hooks/exhaustive-deps
  if (err) return <ErrorText>{err}</ErrorText>;
  if (!d) return <Skeleton rows={3} />;

  async function save(mode: 'manual' | 'auto', enabled: boolean, r?: number, m?: number) {
    if (mode === 'auto' && d!.mode !== 'auto' && !(await askConfirm('Approve shop owners automatically? Any owner who applies in the app gets read-only access straight away, for the data they ask for. Website applications still wait for you.'))) return;
    if (!enabled && d!.enabled && !(await askConfirm('Switch the API off for everyone? Every key stops working until you turn it back on.'))) return;
    setBusy(true);
    const { error } = await supabase.rpc('admin_api_configure', { p_mode: mode, p_enabled: enabled, p_rate: r ?? null, p_max_keys: m ?? null });
    setBusy(false);
    if (error) { await showAlert(`Could not save: ${error.message}`); return; }
    void load();
  }
  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0"><div className="text-sm font-semibold">API access {d.enabled ? <span className="ml-1.5 text-xs font-medium text-emerald-400">On</span> : <span className="ml-1.5 text-xs font-medium text-slate-400">Off</span>}</div><p className="text-xs text-slate-400 mt-1">{d.enabled ? 'Approved keys work.' : 'Every key is paused until you turn this back on.'}</p></div>
          <Toggle on={d.enabled} disabled={busy} onClick={() => void save(d.mode, !d.enabled)} label="API access" />
        </div>
        <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-700/60">
          <div className="min-w-0"><div className="text-sm font-semibold">Approve shop owners automatically</div><p className="text-xs text-slate-400 mt-1">{d.mode === 'auto' ? 'Owners who apply in the app get read-only access straight away.' : 'Every application waits for you to approve or decline it.'} Website applications always wait for you, because you choose the shop they belong to.</p></div>
          <Toggle on={d.mode === 'auto'} disabled={busy} onClick={() => void save(d.mode === 'auto' ? 'manual' : 'auto', d.enabled)} label="Approve automatically" />
        </div>
      </Card>
      <Card className="p-4 space-y-3">
        <h2 className="text-sm font-semibold">Limits for new keys</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="block text-xs text-slate-400 mb-1.5">Requests a minute (5 to 1200)</span><input className="input" inputMode="numeric" value={rate} onChange={(e) => setRate(e.target.value.replace(/\D/g, ''))} /></label>
          <label className="block"><span className="block text-xs text-slate-400 mb-1.5">Active keys per application (1 to 20)</span><input className="input" inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ''))} /></label>
        </div>
        <p className="text-xs text-slate-400">The request limit applies to keys created from now on. Change one existing key under Keys & usage.</p>
        <button disabled={busy} onClick={() => void save(d.mode, d.enabled, Number(rate) || undefined, Number(max) || undefined)} className="btn-primary text-xs px-4 py-2">Save limits</button>
      </Card>
    </div>
  );
}
