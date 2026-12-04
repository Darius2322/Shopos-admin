import { useCallback, useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Card } from './ui';
import { askConfirm, showAlert } from '../lib/dialog';

interface State { on: boolean; created_30d: number }

/** Switch for booking sign-up. On: a business verifies its email with a code and its booking page is live at once. Off: requests wait for you. */
export function InstantBookingCard({ supabase }: { supabase: SupabaseClient }) {
  const [s, setS] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { const { data } = await supabase.rpc('admin_instant_booking_state'); if (data) setS(data as State); }, [supabase]);
  useEffect(() => { void load(); }, [load]);
  if (!s) return null;
  async function toggle() {
    if (!s) return;
    const next = !s.on;
    if (next && !(await askConfirm('Open automatic booking sign-up? New booking businesses will verify their email with a code and go live straight away, with no approval from you. You will get an email for each one.'))) return;
    setBusy(true);
    const { error } = await supabase.rpc('admin_set_instant_booking', { p_on: next });
    setBusy(false);
    if (error) { await showAlert(`Could not change it: ${error.message}`); return; }
    void load();
  }
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-sm font-semibold">Automatic booking sign-up {s.on ? <span className="ml-1.5 text-xs font-medium text-emerald-400">On</span> : <span className="ml-1.5 text-xs font-medium text-slate-400">Off</span>}</div>
          <p className="text-xs text-slate-400 mt-1">{s.on ? `Booking businesses go live after verifying their email. ${s.created_30d} created this way in the last 30 days.` : 'Booking businesses send a request and wait for your approval.'}</p>
        </div>
        <button onClick={() => void toggle()} disabled={busy} role="switch" aria-checked={s.on} aria-label="Automatic booking sign-up" className={`relative w-12 h-7 rounded-full shrink-0 transition-colors ${s.on ? 'bg-emerald-500' : 'bg-slate-600'}`}>
          <span className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white transition-transform ${s.on ? 'translate-x-5' : ''}`} />
        </button>
      </div>
    </Card>
  );
}
