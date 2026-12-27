import { useCallback, useEffect, useRef, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { ChevronLeft, ChevronRight, Eye, Lock, Wrench, X } from 'lucide-react';
import { Card } from './ui';

type Notice = { title?: string | null; message?: string | null; cta_label?: string | null; cta_url?: string | null };
interface State { closed: string[]; soon: string[]; hidden: string[]; notices: Record<string, Notice> }
type Mode = 'open' | 'maintenance' | 'soon' | 'hidden';

const PRESETS: [string, string, string][] = [
  ['Back soon', 'Back soon', 'We are fixing a few things and will be back shortly. Thank you for your patience.'],
  ['Making it better', 'Being improved', 'We are making this better for you. It will be back very soon, and your data is safe.'],
  ['Quick update', 'Quick update', 'A short update is running so you are never kept waiting for long. Please try again in a few minutes.'],
  ['Coming soon', 'Coming soon', 'This feature is on its way. We will switch it on as soon as it is ready.'],
];
const CTAS: [string, string, string][] = [['Contact support', 'Contact support', '/support'], ['See what is new', 'What is new', '/updates'], ['Go to dashboard', 'Go to dashboard', '/']];

function Switch({ on, label, onChange, disabled, tone }: { on: boolean; label: string; onChange: () => void; disabled?: boolean; tone: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onChange}
      className={`relative inline-flex h-6 w-10 shrink-0 rounded-full transition-colors disabled:opacity-40 ${on ? tone : 'bg-slate-600'}`}>
      <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${on ? 'translate-x-4' : ''}`} />
    </button>
  );
}

/** Every feature as a row: tap it for its own page, or flip the two switches straight from the list. Every change applies at once. */
export function FeatureRows({ supabase, parts, onChanged }: { supabase: SupabaseClient; parts: [string, string][]; onChanged?: () => void }) {
  const [st, setSt] = useState<State | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.rpc('app_status');
    const d = data as { parts?: string[]; coming_soon?: string[]; hidden_parts?: string[]; part_notices?: Record<string, Notice> } | null;
    if (d) setSt({ closed: d.parts ?? [], soon: d.coming_soon ?? [], hidden: d.hidden_parts ?? [], notices: d.part_notices ?? {} });
  }, [supabase]);
  useEffect(() => { void load(); }, [load]);
  if (!st) return null;

  const modeOf = (k: string): Mode => (st.hidden.includes(k) ? 'hidden' : st.soon.includes(k) ? 'soon' : st.closed.includes(k) ? 'maintenance' : 'open');

  async function setMode(k: string, mode: Mode) {
    setErr(null);
    // Show the change straight away, then confirm with the server.
    setSt((s) => s && ({ ...s, closed: s.closed.filter((x) => x !== k).concat(mode === 'maintenance' ? [k] : []), soon: s.soon.filter((x) => x !== k).concat(mode === 'soon' ? [k] : []), hidden: s.hidden.filter((x) => x !== k).concat(mode === 'hidden' ? [k] : []) }));
    const { error } = await supabase.rpc('admin_set_part_state', { p_part: k, p_message_on: mode === 'maintenance' || mode === 'soon', p_kind: mode === 'soon' ? 'soon' : 'maintenance', p_hidden: mode === 'hidden' });
    if (error) { setErr('Could not change that. Please try again.'); }
    await load(); onChanged?.();
  }
  async function saveNotice(k: string, n: Notice) {
    const { error } = await supabase.rpc('admin_set_part_notice', { p_part: k, p_title: n.title ?? '', p_message: n.message ?? '', p_cta_label: n.cta_label ?? '', p_cta_url: n.cta_url ?? '' });
    if (error) { setErr(error.message?.includes('button link') ? 'The button link must start with https://, / , mailto: or tel:' : 'Could not save the wording.'); return false; }
    setErr(null); return true;
  }

  const row = openKey ? parts.find(([k]) => k === openKey) : null;
  if (row) {
    return <FeatureDetail k={row[0]} label={row[1]} mode={modeOf(row[0])} notice={st.notices[row[0]] ?? {}} err={err}
      onBack={() => { setOpenKey(null); setErr(null); void load(); }} onMode={(m) => setMode(row[0], m)} onSave={(n) => saveNotice(row[0], n)} />;
  }

  const chip = (m: Mode) => m === 'open' ? <span className="text-[11px] text-slate-500">Open</span>
    : m === 'hidden' ? <span className="text-[11px] text-rose-400">Removed from owners</span>
    : m === 'soon' ? <span className="text-[11px] text-sky-400">Shows: Coming soon</span>
    : <span className="text-[11px] text-amber-500">Shows: Under maintenance</span>;

  return (
    <Card className="space-y-2">
      <div>
        <p className="font-medium text-sm">Features</p>
        <p className="text-xs text-slate-400">Tap a feature to set what owners see. <b>Remove</b> takes it out of owners' accounts completely. <b>Message</b> keeps it there but shows Coming soon or Under maintenance. Switches work at once.</p>
      </div>
      {err && <p className="text-xs text-rose-400" role="alert">{err}</p>}
      <ul className="divide-y divide-slate-800/70">
        {parts.map(([k, label]) => {
          const m = modeOf(k);
          return (
            <li key={k} className="flex items-center gap-3 py-2">
              <button onClick={() => setOpenKey(k)} className="flex-1 min-w-0 flex items-center gap-2 text-left rounded-lg px-2 py-1.5 hover:bg-slate-800/60">
                <span className="min-w-0 flex-1"><span className="block text-sm truncate">{label}</span>{chip(m)}</span>
                <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
              </button>
              <div className="flex items-center gap-3 shrink-0 text-[10px] text-slate-400">
                <label className="flex flex-col items-center gap-1">Remove<Switch on={m === 'hidden'} label={`${label}: remove from owners`} tone="bg-rose-600" onChange={() => void setMode(k, m === 'hidden' ? 'open' : 'hidden')} /></label>
                <label className="flex flex-col items-center gap-1">Message<Switch on={m === 'maintenance' || m === 'soon'} disabled={m === 'hidden'} label={`${label}: show message`} tone="bg-amber-600" onChange={() => void setMode(k, m === 'maintenance' || m === 'soon' ? 'open' : (st.notices[k]?.title || '').toLowerCase().includes('soon') ? 'soon' : 'maintenance')} /></label>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function FeatureDetail({ k, label, mode, notice, err, onBack, onMode, onSave }: { k: string; label: string; mode: Mode; notice: Notice; err: string | null; onBack: () => void; onMode: (m: Mode) => void; onSave: (n: Notice) => Promise<boolean> }) {
  const [n, setN] = useState<Notice>(notice);
  const [kind, setKind] = useState<'maintenance' | 'soon'>(mode === 'soon' ? 'soon' : 'maintenance');
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved'>('idle');
  const first = useRef(true);
  const timer = useRef<number | null>(null);
  useEffect(() => { if (mode === 'soon') setKind('soon'); else if (mode === 'maintenance') setKind('maintenance'); }, [mode]);

  // Wording saves by itself a moment after you stop typing.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setSaved('saving');
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => { const ok = await onSave(n); setSaved(ok ? 'saved' : 'idle'); }, 700);
    return () => { if (timer.current) window.clearTimeout(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);
  useEffect(() => () => { /* leaving the page: the last edit was already queued */ }, []);

  const on = mode === 'maintenance' || mode === 'soon';
  const soon = kind === 'soon';
  const shownTitle = n.title || (soon ? 'Coming soon' : 'This part is being updated');
  const shownMsg = n.message || (soon ? 'This feature is on its way. We will switch it on as soon as it is ready.' : 'We are making ShopOS better. Your data is safe and nothing has been lost.');
  const [showPrev, setShowPrev] = useState(false);
  const patch = (p: Notice) => setN((x) => ({ ...x, ...p }));

  const previewEl = (
    <div className="rounded-xl bg-white text-slate-900 p-4 min-h-[260px] flex flex-col" aria-label="What owners see">
          <div className="flex items-center gap-2.5">
            <img src="/logo-emblem.png" alt="" width={36} height={36} className="w-9 h-9 rounded-lg object-contain" />
            <div className="leading-tight"><div className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">ShopOS</div><div className="font-display font-semibold text-sm">{label}</div></div>
          </div>
          {mode === 'hidden'
            ? <div className="flex-1 flex items-center justify-center text-sm text-slate-500 text-center">Owners do not see this feature at all.</div>
            : <div className="flex-1 flex flex-col items-center justify-center text-center py-4">
                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-3 ${soon ? 'bg-sky-500/10 text-sky-600' : 'bg-amber-500/10 text-amber-600'}`}>{soon ? <Lock className="w-7 h-7" /> : <Wrench className="w-7 h-7" />}</div>
                <span className={`mb-2 rounded-full text-[11px] font-semibold px-3 py-1 ${soon ? 'bg-sky-500/15 text-sky-700' : 'bg-amber-500/15 text-amber-700'}`}>{soon ? 'Coming soon' : 'Under maintenance'}</span>
                <p className="font-display text-xl font-semibold">{shownTitle}</p>
                <p className="text-sm text-slate-500 max-w-xs mt-1">{shownMsg}</p>
                <div className="flex gap-2 mt-4">
                  {n.cta_label && n.cta_url && <span className="rounded-lg bg-emerald-700 text-white text-sm px-4 py-2">{n.cta_label}</span>}
                  <span className="rounded-lg border border-slate-300 text-sm px-4 py-2">Go to home</span>
                </div>
              </div>}
        </div>
  );
  return (
    <div className="space-y-3">
      <button onClick={onBack} className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-ink"><ChevronLeft className="w-4 h-4" /> All features</button>
      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><h3 className="font-display font-semibold text-lg">{label}</h3>
            <p className="text-xs text-slate-400">{mode === 'hidden' ? 'Removed from owners\' accounts completely.' : on ? (soon ? 'Showing Coming soon to owners.' : 'Showing Under maintenance to owners.') : 'Open for everyone.'}</p></div>
          <div className="flex items-center gap-2 shrink-0"><button type="button" onClick={() => setShowPrev(true)} className="btn-chip"><Eye className="w-4 h-4" />Show preview</button><span className="text-[11px] text-slate-500 font-mono">{k}</span></div>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-700 p-3">
            <div><p className="text-sm font-medium">Remove from owners</p><p className="text-xs text-slate-400">Gone from the menu and links. Nothing to see.</p></div>
            <Switch on={mode === 'hidden'} label="Remove from owners" tone="bg-rose-600" onChange={() => onMode(mode === 'hidden' ? 'open' : 'hidden')} />
          </div>
          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-700 p-3">
            <div><p className="text-sm font-medium">Show a message</p><p className="text-xs text-slate-400">Stays in the menu but opens the screen below.</p></div>
            <Switch on={on} disabled={mode === 'hidden'} label="Show a message" tone="bg-amber-600" onChange={() => onMode(on ? 'open' : kind)} />
          </div>
        </div>
      </Card>

      <Card className="space-y-3">
        <p className="font-medium text-sm">What owners see</p>
        <div className="flex gap-1.5" role="radiogroup" aria-label="Message type">
          {([['maintenance', 'Under maintenance'], ['soon', 'Coming soon']] as const).map(([v, t]) => (
            <button key={v} role="radio" aria-checked={kind === v} onClick={() => { setKind(v); if (on) onMode(v); }}
              className={`px-3 py-1.5 rounded-lg text-sm ${kind === v ? 'bg-field-600 text-paper' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>{t}</button>
          ))}
        </div>
        <input className="input" maxLength={60} placeholder="Heading, e.g. Back soon" value={n.title ?? ''} onChange={(e) => patch({ title: e.target.value })} />
        <textarea className="input min-h-[72px]" maxLength={200} placeholder="Message owners read" value={n.message ?? ''} onChange={(e) => patch({ message: e.target.value })} />
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map(([name, title, message]) => <button key={name} type="button" onClick={() => { patch({ title, message }); setKind(name === 'Coming soon' ? 'soon' : 'maintenance'); if (on) onMode(name === 'Coming soon' ? 'soon' : 'maintenance'); }} className="text-[11px] rounded-full border border-slate-700 px-2.5 py-1 text-slate-300 hover:bg-slate-800">{name}</button>)}
        </div>
        <div className="border-t border-slate-800 pt-3 space-y-2">
          <p className="text-xs text-slate-400">Button on the screen (optional)</p>
          <div className="grid sm:grid-cols-2 gap-2">
            <input className="input" maxLength={30} placeholder="Button words, e.g. Contact support" value={n.cta_label ?? ''} onChange={(e) => patch({ cta_label: e.target.value })} />
            <input className="input" maxLength={300} placeholder="Link: https://..., /support, mailto: or tel:" value={n.cta_url ?? ''} onChange={(e) => patch({ cta_url: e.target.value })} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CTAS.map(([name, lab, url]) => <button key={name} type="button" onClick={() => patch({ cta_label: lab, cta_url: url })} className="text-[11px] rounded-full border border-slate-700 px-2.5 py-1 text-slate-300 hover:bg-slate-800">{name}</button>)}
            {(n.cta_label || n.cta_url) && <button type="button" onClick={() => patch({ cta_label: '', cta_url: '' })} className="text-[11px] rounded-full border border-slate-700 px-2.5 py-1 text-rose-300 hover:bg-slate-800">No button</button>}
          </div>
        </div>
        <p className="text-xs h-4" role="status">{err ? <span className="text-rose-400">{err}</span> : saved === 'saving' ? <span className="text-slate-500">Saving...</span> : saved === 'saved' ? <span className="text-emerald-400">Saved. Owners see it within a minute.</span> : ''}</p>
      </Card>

      {showPrev && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="What owners see">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowPrev(false)} />
          <div className="relative w-full max-w-sm space-y-2">
            <div className="flex items-center justify-between text-slate-200"><p className="text-sm font-medium">What owners see for {label}</p><button type="button" onClick={() => setShowPrev(false)} aria-label="Close preview" className="w-9 h-9 rounded-full inline-flex items-center justify-center hover:bg-slate-700"><X className="w-4 h-4" /></button></div>
            {previewEl}
            <a href="https://shopos-app-staging.vercel.app/?previewClosures=1" target="_blank" rel="noreferrer" className="block text-center text-xs text-slate-300 underline pt-1">See it live on the test app</a>
          </div>
        </div>
      )}
      <Card className="space-y-2">
        <p className="font-medium text-sm">Preview</p>
        {previewEl}
      </Card>
    </div>
  );
}
