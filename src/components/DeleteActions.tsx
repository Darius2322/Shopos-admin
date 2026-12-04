import { useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Trash2 } from 'lucide-react';
import { Modal } from './ui';
import { supabaseUrl } from '../lib/supabase';
import { describeError } from '../lib/errors';

/** Two ways to remove a business: soft delete (closed, kept 30 days, can be restored) or delete permanently (red, needs the admin password). */
export function DeleteActions({ supabase, id, name, kind, onDone }: { supabase: SupabaseClient; id: string; name: string; kind: 'shop' | 'booking'; onDone?: () => void }) {
  const [mode, setMode] = useState<'soft' | 'purge' | null>(null);
  const [typed, setTyped] = useState(''); const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [done, setDone] = useState<string | null>(null);
  const close = () => { setMode(null); setTyped(''); setPw(''); setErr(null); };
  const nameOk = typed.trim().toLowerCase() === name.trim().toLowerCase();

  async function run() {
    if (!mode) return; setBusy(true); setErr(null);
    try {
      if (kind === 'shop') {
        const { data: { session } } = await supabase.auth.getSession();
        const res = await fetch(`${supabaseUrl}/functions/v1/admin-delete-business`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
          body: JSON.stringify({ businessId: id, confirmName: typed, purge: mode === 'purge', password: mode === 'purge' ? pw : undefined, reason: 'Deleted by platform admin' })
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? 'Could not delete');
      } else if (mode === 'soft') {
        const { error } = await supabase.from('bk_businesses').update({ status: 'suspended', paused: true }).eq('id', id);
        if (error) throw error;
      } else {
        const { data: { session } } = await supabase.auth.getSession();
        const email = session?.user?.email;
        if (!email) throw new Error('Sign in again, then try once more.');
        const { error: pwErr } = await supabase.auth.signInWithPassword({ email, password: pw });
        if (pwErr) throw new Error('That password is not right. Nothing was deleted.');
        const { error } = await supabase.from('bk_businesses').delete().eq('id', id);
        if (error) throw error;
      }
      setDone(mode === 'purge' ? `${name} was deleted permanently.` : kind === 'shop' ? `${name} was soft deleted. You can restore it from the Deleted list for 30 days.` : `${name} was suspended and hidden from customers.`);
      close(); onDone?.();
    } catch (e) { setErr(describeError(e, 'Could not delete')); } finally { setBusy(false); }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setMode('soft')} className="btn-secondary text-xs inline-flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" />Soft delete</button>
        <button type="button" onClick={() => setMode('purge')} className="text-xs font-semibold px-3 py-1.5 rounded-card bg-rust-500 text-white hover:opacity-90 inline-flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" />Delete permanently</button>
      </div>
      {done && <p className="text-xs text-emerald-400 mt-2">{done}</p>}
      {mode && (
        <Modal title={mode === 'purge' ? `Delete ${name} permanently` : `Soft delete ${name}`} subtitle={mode === 'purge' ? 'This cannot be undone' : kind === 'shop' ? 'Closed now, kept for 30 days' : 'Hidden from customers, can be switched back on'} onClose={close}>
          <p className="text-sm text-slate-300 mb-3">{mode === 'purge' ? `Every record and sign-in for this ${kind === 'shop' ? 'business' : 'booking business'} is erased for good.` : kind === 'shop' ? 'The owner and staff are signed out and cannot sign in. Nothing is erased.' : 'Its booking page stops taking bookings. Nothing is erased.'} Type the name to confirm{mode === 'purge' ? ' and enter your admin password' : ''}.</p>
          <input className="input mb-3" placeholder={name} value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus />
          {mode === 'purge' && <input className="input mb-3" type="password" autoComplete="current-password" placeholder="Your admin password" value={pw} onChange={(e) => setPw(e.target.value)} />}
          {err && <p className="text-sm text-rose-300 mb-3" role="alert">{err}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => void run()} disabled={busy || !nameOk || (mode === 'purge' && !pw)} className={`flex-1 min-h-[44px] rounded-card font-medium text-white disabled:opacity-50 ${mode === 'purge' ? 'bg-rust-500' : 'bg-amber-600'}`}>{busy ? 'Working…' : mode === 'purge' ? 'Delete permanently' : 'Soft delete'}</button>
            <button type="button" onClick={close} className="btn-secondary flex-1">Cancel</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
