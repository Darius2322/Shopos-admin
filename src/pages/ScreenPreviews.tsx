import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, ExternalLink, Smartphone, Tablet, Laptop, Monitor } from 'lucide-react';
import { Card } from '../components/ui';

const ENVS = { staging: 'https://shopos-app-staging.vercel.app', prod: 'https://www.shopos.co.ke' } as const;
const WIZ = ['Permissions', 'Business profile', 'Branches', 'Team', 'Products', 'Loyalty', 'Theme'];
const SCREENS: { id: string; group: string; label: string; note: string; path?: string }[] = [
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
  { id: 'link-show', group: 'Sign in & recovery', label: 'Link a device: show a code', note: 'A computer shows a code for a phone to scan.' },
  { id: 'link-scan', group: 'Sign in & recovery', label: 'Link a device: scan a code', note: 'A phone scans the code from a computer.' },
  { id: 'register', group: 'Sign in & recovery', label: 'Register page (as users see it)', note: 'The register screen reached from Sign in.' },
  ...WIZ.map((w, i) => ({ id: `wizard-${i + 1}`, group: 'Setup wizard (after sign-up)', label: `${i + 1}. ${w}`, note: 'Drawn with sample shop data. The real wizard opens right after a new shop is activated.' })),
  { id: 'site-home', group: 'Public website', label: 'Home page', note: 'The landing page visitors see first.', path: '/home' },
  { id: 'site-features', group: 'Public website', label: 'Features', note: 'What ShopOS does, step by step, with pictures.', path: '/features' },
  { id: 'site-services', group: 'Public website', label: 'Services', note: 'What is included.', path: '/services' },
  { id: 'site-packages', group: 'Public website', label: 'Packages', note: 'Plans and prices.', path: '/packages' },
  { id: 'site-about', group: 'Public website', label: 'About', note: 'Who is behind ShopOS.', path: '/about' },
  { id: 'site-contact', group: 'Public website', label: 'Contact', note: 'How to reach support.', path: '/contact' },
  { id: 'site-status', group: 'Public website', label: 'Status page', note: 'Live uptime and the features board.', path: '/status' },
  { id: 'site-download', group: 'Public website', label: 'Download the app', note: 'Owner app and admin app downloads.', path: '/download' },
  { id: 'site-privacy', group: 'Public website', label: 'Privacy policy', note: 'The policy Google reads for sign-in.', path: '/privacy' },
  { id: 'site-terms', group: 'Public website', label: 'Terms of service', note: 'The terms visitors accept.', path: '/terms' },
  { id: 'site-reviews', group: 'Public website', label: 'Reviews', note: 'What customers say.', path: '/reviews' },
  { id: 'site-book', group: 'Public website', label: 'Online booking home', note: 'Where customers find and book a business.', path: '/book' },
  { id: 'booking-site-landing', group: 'Booking website (booking.shopos.co.ke)', label: 'Landing page (3D)', note: 'The front door of ShopOS Bookings. On the live address this opens booking.shopos.co.ke.', path: '/booking' },
  { id: 'booking-site-register', group: 'Booking website (booking.shopos.co.ke)', label: 'Register your business', note: 'Registration in the same look as the ShopOS sign-up.', path: '/book' },
  { id: 'booking-site-signin', group: 'Booking website (booking.shopos.co.ke)', label: 'Sign in (same as ShopOS)', note: 'Booking owners use the ShopOS sign-in page.', path: '/login' },
  { id: 'site-howtoregister', group: 'Public website', label: 'How to register (guide)', note: 'The step-by-step sign-up guide.', path: '/how-to-register' },
  { id: 'site-howtoinstall', group: 'Public website', label: 'How to install the app', note: 'Install steps for phone and computer.', path: '/how-to-install' },
  { id: 'site-bookerapp', group: 'Booking website (booking.shopos.co.ke)', label: 'Booking app page', note: 'Where customers get the booking app.', path: '/book/app' },
  { id: 'site-resetpw', group: 'Sign in & recovery', label: 'Choose a new password', note: 'The page a reset link opens. Without a valid link it shows the expired-link message.', path: '/reset-password' },
  { id: 'twostep-enroll', group: 'Two-step verification', label: 'Set up (scan the QR)', note: 'Admins must do this. Everyone else can choose to.' },
  { id: 'twostep-challenge', group: 'Two-step verification', label: 'Enter the 6-digit code', note: 'Shown at sign-in to anyone who turned it on.' },
  { id: 'twostep-settings', group: 'Two-step verification', label: 'Security page card', note: 'How it looks in a shop owner’s Security page, marked Recommended.' },
];

const SIZES = [
  { id: 'phone', label: 'Phone', w: 390, h: 760, I: Smartphone },
  { id: 'small', label: 'Small phone', w: 360, h: 640, I: Smartphone },
  { id: 'tablet', label: 'Tablet', w: 768, h: 1024, I: Tablet },
  { id: 'landscape', label: 'Tablet sideways', w: 1024, h: 768, I: Tablet },
  { id: 'laptop', label: 'Laptop', w: 1280, h: 800, I: Laptop },
  { id: 'desktop', label: 'Desktop', w: 1536, h: 900, I: Monitor },
] as const;

/** Draws the page at its real size, then shrinks the picture to fit the space so nothing needs scrolling sideways. */
function Frame({ src, title, w, h }: { src: string; title: string; w: number; h: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(0);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const read = () => setAvail(el.clientWidth);
    read();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : null;
    ro?.observe(el); window.addEventListener('resize', read);
    return () => { ro?.disconnect(); window.removeEventListener('resize', read); };
  }, []);
  const k = avail > 0 ? Math.min(1, (avail - 8) / w) : 1;
  const round = w <= 420 ? 28 : 14;
  return (
    <div ref={box} className="w-full">
      <div className="mx-auto border-4 border-slate-700 overflow-hidden bg-white" style={{ width: w * k + 8, height: h * k + 8, borderRadius: round }}>
        <iframe src={src} title={title} className="border-0 origin-top-left" style={{ width: w, height: h, transform: `scale(${k})` }} />
      </div>
      <p className="text-center text-[11px] text-slate-500 mt-1">{w} × {h}{k < 1 ? ` · shown at ${Math.round(k * 100)}%` : ''}</p>
    </div>
  );
}

/** Walks through the sign-up screens using demo data. Nothing is created and no email is sent. */
export default function ScreenPreviews() {
  const [env, setEnv] = useState<keyof typeof ENVS | 'both'>('staging');
  const [i, setI] = useState(0);
  const [n, setN] = useState(0);
  const [size, setSize] = useState<(typeof SIZES)[number]['id']>('phone');
  const dev = SIZES.find((x) => x.id === size) ?? SIZES[0];
  const s = SCREENS[i];
  const urlFor = (e: keyof typeof ENVS) => (s.path ? `${ENVS[e]}${s.path}` : `${ENVS[e]}/preview?screen=${s.id}`);
  const url = urlFor(env === 'both' ? 'staging' : env);
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-400">See the sign-up, sign-in, setup wizard, two-step and public website pages without creating an account. Nothing is saved and no email is sent.</p>
      <div className="flex flex-wrap gap-2 items-center">
        {(['staging', 'prod', 'both'] as const).map((e) => <button key={e} onClick={() => setEnv(e)} className={`px-3 py-1.5 rounded-full text-xs font-medium border ${env === e ? 'bg-emerald-600 text-white border-transparent' : 'border-slate-600 text-slate-300'}`}>{e === 'staging' ? 'Staging' : e === 'prod' ? 'Production' : 'Side by side'}</button>)}
        <span className="hidden sm:inline-block w-px h-5 bg-slate-700 mx-1" aria-hidden="true" />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Screen size">
          {SIZES.map((x) => <button key={x.id} onClick={() => setSize(x.id)} aria-pressed={size === x.id} title={`${x.w} × ${x.h}`} className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium border ${size === x.id ? 'bg-sky-600 text-white border-transparent' : 'border-slate-600 text-slate-300'}`}><x.I className="w-3.5 h-3.5" aria-hidden="true" />{x.label}</button>)}
        </div>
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
          {env === 'both' ? (
            <div className={`grid gap-4 ${dev.w > 800 ? '' : 'sm:grid-cols-2'}`}>
              {(['staging', 'prod'] as const).map((e) => (
                <div key={e} className="space-y-1.5 min-w-0">
                  <p className={`text-center text-xs font-semibold ${e === 'prod' ? 'text-emerald-300' : 'text-sky-300'}`}>{e === 'prod' ? 'Production (what customers see)' : 'Staging (next release)'}</p>
                  <Frame key={`${s.id}-${e}-${n}-${size}`} src={urlFor(e)} title={`${s.label} (${e})`} w={dev.w} h={dev.h} />
                </div>))}
            </div>
          ) : (
            <Frame key={`${s.id}-${env}-${n}-${size}`} src={url} title={s.label} w={dev.w} h={dev.h} />
          )}
          {env !== 'prod' && <p className="text-xs text-slate-500 text-center">Staging: if the screen says page not found, the latest app has not reached staging yet.</p>}
          {env !== 'staging' && <p className="text-xs text-slate-500 text-center">Production only shows a screen after you release it from Go live. Until then it shows page not found or the older version.</p>}
        </div>
      </div>
    </div>
  );
}
