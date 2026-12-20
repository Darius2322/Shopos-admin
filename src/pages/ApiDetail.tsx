import { useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { ArrowLeft, Mail, Phone } from 'lucide-react';
import { Card, ErrorText, Skeleton } from '../components/ui';
import { askConfirm, askPrompt, showAlert } from '../lib/dialog';
import { rpcStep } from '../lib/stepUp';
import { CopyBtn, SCOPE, curlFor, KEY_PLACEHOLDER } from '../components/ApiBits';

export interface KeyRow {
  id: string; name: string; prefix: string; created_at: string; last_used_at: string | null; revoked_at: string | null;
  expires_at: string | null; allowed_ips: string[] | null; rate_per_min: number; requests_today: number; requests_7d: number;
}
export interface AppRow {
  id: string; business_id: string | null; business_name: string | null; applicant_name: string; applicant_email: string; business_email: string | null;
  company: string | null; purpose: string; scopes: string[]; source: string; status: string; created_at: string; decision_note: string | null; keys: KeyRow[];
}

export const keyState = (k: Pick<KeyRow, 'revoked_at' | 'expires_at'>) =>
  k.revoked_at ? 'Revoked' : k.expires_at && new Date(k.expires_at) < new Date() ? 'Expired' : 'Active';
export const day = (s: string) => new Date(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const when = (s: string | null) => (s ? new Date(s).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const daysLeft = (s: string) => Math.ceil((new Date(s).getTime() - Date.now()) / 86_400_000);

export const StateChip = ({ state }: { state: string }) => (
  <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${state === 'Active' || state === 'approved' ? 'bg-emerald-500/15 text-emerald-400' : state === 'pending' ? 'bg-amber-500/15 text-amber-400' : 'bg-red-500/15 text-red-400'}`}>
    {state === 'approved' ? 'Approved' : state === 'rejected' ? 'Declined' : state === 'pending' ? 'Waiting' : state}
  </span>
);

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="grid grid-cols-[8.5rem_1fr] gap-3 py-2.5 border-t first:border-t-0 border-slate-700/60 text-sm">
    <div className="text-slate-400">{label}</div>
    <div className="min-w-0 break-words">{children}</div>
  </div>
);

const Back = ({ onBack, label }: { onBack: () => void; label: string }) => (
  <button onClick={onBack} className="btn-chip"><ArrowLeft className="w-4 h-4" /> {label}</button>
);

interface Detail {
  key: { id: string; name: string; prefix: string; scopes: string[]; rate_per_min: number; created_at: string; created_by: string | null; last_used_at: string | null; revoked_at: string | null; expires_at: string | null; allowed_ips: string[]; state: string };
  application: { id: string; applicant_name: string; applicant_email: string; company: string | null; purpose: string; source: string; status: string; created_at: string; decided_at: string | null; decided_by: string | null; decision_note: string | null; requested_by: string | null; scopes: string[] };
  business: { id: string; name: string; email: string | null; phone: string | null };
  usage: { day: string; requests: number }[];
  total_30d: number; total_all: number;
}

export function ApiKeyDetail({ supabase, keyId, onBack, backLabel, onChanged }: { supabase: SupabaseClient; keyId: string; onBack: () => void; backLabel: string; onChanged: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    void supabase.rpc('admin_api_key_detail', { p_key: keyId }).then(({ data, error }) => {
      if (!live) return;
      if (error) setErr(error.message); else { setErr(''); setD(data as Detail); }
    });
    return () => { live = false; };
  }, [supabase, keyId, tick]);

  async function revoke() {
    if (!d || !(await askConfirm(`Revoke the key "${d.key.name}"? Anything using it stops working straight away.`))) return;
    const { error } = await rpcStep(supabase, 'admin_api_key_revoke', { p_key: keyId });
    if (error) { if (error.message) await showAlert(`Could not revoke: ${error.message}`); return; }
    setTick((t) => t + 1); onChanged();
  }
  async function rate() {
    if (!d) return;
    const v = await askPrompt(`Requests a minute for "${d.key.name}" (5 to 1200)`);
    if (v === null) return;
    const n = Number(v);
    if (!Number.isInteger(n)) { await showAlert('Enter a whole number.'); return; }
    const { error } = await rpcStep(supabase, 'admin_api_key_update', { p_key: keyId, p_rate: n });
    if (error) { if (error.message) await showAlert(`Could not save: ${error.message}`); return; }
    setTick((t) => t + 1); onChanged();
  }

  if (err) return <div className="space-y-3"><Back onBack={onBack} label={backLabel} /><ErrorText>{err}</ErrorText></div>;
  if (!d) return <div className="space-y-3"><Back onBack={onBack} label={backLabel} /><Skeleton rows={5} /></div>;
  const k = d.key; const a = d.application; const b = d.business;
  const max = Math.max(1, ...d.usage.map((u) => u.requests));
  const active = k.state === 'Active';
  return (
    <div className="space-y-4">
      <Back onBack={onBack} label={backLabel} />
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="eyebrow">API key</div>
            <h2 className="text-xl font-semibold mt-1 break-words">{k.name}</h2>
            <div className="text-xs text-slate-400 mt-1 break-all">{k.prefix}… · for {b.name}</div>
          </div>
          <StateChip state={k.state} />
        </div>
        <p className="text-xs text-slate-400">For safety the full key is never stored, so it can’t be shown again. If it is lost, create a new one and revoke this one.</p>
        {active && <div className="flex flex-wrap gap-2"><button onClick={() => void rate()} className="btn-chip">Change limit</button><button onClick={() => void revoke()} className="btn-chip btn-chip-danger">Revoke key</button><CopyBtn text={curlFor(KEY_PLACEHOLDER)} label="Copy test command" /></div>}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-1">Time</h3>
          <Row label="Created">{when(k.created_at)}</Row>
          <Row label="Created by">{k.created_by ?? '—'}</Row>
          <Row label="Expires">{k.expires_at ? <>{when(k.expires_at)} <span className="text-xs text-slate-400">· {daysLeft(k.expires_at) >= 0 ? `${daysLeft(k.expires_at)} days left` : 'already expired'}</span></> : 'Never'}</Row>
          <Row label="Last used">{k.last_used_at ? when(k.last_used_at) : 'Never used'}</Row>
          {k.revoked_at && <Row label="Revoked">{when(k.revoked_at)}</Row>}
        </Card>
        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-1">Access</h3>
          <Row label="Reads">
            <div className="flex flex-wrap gap-1.5">{k.scopes.map((s) => <span key={s} className="rounded-full bg-slate-800 border border-slate-700 px-2.5 py-0.5 text-xs">{SCOPE[s] ?? s}</span>)}</div>
          </Row>
          <Row label="Speed limit">{k.rate_per_min} requests a minute</Row>
          <Row label="Allowed IPs">{k.allowed_ips.length ? k.allowed_ips.join(', ') : 'Any address'}</Row>
          <Row label="Mode">Read only. It can look at data but never change it.</Row>
        </Card>
        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-1">Who asked for it</h3>
          <Row label="Name">{a.applicant_name}</Row>
          <Row label="Email"><a className="underline" href={`mailto:${a.applicant_email}`}>{a.applicant_email}</a></Row>
          {a.company && <Row label="Company">{a.company}</Row>}
          <Row label="Applied">{when(a.created_at)} · {a.source === 'website' ? 'from the website' : 'from the app'}</Row>
          <Row label="What for">{a.purpose}</Row>
          <Row label="Decision"><StateChip state={a.status} /> {a.decided_at ? <span className="text-xs text-slate-400">{when(a.decided_at)}{a.decided_by ? ` by ${a.decided_by}` : ' automatically'}</span> : null}</Row>
          {a.decision_note && <Row label="Note">{a.decision_note}</Row>}
        </Card>
        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-1">Shop</h3>
          <Row label="Name">{b.name}</Row>
          <Row label="Email">{b.email ?? '—'}</Row>
          <Row label="Phone">{b.phone ?? '—'}</Row>
          <div className="flex flex-wrap gap-2 pt-2">
            {b.phone && <a href={`tel:${b.phone}`} className="btn-chip"><Phone className="w-4 h-4" /> Call</a>}
            {b.email && <a href={`mailto:${b.email}`} className="btn-chip"><Mail className="w-4 h-4" /> Email</a>}
          </div>
        </Card>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <h3 className="font-semibold text-sm">Requests, last 30 days</h3>
          <div className="text-xs text-slate-400">{d.total_30d.toLocaleString()} in 30 days · {Number(d.total_all).toLocaleString()} in total</div>
        </div>
        <div className="flex items-end gap-[3px] h-24" role="img" aria-label={`Requests per day, ${d.total_30d} in the last 30 days`}>
          {d.usage.map((u) => (
            <div key={u.day} title={`${day(u.day)}: ${u.requests}`} className="flex-1 rounded-sm bg-field-600/80 min-h-[2px]" style={{ height: `${Math.max(2, (u.requests / max) * 100)}%`, opacity: u.requests ? 1 : 0.25 }} />
          ))}
        </div>
        <div className="flex justify-between text-[11px] text-slate-400 mt-1"><span>{day(d.usage[0].day)}</span><span>Today</span></div>
      </Card>
    </div>
  );
}

export function ApiAppDetail({ app, onBack, onOpenKey }: { app: AppRow; onBack: () => void; onOpenKey: (id: string) => void }) {
  return (
    <div className="space-y-4">
      <Back onBack={onBack} label="Back to applications" />
      <Card className="p-4 space-y-1">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="eyebrow">Application</div>
            <h2 className="text-xl font-semibold mt-1 break-words">{app.business_name ?? 'No shop linked yet'}</h2>
            <div className="text-xs text-slate-400 mt-1">{app.source === 'website' ? 'From the website' : 'From the app'} · {when(app.created_at)}</div>
          </div>
          <StateChip state={app.status} />
        </div>
      </Card>
      <Card className="p-4">
        <Row label="Applicant">{app.applicant_name}</Row>
        <Row label="Email"><a className="underline" href={`mailto:${app.applicant_email}`}>{app.applicant_email}</a></Row>
        {app.company && <Row label="Company">{app.company}</Row>}
        {app.business_email && <Row label="Shop account">{app.business_email}</Row>}
        <Row label="What for">{app.purpose}</Row>
        <Row label="Wants to read"><div className="flex flex-wrap gap-1.5">{app.scopes.map((s) => <span key={s} className="rounded-full bg-slate-800 border border-slate-700 px-2.5 py-0.5 text-xs">{SCOPE[s] ?? s}</span>)}</div></Row>
        {app.decision_note && <Row label="Note">{app.decision_note}</Row>}
      </Card>
      <Card className="p-4">
        <h3 className="font-semibold text-sm mb-2">Keys ({app.keys.length})</h3>
        {app.keys.length === 0 ? <p className="text-sm text-slate-400">No keys yet.</p> : app.keys.map((k) => (
          <div key={k.id} role="button" tabIndex={0} onClick={() => onOpenKey(k.id)} onKeyDown={(e) => { if (e.key === 'Enter') onOpenKey(k.id); }}
            className="row-link flex items-center justify-between gap-3 rounded-lg border border-slate-700 px-3 py-2.5 mb-2 last:mb-0">
            <div className="min-w-0 text-sm"><div className="font-medium">{k.name} <span className="text-xs text-slate-400 font-normal">{k.prefix}…</span></div>
              <div className="text-xs text-slate-400">7 days {k.requests_7d} · {k.expires_at ? `expires ${day(k.expires_at)}` : 'never expires'}</div></div>
            <div className="flex items-center gap-2"><StateChip state={keyState(k)} /><span aria-hidden className="text-slate-400 text-lg">›</span></div>
          </div>
        ))}
      </Card>
    </div>
  );
}
