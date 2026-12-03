import { useCallback, useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Card } from './ui';
import { askConfirm, showAlert } from '../lib/dialog';

interface State { on: boolean; package_name: string | null; days: number | null; created_30d: number }

/** Switch for self-serve sign-up: new owners prove their email with a code and get a free trial straight away. */
export function InstantSignupCard({ supabase }: { supabase: SupabaseClient }) {
  const [s, setS] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data } = await supabase.rpc('admin_instant_signup_state');
    if (data) setS(data as State);
  }, [supabase]);
  useEffect(() => { void load(); }, [load]);
  if (!s) return null;

  async function toggle() {
    if (!s) return;
    const next = !s.on;
    if (next && !(await askConfirm(`Open self-serve sign-up? New owners will verify their email with a code and get a free ${s.days ?? 14}-day ${s.package_name ?? 'trial'} account straight away, with no approval from you. Make sure your email sending (Resend) is set up first.`))) return;
    setBusy(true);
    const { error } = await supabase.rpc('admin_set_instant_signup', { p_on: next });
    setBusy(false);
    if (error) { await showAlert(`Could not change it: ${error.message}`); return; }
    void load();
  }

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-sm font-semibold">Self-serve sign-up {s.on ? <span className="ml-1.5 text-xs font-medium text-emerald-400">On</span> : <span className="ml-1.5 text-xs font-medium text-slate-400">Off</span>}</div>
          <p className="text-xs text-slate-400 mt-1">{s.on ? `New owners get a free ${s.days ?? 14}-day ${s.package_name ?? 'trial'} account after verifying their email. ${s.created_30d} created in the last 30 days.` : 'New owners send an application and wait for your approval.'}</p>
        </div>
        <button onClick={() => void toggle()} disabled={busy} role="switch" aria-checked={s.on} aria-label="Self-serve sign-up" className={`relative w-12 h-7 rounded-full shrink-0 transition-colors ${s.on ? 'bg-emerald-500' : 'bg-slate-600'}`}>
          <span className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white transition-transform ${s.on ? 'translate-x-5' : ''}`} />
        </button>
      </div>
    </Card>
  );
}
