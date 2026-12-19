import { useCallback, useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Card } from './ui';
import { askConfirm, showAlert } from '../lib/dialog';

/** Master switch for the customer account link (one link with a customer's statement, debts and purchases). */
export function PortalSwitchCard({ supabase }: { supabase: SupabaseClient }) {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data } = await supabase.rpc('admin_portal_state');
    if (data !== null && data !== undefined) setOn(typeof data === 'boolean' ? data : !!(data as { on?: boolean }).on);
  }, [supabase]);
  useEffect(() => { void load(); }, [load]);
  if (on === null) return null;

  async function toggle() {
    const next = !on;
    const msg = next
      ? 'Turn customer account links back on? Customers can open their statement links again.'
      : 'Turn customer account links off for every shop? Statement and account links stop opening until you turn them back on. Receipts and invoices are not affected.';
    if (!(await askConfirm(msg))) return;
    setBusy(true);
    const { error } = await supabase.rpc('admin_set_portal', { p_on: next });
    setBusy(false);
    if (error) { await showAlert(`Could not change it: ${error.message}`); return; }
    void load();
  }

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-sm font-semibold">Customer account links {on ? <span className="ml-1.5 text-xs font-medium text-emerald-400">On</span> : <span className="ml-1.5 text-xs font-medium text-slate-400">Off</span>}</div>
          <p className="text-xs text-slate-400 mt-1">{on ? 'Shops can send one link that shows a customer their statement, debts and recent purchases.' : 'Account and statement links are closed for every shop.'}</p>
        </div>
        <button onClick={() => void toggle()} disabled={busy} role="switch" aria-checked={on} aria-label="Customer account links" className={`relative w-12 h-7 rounded-full shrink-0 transition-colors ${on ? 'bg-emerald-500' : 'bg-slate-600'}`}>
          <span className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white transition-transform ${on ? 'translate-x-5' : ''}`} />
        </button>
      </div>
    </Card>
  );
}
