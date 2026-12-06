import { useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Eye, EyeOff } from 'lucide-react';
import { describeError } from '../lib/errors';
import { PasswordChecklist, passwordOk } from './PasswordChecklist';

export function EyeInput({ value, onChange, placeholder, autoFocus, label }: { value: string; onChange: (v: string) => void; placeholder?: string; autoFocus?: boolean; label?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input className="input pr-10" type={show ? 'text' : 'password'} autoComplete="off" aria-label={label ?? placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} autoFocus={autoFocus} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-ink">{show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
    </div>
  );
}

/** The separate password that guards permanent deletes. Shows a create form the first time, then a plain entry box. */
export function DeletePasswordField({ supabase, value, onChange }: { supabase: SupabaseClient; value: string; onChange: (v: string) => void }) {
  const [has, setHas] = useState<boolean | null>(null);
  const [changing, setChanging] = useState(false);
  const [cur, setCur] = useState(''); const [pw1, setPw1] = useState(''); const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);

  useEffect(() => { void supabase.rpc('admin_delete_password_state').then(({ data }) => setHas(data === true), () => setHas(true)); }, [supabase]);

  async function save() {
    setErr(null);
    if (!passwordOk(pw1)) { setErr('Your new password does not meet every rule yet.'); return; }
    if (pw1 !== pw2) { setErr('The two passwords do not match.'); return; }
    setBusy(true);
    const { error } = await supabase.rpc('admin_set_delete_password', { p_new: pw1, p_current: has ? cur : null });
    setBusy(false);
    if (error) { setErr(describeError(error, 'Could not save the password')); return; }
    onChange(pw1); setHas(true); setChanging(false); setCur(''); setPw1(''); setPw2('');
  }

  if (has === null) return <div className="h-11 rounded-card bg-slate-800/60 animate-pulse mb-3" />;

  if (!has || changing) {
    return (
      <div className="mb-3 rounded-card border border-slate-600 p-3 space-y-2.5">
        <p className="text-sm text-slate-200 font-medium">{has ? 'Change your deletion password' : 'Create your deletion password'}</p>
        {!has && <p className="text-xs text-slate-400">This is a separate password just for permanent deletes. You only set it once.</p>}
        {has && <EyeInput value={cur} onChange={setCur} placeholder="Current deletion password" />}
        <EyeInput value={pw1} onChange={setPw1} placeholder="New deletion password" />
        <PasswordChecklist password={pw1} />
        <EyeInput value={pw2} onChange={setPw2} placeholder="Confirm deletion password" />
        {err && <p className="text-sm text-rose-300" role="alert">{err}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={() => void save()} disabled={busy || !passwordOk(pw1) || !pw2 || (has && !cur)} className="btn-primary flex-1 min-h-[40px] disabled:opacity-50">{busy ? 'Saving…' : 'Save password'}</button>
          {has && <button type="button" onClick={() => { setChanging(false); setErr(null); }} className="btn-secondary flex-1">Cancel</button>}
        </div>
      </div>
    );
  }
  return (
    <div className="mb-3">
      <EyeInput value={value} onChange={onChange} placeholder="Your deletion password" />
      <button type="button" onClick={() => setChanging(true)} className="text-xs text-slate-400 hover:text-ink underline mt-1.5">Change deletion password</button>
    </div>
  );
}

/** Used for the booking permanent delete, which runs in the browser. */
export async function checkDeletePassword(supabase: SupabaseClient, pw: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('admin_verify_delete_password', { p_password: pw });
  if (error) throw error;
  return data === true;
}
