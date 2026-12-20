import { useCallback, useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Check, KeyRound, X } from 'lucide-react';
import { Card, EmptyState, ErrorText, Skeleton } from '../components/ui';
import { askConfirm, askPrompt, showAlert } from '../lib/dialog';
import { rpcStep } from '../lib/stepUp';
import { CopyBtn, RESOURCES, SCOPE, SecretField, Toggle, curlFor, jsFor, pyFor, KEY_PLACEHOLDER } from '../components/ApiBits';
import { ApiAppDetail, ApiKeyDetail, StateChip, day, keyState, type AppRow, type KeyRow } from './ApiDetail';

interface Overview { mode: 'manual' | 'auto'; enabled: boolean; default_rate: number; max_keys: number; apps: AppRow[] }
interface Biz { id: string; name: string; email: string | null }
type Nav = { kind: 'app' | 'key'; id: string; from?: { kind: 'app'; id: string } } | null;

function useOverview(supabase: SupabaseClient) {
  const [d, setD] = useState<Overview | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_api_overview');
    if (error) { setErr(error.message); return; }
    setErr(''); setD(data as Overview);
  }, [supabase]);
  useEffect(() => { void load(); const t = setInterval(() => void load(), 30_000); return () => clearInterval(t); }, [load]);
  return { d, err, load };
}

const stop = (e: React.SyntheticEvent) => e.stopPropagation();

/* ---------------- Applications ---------------- */
export function ApiApplications({ supabase }: { supabase: SupabaseClient }) {
  const { d, err, load } = useOverview(supabase);
  const [biz, setBiz] = useState<Biz[]>([]);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [nav, setNav] = useState<Nav>(null);
  useEffect(() => { void supabase.from('businesses').select('id,name,email').is('deleted_at', null).order('name').limit(1000).then(({ data }) => setBiz((data ?? []) as Biz[])); }, [supabase]);

  async function decide(a: AppRow, approve: boolean) {
    let note: string | null = null;
    const business = a.business_id ?? pick[a.id] ?? null;
    if (approve && !business) { await showAlert('Choose the shop this access belongs to first.'); return; }
    if (!approve) { note = await askPrompt(a.status === 'approved' ? 'Reason for withdrawing access (optional)' : 'Reason to show the applicant (optional)'); if (note === null) return; }
    setBusy(a.id);
    const { error } = await rpcStep(supabase, 'admin_api_decide', { p_id: a.id, p_approve: approve, p_business: a.business_id ? null : business, p_note: note });
    setBusy(null);
    if (error) { if (error.message) await showAlert(`Could not save: ${error.message}`); return; }
    void load();
  }
  if (err) return <ErrorText>{err}</ErrorText>;
  if (!d) return <Skeleton rows={4} />;

  if (nav?.kind === 'key') {
    return <ApiKeyDetail supabase={supabase} keyId={nav.id} onChanged={() => void load()}
      backLabel={nav.from ? 'Back to application' : 'Back to applications'} onBack={() => setNav(nav.from ?? null)} />;
  }
  if (nav?.kind === 'app') {
    const a = d.apps.find((x) => x.id === nav.id);
    if (a) return <ApiAppDetail app={a} onBack={() => setNav(null)} onOpenKey={(id) => setNav({ kind: 'key', id, from: { kind: 'app', id: a.id } })} />;
  }

  const pending = d.apps.filter((a) => a.status === 'pending');
  const rest = d.apps.filter((a) => a.status !== 'pending');
  const suggest = (a: AppRow) => a.business_email ? biz.filter((b) => (b.email ?? '').toLowerCase() === a.business_email!.toLowerCase()) : [];
  const card = (a: AppRow) => (
    <div key={a.id} className="py-3 border-t first:border-t-0 border-slate-700/60 space-y-2">
      <div role="button" tabIndex={0} onClick={() => setNav({ kind: 'app', id: a.id })} onKeyDown={(e) => { if (e.key === 'Enter') setNav({ kind: 'app', id: a.id }); }}
        className="row-link -mx-2 px-2 py-1.5 rounded-lg flex flex-wrap items-start justify-between gap-3" aria-label={`Open details for ${a.business_name ?? a.applicant_name}`}>
        <div className="min-w-0">
          <div className="text-sm font-medium">{a.business_name ?? 'No shop linked yet'} <span className="text-xs text-slate-400">· {a.source === 'website' ? 'from the website' : 'from the app'}</span></div>
          <div className="text-xs text-slate-400 mt-0.5">{a.applicant_name} · {a.applicant_email}{a.company ? ` · ${a.company}` : ''}{a.business_email ? ` · account ${a.business_email}` : ''}</div>
        </div>
        <div className="flex items-center gap-2"><StateChip state={a.status} /><span aria-hidden className="text-slate-400 text-lg">›</span></div>
      </div>
      <p className="text-sm text-slate-300">{a.purpose}</p>
      <div className="text-xs text-slate-400">Reads: {a.scopes.map((s) => SCOPE[s] ?? s).join(', ')} · {day(a.created_at)}{a.decision_note ? ` · ${a.decision_note}` : ''}</div>
      {a.status === 'pending' && (
        <div className="flex flex-wrap items-center gap-2">
          {!a.business_id && (
            <select className="input max-w-xs text-sm" value={pick[a.id] ?? ''} onChange={(e) => setPick({ ...pick, [a.id]: e.target.value })} aria-label="Shop this access belongs to">
              <option value="">Choose the shop…</option>
              {suggest(a).map((b) => <option key={`s${b.id}`} value={b.id}>Match: {b.name}</option>)}
              {biz.map((b) => <option key={b.id} value={b.id}>{b.name}{b.email ? ` (${b.email})` : ''}</option>)}
            </select>
          )}
          <button disabled={busy === a.id} onClick={() => void decide(a, true)} className="btn-chip btn-chip-primary"><Check className="w-4 h-4" /> Approve</button>
          <button disabled={busy === a.id} onClick={() => void decide(a, false)} className="btn-chip btn-chip-danger"><X className="w-4 h-4" /> Decline</button>
        </div>
      )}
      {a.status === 'approved' && <button onClick={() => void decide(a, false)} className="btn-chip btn-chip-danger">Withdraw access (also revokes its keys)</button>}
    </div>
  );
  return (
    <div className="space-y-4">
      <Card className="p-4"><h2 className="font-semibold text-sm mb-1">Waiting ({pending.length})</h2>{pending.length === 0 ? <EmptyState message="No applications waiting." /> : pending.map(card)}</Card>
      {rest.length > 0 && <Card className="p-4"><h2 className="font-semibold text-sm mb-1">Approved and declined</h2>{rest.map(card)}</Card>}
    </div>
  );
}

/* ---------------- Keys & usage ---------------- */
export function ApiKeys({ supabase }: { supabase: SupabaseClient }) {
  const { d, err, load } = useOverview(supabase);
  const [fresh, setFresh] = useState<{ value: string; name: string } | null>(null);
  const [form, setForm] = useState<Record<string, { name: string; days: string; ips: string }>>({});
  const [nav, setNav] = useState<string | null>(null);
  const f = (id: string) => form[id] ?? { name: '', days: '', ips: '' };
  const setF = (id: string, patch: Partial<{ name: string; days: string; ips: string }>) => setForm((s) => ({ ...s, [id]: { ...f(id), ...patch } }));

  async function make(a: AppRow) {
    const v = f(a.id);
    const ips = v.ips.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
    const { data, error } = await rpcStep(supabase, 'admin_api_key_issue', { p_application: a.id, p_name: v.name.trim() || 'Key', p_expiry_days: v.days ? Number(v.days) : null, p_ips: ips.length ? ips : null });
    if (error) { if (error.message) await showAlert(`Could not create the key: ${error.message}`); return; }
    setFresh({ value: data as string, name: v.name.trim() || 'Key' });
    setForm((s) => ({ ...s, [a.id]: { name: '', days: '', ips: '' } })); void load();
  }
  async function revoke(k: KeyRow) {
    if (!(await askConfirm(`Revoke the key "${k.name}"? Anything using it stops working straight away.`))) return;
    const { error } = await rpcStep(supabase, 'admin_api_key_revoke', { p_key: k.id });
    if (error) { if (error.message) await showAlert(`Could not revoke: ${error.message}`); return; }
    void load();
  }
  async function rate(k: KeyRow) {
    const v = await askPrompt(`Requests a minute for "${k.name}" (5 to 1200)`);
    if (v === null) return;
    const n = Number(v);
    if (!Number.isInteger(n)) { await showAlert('Enter a whole number.'); return; }
    const { error } = await rpcStep(supabase, 'admin_api_key_update', { p_key: k.id, p_rate: n });
    if (error) { if (error.message) await showAlert(`Could not save: ${error.message}`); return; }
    void load();
  }
  if (err) return <ErrorText>{err}</ErrorText>;
  if (!d) return <Skeleton rows={4} />;
  if (nav) return <ApiKeyDetail supabase={supabase} keyId={nav} onChanged={() => void load()} backLabel="Back to keys" onBack={() => setNav(null)} />;

  const approved = d.apps.filter((a) => a.status === 'approved');
  const total7 = approved.reduce((n, a) => n + a.keys.reduce((m, k) => m + Number(k.requests_7d), 0), 0);
  const today = approved.reduce((n, a) => n + a.keys.reduce((m, k) => m + Number(k.requests_today), 0), 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {([['Approved shops', approved.length], ['Requests today', today], ['Last 7 days', total7]] as [string, number][]).map(([l, v]) => <Card key={l} className="p-3"><div className="text-xs text-slate-400">{l}</div><div className="text-xl font-semibold tnum">{v}</div></Card>)}
      </div>
      {fresh && (
        <Card className="p-4 space-y-2">
          <div className="text-sm font-semibold">New key “{fresh.name}”. Copy it now: it will not be shown again.</div>
          <SecretField value={fresh.value} />
          <div className="flex gap-2"><CopyBtn text={curlFor(fresh.value)} label="Copy test command" /><button onClick={() => setFresh(null)} className="btn-chip">Done</button></div>
        </Card>
      )}
      {approved.length === 0 ? <Card className="p-4"><EmptyState message="No approved applications yet." /></Card> : approved.map((a) => {
        const v = f(a.id); const active = a.keys.filter((k) => keyState(k) === 'Active').length;
        return (
          <Card key={a.id} className="p-4 space-y-3">
            <div className="text-sm font-medium">{a.business_name ?? 'Shop'} <span className="text-xs text-slate-400 font-normal">· {a.applicant_name} · {a.scopes.map((s) => SCOPE[s] ?? s).join(', ')}</span></div>
            {a.keys.length === 0 && <p className="text-xs text-slate-400">No keys yet.</p>}
            {a.keys.map((k) => (
              <div key={k.id} role="button" tabIndex={0} onClick={() => setNav(k.id)} onKeyDown={(e) => { if (e.key === 'Enter') setNav(k.id); }}
                className="row-link rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-2.5 space-y-1.5" aria-label={`Open details for key ${k.name}`}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className={keyState(k) === 'Active' ? 'font-medium' : 'line-through text-slate-500'}>{k.name} <span className="text-xs text-slate-400 font-normal">{k.prefix}…</span></span>
                  <span className="flex items-center gap-2"><StateChip state={keyState(k)} /><span aria-hidden className="text-slate-400 text-lg leading-none">›</span></span>
                </div>
                <div className="text-xs text-slate-400">Today {k.requests_today} · 7 days {k.requests_7d} · {k.rate_per_min}/min · {k.expires_at ? `expires ${day(k.expires_at)}` : 'never expires'}{k.allowed_ips?.length ? ` · IPs ${k.allowed_ips.join(', ')}` : ''}{k.last_used_at ? ` · last used ${day(k.last_used_at)}` : ' · never used'}</div>
                {keyState(k) === 'Active' && (
                  <div className="flex flex-wrap gap-2 pt-1" onClick={stop} onKeyDown={stop}>
                    <button onClick={() => void rate(k)} className="btn-chip">Change limit</button>
                    <button onClick={() => void revoke(k)} className="btn-chip btn-chip-danger">Revoke</button>
                  </div>
                )}
              </div>
            ))}
            {active < d.max_keys && (
              <div className="grid gap-2 sm:grid-cols-[1fr_10rem_auto] rounded-lg border border-dashed border-slate-600 p-3">
                <input className="input" placeholder="Key name" maxLength={40} value={v.name} onChange={(e) => setF(a.id, { name: e.target.value })} aria-label="Key name" />
                <select className="input" value={v.days} onChange={(e) => setF(a.id, { days: e.target.value })} aria-label="Expiry">
                  <option value="">Never expires</option><option value="30">30 days</option><option value="90">90 days</option><option value="180">180 days</option><option value="365">1 year</option>
                </select>
                <button onClick={() => void make(a)} className="btn-primary text-sm inline-flex items-center justify-center gap-1.5"><KeyRound className="w-4 h-4" /> Create key</button>
                <input className="input sm:col-span-3" placeholder="Only allow these IP addresses (optional, separate with commas)" value={v.ips} onChange={(e) => setF(a.id, { ips: e.target.value })} aria-label="Allowed IP addresses" />
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

/* ---------------- Commands ---------------- */
export function ApiCommands({ supabase }: { supabase: SupabaseClient }) {
  const { d, err } = useOverview(supabase);
  const [shop, setShop] = useState('');
  const [lang, setLang] = useState<'curl' | 'js' | 'py'>('curl');
  if (err) return <ErrorText>{err}</ErrorText>;
  if (!d) return <Skeleton rows={4} />;
  const approved = d.apps.filter((a) => a.status === 'approved' && a.business_id);
  const app = approved.find((a) => a.id === shop) ?? null;
  const allowed = app ? RESOURCES.filter((r) => app.scopes.includes(r.scope)) : RESOURCES;
  const make = (path: string) => lang === 'curl' ? curlFor(KEY_PLACEHOLDER, path) : lang === 'js' ? jsFor(path) : pyFor(path);
  const everything = ['/me', ...allowed.map((r) => `${r.path}?limit=50`)].map((p) => make(p)).join(lang === 'curl' ? '\n\n' : '\n\n// ---\n\n');
  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] items-end">
          <label className="block"><span className="block text-xs text-slate-400 mb-1.5">Show the commands for</span>
            <select className="input" value={shop} onChange={(e) => setShop(e.target.value)} aria-label="Shop">
              <option value="">Every command</option>
              {approved.map((a) => <option key={a.id} value={a.id}>{a.business_name} · {a.applicant_name}</option>)}
            </select></label>
          <div className="flex gap-1.5" role="tablist" aria-label="Language">
            {([['curl', 'curl'], ['js', 'JavaScript'], ['py', 'Python']] as const).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={lang === k} onClick={() => setLang(k)} className={`btn-chip ${lang === k ? 'btn-chip-primary' : ''}`}>{l}</button>
            ))}
          </div>
        </div>
        {app && (
          <div className="text-xs text-slate-400 space-y-1">
            <div>{app.business_name} can read: {app.scopes.map((s) => SCOPE[s] ?? s).join(', ')}.</div>
            <div>Keys: {app.keys.length === 0 ? 'none yet. Create one under Keys & usage.' : app.keys.map((k) => `${k.name} (${keyState(k).toLowerCase()})`).join(', ')}.</div>
          </div>
        )}
        <p className="text-xs text-slate-400">Every command has <code className="rounded bg-slate-800 px-1">{KEY_PLACEHOLDER}</code> where the key goes. Keys are only shown once, when they are created, so paste the real one in yourself.</p>
        <div className="flex"><CopyBtn text={everything} label="Copy all commands" primary /></div>
      </Card>

      <Card className="p-4">
        <h2 className="font-semibold text-sm mb-1">Basics</h2>
        <CmdRow title="Check the key works" about="Shows which shop the key belongs to and what it can read." cmd={make('/me')} />
        <CmdRow title="Get the next page" about="Every list returns next_cursor. Pass it back as cursor to continue." cmd={make('/products?limit=100&cursor=NEXT_CURSOR')} />
        <CmdRow title="Only what changed" about="Good for a nightly sync: only rows updated after this date." cmd={make('/products?updated_since=2026-01-01T00:00:00Z')} />
      </Card>

      <Card className="p-4">
        <h2 className="font-semibold text-sm mb-1">Data {app ? `for ${app.business_name}` : ''}</h2>
        {allowed.length === 0 ? <p className="text-sm text-slate-400 py-2">This application has no data approved.</p> : allowed.map((r) => (
          <CmdRow key={r.path} title={r.label} about={r.about} cmd={make(`${r.path}?limit=50`)} />
        ))}
        {allowed.some((r) => r.path === '/sales') && <CmdRow title="One sale with its items" about="Replace SALE_ID with the id from the sales list." cmd={make('/sales/SALE_ID')} />}
      </Card>
    </div>
  );
}

function CmdRow({ title, about, cmd }: { title: string; about: string; cmd: string }) {
  return (
    <div className="py-3 border-t first:border-t-0 border-slate-700/60 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0"><div className="text-sm font-medium">{title}</div><div className="text-xs text-slate-400">{about}</div></div>
        <CopyBtn text={cmd} label="Copy" primary />
      </div>
      <pre className="rounded-lg bg-slate-900 border border-slate-700 p-3 text-xs overflow-x-auto whitespace-pre"><code>{cmd}</code></pre>
    </div>
  );
}

/* ---------------- Live status ---------------- */
interface Sw { key: string; label: string; active: boolean; public: boolean }
export function ApiLiveStatus({ supabase }: { supabase: SupabaseClient }) {
  const [rows, setRows] = useState<Sw[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_status_switches');
    if (error) { setErr(error.message); return; }
    setErr(''); setRows((data ?? []) as Sw[]);
  }, [supabase]);
  useEffect(() => { void load(); }, [load]);
  async function set(r: Sw, active: boolean, pub: boolean) {
    setBusy(r.key);
    const { error } = await supabase.rpc('admin_status_switch_set', { p_key: r.key, p_active: active, p_public: pub });
    setBusy('');
    if (error) { await showAlert(`Could not save: ${error.message}`); return; }
    void load();
  }
  if (err) return <ErrorText>{err}</ErrorText>;
  if (!rows) return <Skeleton rows={2} />;
  const hint: Record<string, string> = {
    developer_api: 'Checks every few minutes that the API gateway answers.',
    messaging: 'Checks that the messaging provider is reachable.',
  };
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-400">Both are off until you turn them on. “Watch” starts the checks and shows them to you in Status. “Show on the public page” also lists them for everyone on the status page.</p>
      {rows.map((r) => (
        <Card key={r.key} className="p-4 space-y-4">
          <div><div className="text-sm font-semibold">{r.label}</div><p className="text-xs text-slate-400 mt-0.5">{hint[r.key]}</p></div>
          <div className="flex items-center justify-between gap-4">
            <div className="text-sm">Watch it</div>
            <Toggle on={r.active} disabled={busy === r.key} onClick={() => void set(r, !r.active, r.public)} label={`Watch ${r.label}`} />
          </div>
          <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-700/60">
            <div className={`text-sm ${r.active ? '' : 'text-slate-500'}`}>Show on the public status page</div>
            <Toggle on={r.public && r.active} disabled={busy === r.key || !r.active} onClick={() => void set(r, r.active, !r.public)} label={`Show ${r.label} publicly`} />
          </div>
        </Card>
      ))}
    </div>
  );
}

/* ---------------- Settings ---------------- */
export function ApiSettings({ supabase }: { supabase: SupabaseClient }) {
  const { d, err, load } = useOverview(supabase);
  const [rate, setRate] = useState('');
  const [max, setMax] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (d) { setRate(String(d.default_rate)); setMax(String(d.max_keys)); } }, [d?.default_rate, d?.max_keys]); // eslint-disable-line react-hooks/exhaustive-deps
  if (err) return <ErrorText>{err}</ErrorText>;
  if (!d) return <Skeleton rows={3} />;

  async function save(mode: 'manual' | 'auto', enabled: boolean, r?: number, m?: number) {
    if (mode === 'auto' && d!.mode !== 'auto' && !(await askConfirm('Approve shop owners automatically? Any owner who applies in the app gets read-only access straight away, for the data they ask for. Website applications still wait for you.'))) return;
    if (!enabled && d!.enabled && !(await askConfirm('Switch the API off for everyone? Every key stops working until you turn it back on.'))) return;
    setBusy(true);
    const { error } = await rpcStep(supabase, 'admin_api_configure', { p_mode: mode, p_enabled: enabled, p_rate: r ?? null, p_max_keys: m ?? null });
    setBusy(false);
    if (error) { if (error.message) await showAlert(`Could not save: ${error.message}`); return; }
    void load();
  }
  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0"><div className="text-sm font-semibold">API access {d.enabled ? <span className="ml-1.5 text-xs font-medium text-emerald-400">On</span> : <span className="ml-1.5 text-xs font-medium text-slate-400">Off</span>}</div><p className="text-xs text-slate-400 mt-1">{d.enabled ? 'Approved keys work.' : 'Every key is refused until you switch this on.'}</p></div>
          <Toggle on={d.enabled} disabled={busy} onClick={() => void save(d.mode, !d.enabled)} label="API access" />
        </div>
        <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-700/60">
          <div className="min-w-0"><div className="text-sm font-semibold">Approve shop owners automatically</div><p className="text-xs text-slate-400 mt-1">{d.mode === 'auto' ? 'Owners who apply in the app get read-only access straight away. Website applications still wait for you, because you choose the shop they belong to.' : 'Every application waits for you to approve or decline it. Website applications always wait for you, because you choose the shop they belong to.'}</p></div>
          <Toggle on={d.mode === 'auto'} disabled={busy} onClick={() => void save(d.mode === 'auto' ? 'manual' : 'auto', d.enabled)} label="Approve automatically" />
        </div>
      </Card>
      <Card className="p-4 space-y-3">
        <h2 className="text-sm font-semibold">Limits for new keys</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="block text-xs text-slate-400 mb-1.5">Requests a minute (5 to 1200)</span><input className="input" inputMode="numeric" value={rate} onChange={(e) => setRate(e.target.value.replace(/\D/g, '').slice(0, 4))} /></label>
          <label className="block"><span className="block text-xs text-slate-400 mb-1.5">Active keys per application (1 to 20)</span><input className="input" inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, '').slice(0, 2))} /></label>
        </div>
        <p className="text-xs text-slate-400">The request limit applies to keys created from now on. Change one existing key under Keys & usage.</p>
        <button disabled={busy} onClick={() => void save(d.mode, d.enabled, Number(rate) || undefined, Number(max) || undefined)} className="btn-primary text-sm">Save limits</button>
      </Card>
      <p className="text-xs text-slate-400">Changes here ask for your password first, even when you are already signed in with two-step verification.</p>
    </div>
  );
}
