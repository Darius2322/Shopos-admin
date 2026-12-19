import { useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Check, X, HelpCircle, Trash2, ChevronRight, ArrowLeft } from 'lucide-react';
import { Card, EmptyState, ErrorText, Skeleton, StatusBadge } from '../components/ui';
import { PackagePicker, PickerValue, applyPick, pickMonths } from '../components/PackagePicker';
import { OtpDeliveryActions } from '../components/OtpDeliveryActions';
import { OwnerRequest } from '../lib/types';
import { supabaseUrl } from '../lib/supabase';
import { askConfirm } from '../lib/dialog';
import { InstantSignupCard } from '../components/InstantSignupCard';
import { PortalSwitchCard } from '../components/PortalSwitchCard';
import { SignupActivity } from '../components/SignupActivity';

export default function OwnerRequests({ supabase }: { supabase: SupabaseClient }) {
  const [requests, setRequests] = useState<OwnerRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [approvedCode, setApprovedCode] = useState<{ businessName: string; code: string; phone: string | null; email: string; activationLink: string | null } | null>(null);
  const [reasonPromptFor, setReasonPromptFor] = useState<{ id: string; decision: 'rejected' | 'info_requested' } | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [durationByRequest, setDurationByRequest] = useState<Record<string, PickerValue>>({});
  const [skipEmailByRequest, setSkipEmailByRequest] = useState<Record<string, boolean>>({});
  const [linkCopied, setLinkCopied] = useState(false);
  const [pkgNames, setPkgNames] = useState<Record<string, string>>({});
  useEffect(() => { void supabase.from('packages').select('id, name').then(({ data }) => setPkgNames(Object.fromEntries((data ?? []).map((p: { id: string; name: string }) => [p.id, p.name])))); }, [supabase]);

  async function load() {
    setLoading(true);
    const { data } = await supabase.from('owner_requests').select('*').order('created_at', { ascending: false }).limit(200);
    setRequests(data ?? []);
    setLoading(false);
    window.dispatchEvent(new Event('badges:refresh'));
  }
  useEffect(() => { load(); }, []);

  async function remove(id: string) {
    if (!await askConfirm('Delete this request permanently? This cannot be undone.')) return;
    setBusy(id); setError(null);
    try {
      const { error: deleteError } = await supabase.from('owner_requests').delete().eq('id', id);
      if (deleteError) throw deleteError;
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete the request');
    } finally { setBusy(null); }
  }

  async function approve(request: OwnerRequest) {
    setBusy(request.id); setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`${supabaseUrl}/functions/v1/approve-owner`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
        body: JSON.stringify({
          ownerRequestId: request.id, durationMonths: pickMonths(durationByRequest[request.id] ?? { months: 12, packageId: request.requested_package_id ?? null }),
          skipInviteEmail: !!skipEmailByRequest[request.id]
        })
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? 'Approval failed');
      const pkgChoice = durationByRequest[request.id];
      if (body.businessId) { const pe = await applyPick(supabase, body.businessId, pkgChoice ?? { months: 12, packageId: null }); if (pe) setError(pe); }
      if (body.activationCode) {
        setApprovedCode({
          businessName: request.business_name, code: body.activationCode,
          phone: request.phone, email: request.email, activationLink: body.activationLink ?? null
        });
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed — is the approve-owner Edge Function deployed?');
    } finally { setBusy(null); }
  }

  async function submitDecision() {
    if (!reasonPromptFor) return;
    setBusy(reasonPromptFor.id); setError(null);
    try {
      const { error: rpcError } = await supabase.rpc('admin_decide_owner_request', {
        p_request_id: reasonPromptFor.id, p_decision: reasonPromptFor.decision, p_reason: reasonText || null
      });
      if (rpcError) throw rpcError;
      setReasonPromptFor(null); setReasonText('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally { setBusy(null); }
  }

  const openReq = requests.find((x) => x.id === openId) ?? null;
  if (loading) return <Skeleton />;

  return (
    <div className="space-y-3">
      <ErrorText>{error}</ErrorText>
      {!openReq && <>
      <InstantSignupCard supabase={supabase} />
      <PortalSwitchCard supabase={supabase} />
      <SignupActivity supabase={supabase} />
      <h2 className="font-display font-semibold text-lg mb-1">Owner sign-up requests</h2>
      {requests.length === 0 && <EmptyState message="No requests." />}
      <div className="space-y-2">
        {requests.map((r) => (
          <button key={r.id} onClick={() => setOpenId(r.id)} className="w-full text-left card p-3.5 hover:border-field-500 transition-colors flex items-center gap-3">
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 flex-wrap"><span className="text-sm font-medium truncate">{r.business_name}</span>{r.message?.startsWith('Self-serve') && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">Automatic</span>}</span>
              <span className="block text-xs text-slate-400 mt-0.5 truncate">{r.full_name} · {r.email}</span>
              <span className="block text-xs text-slate-500 mt-0.5">{new Date(r.created_at).toLocaleString()}</span>
            </span>
            <StatusBadge status={r.status} />
            <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
          </button>
        ))}
      </div>
      </>}

      {openReq && (() => { const r = openReq; const auto = !!r.message?.startsWith('Self-serve'); const row = (k: string, v: React.ReactNode) => (<div className="flex gap-3 py-2 border-b border-slate-700/60 last:border-0 text-sm"><span className="w-28 shrink-0 text-slate-400">{k}</span><span className="min-w-0 break-words">{v}</span></div>); return (
        <div className="space-y-3">
          <button onClick={() => setOpenId(null)} className="inline-flex items-center gap-1.5 text-sm text-slate-300 hover:text-ink min-h-[40px]"><ArrowLeft className="w-4 h-4" />Back to requests</button>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><h2 className="font-display font-semibold text-xl break-words">{r.business_name}</h2><p className="text-sm text-slate-400 mt-0.5">Owner request{auto ? ' · created automatically' : ''}</p></div>
            <StatusBadge status={r.status} />
          </div>
          <div className="card p-4">
            <h3 className="text-xs uppercase tracking-wide text-slate-400 mb-1">Owner</h3>
            {row('Name', r.full_name)}
            {row('Email', <a className="text-field-500 hover:underline" href={`mailto:${r.email}`}>{r.email}</a>)}
            {row('Phone', r.phone ? <a className="text-field-500 hover:underline" href={`tel:${r.phone}`}>{r.phone}</a> : 'Not given')}
          </div>
          <div className="card p-4">
            <h3 className="text-xs uppercase tracking-wide text-slate-400 mb-1">Request</h3>
            {row('Business', r.business_name)}
            {row('Type', r.requested_business_type ? r.requested_business_type.replace(/_/g, ' ') : 'Not chosen')}
            {row('Package', r.requested_package_id ? (pkgNames[r.requested_package_id] ?? 'Chosen on the website') : 'Not chosen')}
            {row('Reference', r.reference_code ?? '—')}
            {row('Sent', new Date(r.created_at).toLocaleString())}
            {row('How', auto ? 'Automatic (email code verified)' : 'Needs your decision')}
            {r.message && row('Message', <span className="whitespace-pre-line italic text-slate-300">{r.message}</span>)}
          </div>
          {(r.decided_at || r.decision_reason) && (
            <div className="card p-4">
              <h3 className="text-xs uppercase tracking-wide text-slate-400 mb-1">Decision</h3>
              {r.decided_at && row('Decided', new Date(r.decided_at).toLocaleString())}
              {row('By', r.decided_by ? 'You or another admin' : 'Automatic')}
              {r.decision_reason && row('Reason', r.decision_reason)}
            </div>
          )}
          <div className="card p-4">
            <h3 className="text-xs uppercase tracking-wide text-slate-400 mb-2">Actions</h3>
          {r.status !== 'approved' && (
            <div className="flex flex-wrap items-center gap-2 mt-1">
              {(r.status === 'rejected' || r.status === 'info_requested') && (
                <span className="text-xs text-slate-500 w-full">
                  {r.status === 'rejected' ? 'Rejected — you can still approve this if you change your mind.' : 'Waiting on the applicant, or approve now if you have enough information.'}
                </span>
              )}
              <PackagePicker supabase={supabase} value={durationByRequest[r.id] ?? { months: 12, packageId: r.requested_package_id ?? null }} onChange={(v) => setDurationByRequest((d) => ({ ...d, [r.id]: v }))} />
              <label className="flex items-center gap-1.5 text-xs text-slate-500">
                <input
                  type="checkbox"
                  checked={!!skipEmailByRequest[r.id]}
                  onChange={(e) => setSkipEmailByRequest((s) => ({ ...s, [r.id]: e.target.checked }))}
                />
                Skip invite email (generate a link instead — avoids the email limit)
              </label>
              <button onClick={() => approve(r)} disabled={busy === r.id} className="btn-primary text-xs px-2.5 py-1 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Approve
              </button>
              {r.status !== 'rejected' && (
                <button onClick={() => setReasonPromptFor({ id: r.id, decision: 'info_requested' })} disabled={busy === r.id} className="btn-secondary text-xs px-2.5 py-1 flex items-center gap-1">
                  <HelpCircle className="w-3.5 h-3.5" /> Request info
                </button>
              )}
              {r.status !== 'rejected' && (
                <button onClick={() => setReasonPromptFor({ id: r.id, decision: 'rejected' })} disabled={busy === r.id} className="btn-secondary text-xs px-2.5 py-1 flex items-center gap-1">
                  <X className="w-3.5 h-3.5" /> Reject
                </button>
              )}
            </div>
          )}
          <div className="flex justify-end mt-2">
            <button onClick={() => remove(r.id)} disabled={busy === r.id} className="text-xs px-2.5 py-1 flex items-center gap-1 text-rust-600 hover:bg-rust-50 rounded-card">
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          </div>
          </div>
        </div>); })()}

      {reasonPromptFor && (
        <Modal onClose={() => { setReasonPromptFor(null); setReasonText(''); }}>
          <h3 className="font-display font-semibold text-lg mb-1">
            {reasonPromptFor.decision === 'rejected' ? 'Reject request' : 'Request more information'}
          </h3>
          <p className="text-xs text-slate-400 mb-3">This reason is recorded and shown to the applicant.</p>
          <textarea
            className="input min-h-[80px] mb-3"
            placeholder="Reason (optional but recommended)"
            value={reasonText}
            onChange={(e) => setReasonText(e.target.value)}
          />
          <div className="flex gap-2">
            <button onClick={submitDecision} disabled={busy === reasonPromptFor.id} className="btn-primary flex-1">
              {busy === reasonPromptFor.id ? 'Saving…' : 'Confirm'}
            </button>
            <button onClick={() => { setReasonPromptFor(null); setReasonText(''); }} className="btn-secondary flex-1">Cancel</button>
          </div>
        </Modal>
      )}

      {approvedCode && (
        <Modal onClose={() => setApprovedCode(null)}>
          <h3 className="font-display font-semibold text-lg mb-1">Activation code for {approvedCode.businessName}</h3>
          <p className="text-xs text-slate-400 mb-4">
            {approvedCode.activationLink
              ? 'No invite email was sent (skipped, per your choice below) — share the secure link below yourself. This code and link are shown only once here and expire in 15 minutes.'
              : 'An invite email has also been sent so they can set a password. This code is shown only once here and expires in 15 minutes.'}
          </p>
          <div className="text-3xl font-mono font-semibold tracking-widest text-center py-4 bg-paper rounded-card mb-4">
            {approvedCode.code}
          </div>
          {approvedCode.activationLink && (
            <div className="mb-4">
              <div className="text-xs font-medium text-slate-500 mb-1">Secure activation link (single-use, Supabase-signed)</div>
              <div className="flex gap-2">
                <input readOnly value={approvedCode.activationLink} className="input text-xs flex-1" onFocus={(e) => e.currentTarget.select()} />
                <button
                  onClick={async () => {
                    await navigator.clipboard.writeText(approvedCode.activationLink!);
                    setLinkCopied(true);
                    setTimeout(() => setLinkCopied(false), 2000);
                  }}
                  className="btn-secondary text-xs px-3"
                >
                  {linkCopied ? 'Copied!' : 'Copy'}
                </button>
              </div>
            </div>
          )}
          <OtpDeliveryActions supabase={supabase} code={approvedCode.code} businessName={approvedCode.businessName} phone={approvedCode.phone} email={approvedCode.email} />
          <button onClick={() => setApprovedCode(null)} className="btn-primary w-full mt-4">Done</button>
        </Modal>
      )}
    </div>
  );
}

function Modal({ children, onClose, wide }: { children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className={`relative card p-5 w-full ${wide ? 'max-w-lg max-h-[88vh] overflow-y-auto' : 'max-w-sm'}`}>{children}</div>
    </div>
  );
}
