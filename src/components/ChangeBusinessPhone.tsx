import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Phone, X, Loader2 } from 'lucide-react';

/** A platform admin changes a business's phone (and the owner's phone on their profile). A written reason is kept in the audit log. */
export function ChangeBusinessPhone({ supabase, businessId, name, current, onClose, onDone }: { supabase: SupabaseClient; businessId: string; name: string; current: string | null; onClose: () => void; onDone: (phone: string) => void }) {
  const [phone, setPhone] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);

  const clean = phone.replace(/[\s\-()]/g, '');
  const ok = /^\+?[0-9]{9,15}$/.test(clean) && reason.trim().length >= 8;

  async function save() {
    setErr(''); setBusy(true);
    const { error } = await supabase.rpc('admin_set_business_phone', { p_business: businessId, p_phone: phone, p_reason: reason });
    setBusy(false);
    if (error) { setErr(error.message || 'Could not save. Try again.'); return; }
    setDone(true); onDone(clean);
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Change phone number" className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-3" onClick={onClose}>
      <div className="card w-full max-w-md p-5 space-y-3 max-h-[92svh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-full bg-field-600/15 text-field-500 flex items-center justify-center shrink-0"><Phone className="w-4 h-4" /></div>
          <div className="flex-1 min-w-0">
            <h3 className="font-display font-semibold">Change phone number</h3>
            <p className="text-xs text-slate-400 truncate">{name}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-xl inline-flex items-center justify-center text-slate-400 hover:text-ink"><X className="w-4 h-4" /></button>
        </div>
        {done ? (
          <div className="space-y-3">
            <p className="text-sm text-emerald-400">The phone number was changed for the business and its owner.</p>
            <button onClick={onClose} className="btn-primary text-sm">Done</button>
          </div>
        ) : (
          <>
            <div className="text-sm"><span className="text-slate-400">Current phone: </span>{current || 'none'}</div>
            <input className="input" type="tel" inputMode="tel" autoComplete="off" placeholder="New phone, for example 0712345678" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <textarea className="input min-h-[72px]" placeholder="Reason (for example: owner changed their line and called from the new number)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
            {err && <p className="text-xs text-red-400">{err}</p>}
            <div className="flex gap-2">
              <button onClick={save} disabled={!ok || busy} className="btn-primary text-sm inline-flex items-center gap-2">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}Change phone</button>
              <button onClick={onClose} disabled={busy} className="btn-secondary text-sm">Cancel</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
