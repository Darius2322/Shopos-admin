import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { MailCheck, Loader2, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { ChangeDialog, Field, FromTo } from './ChangeDialog';

async function call(supabase: SupabaseClient, body: Record<string, unknown>): Promise<{ ok?: boolean; error?: string; currentEmail?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke('admin-change-user-email', { body });
    if (error) {
      let msg: string | undefined;
      try { msg = (await (error as unknown as { context?: { json?: () => Promise<{ error?: string }> } }).context?.json?.())?.error; } catch { /* no body */ }
      return { error: msg ?? 'Could not reach the server. Try again.' };
    }
    return (data ?? {}) as { ok?: boolean; error?: string; currentEmail?: string };
  } catch { return { error: 'Could not reach the server. Try again.' }; }
}

/** For someone who forgot which email they signed up with: a platform admin changes it.
 * Needs the admin's own password. A reason is optional. The change is saved in the history with the old and new address. */
export function ChangeUserEmail({ supabase, userId, businessId, name, onClose, onDone }: { supabase: SupabaseClient; userId?: string; businessId?: string; name: string; onClose: () => void; onDone?: () => void }) {
  const [current, setCurrent] = useState<string | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    let live = true;
    void call(supabase, { action: 'lookup', userId, businessId }).then((r) => { if (!live) return; if (r.error) setErr(r.error); else setCurrent(r.currentEmail ?? ''); });
    return () => { live = false; };
  }, [supabase, userId, businessId]);

  const email = newEmail.trim().toLowerCase();
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  const same = current !== null && email === current;
  const ok = emailOk && !same && password.length > 0;

  async function save() {
    setErr(''); setBusy(true);
    const r = await call(supabase, { userId, businessId, newEmail: email, reason: reason.trim(), adminPassword: password });
    setBusy(false);
    if (r.error) { setErr(r.error); return; }
    setPassword(''); setDone(true); onDone?.();
  }

  return (
    <ChangeDialog icon={<MailCheck className="w-5 h-5" />} title="Change sign-in email" subtitle={name} onClose={onClose}>
      {done ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 p-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-sm"><p className="text-emerald-300 font-medium">Email changed</p><p className="text-xs text-slate-400 mt-0.5">They were signed out everywhere and both addresses got a notice. It is saved in the history.</p></div>
          </div>
          <FromTo from={current ?? ''} to={email} />
          <p className="text-xs text-slate-400">Tell them to use Forgot password on the sign-in page with the new email.</p>
          <button onClick={onClose} className="btn-primary text-sm w-full">Done</button>
        </div>
      ) : (
        <>
          <div className="rounded-xl bg-slate-900/50 border border-slate-800 px-3 py-2.5">
            <div className="text-[10px] uppercase tracking-wide text-slate-500">Current email</div>
            <div className="text-sm break-all">{current === null ? '…' : current || 'none'}</div>
          </div>
          <Field label="New email address" required error={same ? 'That is already their email.' : newEmail && !emailOk ? 'Enter a valid email address.' : null}>
            <input className="input" type="email" inputMode="email" autoComplete="off" placeholder="name@example.com" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
          </Field>
          {emailOk && !same && current && <FromTo from={current} to={email} />}
          <Field label="Your admin password" required hint="We ask for it to be sure it is really you making this change.">
            <input className="input" type="password" autoComplete="current-password" placeholder="Your own password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Reason" optional hint="Saved in the history, for example: owner called from the shop number and showed their ID.">
            <textarea className="input min-h-[64px]" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
          </Field>
          <div className="flex items-start gap-2 text-xs text-slate-400"><ShieldCheck className="w-4 h-4 text-field-500 shrink-0 mt-0.5" /><span>They will be signed out on every device, and both the old and the new address get a notice.</span></div>
          {err && <p className="text-xs text-red-400" role="alert">{err}</p>}
          <div className="flex gap-2">
            <button onClick={save} disabled={!ok || busy} className="btn-primary text-sm flex-1 inline-flex items-center justify-center gap-2">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}Change email</button>
            <button onClick={onClose} disabled={busy} className="btn-secondary text-sm">Cancel</button>
          </div>
        </>
      )}
    </ChangeDialog>
  );
}
