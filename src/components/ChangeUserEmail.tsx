import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { MailCheck, X, Loader2 } from 'lucide-react';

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
 * Needs the admin's own password and a written reason. The person is signed out everywhere and both addresses get a notice. */
export function ChangeUserEmail({ supabase, userId, businessId, name, onClose }: { supabase: SupabaseClient; userId?: string; businessId?: string; name: string; onClose: () => void }) {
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
  }, [supabase, userId]);

  async function save() {
    setErr(''); setBusy(true);
    const r = await call(supabase, { userId, businessId, newEmail, reason, adminPassword: password });
    setBusy(false);
    if (r.error) { setErr(r.error); return; }
    setPassword(''); setDone(true);
  }
  const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(newEmail.trim()) && reason.trim().length >= 8 && password.length > 0;

  return (
    <div role="dialog" aria-modal="true" aria-label="Change sign-in email" className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-3" onClick={onClose}>
      <div className="card w-full max-w-md p-5 space-y-3 max-h-[92svh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-full bg-field-600/15 text-field-500 flex items-center justify-center shrink-0"><MailCheck className="w-4.5 h-4.5" /></div>
          <div className="flex-1 min-w-0">
            <h3 className="font-display font-semibold">Change sign-in email</h3>
            <p className="text-xs text-slate-400 truncate">{name}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-xl inline-flex items-center justify-center text-slate-400 hover:text-ink"><X className="w-4 h-4" /></button>
        </div>

        {done ? (
          <div className="space-y-3">
            <p className="text-sm text-emerald-400">The email was changed. They were signed out everywhere, and both addresses got a notice.</p>
            <p className="text-xs text-slate-400">Tell them to use Forgot password on the sign-in page with the new email.</p>
            <button onClick={onClose} className="btn-primary text-sm">Done</button>
          </div>
        ) : (
          <>
            <p className="text-xs text-slate-400">Use this only when the person can prove who they are and has lost access to their email. It is saved in the audit log with your reason.</p>
            <div className="text-sm"><span className="text-slate-400">Current email: </span>{current === null ? '…' : current || 'none'}</div>
            <input className="input" type="email" inputMode="email" autoComplete="off" placeholder="New email address" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
            <textarea className="input min-h-[72px]" placeholder="Reason (for example: owner called from the shop number and showed their ID)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
            <input className="input" type="password" autoComplete="current-password" placeholder="Your admin password" value={password} onChange={(e) => setPassword(e.target.value)} />
            {err && <p className="text-xs text-red-400">{err}</p>}
            <div className="flex gap-2">
              <button onClick={save} disabled={!ok || busy} className="btn-primary text-sm inline-flex items-center gap-2">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}Change email</button>
              <button onClick={onClose} disabled={busy} className="btn-secondary text-sm">Cancel</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
