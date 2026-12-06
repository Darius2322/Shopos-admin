import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ShieldCheck, Copy, Loader2, Check } from 'lucide-react';

/** Two-step verification with an authenticator app (Google Authenticator, Microsoft Authenticator, Authy…). */
export type MfaLevel = 'ok' | 'challenge' | 'none';

/** 'ok' = this session is already verified, 'challenge' = a code is needed, 'none' = no authenticator is set up yet. */
export async function mfaLevel(sb: SupabaseClient): Promise<MfaLevel> {
  try {
    const { data, error } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !data) return 'ok';
    if (data.currentLevel === 'aal2') return 'ok';
    return data.nextLevel === 'aal2' ? 'challenge' : 'none';
  } catch { return 'ok'; }
}

const clean = (v: string) => v.replace(/\D/g, '').slice(0, 6);
const NICE: Record<string, string> = {
  invalid: 'That code is not right. Wait for a new code in your app and try again.',
  rate: 'Too many tries. Wait a minute and try again.',
};
const niceError = (m?: string) => {
  const t = (m ?? '').toLowerCase();
  if (t.includes('invalid') || t.includes('expired')) return NICE.invalid;
  if (t.includes('rate') || t.includes('too many')) return NICE.rate;
  if (t.includes('disabled') || t.includes('not enabled')) return 'Two-step verification is not switched on for this project yet.';
  return 'Something went wrong. Check your connection and try again.';
};

function CodeBox({ value, onChange, onEnter, disabled }: { value: string; onChange: (v: string) => void; onEnter: () => void; disabled?: boolean }) {
  return <input className="input text-center text-2xl tracking-[0.5em] font-mono" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" aria-label="6-digit code" value={value} disabled={disabled}
    onChange={(e) => onChange(clean(e.target.value))} onKeyDown={(e) => { if (e.key === 'Enter') onEnter(); }} autoFocus />;
}

function Shell({ title, lead, children }: { title: string; lead: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm card p-5 space-y-4">
        <div className="flex items-center gap-3"><span className="w-10 h-10 rounded-full bg-field-50 text-field-700 flex items-center justify-center shrink-0"><ShieldCheck className="w-5 h-5" /></span><h1 className="font-display font-semibold text-lg leading-tight">{title}</h1></div>
        <p className="text-sm text-slate-500">{lead}</p>
        {children}
      </div>
    </div>
  );
}

/** Set up an authenticator app: scan the picture (or type the key), then enter the code it shows. */
export function MfaEnroll({ sb, onDone, onCancel, inline = false, required = false }: { sb: SupabaseClient; onDone: () => void; onCancel?: () => void; inline?: boolean; required?: boolean }) {
  const [f, setF] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let off = false;
    void (async () => {
      try {
        const l = await sb.auth.mfa.listFactors();
        for (const x of l.data?.all ?? []) if (x.factor_type === 'totp' && x.status === 'unverified') await sb.auth.mfa.unenroll({ factorId: x.id });
        const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: `ShopOS ${Math.random().toString(36).slice(2, 7)}` });
        if (off) return;
        if (error || !data) { setErr(niceError(error?.message)); return; }
        setF({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
      } catch (e) { if (!off) setErr(niceError((e as Error).message)); }
    })();
    return () => { off = true; };
  }, [sb]);
  async function verify() {
    if (!f || code.length !== 6) { setErr('Enter the 6 digits from your app.'); return; }
    setBusy(true); setErr('');
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: f.id, code });
    setBusy(false);
    if (error) { setErr(niceError(error.message)); setCode(''); return; }
    onDone();
  }
  const body = (
    <div className="space-y-4">
      <ol className="text-sm space-y-2 list-decimal pl-5 text-slate-600">
        <li>Install an authenticator app on your phone, such as Google Authenticator or Microsoft Authenticator.</li>
        <li>In the app, add an account and scan this picture.</li>
        <li>Type the 6-digit code the app shows.</li>
      </ol>
      {!f && !err && <div className="flex justify-center py-6"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>}
      {f && <>
        <div className="flex justify-center"><img src={f.qr} alt="QR code to scan with your authenticator app" className="w-44 h-44 bg-white p-2 rounded-lg border border-slate-200" /></div>
        <div className="text-center text-xs text-slate-500">Cannot scan? Type this key into the app:
          <div className="mt-1 flex items-center justify-center gap-2"><code className="font-mono text-[13px] break-all select-all">{f.secret}</code>
            <button type="button" aria-label="Copy key" onClick={() => { void navigator.clipboard?.writeText(f.secret); setCopied(true); window.setTimeout(() => setCopied(false), 1500); }} className="p-1 text-slate-400 hover:text-ink">{copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}</button></div></div>
        <CodeBox value={code} onChange={setCode} onEnter={() => void verify()} disabled={busy} />
      </>}
      {err && <p className="text-sm text-rust-500" role="alert">{err}</p>}
      <div className="flex gap-2">
        {onCancel && <button type="button" onClick={onCancel} className="btn-secondary text-sm flex-1">{required ? 'Sign out' : 'Cancel'}</button>}
        <button type="button" onClick={() => void verify()} disabled={busy || !f || code.length !== 6} className="btn-primary text-sm flex-1 disabled:opacity-50">{busy ? 'Checking…' : 'Turn on'}</button>
      </div>
    </div>
  );
  if (inline) return body;
  return <Shell title={required ? 'Set up two-step verification' : 'Turn on two-step verification'} lead={required ? 'Administrators must use two-step verification. It takes one minute and protects every business on the platform.' : 'Even if someone learns your password, they cannot sign in without the code from your phone.'}>{body}</Shell>;
}

/** Ask for the current code before letting a signed-in person through. */
export function MfaChallenge({ sb, onDone, onSignOut }: { sb: SupabaseClient; onDone: () => void; onSignOut: () => void }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function go() {
    if (code.length !== 6) { setErr('Enter the 6 digits from your app.'); return; }
    setBusy(true); setErr('');
    try {
      const l = await sb.auth.mfa.listFactors();
      const fac = l.data?.totp?.[0];
      if (!fac) { setErr('No authenticator found on this account.'); setBusy(false); return; }
      const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: fac.id, code });
      if (error) { setErr(niceError(error.message)); setCode(''); setBusy(false); return; }
      onDone();
    } catch (e) { setErr(niceError((e as Error).message)); }
    setBusy(false);
  }
  return (
    <Shell title="Two-step verification" lead="Open your authenticator app and enter the 6-digit code for ShopOS.">
      <CodeBox value={code} onChange={setCode} onEnter={() => void go()} disabled={busy} />
      {err && <p className="text-sm text-rust-500" role="alert">{err}</p>}
      <button type="button" onClick={() => void go()} disabled={busy || code.length !== 6} className="btn-primary w-full disabled:opacity-50">{busy ? 'Checking…' : 'Verify'}</button>
      <button type="button" onClick={onSignOut} className="text-xs text-slate-500 hover:underline w-full">Sign out</button>
    </Shell>
  );
}

/** A card for the security page: shows whether it is on and lets the person turn it on or off. Recommended, never forced. */
export function TwoStepCard({ sb }: { sb: SupabaseClient }) {
  const [on, setOn] = useState<boolean | null>(null);
  const [setup, setSetup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState('');
  const load = () => { void sb.auth.mfa.listFactors().then(({ data }) => setOn((data?.totp?.length ?? 0) > 0)).catch(() => setOn(false)); };
  useEffect(load, [sb]); // eslint-disable-line react-hooks/exhaustive-deps
  async function off() {
    setBusy(true); setErr('');
    try {
      const l = await sb.auth.mfa.listFactors();
      for (const x of l.data?.all ?? []) { const { error } = await sb.auth.mfa.unenroll({ factorId: x.id }); if (error) throw error; }
      setConfirm(false); setOn(false);
    } catch (e) { setErr(niceError((e as Error).message)); }
    setBusy(false);
  }
  return (
    <div className="card p-4">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-full bg-field-50 text-field-600 flex items-center justify-center shrink-0"><ShieldCheck className="w-4.5 h-4.5" /></div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium flex items-center gap-2 flex-wrap">Two-step verification {on === false && <span className="text-[11px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">Recommended</span>}{on && <span className="text-[11px] px-1.5 py-0.5 rounded bg-field-50 text-field-700">On</span>}</div>
          <p className="text-xs text-slate-500 mt-0.5">Adds a 6-digit code from your phone when you sign in. If someone guesses or steals your password, they still cannot get in. We recommend everyone turns this on.</p>
          {err && <p className="text-xs text-rust-600 mt-2">{err}</p>}
          {on === false && !setup && <button onClick={() => setSetup(true)} className="btn-primary text-sm mt-3">Turn on</button>}
          {on && !confirm && <button onClick={() => setConfirm(true)} className="btn-secondary text-sm mt-3">Turn off</button>}
          {on && confirm && <div className="mt-3 space-y-2"><p className="text-xs text-amber-700">Turn off two-step verification? Your account will be easier to break into.</p>
            <div className="flex gap-2"><button onClick={() => setConfirm(false)} className="btn-secondary text-sm">Keep it on</button><button onClick={() => void off()} disabled={busy} className="btn-secondary text-sm">{busy ? 'Turning off…' : 'Yes, turn off'}</button></div></div>}
          {setup && <div className="mt-3"><MfaEnroll sb={sb} inline onDone={() => { setSetup(false); setOn(true); }} onCancel={() => setSetup(false)} /></div>}
        </div>
      </div>
    </div>
  );
}
