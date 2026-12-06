import { useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, ExternalLink } from 'lucide-react';
import { Card } from '../components/ui';

const ENVS = { staging: 'https://shopos-app-staging.vercel.app', prod: 'https://www.shopos.co.ke' } as const;
const WIZ = ['Permissions', 'Business profile', 'Branches', 'Team', 'Products', 'Loyalty', 'Theme'];
const SCREENS: { id: string; group: string; label: string; note: string }[] = [
  { id: 'signup-details', group: 'Owner sign-up', label: '1. Your details', note: 'The first form: name, email, phone, business, town, package.' },
  { id: 'signup-code', group: 'Owner sign-up', label: '2. Enter the code (OTP)', note: 'Type any 6 digits to continue. Type 000000 to see the wrong-code message.' },
  { id: 'signup-password', group: 'Owner sign-up', label: '3. Set a password', note: 'Live password checklist and strength meter.' },
  { id: 'signup-done', group: 'Owner sign-up', label: '4. Account created', note: 'The success screen after sign-up.' },
  { id: 'booking-details', group: 'Booker sign-up', label: '1. Your details', note: 'The booking-side sign-up form.' },
  { id: 'booking-code', group: 'Booker sign-up', label: '2. Enter the code (OTP)', note: 'Type 000000 to see the wrong-code message.' },
  { id: 'booking-password', group: 'Booker sign-up', label: '3. Set a password', note: 'Password and confirm password.' },
  { id: 'booking-done', group: 'Booker sign-up', label: '4. Account created', note: 'The success screen.' },
  { id: 'login', group: 'Sign in & recovery', label: 'Sign in', note: 'The main sign-in page. Buttons are switched off in this preview.' },
  { id: 'forgot', group: 'Sign in & recovery', label: 'Forgot password', note: 'Where a user asks for a reset link.' },
  { id: 'restore', group: 'Sign in & recovery', label: 'Restore a shop on a new device', note: 'Bring a shop back onto another phone or computer.' },
  { id: 'status', group: 'Sign in & recovery', label: 'Check application status', note: 'Where an applicant looks up their request.' },
  { id: 'register', group: 'Sign in & recovery', label: 'Register page (as users see it)', note: 'The register screen reached from Sign in.' },
  ...WIZ.map((w, i) => ({ id: `wizard-${i + 1}`, group: 'Setup wizard (after sign-up)', label: `${i + 1}. ${w}`, note: 'Drawn with sample shop data. The real wizard opens right after a new shop is activated.' })),
  { id: 'twostep-enroll', group: 'Two-step verification', label: 'Set up (scan the QR)', note: 'Admins must do this. Everyone else can choose to.' },
  { id: 'twostep-challenge', group: 'Two-step verification', label: 'Enter the 6-digit code', note: 'Shown at sign-in to anyone who turned it on.' },
  { id: 'twostep-settings', group: 'Two-step verification', label: 'Security page card', note: 'How it looks in a shop owner’s Security page, marked Recommended.' },
];

/** Walks through the sign-up screens using demo data. Nothing is created and no email is sent. */
export default function ScreenPreviews() {
  const [env, setEnv] = useState<keyof typeof ENVS>('staging');
  const [i, setI] = useState(0);
  const [n, setN] = useState(0);
  const s = SCREENS[i];
  const url = `${ENVS[env]}/preview?screen=${s.id}`;
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-400">See the sign-up, sign-in, setup wizard and two-step screens without creating an account. Nothing is saved and no email is sent.</p>
      <div className="flex flex-wrap gap-2 items-center">
        {(['staging', 'prod'] as const).map((e) => <button key={e} onClick={() => setEnv(e)} className={`px-3 py-1.5 rounded-full text-xs font-medium border ${env === e ? 'bg-emerald-600 text-white border-transparent' : 'border-slate-600 text-slate-300'}`}>{e === 'staging' ? 'Staging' : 'Production'}</button>)}
        <button onClick={() => setN(n + 1)} className="btn-secondary text-xs inline-flex items-center gap-1"><RefreshCw className="w-3 h-3" />Reload</button>
        <a href={url} target="_blank" rel="noreferrer" className="btn-secondary text-xs inline-flex items-center gap-1"><ExternalLink className="w-3 h-3" />Open in new tab</a>
      </div>
      <div className="grid md:grid-cols-[260px_1fr] gap-3">
        <Card className="p-2 space-y-3 self-start max-h-[70vh] overflow-y-auto">
          {Array.from(new Set(SCREENS.map((x) => x.group))).map((g) => (
            <div key={g}><div className="text-xs uppercase tracking-wide text-slate-500 px-2 mb-1">{g}</div>
              {SCREENS.map((x, k) => x.group === g && <button key={x.id} onClick={() => setI(k)} aria-current={k === i} className={`w-full text-left px-2 py-1.5 rounded text-sm ${k === i ? 'bg-slate-700 text-white' : 'text-slate-300 hover:bg-slate-800'}`}>{x.label}</button>)}
            </div>))}
        </Card>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <button disabled={i === 0} onClick={() => setI(i - 1)} className="btn-secondary text-xs inline-flex items-center gap-1 disabled:opacity-40"><ChevronLeft className="w-3 h-3" />Previous</button>
            <div className="text-sm text-center"><b>{s.group}</b> · {s.label}<div className="text-xs text-slate-500">{s.note}</div></div>
            <button disabled={i === SCREENS.length - 1} onClick={() => setI(i + 1)} className="btn-secondary text-xs inline-flex items-center gap-1 disabled:opacity-40">Next<ChevronRight className="w-3 h-3" /></button>
          </div>
          <div className="mx-auto rounded-[28px] border-4 border-slate-700 overflow-hidden bg-white" style={{ width: 390, maxWidth: '100%', height: 760 }}>
            <iframe key={`${s.id}-${env}-${n}`} src={url} title={s.label} className="w-full h-full border-0" />
          </div>
          {env === 'staging' && <p className="text-xs text-slate-500 text-center">If the screen says page not found, the latest app has not reached staging yet.</p>}
        </div>
      </div>
    </div>
  );
}
