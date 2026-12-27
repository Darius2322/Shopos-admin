import { useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Check, X, HelpCircle, Trash2, ChevronRight, ArrowLeft, Phone, Mail, MessageCircle, Zap } from 'lucide-react';
import { Card, EmptyState, ErrorText, Skeleton, StatusBadge } from '../components/ui';
import { PackagePicker, PickerValue, applyPick, pickMonths } from '../components/PackagePicker';
import { OtpDeliveryActions } from '../components/OtpDeliveryActions';
import { OwnerRequest } from '../lib/types';
import { supabaseUrl } from '../lib/supabase';
import { askConfirm } from '../lib/dialog';
import { InstantSignupCard } from '../components/InstantSignupCard';
import { PortalSwitchCard } from '../components/PortalSwitchCard';
import { AutoApproveCard } from '../components/AutoApproveCard';
import { SignupActivity } from '../components/SignupActivity';

const waNumber = (p: string) => { const d = p.replace(/\D/g, ''); return d.startsWith('0') ? '254' + d.slice(1) : d; };
const contactBtn = 'inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] rounded-card text-sm font-medium border border-slate-600 text-slate-200 hover:bg-slate-800';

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
  const [sweeping, setSweeping] = useState(false);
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

  async function approveWaiting() {
    const waiting = requests.filter((x) => x.status === 'pending');
    if (!waiting.length) return;
    if (!await askConfirm(`Approve the ${waiting.length} waiting request${waiting.length === 1 ? '' : 's'} now? Each owner is emailed an activation code.`)) return;
    setSweeping(true); setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      let ok = 0;
      for (const w of waiting) {
        const res = await fetch(`${supabaseUrl}/functions/v1/auto-approve-owner`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` }, body: JSON.stringify({ requestId: w.id, force: true }) });
        const out = await res.json().catch(() => ({}));
        if (out?.auto) ok += 1;
      }
      if (ok < waiting.length) setError(`${ok} of ${waiting.length} approved. The rest need a manual look (open them to see why).`);
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not approve the waiting requests'); }
    finally { setSweeping(false); }
  }

  /** Approve one request straight from the list (the same safe route as automatic approval). */
  async function approveOne(w: OwnerRequest) {
    setBusy(w.id); setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`${supabaseUrl}/functions/v1/auto-approve-owner`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` }, body: JSON.stringify({ requestId: w.id, force: true }) });
      const out = await res.json().catch(() => ({}));
      if (!out?.auto) setError('That one needs a manual look. Open it to see why.');
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not approve'); }
    finally { setBusy(null); }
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
      <AutoApproveCard supabase={supabase} onChanged={() => void load()} />
      <PortalSwitchCard supabase={supabase} />
      <SignupActivity supabase={supabase} />
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div><h2 className="font-display font-semibold text-lg">Owner sign-up requests</h2><p className="text-xs text-slate-400">With automatic approval on, you only need Approve for a request held back for review.</p></div>
        {requests.some((x) => x.status === 'pending') && (
          <button onClick={approveWaiting} disabled={sweeping} className="btn-primary text-sm inline-flex items-center gap-1.5 min-h-[38px]"><Zap className="w-4 h-4" />{sweeping ? 'Approving…' : `Approve ${requests.filter((x) => x.status === 'pending').length} waiting`}</button>
        )}
      </div>
      {requests.length === 0 && <EmptyState message="No requests." />}
      <div className="space-y-2">
        {requests.map((r) => (
          <div key={r.id} role="button" tabIndex={0} onClick={() => setOpenId(r.id)} onKeyDown={(e) => { if (e.key === 'Enter') setOpenId(r.id); }} className="w-full text-left card p-3.5 hover:border-field-500 transition-colors flex items-center gap-3 cursor-pointer">
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 flex-wrap"><span className="text-sm font-medium truncate">{r.business_name}</span>{r.message?.startsWith('Self-serve') && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">Automatic</span>}</span>
              <span className="block text-xs text-slate-400 mt-0.5 truncate">{r.full_name} · {r.email}</span>
              {r.phone && <span className="block text-xs text-slate-400 mt-0.5">{r.phone}</span>}
              {r.review_note && r.status === 'pending' && <span className="block text-xs text-amber-600 mt-0.5">Needs a look: {r.review_note}</span>}
              <span className="block text-xs text-slate-500 mt-0.5">{new Date(r.created_at).toLocaleString()}</span>
              <span className="flex flex-wrap gap-1.5 mt-2" onClick={(e) => e.stopPropagation()}>
                {r.phone && <a className={contactBtn + ' !min-h-[34px] !px-2.5 text-xs'} href={`tel:${r.phone}`}><Phone className="w-3.5 h-3.5" />Call</a>}
                {r.phone && <a className={contactBtn + ' !min-h-[34px] !px-2.5 text-xs'} href={`https://wa.me/${waNumber(r.phone)}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="w-3.5 h-3.5" />WhatsApp</a>}
                <a className={contactBtn + ' !min-h-[34px] !px-2.5 text-xs'} href={`mailto:${r.email}`}><Mail className="w-3.5 h-3.5" />Email</a>
                {r.status === 'pending' && <button onClick={() => void approveOne(r)} disabled={busy === r.id} className="btn-primary !min-h-[34px] !px-3 text-xs inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" />{busy === r.id ? 'Approving…' : 'Approve'}</button>}
              </span>
            </span>
            <StatusBadge status={r.status} />
            <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
          </div>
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
            <div className="flex flex-wrap gap-2 pt-3">
              {r.phone && <a className={contactBtn} href={`tel:${r.phone}`}><Phone className="w-4 h-4" />Call</a>}
              {r.phone && <a className={contactBtn} href={`https://wa.me/${waNumber(r.phone)}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="w-4 h-4" />WhatsApp</a>}
              {r.phone && <a className={contactBtn} href={`sms:${r.phone}`}>SMS</a>}
              <a className={contactBtn} href={`mailto:${r.email}`}><Mail className="w-4 h-4" />Email</a>
            </div>
          </div>
          <div className="card p-4">
            <h3 className="text-xs uppercase tracking-wide text-slate-400 mb-1">Request</h3>
            {row('Business', r.business_name)}
            {row('Type', r.requested_business_type ? r.requested_business_type.replace(/_/g, ' ') : 'Not chosen')}
            {row('Package', r.requested_package_id ? (pkgNames[r.requested_package_id] ?? 'Chosen on the website') : 'Not chosen')}
            {row('Reference', r.reference_code ?? '—')}
            {row('Sent', new Date(r.created_at).toLocaleString())}
            {row('How', auto || r.auto_approved ? 'Approved automatically' : r.status === 'pending' ? 'Needs your decision' : 'Decided by you')}
            {r.review_note && r.status === 'pending' && row('Why it waited', <span className="text-amber-600">{r.review_note}</span>)}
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
