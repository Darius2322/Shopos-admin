import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Phone, Loader2, CheckCircle2 } from 'lucide-react';
import { ChangeDialog, Field, FromTo } from './ChangeDialog';

/** Same rules as the database: 07 or 01 + 8 digits (10 in all), or 254 + 7 or 1 + 8 digits (12 in all). Spaces, dashes and a leading + are ignored. */
export function phoneError(raw: string): string | null {
  const v = raw.replace(/[\s\-().]/g, '').replace(/^\+/, '');
  if (!v) return null; // empty is not an error while typing; the button stays off
  if (!/^[0-9]+$/.test(v)) return 'Use digits only, for example 0712345678.';
  if (v.startsWith('254')) {
    if (v.length !== 12) return `A number starting with 254 must have 12 digits (you have ${v.length}), for example 254712345678.`;
    if (!/^254[17]/.test(v)) return 'After 254 the number must start with 7 or 1.';
  } else if (v.startsWith('0')) {
    if (!/^0[17]/.test(v)) return 'A local number must start with 07 or 01.';
    if (v.length !== 10) return `A number starting with 07 or 01 must have 10 digits (you have ${v.length}), for example 0712345678.`;
  } else return 'Start the number with 07, 01 or 254.';
  return null;
}
const clean = (raw: string) => raw.replace(/[\s\-().]/g, '').replace(/^\+/, '');

/** A platform admin changes a business's phone (and the owner's phone on their profile). The old and new number are saved in the history. */
export function ChangeBusinessPhone({ supabase, businessId, name, current, onClose, onDone }: { supabase: SupabaseClient; businessId: string; name: string; current: string | null; onClose: () => void; onDone: (phone: string) => void }) {
  const [phone, setPhone] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);

  const v = clean(phone);
  const bad = phoneError(phone);
  const same = !!current && v === clean(current);
  const ok = v.length > 0 && !bad && !same;

  async function save() {
    setErr(''); setBusy(true);
    const { error } = await supabase.rpc('admin_set_business_phone', { p_business: businessId, p_phone: phone, p_reason: reason.trim() || null });
    setBusy(false);
    if (error) { setErr(error.message || 'Could not save. Try again.'); return; }
    setDone(true); onDone(v);
  }

  return (
    <ChangeDialog icon={<Phone className="w-5 h-5" />} title="Change phone number" subtitle={name} onClose={onClose}>
      {done ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 p-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-sm"><p className="text-emerald-300 font-medium">Phone number changed</p><p className="text-xs text-slate-400 mt-0.5">Updated for the business and its owner. It is saved in the history.</p></div>
          </div>
          <FromTo from={current ?? ''} to={v} />
          <button onClick={onClose} className="btn-primary text-sm w-full">Done</button>
        </div>
      ) : (
        <>
          <div className="rounded-xl bg-slate-900/50 border border-slate-800 px-3 py-2.5">
            <div className="text-[10px] uppercase tracking-wide text-slate-500">Current phone</div>
            <div className="text-sm">{current || 'none'}</div>
          </div>
          <Field label="New phone number" required error={same ? 'That is already the phone number.' : bad} hint="Start with 07 or 01 (10 digits), or with 254 (12 digits).">
            <input className="input" type="tel" inputMode="tel" autoComplete="off" placeholder="0712345678" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          {ok && <FromTo from={current ?? ''} to={v} />}
          <Field label="Reason" optional hint="Saved in the history, for example: owner changed their line and called from the new number.">
            <textarea className="input min-h-[64px]" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
          </Field>
          {err && <p className="text-xs text-red-400" role="alert">{err}</p>}
          <div className="flex gap-2">
            <button onClick={save} disabled={!ok || busy} className="btn-primary text-sm flex-1 inline-flex items-center justify-center gap-2">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}Change phone</button>
            <button onClick={onClose} disabled={busy} className="btn-secondary text-sm">Cancel</button>
          </div>
        </>
      )}
    </ChangeDialog>
  );
}
