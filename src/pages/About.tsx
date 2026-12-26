import { useState } from 'react';
import { Boxes, ChevronDown, Code2, Cpu, Database, ExternalLink, Folder, Globe, Layers, Rocket, ShieldCheck, Smartphone, Wrench, Zap } from 'lucide-react';
import { Card } from '../components/ui';
import { CODE_DETAIL } from '../lib/codeStats';

/** What the project is made of. The numbers were counted from the code and the database when this release was cut. */
const LANGS: { name: string; lines: number; color: string; note: string }[] = [
  { name: 'TypeScript (React)', lines: 51396, color: '#38bdf8', note: 'Screens and components, 424 files' },
  { name: 'TypeScript', lines: 21021, color: '#3b82f6', note: 'Logic, data, server functions, 209 files' },
  { name: 'SQL', lines: 10087, color: '#f59e0b', note: 'Tables, rules and functions in 203 migrations' },
  { name: 'CSS', lines: 681, color: '#a78bfa', note: 'Tailwind layers and animations' },
  { name: 'YAML', lines: 452, color: '#34d399', note: 'Build and release workflows' },
  { name: 'JavaScript', lines: 97, color: '#facc15', note: 'Small build helpers' },
  { name: 'Shell', lines: 14, color: '#94a3b8', note: 'Build scripts' },
];

const FACTS: { value: string; label: string }[] = [
  { value: '83,748', label: 'lines of code' },
  { value: '633', label: 'source files' },
  { value: '183', label: 'database tables' },
  { value: '457', label: 'database functions' },
  { value: '341', label: 'row-level rules' },
  { value: '48', label: 'server functions' },
  { value: '50', label: 'feature areas' },
  { value: '203', label: 'database migrations' },
];

interface Tech { name: string; what: string; version?: string }
const STACK: { title: string; icon: typeof Code2; items: Tech[] }[] = [
  { title: 'Front end', icon: Code2, items: [
    { name: 'React', version: '18.3', what: 'Builds every screen from small components' },
    { name: 'TypeScript', version: '5.5', what: 'Catches mistakes before they reach a shop' },
    { name: 'Vite', version: '5.3', what: 'Fast builds and the dev server' },
    { name: 'Tailwind CSS', version: '3.4', what: 'Styling with one shared design language' },
    { name: 'React Router', version: '6', what: 'Pages and links' },
    { name: 'Zustand', version: '4', what: 'Small shared state, such as the open cart' },
    { name: 'Recharts', version: '2', what: 'Sales and report charts' },
    { name: 'Lucide', what: 'Icon set' },
    { name: 'QRCode', what: 'Receipts, payment and document links' },
  ] },
  { title: 'Works offline', icon: Zap, items: [
    { name: 'Dexie (IndexedDB)', version: '4', what: 'Keeps sales and stock on the device when the network drops' },
    { name: 'Offline queue', what: 'Replays sales, payments and stock changes in order when back online' },
    { name: 'PWA service worker', what: 'Installable app that opens fast and updates itself' },
  ] },
  { title: 'Backend and data', icon: Database, items: [
    { name: 'Supabase', what: 'Hosted backend for the whole platform' },
    { name: 'PostgreSQL', version: '17.6', what: 'The database, with row-level security on every table' },
    { name: 'Supabase Auth', what: 'Passwords, Google sign-in and two-step verification' },
    { name: 'Edge Functions (Deno)', what: '48 server functions for payments, email, AI and admin actions' },
    { name: 'PL/pgSQL', what: 'Business rules that run inside the database' },
  ] },
  { title: 'Mobile and desktop', icon: Smartphone, items: [
    { name: 'Capacitor', what: 'Wraps the web app as the Android app' },
    { name: 'Gradle and Android SDK', what: 'Builds the APK on GitHub Actions' },
    { name: 'Desktop installers', what: 'Built and published from GitHub Actions' },
  ] },
  { title: 'Hosting and delivery', icon: Rocket, items: [
    { name: 'Vercel', what: 'Hosts the app, booking site, marketing site and admin' },
    { name: 'GitHub and Actions', what: 'Source, builds, tests and release publishing' },
    { name: 'Staging then production', what: 'Every change is checked on staging before it goes live' },
    { name: 'Custom domains', what: 'www, app, booking and admin on shopos.co.ke' },
  ] },
  { title: 'Payments, messages and trust', icon: Globe, items: [
    { name: 'Payhero', what: 'M-Pesa payments' },
    { name: 'Resend', what: 'Email: codes, receipts, activation, info@ forwarding' },
    { name: 'Bird', what: 'SMS and WhatsApp messaging' },
    { name: 'Web Push', what: 'Notifications on phones and desktops' },
    { name: 'Cloudflare Turnstile', what: 'Human check on sign-in and sign-up' },
    { name: 'Google Identity', what: 'Sign in and sign up with Google' },
  ] },
];

const SURFACES: { name: string; where: string; what: string }[] = [
  { name: 'ShopOS app', where: 'app.shopos.co.ke', what: 'POS, stock, customers, debts, reports, staff, messages and more for each shop' },
  { name: 'Booking site', where: 'booking.shopos.co.ke', what: 'Online bookings with its own landing page and assistant' },
  { name: 'Marketing website', where: 'www.shopos.co.ke', what: 'Public pages, features, pricing, status and sign-up' },
  { name: 'Admin portal', where: 'admin.shopos.co.ke', what: 'Run the platform: businesses, plans, messaging, releases and status' },
  { name: 'Android app', where: 'APK from the release library', what: 'The same app in a native shell, with updates from the admin' },
  { name: 'Developer API', where: 'Server function: api', what: 'Keys, limits and commands for connecting other software' },
];

const SECURITY: { title: string; text: string }[] = [
  { title: 'Row-level security everywhere', text: 'Every table has rules so a shop can only ever read and change its own data. 341 rules are in force.' },
  { title: 'Two-step verification', text: 'Authenticator app or a code by email, chosen by the person.' },
  { title: 'Password step-up for admins', text: 'Sensitive admin actions ask for the password again, on top of two-step verification.' },
  { title: 'API keys are hashed', text: 'Only a SHA-256 hash is stored. The key itself is shown once to the person who creates it.' },
  { title: 'Secrets stay on the server', text: 'Service keys and tokens live in function secrets, never in the app or the website code.' },
  { title: 'Human check', text: 'Cloudflare Turnstile guards sign-in, sign-up and password reset.' },
  { title: 'Rate limits and approvals', text: 'API access needs approval, and every key has its own rate limit and optional IP list.' },
  { title: 'Audit trail', text: 'Admin actions and releases are logged with who did what and when.' },
];

const FLOW: { step: string; text: string }[] = [
  { step: '1', text: 'A change is pushed to the staging branch and built on Vercel.' },
  { step: '2', text: 'It is checked on the staging site and in the preview sizes.' },
  { step: '3', text: 'In the admin, Go live releases it to production with a new version number.' },
  { step: '4', text: 'The change log records what changed, for staging and production.' },
  { step: '5', text: 'Android and desktop builds are published to the release library for download.' },
];

const SUBS = [
  ['overview', 'Overview', Boxes],
  ['languages', 'Languages', Code2],
  ['stack', 'Tech stack', Layers],
  ['surfaces', 'What it ships', Globe],
  ['security', 'Security', ShieldCheck],
  ['delivery', 'Delivery', Wrench],
] as const;
type Sub = (typeof SUBS)[number][0];

// Lines counted from the code replace the typed-in estimates; SQL lives in the database migrations so it keeps its count.
for (const l of LANGS) { const d = CODE_DETAIL[l.name]; if (d) { l.lines = d.lines; l.note = `${d.files} files`; } }
const total = LANGS.reduce((n, l) => n + l.lines, 0);
const ghUrl = (repo: string, path: string) => `https://github.com/Darius2322/${repo}/blob/main/${path}`;
const repoName = (r: string) => (r === 'shopos-app' ? 'App' : 'Admin');
const pct = (n: number) => (n / total) * 100;
const fmt = (n: number) => n.toLocaleString('en-KE');

function Heading({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      <p className="text-sm text-slate-400 mt-0.5">{sub}</p>
    </div>
  );
}

export default function About() {
  const [sub, setSub] = useState<Sub>('overview');
  const [openLang, setOpenLang] = useState<string | null>(null);
  const [fileQuery, setFileQuery] = useState('');
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="About ShopOS">
        {SUBS.map(([id, name, Icon]) => (
          <button key={id} role="tab" aria-selected={sub === id} onClick={() => setSub(id)}
            className={`inline-flex items-center gap-2 px-3.5 h-10 rounded-lg text-sm transition-colors ${sub === id ? 'bg-field-600 text-paper font-medium' : 'text-slate-400 hover:text-ink hover:bg-slate-500/10'}`}>
            <Icon className="w-4 h-4" aria-hidden="true" />{name}
          </button>
        ))}
      </div>

      {sub === 'overview' && (
        <div className="space-y-5">
          <Card className="p-6">
            <div className="flex items-start gap-4">
              <img src="/icon-192.png" alt="" width={64} height={64} className="rounded-2xl shrink-0" />
              <div>
                <h2 className="text-xl font-semibold text-ink">ShopOS</h2>
                <p className="text-sm text-field-700 mt-0.5">Run your business smarter, not the easy way.</p>
                <p className="text-sm text-slate-400 mt-3 max-w-2xl">
                  A point of sale and booking platform for shops in Kenya. It sells, tracks stock, collects debts, pays staff, takes bookings and reports on all of it. Each shop runs on its own data, and the same system serves them all. It works offline, installs like an app and updates itself.
                </p>
              </div>
            </div>
          </Card>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {FACTS.map((f) => (
              <Card key={f.label} className="text-center py-5">
                <div className="text-2xl font-semibold text-ink tabular-nums">{f.value}</div>
                <div className="text-xs text-slate-400 mt-1">{f.label}</div>
              </Card>
            ))}
          </div>
          <Card>
            <div className="text-sm font-medium text-ink mb-3">Built from</div>
            <div className="flex h-3 rounded-full overflow-hidden bg-slate-500/15" aria-hidden="true">
              {LANGS.map((l) => <div key={l.name} style={{ width: `${pct(l.lines)}%`, background: l.color }} />)}
            </div>
            <p className="text-xs text-slate-400 mt-3">Mostly TypeScript, with SQL carrying the rules inside the database. See Languages for the full split.</p>
          </Card>
        </div>
      )}

      {sub === 'languages' && (
        <div>
          <Heading title="Languages" sub={`${fmt(total)} lines of code across the app, the admin, the server functions, the database and the build scripts. Blank lines are not counted.`} />
          <Card className="mb-4">
            <div className="flex h-4 rounded-full overflow-hidden bg-slate-500/15" role="img" aria-label="Share of code by language">
              {LANGS.map((l) => <div key={l.name} title={`${l.name} ${pct(l.lines).toFixed(1)}%`} style={{ width: `${pct(l.lines)}%`, background: l.color }} />)}
            </div>
          </Card>
          <div className="grid sm:grid-cols-2 gap-3">
            {LANGS.map((l) => {
              const d = CODE_DETAIL[l.name]; const open = openLang === l.name;
              return (
              <Card key={l.name} className={open ? 'sm:col-span-2' : ''}>
                <button type="button" onClick={() => { setOpenLang(open ? null : l.name); setFileQuery(''); }} aria-expanded={open} className="w-full text-left">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ background: l.color }} aria-hidden="true" />
                    <span className="text-sm font-medium text-ink flex-1">{l.name}</span>
                    <span className="text-sm font-semibold text-ink tabular-nums">{pct(l.lines).toFixed(1)}%</span>
                    <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-500/15 mt-3 overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${Math.max(pct(l.lines), 1)}%`, background: l.color }} />
                  </div>
                  <div className="flex justify-between text-xs text-slate-400 mt-2">
                    <span>{l.note}</span><span className="tabular-nums">{fmt(l.lines)} lines · {open ? 'Hide details' : 'See where it is used'}</span>
                  </div>
                </button>
                {open && !d && <p className="text-sm text-slate-400 mt-4 border-t border-slate-500/20 pt-3">This code lives inside the database as migrations (tables, rules, policies and functions), so there are no files to list here. Open the Supabase dashboard, SQL, Migrations, to read it.</p>}
                {open && d && (
                  <div className="mt-4 border-t border-slate-500/20 pt-3 space-y-4">
                    <div>
                      <div className="text-xs uppercase tracking-wide text-slate-400 mb-2 inline-flex items-center gap-1.5"><Folder className="w-3.5 h-3.5" />Where it is used</div>
                      <ul className="space-y-1.5">
                        {d.folders.map(([f, n]) => (
                          <li key={f} className="flex items-center gap-3 text-sm">
                            <span className="font-mono text-xs text-slate-300 truncate flex-1" title={f}>{f.replace('shopos-app/', 'app/').replace('Shopos-admin/', 'admin/')}</span>
                            <span className="w-24 h-1.5 rounded-full bg-slate-500/15 overflow-hidden shrink-0"><span className="block h-full rounded-full" style={{ width: `${Math.max((n / d.folders[0][1]) * 100, 2)}%`, background: l.color }} /></span>
                            <span className="tabular-nums text-xs text-slate-400 w-16 text-right">{fmt(n)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <div className="text-xs uppercase tracking-wide text-slate-400 flex-1">Biggest files ({d.top.length} of {d.files})</div>
                        <input value={fileQuery} onChange={(e) => setFileQuery(e.target.value)} placeholder="Filter files" aria-label="Filter files" className="h-8 px-2.5 rounded-lg bg-slate-500/10 text-sm text-ink w-40 outline-none focus:ring-1 focus:ring-field-500" />
                      </div>
                      <ul className="divide-y divide-slate-500/15">
                        {d.top.filter((f) => f.p.toLowerCase().includes(fileQuery.trim().toLowerCase())).map((f) => (
                          <li key={f.r + f.p} className="flex items-center gap-3 py-2">
                            <span className="min-w-0 flex-1"><span className="block font-mono text-xs text-ink truncate" title={f.p}>{f.p}</span><span className="block text-[11px] text-slate-400">{repoName(f.r)}</span></span>
                            <span className="tabular-nums text-xs text-slate-400 shrink-0">{fmt(f.l)} lines</span>
                            <a href={ghUrl(f.r, f.p)} target="_blank" rel="noopener noreferrer" className="shrink-0 inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-xs font-medium bg-field-600 text-paper hover:bg-field-700"><ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />View</a>
                          </li>
                        ))}
                      </ul>
                      <p className="text-[11px] text-slate-500 mt-2">View opens the file on GitHub. You need to be signed in there to read the private repositories.</p>
                    </div>
                  </div>
                )}
              </Card>
            ); })}
          </div>
        </div>
      )}

      {sub === 'stack' && (
        <div>
          <Heading title="Tech stack" sub="Everything the platform is built with, grouped by what it does." />
          <div className="grid md:grid-cols-2 gap-3">
            {STACK.map((g) => (
              <Card key={g.title}>
                <div className="flex items-center gap-2 mb-3">
                  <span className="w-8 h-8 rounded-lg bg-field-600/20 text-field-700 grid place-items-center"><g.icon className="w-4 h-4" aria-hidden="true" /></span>
                  <span className="text-sm font-semibold text-ink">{g.title}</span>
                </div>
                <ul className="divide-y divide-slate-500/20">
                  {g.items.map((t) => (
                    <li key={t.name} className="py-2 flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm text-ink">{t.name}{t.version && <span className="ml-2 text-xs text-slate-500 tabular-nums">{t.version}</span>}</div>
                        <div className="text-xs text-slate-400 mt-0.5">{t.what}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </div>
      )}

      {sub === 'surfaces' && (
        <div>
          <Heading title="What it ships" sub="The places people use ShopOS, all running on the same backend." />
          <div className="grid sm:grid-cols-2 gap-3">
            {SURFACES.map((s) => (
              <Card key={s.name}>
                <div className="flex items-center gap-2"><Cpu className="w-4 h-4 text-field-700" aria-hidden="true" /><span className="text-sm font-semibold text-ink">{s.name}</span></div>
                <div className="text-xs text-field-700 mt-1 font-mono">{s.where}</div>
                <p className="text-sm text-slate-400 mt-2">{s.what}</p>
              </Card>
            ))}
          </div>
        </div>
      )}

      {sub === 'security' && (
        <div>
          <Heading title="Security" sub="How data and access are protected." />
          <div className="grid sm:grid-cols-2 gap-3">
            {SECURITY.map((s) => (
              <Card key={s.title}>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="text-sm font-semibold text-ink">{s.title}</div>
                    <p className="text-sm text-slate-400 mt-1">{s.text}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {sub === 'delivery' && (
        <div>
          <Heading title="Delivery" sub="How a change gets from the code to a shop." />
          <Card>
            <ol className="space-y-4">
              {FLOW.map((f) => (
                <li key={f.step} className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-full bg-field-600 text-paper text-sm font-semibold grid place-items-center shrink-0">{f.step}</span>
                  <p className="text-sm text-slate-300 pt-0.5">{f.text}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      )}
    </div>
  );
}
