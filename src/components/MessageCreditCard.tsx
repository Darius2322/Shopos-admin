import { rpcStep } from '../lib/stepUp';
import { useCallback, useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Card } from './ui';
import { showAlert } from '../lib/dialog';

/** A shop's SMS/WhatsApp credit: current balance and a top-up after the owner has paid. */
export function MessageCreditCard({ supabase, businessId }: { supabase: SupabaseClient; businessId: string }) {
  const [bal, setBal] = useState<number | null>(null);
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data } = await supabase.from('message_wallets').select('balance_kes').eq('business_id', businessId).maybeSingle();
    setBal(data ? Number((data as { balance_kes: number }).balance_kes) : 0);
  }, [supabase, businessId]);
  useEffect(() => { void load(); }, [load]);

  async function topUp() {
    const n = Number(amt);
    if (!Number.isFinite(n) || n <= 0) { await showAlert('Enter an amount above zero.'); return; }
    setBusy(true);
    const { error } = await rpcStep(supabase, 'admin_msg_topup', { p_business: businessId, p_amount: n, p_note: note.trim() || null });
    setBusy(false);
    if (error) { if (error.message) await showAlert(`Could not add credit: ${error.message}`); return; }
    setAmt(''); setNote(''); void load();
  }

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <div className="text-sm font-semibold">Message credit</div>
        <div className="text-sm tabular-nums">{bal === null ? '…' : `KES ${bal.toLocaleString()}`}</div>
      </div>
      <div className="flex flex-wrap gap-2">
        <input value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^0-9.]/g, ''))} inputMode="decimal" placeholder="Amount (KES)" className="input w-36" />
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note, e.g. M-Pesa code (optional)" className="input flex-1 min-w-[10rem]" />
        <button onClick={() => void topUp()} disabled={busy} className="btn-primary">Add credit</button>
      </div>
    </Card>
  );
}
