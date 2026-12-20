import { rpcStep } from '../lib/stepUp';
import { useCallback, useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Check, X } from 'lucide-react';
import { Card, EmptyState, ErrorText, Skeleton } from '../components/ui';
import { askConfirm, askPrompt, showAlert } from '../lib/dialog';

interface Req { id: string; business_id: string; business_name: string; amount_kes: number; mpesa_code: string | null; note: string | null; status: string; created_at: string; decided_at: string | null; decision_note: string | null }

/** Shops ask for message credit inside the app. Check the M-Pesa payment, then approve to add the credit. */
export default function CreditRequests({ supabase }: { supabase: SupabaseClient }) {
  const [rows, setRows] = useState<Req[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_credit_requests');
    if (error) { setErr(error.message); return; }
    setErr(''); setRows(((data ?? []) as Req[]).map((r) => ({ ...r, amount_kes: Number(r.amount_kes) })));
  }, [supabase]);
  useEffect(() => { void load(); const t = setInterval(() => void load(), 30_000); return () => clearInterval(t); }, [load]);

  async function decide(r: Req, approve: boolean) {
    let note: string | null = null;
    if (approve) { if (!(await askConfirm(`Add KES ${r.amount_kes.toLocaleString()} message credit to ${r.business_name}? Check that the M-Pesa payment${r.mpesa_code ? ` (${r.mpesa_code})` : ''} has arrived.`))) return; }
    else { note = await askPrompt('Reason to show the shop (optional)'); if (note === null) return; }
    setBusy(r.id);
    const { error } = await rpcStep(supabase, 'admin_credit_decide', { p_id: r.id, p_approve: approve, p_note: note });
    setBusy(null);
    if (error) { if (error.message) await showAlert(`Could not save: ${error.message}`); return; }
    void load();
  }

  if (err) return <ErrorText>{err}</ErrorText>;
  if (!rows) return <Skeleton rows={4} />;
  const pending = rows.filter((r) => r.status === 'pending');
  const done = rows.filter((r) => r.status !== 'pending');
  const row = (r: Req, actions: boolean) => (
    <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3 border-t first:border-t-0 border-slate-700/60">
      <div className="min-w-0">
        <div className="text-sm font-medium">{r.business_name} <span className="tabular-nums text-slate-300">· KES {r.amount_kes.toLocaleString()}</span></div>
        <div className="text-xs text-slate-400 mt-0.5">{new Date(r.created_at).toLocaleString()}{r.mpesa_code ? ` · M-Pesa ${r.mpesa_code}` : ' · no M-Pesa code given'}{r.decision_note ? ` · ${r.decision_note}` : ''}</div>
      </div>
      {actions ? (
        <div className="flex gap-2">
          <button disabled={busy === r.id} onClick={() => void decide(r, true)} className="btn-primary text-xs px-3 py-1.5 flex items-center gap-1"><Check className="w-3.5 h-3.5" /> Add credit</button>
          <button disabled={busy === r.id} onClick={() => void decide(r, false)} className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1"><X className="w-3.5 h-3.5" /> Decline</button>
        </div>
      ) : <span className={`text-xs font-medium ${r.status === 'approved' ? 'text-emerald-400' : 'text-slate-400'}`}>{r.status === 'approved' ? 'Credit added' : 'Declined'}</span>}
    </div>
  );
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h2 className="font-semibold text-sm mb-1">Waiting ({pending.length})</h2>
        {pending.length === 0 ? <EmptyState message="No credit requests waiting." /> : pending.map((r) => row(r, true))}
      </Card>
      {done.length > 0 && <Card className="p-4"><h2 className="font-semibold text-sm mb-1">Recent</h2>{done.map((r) => row(r, false))}</Card>}
    </div>
  );
}
