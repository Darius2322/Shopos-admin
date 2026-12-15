import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Mail, Phone, MessageSquare, MessageCircle, Copy, Check, Pencil, History as HistoryIcon } from 'lucide-react';

interface Contact { login_email: string | null; business_email: string | null; business_phone: string | null; owner_phone: string | null; owner_name: string | null }

const t = (v: string | null | undefined) => (v ?? '').trim();
/** 0712345678 or +254 712 345 678 → 254712345678, the form phone links and WhatsApp want. */
function intl(raw: string): string {
  const d = raw.replace(/\D/g, '');
  if (d.startsWith('254')) return d;
  if (d.startsWith('0')) return '254' + d.slice(1);
  return d;
}

const base = 'inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded-xl text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-field-500';
const solid = `${base} bg-field-600 text-white hover:bg-field-500`;
const soft = `${base} border border-slate-700 text-slate-200 hover:bg-slate-800/60`;
const ghost = `${base} text-slate-400 hover:text-ink hover:bg-slate-800/60`;
const off = 'opacity-40 pointer-events-none';

function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(value); setDone(true); window.setTimeout(() => setDone(false), 1600); } catch { /* clipboard blocked */ }
  }
  return (
    <button type="button" onClick={() => void copy()} disabled={!value} aria-label={`Copy ${label}`} className={`${soft} ${value ? '' : off}`}>
      {done ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}{done ? 'Copied' : 'Copy'}
    </button>
  );
}

function Tile({ icon, label, value, empty, sub, children }: { icon: ReactNode; label: string; value: string; empty: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4 flex flex-col gap-3 min-w-0">
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-field-600/15 text-field-500 flex items-center justify-center shrink-0">{icon}</div>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
          <div className={`text-base break-all ${value ? 'font-medium' : 'text-slate-500'}`}>{value || empty}</div>
          {sub && <div className="text-xs text-slate-400 mt-1 break-all">{sub}</div>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** What is in use right now, with the buttons to reach the person (call, text, WhatsApp, email).
 * mode "overview" adds Change and History buttons; mode "history" shows only the contact buttons. */
export function ContactTiles({ supabase, businessId, mode, refreshKey, onChangeEmail, onChangePhone, onHistory }: {
  supabase: SupabaseClient; businessId: string; mode: 'overview' | 'history'; refreshKey: number;
  onChangeEmail?: () => void; onChangePhone?: () => void; onHistory?: (kind: 'email' | 'phone') => void;
}) {
  const [c, setC] = useState<Contact | null>(null);
  const [err, setErr] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_business_contact', { p_business: businessId });
    if (error) { setErr(true); return; }
    setErr(false); setC(((data ?? [])[0] ?? null) as Contact | null);
  }, [supabase, businessId]);
  useEffect(() => { void load(); }, [load, refreshKey]);

  const email = t(c?.login_email) || t(c?.business_email);
  const bizEmail = t(c?.business_email);
  const phone = t(c?.business_phone);
  const ownerPhone = t(c?.owner_phone);
  const wa = phone ? intl(phone) : '';

  return (
    <div className="space-y-2">
      <div className="grid gap-3 md:grid-cols-2">
        <Tile icon={<Mail className="w-5 h-5" />} label="Sign-in email" value={email} empty={c ? 'No email on record' : 'Loading…'}
          sub={bizEmail && bizEmail !== email ? <>Business email: <a className="text-field-500 hover:underline" href={`mailto:${bizEmail}`}>{bizEmail}</a></> : undefined}>
          <a href={email ? `mailto:${email}` : undefined} aria-disabled={!email} className={`${solid} ${email ? '' : off}`}><Mail className="w-4 h-4" />Email</a>
          <CopyButton value={email} label="email" />
          {mode === 'overview' && <>
            <button type="button" onClick={onChangeEmail} className={soft}><Pencil className="w-4 h-4" />Change</button>
            <button type="button" onClick={() => onHistory?.('email')} aria-label="View changed emails" className={ghost}><HistoryIcon className="w-4 h-4" />History</button>
          </>}
        </Tile>

        <Tile icon={<Phone className="w-5 h-5" />} label="Business phone" value={phone} empty={c ? 'No phone on record' : 'Loading…'}
          sub={ownerPhone && ownerPhone !== phone ? <>Owner{c?.owner_name ? ` (${c.owner_name})` : ''}: <a className="text-field-500 hover:underline" href={`tel:+${intl(ownerPhone)}`}>{ownerPhone}</a></> : undefined}>
          <a href={phone ? `tel:+${wa}` : undefined} aria-disabled={!phone} className={`${solid} ${phone ? '' : off}`}><Phone className="w-4 h-4" />Call</a>
          <a href={phone ? `sms:+${wa}` : undefined} aria-disabled={!phone} className={`${soft} ${phone ? '' : off}`}><MessageSquare className="w-4 h-4" />SMS</a>
          <a href={phone ? `https://wa.me/${wa}` : undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!phone} className={`${soft} ${phone ? '' : off}`}><MessageCircle className="w-4 h-4" />WhatsApp</a>
          <CopyButton value={phone} label="phone number" />
          {mode === 'overview' && <>
            <button type="button" onClick={onChangePhone} className={soft}><Pencil className="w-4 h-4" />Change</button>
            <button type="button" onClick={() => onHistory?.('phone')} aria-label="View changed phone numbers" className={ghost}><HistoryIcon className="w-4 h-4" />History</button>
          </>}
        </Tile>
      </div>
      {err && <p className="text-xs text-red-400" role="alert">Could not load the contact details. Refresh to try again.</p>}
    </div>
  );
}
