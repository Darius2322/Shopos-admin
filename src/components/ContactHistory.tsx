import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Mail, Phone, RefreshCw, ArrowRight } from 'lucide-react';

interface Row { id: string; created_at: string; kind: string; old_value: string | null; new_value: string | null; changed_by_role: string; changed_by_name: string | null; subject_name: string | null; reason: string | null; source: string }

const KIND: Record<string, string> = { login_email: 'Sign-in email', business_email: 'Business email', business_phone: 'Business phone', person_phone: 'Phone number' };
const ROLE: Record<string, string> = { admin: 'Platform admin', user: 'The user themselves', staff: 'A team member', system: 'System' };
const isEmail = (k: string) => k.endsWith('email');

/** Every email and phone change for one business and its people: when, from what to what, and who did it (admin, the user in the app, or a team member). */
export function ContactHistory({ supabase, businessId, refreshKey, initial = 'all' }: { supabase: SupabaseClient; businessId: string; refreshKey: number; initial?: 'all' | 'email' | 'phone' }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState('');
  const [show, setShow] = useState<'all' | 'email' | 'phone'>(initial);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true); setErr('');
    const { data, error } = await supabase.rpc('admin_contact_history', { p_business: businessId });
    if (error) setErr('Could not load the history. Try again.'); else setRows((data ?? []) as Row[]);
    setBusy(false);
  }, [supabase, businessId]);
  useEffect(() => { void load(); }, [load, refreshKey]);

  const list = (rows ?? []).filter((r) => show === 'all' || (show === 'email') === isEmail(r.kind));

  return (
    <div className="space-y-3" id="section-history">
      <div className="flex flex-wrap items-center gap-2">
        {(['all', 'email', 'phone'] as const).map((k) => (
          <button key={k} type="button" onClick={() => setShow(k)} aria-pressed={show === k}
            className={`px-3 min-h-[36px] rounded-full text-xs border ${show === k ? 'border-field-500 text-ink bg-field-600/10' : 'border-slate-700 text-slate-400 hover:text-ink'}`}>
            {k === 'all' ? 'All changes' : k === 'email' ? 'Emails' : 'Phone numbers'}
          </button>
        ))}
        <span className="flex-1" />
        <button type="button" onClick={() => void load()} disabled={busy} className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-ink min-h-[36px] px-2"><RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />Refresh</button>
      </div>
      {err && <p className="text-xs text-red-400" role="alert">{err}</p>}
      {rows === null && !err && <p className="text-sm text-slate-400">Loading…</p>}
      {rows !== null && list.length === 0 && <div className="card p-5 text-center text-sm text-slate-400">No {show === 'all' ? '' : show === 'email' ? 'email ' : 'phone '}changes recorded yet.</div>}
      <ol className="space-y-2.5">
        {list.map((r) => (
          <li key={r.id} className="card p-3.5">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-field-600/15 text-field-500 flex items-center justify-center shrink-0">{isEmail(r.kind) ? <Mail className="w-4 h-4" /> : <Phone className="w-4 h-4" />}</div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <div className="text-sm font-medium">{KIND[r.kind] ?? r.kind}{r.subject_name && r.kind !== 'business_email' && r.kind !== 'business_phone' ? <span className="text-slate-400 font-normal"> · {r.subject_name}</span> : null}</div>
                  <time className="text-xs text-slate-500" dateTime={r.created_at}>{new Date(r.created_at).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })}</time>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <span className="text-slate-400 line-through decoration-slate-600 break-all">{r.old_value || 'none'}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-label="changed to" />
                  <span className="font-medium break-all">{r.new_value || 'none'}</span>
                </div>
                <div className="mt-1.5 text-xs text-slate-400">
                  By <span className="text-slate-300">{r.changed_by_name ?? ROLE[r.changed_by_role] ?? r.changed_by_role}</span>
                  <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[10px]">{ROLE[r.changed_by_role] ?? r.changed_by_role}</span>
                  {r.source === 'app' ? <span className="ml-1.5 text-slate-500">· in the app</span> : r.source === 'admin' ? <span className="ml-1.5 text-slate-500">· from the admin</span> : null}
                </div>
                {r.reason && <p className="mt-1.5 text-xs text-slate-400">Reason: {r.reason}</p>}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
