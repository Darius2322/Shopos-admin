import { useCallback, useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Check, Copy, KeyRound, X } from 'lucide-react';
import { Card, EmptyState, ErrorText, Skeleton } from '../components/ui';
import { askConfirm, askPrompt, showAlert } from '../lib/dialog';

interface Key { id: string; name: string; prefix: string; created_at: string; last_used_at: string | null; revoked_at: string | null }
interface App {
  id: string; business_id: string | null; business_name: string | null; applicant_name: string; applicant_email: string; business_email: string | null;
  company: string | null; purpose: string; scopes: string[]; source: string; status: string; created_at: string; decision_note: string | null; keys: Key[];
}
interface Overview { mode: 'manual' | 'auto'; enabled: boolean; apps: App[] }
interface Biz { id: string; name: string; email: string | null }

const SCOPE: Record<string, string> = { 'products:read': 'Products', 'customers:read': 'Customers', 'sales:read': 'Sales', 'debts:read': 'Debts' };
const Toggle = ({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) => (
  <button onClick={onClick} role="switch" aria-checked={on} aria-label={label} className={`relative w-12 h-7 rounded-full shrink-0 transition-colors ${on ? 'bg-emerald-500' : 'bg-slate-600'}`}>
    <span className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white transition-transform ${on ? 'translate-x-5' : ''}`} />
  </button>
);

/** Who may use the ShopOS API: approve or decline applications, switch automatic approval, create or revoke keys. */
export default function ApiAccess({ supabase }: { supabase: SupabaseClient }) {
  const [d, setD] = useState<Overview | null>(null);
  const [biz, setBiz] = useState<Biz[]>([]);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [fresh, setFresh] = useState<{ value: string; copied: boolean } | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_api_overview');
    if (error) { setErr(error.message); return; }
    setErr(''); setD(data as Overview);
  }, [supabase]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void supabase.from('businesses').select('id,name,email').is('deleted_at', null).order('name').limit(1000).then(({ data }) => setBiz((data ?? []) as Biz[])); }, [supabase]);

  async function settings(mode: 'manual' | 'auto', enabled: boolean) {
    if (mode === 'auto' && d?.mode !== 'auto' && !(await askConfirm('Approve shop owners automatically? Any owner who applies in the app gets access straight away (read only, for the data they ask for). Website applications still wait for you.'))) return;
    if (!enabled && d?.enabled && !(await askConfirm('Switch the API off for everyone? Every key stops working until you turn it back on.'))) return;
    const { error } = await supabase.rpc('admin_api_settings', { p_mode: mode, p_enabled: enabled });
    if (error) { await showAlert(`Could not save: ${error.message}`); return; }
    void load();
  }
  async function decide(a: App, approve: boolean) {
    let note: string | null = null;
    const business = a.business_id ?? pick[a.id] ?? null;
    if (approve && !business) { await showAlert('Choose the shop this access belongs to first.'); return; }
    if (!approve) { note = await askPrompt('Reason to show the applicant (optional)'); if (note === null) return; }
    setBusy(a.id);
    const { error } = await supabase.rpc('admin_api_decide', { p_id: a.id, p_approve: approve, p_business: a.business_id ? null : business, p_note: note });
    setBusy(null);
    if (error) { await showAlert(`Could not save: ${error.message}`); return; }
    void load();
  }
  async function makeKey(a: App) {
    const name = await askPrompt('Name for this key, e.g. Accounting');
    if (!name) return;
    const { data, error } = await supabase.rpc('admin_api_key_create', { p_application: a.id, p_name: name });
    if (error) { await showAlert(`Could not create the key: ${error.message}`); return; }
    setFresh({ value: data as string, copied: false }); void load();
  }
  async function revoke(k: Key) {
    if (!(await askConfirm(`Revoke the key "${k.name}"? Anything using it stops working straight away.`))) return;
    const { error } = await supabase.rpc('admin_api_key_revoke', { p_key: k.id });
    if (error) { await showAlert(`Could not revoke: ${error.message}`); return; }
    void load();
  }
  async function copy() { if (!fresh) return; try { await navigator.clipboard.writeText(fresh.value); setFresh({ ...fresh, copied: true }); } catch { /* copy by hand */ } }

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
      <div className="text-xs text-slate-400">Reads: {a.scopes.map((s) => SCOPE[s] ?? s).join(', ')} · {new Date(a.created_at).toLocaleDateString()}{a.decision_note ? ` · ${a.decision_note}` : ''}</div>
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
      {a.status !== 'pending' && a.keys.map((k) => (
        <div key={k.id} className="flex items-center justify-between gap-3 text-sm rounded-lg bg-slate-800/60 px-3 py-2">
          <div className="min-w-0"><span className={k.revoked_at ? 'line-through text-slate-500' : ''}>{k.name}</span> <span className="text-xs text-slate-400">{k.prefix}… · {k.revoked_at ? 'Revoked' : k.last_used_at ? `Last used ${new Date(k.last_used_at).toLocaleDateString()}` : 'Never used'}</span></div>
          {!k.revoked_at && <button onClick={() => void revoke(k)} className="text-xs text-rose-400 px-2 py-1">Revoke</button>}
        </div>
      ))}
      {a.status === 'approved' && a.keys.filter((k) => !k.revoked_at).length < 3 && (
        <div className="flex gap-2">
          <button onClick={() => void makeKey(a)} className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1"><KeyRound className="w-3.5 h-3.5" /> Create a key for them</button>
          <button onClick={() => void decide(a, false)} className="text-xs text-rose-400 px-2 py-1">Withdraw access</button>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0"><div className="text-sm font-semibold">API access {d.enabled ? <span className="ml-1.5 text-xs font-medium text-emerald-400">On</span> : <span className="ml-1.5 text-xs font-medium text-slate-400">Off</span>}</div><p className="text-xs text-slate-400 mt-1">{d.enabled ? 'Approved keys work.' : 'Every key is paused until you turn this back on.'}</p></div>
          <Toggle on={d.enabled} onClick={() => void settings(d.mode, !d.enabled)} label="API access" />
        </div>
        <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-700/60">
          <div className="min-w-0"><div className="text-sm font-semibold">Approve shop owners automatically</div><p className="text-xs text-slate-400 mt-1">{d.mode === 'auto' ? 'Owners who apply in the app get read-only access straight away.' : 'Every application waits for you.'} Website applications always wait for you.</p></div>
          <Toggle on={d.mode === 'auto'} onClick={() => void settings(d.mode === 'auto' ? 'manual' : 'auto', d.enabled)} label="Approve automatically" />
        </div>
      </Card>

      {fresh && (
        <Card className="p-4 space-y-2">
          <div className="text-sm font-semibold">New key. Copy it now, it will not be shown again.</div>
          <code className="block break-all rounded-lg bg-slate-800 p-3 text-xs select-all">{fresh.value}</code>
          <div className="flex gap-2">
            <button onClick={() => void copy()} className="btn-primary text-xs px-3 py-1.5 flex items-center gap-1">{fresh.copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}{fresh.copied ? 'Copied' : 'Copy key'}</button>
            <button onClick={() => setFresh(null)} className="btn-secondary text-xs px-3 py-1.5">Done</button>
          </div>
        </Card>
      )}

      <Card className="p-4"><h2 className="font-semibold text-sm mb-1">Waiting ({pending.length})</h2>{pending.length === 0 ? <EmptyState message="No applications waiting." /> : pending.map(card)}</Card>
      {rest.length > 0 && <Card className="p-4"><h2 className="font-semibold text-sm mb-1">Approved and declined</h2>{rest.map(card)}</Card>}
    </div>
  );
}
