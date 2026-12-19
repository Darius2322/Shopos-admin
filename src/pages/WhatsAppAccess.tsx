import { useCallback, useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Lock, Unlock } from 'lucide-react';
import { Card, EmptyState, ErrorText, Skeleton } from '../components/ui';
import { askConfirm, showAlert } from '../lib/dialog';
import { Toggle } from '../components/ApiBits';

interface Person { user_id: string; name: string; role: string; granted: boolean; locked: boolean }
interface Shop { business_id: string; name: string; status: 'not_connected' | 'pending' | 'connected'; number: string | null; enabled: boolean; note: string | null; people: Person[] }
interface Biz { id: string; name: string }
const STATUS: Record<string, string> = { not_connected: 'Not connected', pending: 'Connecting', connected: 'Connected' };

/** Every shop's WhatsApp inbox: its connection, who can use it, and where you can take access away. */
export default function WhatsAppAccess({ supabase }: { supabase: SupabaseClient }) {
  const [shops, setShops] = useState<Shop[] | null>(null);
  const [biz, setBiz] = useState<Biz[]>([]);
  const [add, setAdd] = useState('');
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_wa_overview');
    if (error) { setErr(error.message); return; }
    setErr(''); setShops((data ?? []) as Shop[]);
  }, [supabase]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void supabase.from('businesses').select('id,name').is('deleted_at', null).order('name').limit(1000).then(({ data }) => setBiz((data ?? []) as Biz[])); }, [supabase]);

  async function conn(s: { business_id: string; status: string; number: string | null; enabled: boolean }, patch: Partial<{ status: string; number: string | null; enabled: boolean }>) {
    const n = { ...s, ...patch };
    if (patch.enabled === false && !(await askConfirm('Switch the WhatsApp inbox off for this whole shop? Nobody there, including the owner, can use it.'))) return;
    const { error } = await supabase.rpc('admin_wa_set_connection', { p_business: s.business_id, p_status: n.status, p_number: n.number, p_enabled: n.enabled, p_note: null });
    if (error) { await showAlert(`Could not save: ${error.message}`); return; }
    void load();
  }
  async function person(s: Shop, p: Person, locked: boolean) {
    if (locked && !(await askConfirm(`Take WhatsApp access away from ${p.name}? The shop owner will not be able to give it back until you unlock it here.`))) return;
    const { error } = await supabase.rpc('admin_wa_access_set', { p_business: s.business_id, p_user: p.user_id, p_granted: false, p_locked: locked });
    if (error) { await showAlert(`Could not save: ${error.message}`); return; }
    void load();
  }
  async function addShop() {
    if (!add) return;
    const { error } = await supabase.rpc('admin_wa_set_connection', { p_business: add, p_status: 'not_connected', p_number: null, p_enabled: true, p_note: null });
    if (error) { await showAlert(`Could not add: ${error.message}`); return; }
    setAdd(''); void load();
  }

  if (err) return <ErrorText>{err}</ErrorText>;
  if (!shops) return <Skeleton rows={4} />;
  const listed = new Set(shops.map((s) => s.business_id));
  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-2">
        <h2 className="text-sm font-semibold">Add a shop</h2>
        <p className="text-xs text-slate-400">Shops appear here once they have a connection record or someone has been given access. Add a shop to set up its number.</p>
        <div className="flex gap-2">
          <select className="input flex-1" value={add} onChange={(e) => setAdd(e.target.value)} aria-label="Shop to add"><option value="">Choose a shop…</option>{biz.filter((b) => !listed.has(b.id)).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
          <button onClick={() => void addShop()} disabled={!add} className="btn-primary text-xs px-4 py-2">Add</button>
        </div>
      </Card>
      {shops.length === 0 ? <Card className="p-4"><EmptyState message="No shops use the WhatsApp inbox yet." /></Card> : shops.map((s) => (
        <Card key={s.business_id} className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0"><div className="text-sm font-semibold">{s.name}</div><div className="text-xs text-slate-400">{STATUS[s.status]}{s.number ? ` · ${s.number}` : ''}</div></div>
            <div className="flex items-center gap-3"><span className="text-xs text-slate-400">{s.enabled ? 'Shop on' : 'Shop off'}</span><Toggle on={s.enabled} onClick={() => void conn(s, { enabled: !s.enabled })} label={`Inbox for ${s.name}`} /></div>
          </div>
          <div className="grid gap-2 sm:grid-cols-[10rem_1fr_auto]">
            <select className="input" value={s.status} onChange={(e) => void conn(s, { status: e.target.value })} aria-label="Connection status"><option value="not_connected">Not connected</option><option value="pending">Connecting</option><option value="connected">Connected</option></select>
            <input className="input" defaultValue={s.number ?? ''} placeholder="WhatsApp number, e.g. +2547…" maxLength={30} aria-label="Connected number" onBlur={(e) => { const v = e.target.value.trim(); if (v !== (s.number ?? '')) void conn(s, { number: v || null }); }} />
          </div>
          <ul className="divide-y divide-slate-700/60">
            {s.people.map((p) => (
              <li key={p.user_id} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0"><div className="text-sm">{p.name} <span className="text-xs text-slate-400 capitalize">· {p.role}</span></div><div className="text-xs text-slate-400">{p.role === 'owner' ? 'Always has access' : p.locked ? 'Switched off by you' : p.granted ? 'Has access' : 'No access'}</div></div>
                {p.role !== 'owner' && (p.locked
                  ? <button onClick={() => void person(s, p, false)} className="btn-secondary text-xs px-3 py-1.5 inline-flex items-center gap-1"><Unlock className="w-3.5 h-3.5" /> Unlock</button>
                  : p.granted && <button onClick={() => void person(s, p, true)} className="btn-secondary text-xs px-3 py-1.5 inline-flex items-center gap-1"><Lock className="w-3.5 h-3.5" /> Take away</button>)}
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}
