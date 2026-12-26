import { useCallback, useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Card } from './ui';
import { askConfirm, showAlert } from '../lib/dialog';

interface State { on: boolean; auto_30d: number; waiting: number; review: number }

/** Switch for automatic approval of owner applications. The owner still verifies by email and sets a password; only your click is skipped. */
export function AutoApproveCard({ supabase, onChanged }: { supabase: SupabaseClient; onChanged?: () => void }) {
  const [s, setS] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data } = await supabase.rpc('admin_auto_approve_state');
    if (data) setS(data as State);
  }, [supabase]);
  useEffect(() => { void load(); }, [load]);
  if (!s) return null;

  async function toggle() {
    if (!s) return;
    const next = !s.on;
    if (!next && !(await askConfirm('Turn off automatic approval? New applications will wait for you to approve them by hand.'))) return;
    setBusy(true);
    const { error } = await supabase.rpc('admin_set_auto_approve', { p_on: next });
    setBusy(false);
    if (error) { await showAlert(`Could not change it: ${error.message}`); return; }
    void load(); onChanged?.();
  }

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-sm font-semibold">Automatic approval {s.on ? <span className="ml-1.5 text-xs font-medium text-emerald-400">On</span> : <span className="ml-1.5 text-xs font-medium text-slate-400">Off</span>}</div>
          <p className="text-xs text-slate-400 mt-1">
            {s.on
              ? `Applications are approved as soon as they come in and the owner is emailed an activation code. Anything that looks odd waits for you${s.review ? ` (${s.review} waiting now)` : ''}. ${s.auto_30d} approved automatically in the last 30 days.`
              : 'Every application waits for you to approve it. Use Approve on a request, or turn this on to let the system do it.'}
          </p>
        </div>
        <button onClick={() => void toggle()} disabled={busy} role="switch" aria-checked={s.on} aria-label="Automatic approval" className={`relative w-12 h-7 rounded-full shrink-0 transition-colors ${s.on ? 'bg-emerald-500' : 'bg-slate-600'}`}>
          <span className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white transition-transform ${s.on ? 'translate-x-5' : ''}`} />
        </button>
      </div>
    </Card>
  );
}
