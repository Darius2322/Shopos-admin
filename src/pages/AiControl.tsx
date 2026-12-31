import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { BarChart3, Bot, ChevronLeft, CheckCheck, Check, Clipboard, ClipboardList, Clock, Hand, Headset, Info, Loader2, MessageSquare, MessagesSquare, Pencil, RefreshCw, Send, Settings as SettingsIcon, Smile, StickyNote, Trash2, UserCheck, UserRound, X, Zap } from 'lucide-react';
import { Card } from '../components/ui';
import { chime, soundOn, toast } from '../lib/badges';

interface Settings { enabled: boolean; handoff_enabled: boolean; greeting: string; paused_message: string; handoff_message: string; extra_rules: string; extra_knowledge: string; keep_days: number; faqs?: { q: string; a: string }[]; auto_resume_enabled?: boolean; auto_resume_seconds?: number }
interface Chat { id: string; status: 'ai' | 'waiting' | 'human' | 'closed'; visitor_name: string | null; visitor_contact: string | null; page: string | null; created_at: string; last_message_at: string; admin_unread: boolean; handled_by: string | null; handoff_reason: 'asked_for_person' | 'ai_unsure' | 'visitor_button' | null; admin_note: string | null; visitor_no: number | null; last_preview: string | null; last_role: 'visitor' | 'ai' | 'agent' | null }
interface Msg { id: number; role: 'visitor' | 'ai' | 'agent'; body: string; agent_name: string | null; created_at: string }

const STATUS: Record<Chat['status'], { label: string; tone: string }> = {
  waiting: { label: 'Waiting for a person', tone: 'bg-amber-500/15 text-amber-200' },
  human: { label: 'With our team', tone: 'bg-sky-500/20 text-sky-200' },
  ai: { label: 'Assistant only', tone: 'bg-emerald-500/15 text-emerald-300' },
  closed: { label: 'Closed', tone: 'bg-slate-500/20 text-slate-300' },
};
const when = (iso: string) => { const d = new Date(iso); const today = new Date().toDateString() === d.toDateString(); return today ? d.toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('en-KE', { day: 'numeric', month: 'short' }); };

/** Controls for the website assistant: switch it on or off, change what it says, take a chat over from it, and reply as a person. */
export default function AiControl({ supabase, view }: { supabase: SupabaseClient; view: 'chats' | 'settings' }) {
  const [mode, setMode] = useState<'chats' | 'summary'>('chats');
  const [settingsOpen, setSettingsOpen] = useState(view === 'settings');
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => {
    if (!settingsOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSettingsOpen(false); };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen]);
  return (
    <div className="max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Conversations</h2>
          <p className="text-xs text-slate-400">The assistant on the ShopOS website. It only answers about ShopOS and can never see a shop or an account.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex p-1 rounded-full bg-slate-800/80" role="tablist" aria-label="View">
            {([['chats', 'Chats', MessagesSquare], ['summary', 'Summary', ClipboardList]] as const).map(([k, l, Icon]) => (
              <button key={k} role="tab" aria-selected={mode === k} onClick={() => setMode(k)} className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium transition-colors ${mode === k ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'}`}><Icon className="w-3.5 h-3.5" aria-hidden="true" />{l}</button>
            ))}
          </div>
          <button onClick={() => setSettingsOpen(true)} className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-slate-800 hover:bg-slate-700 text-sm font-medium" aria-haspopup="dialog"><SettingsIcon className="w-4 h-4" aria-hidden="true" />Settings</button>
        </div>
      </div>
      {mode === 'chats' ? <Chats supabase={supabase} onWaiting={() => undefined} openId={openId} /> : <Summary supabase={supabase} onOpen={(id) => { setOpenId(id); setMode('chats'); }} />}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Assistant settings">
          <button className="absolute inset-0 bg-black/60 backdrop-blur-[1px]" onClick={() => setSettingsOpen(false)} aria-label="Close settings" tabIndex={-1} />
          <div className="relative w-full sm:max-w-xl h-full bg-paper border-l border-slate-700 shadow-2xl flex flex-col">
            <div className="shrink-0 flex items-center gap-3 px-4 py-3 border-b border-slate-700 bg-gradient-to-r from-emerald-600/20 to-transparent">
              <span className="w-10 h-10 rounded-xl bg-emerald-600/25 text-emerald-300 grid place-items-center" aria-hidden="true"><Bot className="w-5 h-5" /></span>
              <div className="min-w-0 flex-1"><p className="font-display font-semibold leading-tight">Assistant settings</p><p className="text-xs text-slate-400">What it says, what it knows and when it hands over</p></div>
              <button onClick={() => setSettingsOpen(false)} aria-label="Close settings" className="w-9 h-9 rounded-full inline-flex items-center justify-center hover:bg-slate-800"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-4"><SettingsForm supabase={supabase} /></div>
          </div>
        </div>
      )}
    </div>
  );
}

const AGENT_KEY = 'shopos.admin.agentname';
/** The name shown on replies. It comes from the signed-in account, and can be changed here. */
function useAgentName(supabase: SupabaseClient): [string, (n: string) => Promise<void>] {
  const [name, setName] = useState(() => { try { return localStorage.getItem(AGENT_KEY) ?? ''; } catch { return ''; } });
  useEffect(() => {
    void (async () => {
      const { data } = await supabase.auth.getUser(); const u = data.user;
      const meta = String(u?.user_metadata?.full_name ?? u?.user_metadata?.name ?? '').trim();
      const fromEmail = (u?.email ?? '').split('@')[0].split(/[._-]+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      const n = meta || (() => { try { return localStorage.getItem(AGENT_KEY) ?? ''; } catch { return ''; } })() || fromEmail;
      if (n) setName(n.slice(0, 40));
    })();
  }, [supabase]);
  const save = useCallback(async (n: string) => {
    const v = n.trim().slice(0, 40); if (!v) return;
    setName(v);
    try { localStorage.setItem(AGENT_KEY, v); } catch { /* ignore */ }
    await supabase.auth.updateUser({ data: { full_name: v } });
  }, [supabase]);
  return [name, save];
}

/** One colour per handler so the list reads at a glance: teal = assistant, indigo = a person, amber = waiting. */
const HANDLER: Record<Chat['status'], { bar: string; chip: string; bubble: string; ring: string }> = {
  ai: { bar: 'border-l-teal-400', chip: 'bg-teal-500/20 text-teal-200', bubble: 'bg-teal-900/90 border border-teal-500/30', ring: 'ring-teal-400' },
  human: { bar: 'border-l-indigo-400', chip: 'bg-indigo-500/25 text-indigo-200', bubble: 'bg-indigo-700 border border-indigo-400/30', ring: 'ring-indigo-400' },
  waiting: { bar: 'border-l-amber-400', chip: 'bg-amber-500/20 text-amber-200', bubble: 'bg-amber-900/80', ring: 'ring-amber-400' },
  closed: { bar: 'border-l-slate-600', chip: 'bg-slate-500/20 text-slate-300', bubble: 'bg-slate-700', ring: 'ring-slate-500' },
};
const EMOJIS = ['😀','😊','😉','🙂','😍','🙏','👍','👌','👏','🙌','💪','🎉','✅','⭐','🔥','💯','❤️','😅','😂','🤝','📱','💳','🛒','📦','📊','🧾','⏰','📞','💬','👋','😎','🤔'];

/** A tick that draws itself. */
function Tick({ className = 'w-4 h-4' }: { className?: string }) {
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path className="aic-tick" d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
}
/** Shows briefly after something is saved. */
function SavedToast({ show, text = 'Saved' }: { show: boolean; text?: string }) {
  if (!show) return null;
  return <div className="fixed top-5 left-1/2 z-[70] aic-toast pointer-events-none" role="status"><span className="inline-flex items-center gap-2 rounded-full bg-emerald-500 text-white pl-2.5 pr-4 py-2 text-sm font-medium shadow-lg"><span className="w-6 h-6 rounded-full bg-white/25 grid place-items-center"><Tick className="w-4 h-4" /></span>{text}</span></div>;
}
/** A save button that shows Saving, then a tick that draws itself. */
function SaveButton({ busy, done, onClick, label }: { busy: boolean; done: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} disabled={busy} className={`btn-primary inline-flex items-center justify-center gap-2 min-w-[132px] transition-colors ${done ? '!bg-emerald-500' : ''}`}>
      {busy ? <><Loader2 className="w-4 h-4 animate-spin" />Saving…</> : done ? <><Tick />Saved</> : label}
    </button>
  );
}
/** Remembers for two seconds that something was saved. */
function useSaved(): [boolean, () => void] {
  const [done, setDone] = useState(false);
  const t = useRef<number | undefined>(undefined);
  const flash = useCallback(() => { setDone(true); if (t.current) window.clearTimeout(t.current); t.current = window.setTimeout(() => setDone(false), 2200); }, []);
  useEffect(() => () => { if (t.current) window.clearTimeout(t.current); }, []);
  return [done, flash];
}

function Switch({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onChange} className={`relative w-11 h-6 rounded-full shrink-0 transition-colors ${on ? 'bg-field-600' : 'bg-slate-600'}`}><span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${on ? 'translate-x-5' : ''}`} /></button>;
}

const RULE_IDEAS = [
  'If the visitor writes in Swahili, reply in Swahili.',
  'Never promise discounts, refunds or special prices. Offer to pass the visitor to the team instead.',
  'When asked about price, quote only the packages listed and mention the free trial if there is one.',
  'If someone reports a payment, M-Pesa or login problem, say sorry and offer to pass them to the team.',
  'Ask what kind of business the visitor runs before suggesting a package.',
  'Keep every answer under four short lines.',
  'Never talk about other companies or compare ShopOS with competitors.',
  'End every answer by asking if there is anything else you can help with.',
];
const KNOWLEDGE_IDEAS = [
  'Our office is open Monday to Saturday, 8am to 6pm (East Africa Time).',
  'New shops get a free trial. No card is needed to start.',
  'Setup help is free: our team can add your first products with you.',
  'Payments are by M-Pesa. Receipts are sent by WhatsApp or SMS.',
];

function SettingsForm({ supabase }: { supabase: SupabaseClient }) {
  const [s, setS] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [done, flash] = useSaved();
  const [keepText, setKeepText] = useState('');
  const [sub, setSub] = useState<'general' | 'visitor' | 'teach' | 'auto' | 'faq' | 'storage'>(() => { try { return (localStorage.getItem('shopos-aic-sub') as 'general') || 'general'; } catch { return 'general'; } });
  const pickSub = (k: typeof sub) => { setSub(k); try { localStorage.setItem('shopos-aic-sub', k); } catch { /* ignore */ } };
  const fetchIt = useCallback(async () => { setFailed(false); const { data, error } = await supabase.from('site_ai_settings').select('*').eq('id', 1).maybeSingle(); if (error || !data) setFailed(true); else { setS(data as Settings); setKeepText(String((data as Settings).keep_days ?? 90)); } }, [supabase]);
  useEffect(() => { void fetchIt(); }, [fetchIt]);
  if (failed) return <Card className="py-8 text-center text-sm text-slate-400">Could not load the settings. <button onClick={() => void fetchIt()} className="underline text-ink ml-1">Try again</button></Card>;
  if (!s) return <Card className="py-8 text-center text-sm text-slate-400"><Loader2 className="w-4 h-4 animate-spin inline mr-2" />Loading…</Card>;
  const patch = (p: Partial<Settings>) => { setS({ ...s, ...p }); setMsg(null); };
  async function save(next?: Settings) {
    const v = next ?? s;
    if (!v) return;
    const days = Math.max(1, Math.min(365, Math.round(Number(keepText)) || v.keep_days || 90));
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc('admin_ai_site_set', { p_enabled: v.enabled, p_handoff_enabled: v.handoff_enabled, p_greeting: v.greeting, p_paused_message: v.paused_message, p_handoff_message: v.handoff_message, p_extra_rules: v.extra_rules, p_extra_knowledge: v.extra_knowledge, p_keep_days: days });
    setBusy(false);
    if (error) { setMsg({ ok: false, text: 'Could not save. Check your connection and try again.' }); return; }
    setKeepText(String(days)); setS({ ...v, keep_days: days });
    flash();
  }
  /** A switch saves straight away, so you never have to remember to press Save. */
  const flip = (p: Partial<Settings>) => { const n = { ...s, ...p }; setS(n); setMsg(null); void save(n); };
  const saveRow = (hint: string) => (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
      <p className="text-[11px] text-slate-500 flex-1 min-w-[160px]">{hint}</p>
      <div className="flex items-center gap-3">{msg && <span className={`text-xs ${msg.ok ? 'text-emerald-300' : 'text-rose-300'}`} role="status">{msg.text}</span>}<SaveButton busy={busy} done={done} onClick={() => void save()} label="Save" /></div>
    </div>
  );
  const SUBS: [typeof sub, string][] = [['general', 'General'], ['visitor', 'What visitors read'], ['teach', 'Teach and guide'], ['auto', 'Auto-return'], ['faq', 'Ready answers'], ['storage', 'Saved chats']];
  return (
    <div className="space-y-3">
      <SavedToast show={done} text="Settings saved" />
      <div className="flex gap-1 overflow-x-auto -mx-1 px-1 pb-1" role="tablist" aria-label="Assistant settings sections">
        {SUBS.map(([k, l]) => <button key={k} role="tab" aria-selected={sub === k} onClick={() => pickSub(k)} className={`px-3 h-9 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${sub === k ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>{l}</button>)}
      </div>
      {sub === 'general' && (
        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-3"><div><p className="text-sm font-medium">Assistant is on</p><p className="text-xs text-slate-400">Off: the chat bubble still opens but shows the resting message and does not answer.</p></div><Switch on={s.enabled} label="Assistant is on" onChange={() => flip({ enabled: !s.enabled })} /></div>
          <div className="flex items-center justify-between gap-3 border-t border-slate-800 pt-3"><div><p className="text-sm font-medium">Allow talking to a person</p><p className="text-xs text-slate-400">Visitors can ask for the team, and the assistant offers it when it cannot help.</p></div><Switch on={s.handoff_enabled} label="Allow talking to a person" onChange={() => flip({ handoff_enabled: !s.handoff_enabled })} /></div>
          <p className="text-[11px] text-slate-500">These two switches save the moment you tap them.</p>
        </Card>
      )}
      {sub === 'visitor' && (
        <Card className="space-y-3">
          <p className="font-medium text-sm">What visitors read</p>
          <label className="block text-xs text-slate-400">First message<textarea className="input mt-1 min-h-[64px]" maxLength={400} value={s.greeting} onChange={(e) => patch({ greeting: e.target.value })} /></label>
          <label className="block text-xs text-slate-400">When the assistant is off<textarea className="input mt-1 min-h-[56px]" maxLength={300} value={s.paused_message} onChange={(e) => patch({ paused_message: e.target.value })} /></label>
          <label className="block text-xs text-slate-400">When a chat is passed to the team<textarea className="input mt-1 min-h-[56px]" maxLength={300} value={s.handoff_message} onChange={(e) => patch({ handoff_message: e.target.value })} /></label>
          {saveRow('Changes show on the website as soon as you press Save.')}
        </Card>
      )}
      {sub === 'teach' && (
        <Card className="space-y-3">
          <p className="font-medium text-sm">Teach and guide it</p>
          <p className="text-xs text-slate-400">Rules tell it how to behave. Information tells it facts about ShopOS. Tap an idea to add it, then edit it as you like.</p>
          <div className="flex flex-wrap gap-1.5">{RULE_IDEAS.map((r) => <button key={r} type="button" onClick={() => patch({ extra_rules: (s.extra_rules ? s.extra_rules.trimEnd() + '\n' : '') + '- ' + r })} disabled={s.extra_rules.includes(r)} className="text-[11px] px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40 text-left">+ {r}</button>)}</div>
          <label className="block text-xs text-slate-400">Extra rules (how to behave, what never to say)<textarea className="input mt-1 min-h-[88px]" maxLength={2000} placeholder="e.g. Always mention the free trial when asked about price." value={s.extra_rules} onChange={(e) => patch({ extra_rules: e.target.value })} /></label>
          <div className="flex flex-wrap gap-1.5">{KNOWLEDGE_IDEAS.map((r) => <button key={r} type="button" onClick={() => patch({ extra_knowledge: (s.extra_knowledge ? s.extra_knowledge.trimEnd() + '\n' : '') + '- ' + r })} disabled={s.extra_knowledge.includes(r)} className="text-[11px] px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40 text-left">+ {r}</button>)}</div>
          <label className="block text-xs text-slate-400">Extra information (offers, hours, new features)<textarea className="input mt-1 min-h-[110px]" maxLength={4000} placeholder="e.g. Our office is open Monday to Saturday, 8am to 6pm." value={s.extra_knowledge} onChange={(e) => patch({ extra_knowledge: e.target.value })} /></label>
          {saveRow('Prices, packages and contact details are read live from the platform, so you do not need to type those.')}
        </Card>
      )}
      {sub === 'auto' && <AutoCard supabase={supabase} enabled={s.auto_resume_enabled ?? true} seconds={s.auto_resume_seconds ?? 90} />}
      {sub === 'faq' && <FaqCard supabase={supabase} initial={s.faqs ?? []} />}
      {sub === 'storage' && (
        <Card className="space-y-3">
          <p className="font-medium text-sm">Saved chats</p>
          <label className="block text-xs text-slate-400">Keep saved chats for <input type="text" inputMode="numeric" pattern="[0-9]*" className="input inline-block w-20 mx-1 py-1 text-center" value={keepText} onChange={(e) => { setKeepText(e.target.value.replace(/[^0-9]/g, '').slice(0, 3)); setMsg(null); }} onBlur={() => { const n = Math.max(1, Math.min(365, Number(keepText) || 90)); setKeepText(String(n)); }} aria-label="Days to keep saved chats" /> days (1 to 365), then delete them</label>
          {saveRow('Chats older than this are removed automatically.')}
        </Card>
      )}
    </div>
  );
}

/** If nobody from the team answers a handed-over chat in time, the assistant takes it back so the visitor is never left waiting. */
function AutoCard({ supabase, enabled, seconds }: { supabase: SupabaseClient; enabled: boolean; seconds: number }) {
  const [on, setOn] = useState(enabled);
  const [secs, setSecs] = useState(seconds);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [done, flash] = useSaved();
  async function save(nextOn: boolean = on) {
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc('admin_ai_site_auto_set', { p_enabled: nextOn, p_seconds: Math.max(20, Math.min(1800, Math.round(secs) || 90)) });
    setBusy(false);
    if (error) { setMsg({ ok: false, text: 'Could not save. Try again.' }); return; }
    flash();
  }
  const label = secs >= 120 ? `${Math.round(secs / 60)} minutes` : `${secs} seconds`;
  return (
    <Card className="space-y-3">
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-300 grid place-items-center shrink-0" aria-hidden="true"><Clock className="w-4.5 h-4.5" /></span>
        <div className="flex-1 min-w-0"><p className="font-medium text-sm">If nobody answers, the assistant comes back</p><p className="text-xs text-slate-400">When a visitor is waiting for a person and nobody has replied, the assistant takes the chat again after the time below, and tells the visitor it will keep helping.</p></div>
        <Switch on={on} onChange={() => { const n = !on; setOn(n); setMsg(null); void save(n); }} label="Automatic return to the assistant" />
      </div>
      <div className={`flex flex-wrap items-center gap-3 ${on ? '' : 'opacity-50 pointer-events-none'}`}>
        <label className="text-xs text-slate-400">Wait for <input type="number" min={20} max={1800} step={10} className="input inline-block w-24 mx-1 py-1" value={secs} onChange={(e) => { setSecs(Number(e.target.value) || 90); setMsg(null); }} /> seconds <span className="text-slate-500">({label})</span></label>
        <div className="flex gap-1.5">{[30, 60, 120, 300].map((n) => <button key={n} type="button" onClick={() => { setSecs(n); setMsg(null); }} className={`text-[11px] px-2.5 py-1 rounded-full ${secs === n ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>{n >= 120 ? `${n / 60} min` : `${n}s`}</button>)}</div>
      </div>
      <div className="flex items-center justify-end gap-3">{msg && <span className={`text-xs ${msg.ok ? 'text-emerald-300' : 'text-rose-300'}`} role="status">{msg.text}</span>}<SaveButton busy={busy} done={done} onClick={() => void save()} label="Save" /></div>
      <SavedToast show={done} text="Saved" />
    </Card>
  );
}

interface SumMsg { id: number; chat_id: string; role: 'visitor' | 'ai' | 'agent'; body: string; agent_name: string | null; created_at: string }
const RANGES: ['today' | '7' | '30', string][] = [['today', 'Today'], ['7', 'Last 7 days'], ['30', 'Last 30 days']];

/** Plain-words summaries of the chats, worked out from the messages. Choose the ones you handled or the ones the assistant handled. */
function Summary({ supabase, onOpen }: { supabase: SupabaseClient; onOpen: (id: string) => void }) {
  const [range, setRange] = useState<'today' | '7' | '30'>('7');
  const [who, setWho] = useState<'all' | 'me' | 'ai'>('all');
  const [data, setData] = useState<{ chat: Chat; msgs: Msg[] }[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const load = useCallback(async () => {
    setFailed(false); setData(null);
    const since = new Date(); since.setHours(0, 0, 0, 0); if (range !== 'today') since.setDate(since.getDate() - Number(range));
    const { data: chats, error } = await supabase.from('site_chats').select('*').gte('created_at', since.toISOString()).order('created_at', { ascending: false }).limit(150);
    if (error) { setFailed(true); return; }
    const list = (chats ?? []) as Chat[];
    const by = new Map<string, Msg[]>();
    if (list.length) {
      const { data: ms, error: e2 } = await supabase.from('site_chat_messages').select('id,chat_id,role,body,agent_name,created_at').in('chat_id', list.map((c) => c.id)).order('id').limit(3000);
      if (e2) { setFailed(true); return; }
      for (const m of (ms ?? []) as SumMsg[]) { const a = by.get(m.chat_id) ?? []; a.push(m as unknown as Msg); by.set(m.chat_id, a); }
    }
    setData(list.map((chat) => ({ chat, msgs: by.get(chat.id) ?? [] })));
  }, [supabase, range]);
  useEffect(() => { void load(); }, [load]);

  const rows = useMemo(() => (data ?? []).map((r) => {
    const sum = summarise(r.chat, r.msgs);
    const names = Array.from(new Set(r.msgs.filter((m) => m.role === 'agent').map((m) => m.agent_name || 'Team')));
    return { ...r, sum, names, by: sum.team > 0 ? ('me' as const) : ('ai' as const) };
  }), [data]);
  const shown = rows.filter((r) => who === 'all' || r.by === who);
  const topics = useMemo(() => { const c = new Map<string, number>(); for (const r of shown) for (const t of r.sum.topics) c.set(t, (c.get(t) ?? 0) + 1); return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6); }, [shown]);
  const byMe = rows.filter((r) => r.by === 'me').length; const byAi = rows.length - byMe;
  const handed = rows.filter((r) => r.chat.handoff_reason).length;
  const reportText = () => `Chat summary (${RANGES.find((x) => x[0] === range)?.[1]})\nChats: ${rows.length}. Handled by the assistant: ${byAi}. Handled by the team: ${byMe}. Passed to a person: ${handed}.\n\n` + shown.map((r) => `${label(r.chat)} (${when(r.chat.created_at)}) - ${r.by === 'me' ? `handled by ${r.names.join(', ')}` : 'handled by the assistant'}. ${r.sum.topics.length ? 'About: ' + r.sum.topics.join(', ') + '. ' : ''}${r.sum.first ? 'Asked: ' + r.sum.first.slice(0, 120) : ''}`).join('\n');
  async function copy() { try { await navigator.clipboard.writeText(reportText()); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { /* blocked */ } }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">{RANGES.map(([k, l]) => <button key={k} onClick={() => setRange(k)} className={`px-3 h-8 rounded-full text-xs ${range === k ? 'bg-emerald-600 text-white font-medium' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>{l}</button>)}</div>
        <div className="flex flex-wrap items-center gap-1.5">
          {([['all', 'All chats'], ['me', 'Handled by me'], ['ai', 'Handled by the assistant']] as const).map(([k, l]) => <button key={k} onClick={() => setWho(k)} className={`px-3 h-8 rounded-full text-xs ${who === k ? (k === 'ai' ? 'bg-teal-600 text-white font-medium' : k === 'me' ? 'bg-indigo-600 text-white font-medium' : 'bg-emerald-600 text-white font-medium') : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>{l}</button>)}
          <button onClick={() => void copy()} disabled={!shown.length} className="btn-chip disabled:opacity-40"><Clipboard className="w-4 h-4" />{copied ? 'Copied' : 'Copy report'}</button>
        </div>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {([[MessagesSquare, 'Chats', rows.length, 'text-slate-100', 'bg-slate-700/60'], [Bot, 'Handled by the assistant', byAi, 'text-teal-300', 'bg-teal-500/20'], [UserCheck, 'Handled by the team', byMe, 'text-indigo-300', 'bg-indigo-500/20'], [Hand, 'Passed to a person', handed, 'text-amber-300', 'bg-amber-500/20']] as const).map(([Icon, name, n, tone, bg]) => (
          <div key={name} className="card p-3 flex items-center gap-3"><span className={`w-10 h-10 rounded-xl grid place-items-center shrink-0 ${bg}`} aria-hidden="true"><Icon className={`w-5 h-5 ${tone}`} /></span><div><div className={`font-display text-xl font-semibold leading-none ${tone}`}>{n}</div><div className="text-[11px] text-slate-400 mt-1">{name}</div></div></div>
        ))}
      </div>
      {topics.length > 0 && <div className="card p-3"><p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-2 inline-flex items-center gap-1.5"><BarChart3 className="w-3.5 h-3.5" />What people asked about</p><div className="flex flex-wrap gap-1.5">{topics.map(([t, n]) => <span key={t} className="text-xs rounded-full bg-slate-800 px-2.5 py-1">{t} <span className="text-emerald-300 font-semibold">{n}</span></span>)}</div></div>}
      {failed && <Card className="py-6 text-center text-sm text-slate-400">Could not load the summary. <button onClick={() => void load()} className="underline text-ink ml-1">Try again</button></Card>}
      {!failed && data === null && <Card className="py-8 text-center text-sm text-slate-400"><Loader2 className="w-4 h-4 animate-spin inline mr-2" />Loading…</Card>}
      {!failed && data !== null && shown.length === 0 && <Card className="py-8 text-center text-sm text-slate-400">No chats match this choice yet.</Card>}
      <div className="space-y-2">
        {shown.map((r) => (
          <div key={r.chat.id} className={`card p-3 border-l-4 ${r.by === 'me' ? HANDLER.human.bar : HANDLER.ai.bar}`}>
            <div className="flex items-center gap-3">
              <Avatar chat={r.chat} size="w-9 h-9" />
              <div className="min-w-0 flex-1"><p className="text-sm font-medium truncate">{label(r.chat)}{r.chat.visitor_contact ? <span className="text-slate-500 font-normal"> · {r.chat.visitor_contact}</span> : null}</p><p className="text-[11px] text-slate-500">{when(r.chat.created_at)} · {r.sum.visitor + r.sum.ai + r.sum.team} messages{r.sum.mins > 0 ? ` over ${r.sum.mins} min` : ''}</p></div>
              <span className={`inline-flex items-center gap-1 text-[10px] rounded-full px-2 py-0.5 shrink-0 ${r.by === 'me' ? HANDLER.human.chip : HANDLER.ai.chip}`}>{r.by === 'me' ? <><UserCheck className="w-3 h-3" aria-hidden="true" />{r.names.join(', ')}</> : <><Bot className="w-3 h-3" aria-hidden="true" />Assistant</>}</span>
              <button onClick={() => onOpen(r.chat.id)} className="btn-chip shrink-0">Open</button>
            </div>
            <div className="mt-2 space-y-1 text-xs text-slate-300">
              {r.sum.topics.length > 0 && <p><span className="text-slate-500">About: </span>{r.sum.topics.join(', ')}</p>}
              {r.sum.first && <p><span className="text-slate-500">Asked: </span>{r.sum.first.slice(0, 160)}</p>}
              <p><span className="text-slate-500">What happened: </span>{r.by === 'me' ? `${r.names.join(' and ')} answered with ${r.sum.team} repl${r.sum.team === 1 ? 'y' : 'ies'}${r.chat.handoff_reason ? ` (${REASON[r.chat.handoff_reason].toLowerCase()})` : ''}.` : r.chat.status === 'waiting' ? 'Waiting for a person.' : `The assistant answered with ${r.sum.ai} repl${r.sum.ai === 1 ? 'y' : 'ies'}.`}{r.sum.upset ? ' The visitor may have been upset.' : ''}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const FAQ_IDEAS = ['What is your phone number?', 'Where is your office?', 'How do I pay for a package?', 'Do you offer training?', 'How long does approval take?', 'Can I try it for free?'];

/** Questions people often ask, with the exact answer to give. A close match is answered word for word, without the AI. */
function FaqCard({ supabase, initial }: { supabase: SupabaseClient; initial: { q: string; a: string }[] }) {
  const [rows, setRows] = useState<{ q: string; a: string }[]>(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [done, flash] = useSaved();
  const set = (i: number, k: 'q' | 'a', v: string) => { setRows((r) => r.map((x, n) => (n === i ? { ...x, [k]: v } : x))); setMsg(null); };
  const add = (q = '') => { setRows((r) => (r.length >= 60 ? r : [...r, { q, a: '' }])); setMsg(null); };
  async function save() {
    setBusy(true); setMsg(null);
    const clean = rows.map((r) => ({ q: r.q.trim(), a: r.a.trim() })).filter((r) => r.q && r.a);
    const { error } = await supabase.rpc('admin_ai_site_faqs_set', { p_faqs: clean });
    setBusy(false);
    if (error) { setMsg({ ok: false, text: 'Could not save. Check your connection and try again.' }); return; }
    setRows(clean); setMsg({ ok: true, text: `${clean.length} ready answer${clean.length === 1 ? '' : 's'} saved` }); flash();
  }
  return (
    <Card className="space-y-3">
      <div>
        <p className="font-medium text-sm">Ready answers</p>
        <p className="text-xs text-slate-400">Write a question people often ask and the exact answer to give. When a visitor asks the same thing, the assistant replies with your answer word for word. Good for phone numbers, locations, prices you want to word yourself.</p>
      </div>
      {rows.length === 0 && <p className="text-xs text-slate-500">No ready answers yet. Add one, or tap an idea below.</p>}
      <div className="space-y-3">
        {rows.map((r, i) => (
          <div key={i} className="rounded-xl border border-slate-800 bg-slate-900/40 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2"><span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Question {i + 1}</span><button type="button" onClick={() => { setRows((x) => x.filter((_, n) => n !== i)); setMsg(null); }} className="text-xs text-rose-300 inline-flex items-center gap-1" aria-label={`Remove question ${i + 1}`}><Trash2 className="w-3.5 h-3.5" />Remove</button></div>
            <input className="input w-full" maxLength={200} placeholder="e.g. What is your phone number?" value={r.q} onChange={(e) => set(i, 'q', e.target.value)} aria-label={`Question ${i + 1}`} />
            <textarea className="input w-full min-h-[64px]" maxLength={800} placeholder="The answer visitors will read" value={r.a} onChange={(e) => set(i, 'a', e.target.value)} aria-label={`Answer ${i + 1}`} />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {FAQ_IDEAS.filter((q) => !rows.some((r) => r.q === q)).map((q) => <button key={q} type="button" onClick={() => add(q)} className="text-[11px] px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 hover:bg-slate-700">+ {q}</button>)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
        <button type="button" onClick={() => add()} disabled={rows.length >= 60} className="btn-chip">Add a question</button>
        <div className="flex items-center gap-3">{msg && <span className={`text-xs ${msg.ok ? 'text-emerald-300' : 'text-rose-300'}`} role="status">{msg.text}</span>}<SaveButton busy={busy} done={done} onClick={() => void save()} label="Save ready answers" /></div>
      <SavedToast show={done} text="Ready answers saved" />
      </div>
    </Card>
  );
}

const REASON: Record<NonNullable<Chat['handoff_reason']>, string> = {
  asked_for_person: 'Asked for a person',
  ai_unsure: 'Assistant could not answer',
  visitor_button: 'Visitor chose to talk to a person',
};
const QUICK_REPLIES = [
  'Hello, thanks for reaching out to ShopOS. How can I help?',
  'Thank you for waiting. I am looking into this now.',
  'You can register at shopos.co.ke. It takes about two minutes and every new shop gets a free trial.',
  'Could you share the phone number or email you used to register? I will check it for you.',
  'Is there anything else I can help you with?',
];
const TOPICS: [string, RegExp][] = [
  ['Prices and packages', /price|cost|how much|package|plan|pay|subscription|bei|gharama/i],
  ['Registering', /regist|sign ?up|account|create|jisajili/i],
  ['Installing the app', /install|download|apk|iphone|android|pakua/i],
  ['Payments and M-Pesa', /m-?pesa|mpesa|till|paybill|payment|receipt/i],
  ['Problem or complaint', /problem|not working|error|failed|issue|cannot|can't|angry|bad|tatizo|haifanyi/i],
  ['Features', /feature|stock|inventory|pos|report|debt|offline|staff|branch/i],
];
const ago = (iso: string) => { const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); if (m < 1) return 'just now'; if (m < 60) return `${m} min`; const h = Math.round(m / 60); if (h < 24) return `${h} h`; return `${Math.round(h / 24)} d`; };

const label = (c: Pick<Chat, 'visitor_name' | 'visitor_no'>) => (c.visitor_name ? c.visitor_name : `Visitor ${c.visitor_no ?? ''}`.trim());
const HUES = [152, 200, 262, 24, 330, 48, 180, 292];
const hue = (n: number | null) => HUES[((n ?? 0) % HUES.length + HUES.length) % HUES.length];
function Avatar({ chat, size = 'w-11 h-11' }: { chat: Pick<Chat, 'visitor_no' | 'visitor_name'>; size?: string }) {
  return <span className={`${size} rounded-full grid place-items-center shrink-0 text-sm font-semibold text-white`} style={{ background: `hsl(${hue(chat.visitor_no)} 45% 38%)` }} aria-hidden="true">{chat.visitor_name ? chat.visitor_name.trim().charAt(0).toUpperCase() : `#${chat.visitor_no ?? ''}`}</span>;
}
const dayLabel = (iso: string) => { const d = new Date(iso); const t = new Date(); const y = new Date(Date.now() - 86400000); if (d.toDateString() === t.toDateString()) return 'Today'; if (d.toDateString() === y.toDateString()) return 'Yesterday'; return d.toLocaleDateString('en-KE', { weekday: 'long', day: 'numeric', month: 'long' }); };

function Chats({ supabase, onWaiting, openId }: { supabase: SupabaseClient; onWaiting: (n: number) => void; openId?: string | null }) {
  const [filter, setFilter] = useState<'all' | Chat['status']>('all');
  const [chats, setChats] = useState<Chat[]>([]);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<Chat | null>(null);
  const [aiOn, setAiOn] = useState<boolean | null>(null);
  const [toggling, setToggling] = useState(false);
  const seenWaiting = useRef<Set<string> | null>(null);
  const [updated, setUpdated] = useState<Date | null>(null);
  const [spin, setSpin] = useState(false);
  const [aiReplies, setAiReplies] = useState(0);
  const jumped = useRef<string | null>(null);
  useEffect(() => { if (openId && jumped.current !== openId) { const hit = chats.find((c) => c.id === openId); if (hit) { setOpen(hit); jumped.current = openId; } } }, [openId, chats]);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('site_chats').select('*').order('last_message_at', { ascending: false }).limit(200);
    if (error) { setFailed(true); setBusy(false); return; }
    setFailed(false);
    const list = (data ?? []) as Chat[];
    const since = new Date(); since.setHours(0, 0, 0, 0);
    const { count: aiCount } = await supabase.from('site_chat_messages').select('id', { count: 'exact', head: true }).eq('role', 'ai').gte('created_at', since.toISOString());
    setAiReplies(aiCount ?? 0);
    const waitingNow = list.filter((c) => c.status === 'waiting');
    // A short chime when a new chat starts waiting for a person.
    const fresh = seenWaiting.current ? waitingNow.filter((c) => !seenWaiting.current!.has(c.id)) : [];
    if (fresh.length) {
      const text = `${label(fresh[0])} needs a person${fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ''}`;
      toast(text);
      if (soundOn()) chime([[659, 0], [784, 0.14], [988, 0.28], [1319, 0.42]]);
      try { navigator.vibrate?.([250, 100, 250]); } catch { /* ignore */ }
      try { if (document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification('ShopOS Admin', { body: text }); } catch { /* ignore */ }
    }
    seenWaiting.current = new Set(waitingNow.map((c) => c.id));
    setChats(list); setBusy(false); onWaiting(waitingNow.length); setUpdated(new Date());
    setOpen((o) => (o ? list.find((c) => c.id === o.id) ?? o : o));
  }, [supabase, onWaiting]);
  useEffect(() => { void load(); const t = window.setInterval(() => void load(), 15000); return () => window.clearInterval(t); }, [load]);
  // Live updates: a new chat, a new message or a status change shows up straight away. The timer above is only a safety net.
  useEffect(() => {
    let t: number | undefined;
    const soon = () => { if (t) return; t = window.setTimeout(() => { t = undefined; void load(); }, 400); };
    const ch = supabase.channel('aic-chats').on('postgres_changes', { event: '*', schema: 'public', table: 'site_chats' }, soon).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'site_chat_messages' }, soon).subscribe();
    return () => { if (t) window.clearTimeout(t); void supabase.removeChannel(ch); };
  }, [supabase, load]);
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\) /, '');
    const n = chats.filter((c) => c.status === 'waiting').length;
    document.title = n ? `(${n}) ${base}` : base;
    return () => { document.title = base; };
  }, [chats]);
  useEffect(() => { try { if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission(); } catch { /* ignore */ } }, []);
  async function refreshNow() { setSpin(true); await load(); window.setTimeout(() => setSpin(false), 600); }
  useEffect(() => { void (async () => { const { data } = await supabase.from('site_ai_settings').select('enabled').eq('id', 1).maybeSingle(); if (data) setAiOn(!!data.enabled); })(); }, [supabase]);

  /** Switch the assistant off or on for the whole website (every chat). */
  async function toggleAi() {
    if (aiOn === null || toggling) return;
    setToggling(true);
    const { data } = await supabase.from('site_ai_settings').select('*').eq('id', 1).maybeSingle();
    if (data) {
      const d = data as Settings;
      const { error } = await supabase.rpc('admin_ai_site_set', { p_enabled: !aiOn, p_handoff_enabled: d.handoff_enabled, p_greeting: d.greeting, p_paused_message: d.paused_message, p_handoff_message: d.handoff_message, p_extra_rules: d.extra_rules, p_extra_knowledge: d.extra_knowledge, p_keep_days: d.keep_days });
      if (!error) { setAiOn(!aiOn); toast(!aiOn ? 'Assistant is ON. It will answer visitors on the website.' : 'Assistant is OFF. Visitors see your resting message.'); }
    }
    setToggling(false);
  }

  const shown = useMemo(() => chats.filter((c) => filter === 'all' || c.status === filter), [chats, filter]);
  const count = (st: Chat['status']) => chats.filter((c) => c.status === st).length;
  const unread = chats.filter((c) => c.admin_unread).length;
  const tabs: ['all' | Chat['status'], string, number][] = [['all', 'All', chats.length], ['waiting', 'Waiting', count('waiting')], ['human', 'With team', count('human')], ['ai', 'Assistant', count('ai')], ['closed', 'Done', count('closed')]];

  const today = chats.filter((c) => new Date(c.created_at).toDateString() === new Date().toDateString()).length;
  const stats: [typeof MessagesSquare, string, number, string, string, string?][] = [
    [MessagesSquare, 'Chats today', today, 'text-slate-100', 'bg-slate-700/60'],
    [Hand, 'Waiting for you', count('waiting'), 'text-amber-300', 'bg-amber-500/20'],
    [UserCheck, 'With our team', count('human'), 'text-indigo-300', 'bg-indigo-500/20'],
    [Bot, 'Handled by the assistant', count('ai'), 'text-teal-300', 'bg-teal-500/20', `${aiReplies} repl${aiReplies === 1 ? 'y' : 'ies'} today`],
  ];
  return (
    <div className="space-y-3">
      <div className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${aiOn === false ? 'border-rose-500/40 bg-rose-500/10' : 'border-emerald-500/40 bg-emerald-500/10'}`}>
        <div className="flex items-center gap-3 min-w-0">
          <span className="relative flex w-3 h-3 shrink-0" aria-hidden="true"><span className={`absolute inset-0 rounded-full animate-ping opacity-60 ${aiOn === false ? 'bg-rose-400' : 'bg-emerald-400'}`} /><span className={`relative w-3 h-3 rounded-full ${aiOn === false ? 'bg-rose-400' : 'bg-emerald-400'}`} /></span>
          <div className="min-w-0">
            <p className="font-medium text-sm">{aiOn === null ? 'Checking the assistant…' : aiOn ? 'The assistant is ON and answering visitors' : 'The assistant is OFF. Visitors see your resting message'}</p>
            <p className="text-[11px] text-slate-400">Live{updated ? ` · updated ${updated.toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : ''} · refreshes by itself every few seconds</p>
          </div>
        </div>
        <button onClick={() => void toggleAi()} disabled={aiOn === null || toggling} role="switch" aria-checked={!!aiOn} aria-label="Assistant on the website" className="inline-flex items-center gap-2.5 h-10 pl-4 pr-2 rounded-full bg-slate-900/70 text-sm font-medium">
          {aiOn ? 'ON' : 'OFF'}
          <span className={`w-12 h-7 rounded-full relative transition-colors ${aiOn ? 'bg-emerald-500' : 'bg-slate-600'}`}><span className={`absolute top-1 w-5 h-5 rounded-full bg-white transition-all ${aiOn ? 'left-6' : 'left-1'}`} /></span>
        </button>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {stats.map(([Icon, name, n, tone, bg, sub]) => <div key={name} className="card p-3 flex items-center gap-3"><span className={`w-10 h-10 rounded-xl grid place-items-center shrink-0 ${bg}`} aria-hidden="true"><Icon className={`w-5 h-5 ${tone}`} /></span><div className="min-w-0"><div className={`font-display text-xl font-semibold leading-none ${tone}`}>{n}</div><div className="text-[11px] text-slate-400 mt-1">{name}</div>{sub && <div className="text-[10px] text-slate-500 mt-0.5">{sub}</div>}</div></div>)}
      </div>
    <div className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-900/40 lg:grid lg:grid-cols-[360px_minmax(0,1fr)] lg:h-[calc(100vh-400px)] lg:min-h-[520px]">
      {/* Chat list, like the WhatsApp home screen */}
      <div className={`flex flex-col min-h-0 lg:border-r border-slate-800 ${open ? 'hidden lg:flex' : 'flex'}`}>
        <div className="p-3 space-y-2 border-b border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-semibold">Chats{unread ? <span className="ml-2 text-xs rounded-full bg-emerald-500 text-white px-2 py-0.5">{unread} new</span> : null}</h3>
            <div className="flex items-center gap-1">
              <button onClick={() => void refreshNow()} aria-label="Refresh" className="w-8 h-8 rounded-full inline-flex items-center justify-center hover:bg-slate-800"><RefreshCw className={`w-4 h-4 ${spin ? 'animate-spin' : ''}`} /></button>
            </div>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {tabs.map(([f, name, n]) => (
              <button key={f} onClick={() => setFilter(f)} className={`shrink-0 px-3 h-8 rounded-full text-xs ${filter === f ? 'bg-emerald-600 text-white font-medium' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>{name}{n ? ` ${n}` : ''}</button>
            ))}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto min-h-[300px] max-h-[70vh] lg:max-h-none">
          {busy && <p className="py-8 text-center text-sm text-slate-400"><Loader2 className="w-4 h-4 animate-spin inline mr-2" />Loading…</p>}
          {failed && !busy && <p className="py-6 text-center text-sm text-slate-400">Could not load the chats. <button onClick={() => void load()} className="underline text-ink ml-1">Try again</button></p>}
          {!busy && !failed && shown.length === 0 && <p className="py-10 text-center text-sm text-slate-400 px-6">No chats here yet. When a visitor uses the website assistant they appear here as Visitor 1, Visitor 2 and so on.</p>}
          {shown.map((c) => (
            <button key={c.id} onClick={() => setOpen(c)} className={`w-full text-left px-3 py-2.5 flex items-center gap-3 border-b border-slate-800/70 border-l-4 hover:bg-slate-800/60 ${HANDLER[c.status].bar} ${open?.id === c.id ? 'bg-slate-800' : ''}`}>
              <Avatar chat={c} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2"><span className={`text-sm truncate ${c.admin_unread ? 'font-semibold' : 'font-medium'}`}>{label(c)}</span><span className={`text-[11px] shrink-0 ${c.admin_unread ? 'text-emerald-400' : 'text-slate-500'}`}>{when(c.last_message_at)}</span></span>
                <span className="flex items-center justify-between gap-2 mt-0.5">
                  <span className="text-xs text-slate-400 truncate">{c.last_role === 'agent' && <CheckCheck className="w-3.5 h-3.5 inline mr-1 text-sky-400" aria-hidden="true" />}{c.last_role === 'ai' ? 'AI: ' : c.last_role === 'agent' ? `${(c.handled_by || 'Team').split(' ')[0]}: ` : ''}{c.last_preview || 'No messages yet'}</span>
                  {c.admin_unread ? <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-white text-[10px] font-semibold grid place-items-center shrink-0" aria-label="Unread">●</span> : null}
                </span>
                <span className={`inline-flex items-center gap-1 mt-1 text-[10px] rounded-full px-2 py-0.5 ${HANDLER[c.status].chip}`}>{c.status === 'ai' ? <><Bot className="w-3 h-3" aria-hidden="true" />AI handling</> : c.status === 'human' ? <><UserCheck className="w-3 h-3" aria-hidden="true" />{c.handled_by || 'Our team'}</> : c.status === 'waiting' ? <><Hand className="w-3 h-3" aria-hidden="true" />{`Waiting ${ago(c.last_message_at)}${c.handoff_reason ? ` · ${REASON[c.handoff_reason]}` : ''}`}</> : 'Done'}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
      {/* The open chat */}
      <div className={`min-h-0 ${open ? 'flex flex-col' : 'hidden lg:flex lg:items-center lg:justify-center'}`}>
        {open ? <Thread key={open.id} supabase={supabase} chat={open} onBack={() => { setOpen(null); void load(); }} onChanged={load} /> : <div className="text-center text-sm text-slate-400 px-8"><MessageSquare className="w-10 h-10 mx-auto mb-3 text-slate-600" aria-hidden="true" />Pick a chat to read it and reply.</div>}
      </div>
    </div>
    </div>
  );
}

/** A plain-words summary worked out from the messages: no extra AI call, so it is instant and free. */
function summarise(chat: Chat, msgs: Msg[]) {
  const visitor = msgs.filter((m) => m.role === 'visitor');
  const ai = msgs.filter((m) => m.role === 'ai');
  const team = msgs.filter((m) => m.role === 'agent');
  const text = visitor.map((m) => m.body).join(' ');
  const topics = TOPICS.filter(([, re]) => re.test(text)).map(([t]) => t);
  const first = visitor[0]?.body ?? null;
  const lastV = visitor[visitor.length - 1] ?? null;
  const unanswered = !!lastV && chat.status !== 'ai' && !team.some((m) => new Date(m.created_at) > new Date(lastV.created_at));
  const upset = /angry|bad|terrible|not working|failed|problem|tatizo|scam|refund|rude/i.test(text);
  const mins = msgs.length > 1 ? Math.max(1, Math.round((new Date(msgs[msgs.length - 1].created_at).getTime() - new Date(msgs[0].created_at).getTime()) / 60000)) : 0;
  return { visitor: visitor.length, ai: ai.length, team: team.length, topics, first, last: lastV, unanswered, upset, mins };
}

function Thread({ supabase, chat, onBack, onChanged }: { supabase: SupabaseClient; chat: Chat; onBack: () => void; onChanged: () => Promise<void> }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState(chat.admin_note ?? '');
  const [noteSaved, setNoteSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [info, setInfo] = useState(false);
  const [quick, setQuick] = useState(false);
  const [name, saveName] = useAgentName(supabase);
  const [editName, setEditName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [pName, setPName] = useState(chat.visitor_name ?? '');
  const [pContact, setPContact] = useState(chat.visitor_contact ?? '');
  const [pSaved, setPSaved] = useState(false);
  const [emoji, setEmoji] = useState(false);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);


  const load = useCallback(async () => {
    const { data } = await supabase.from('site_chat_messages').select('id,role,body,agent_name,created_at').eq('chat_id', chat.id).order('id').limit(300);
    setMsgs((data ?? []) as Msg[]);
  }, [supabase, chat.id]);
  useEffect(() => { void load(); void supabase.rpc('admin_site_chat_read', { p_chat: chat.id }); const t = window.setInterval(() => void load(), 10000);
    // Real time: a visitor message appears the moment it is sent.
    const ch = supabase.channel(`aic-thread-${chat.id}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'site_chat_messages', filter: `chat_id=eq.${chat.id}` }, () => { void load(); void supabase.rpc('admin_site_chat_read', { p_chat: chat.id }); }).subscribe();
    return () => { window.clearInterval(t); void supabase.removeChannel(ch); }; }, [load, supabase, chat.id]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);

  async function reply(override?: string) {
    const t = (override ?? text).trim(); if (!t || busy) return;
    setBusy(true); setErr(null);
    const { error } = await supabase.rpc('admin_site_chat_reply', { p_chat: chat.id, p_text: t, p_agent_name: name });
    setBusy(false);
    if (error) { setErr(/closed/i.test(error.message) ? 'This chat is closed.' : 'Could not send. Try again.'); return; }
    setText(''); setQuick(false); await load(); await onChanged();
  }
  async function setStatus(st: 'ai' | 'human' | 'closed') { setBusy(true); const { error } = await supabase.rpc('admin_site_chat_status', { p_chat: chat.id, p_status: st }); setBusy(false); if (!error) toast(st === 'ai' ? 'AI is answering this chat again' : st === 'human' ? 'AI is off for this chat. You are answering.' : 'Chat marked as done'); await onChanged(); }
  async function del() { if (!window.confirm('Delete this whole chat? This cannot be undone.')) return; await supabase.rpc('admin_site_chat_delete', { p_chat: chat.id }); await onChanged(); onBack(); }
  async function savePerson() { const { error } = await supabase.rpc('admin_site_chat_person', { p_chat: chat.id, p_name: pName.trim(), p_contact: pContact.trim() }); if (error) { toast('Could not save this person. Try again.'); return; } setPSaved(true); window.setTimeout(() => setPSaved(false), 2000); await onChanged(); }
  function addEmoji(e: string) {
    const el = taRef.current; const at = el?.selectionStart ?? text.length; const to = el?.selectionEnd ?? text.length;
    const next = (text.slice(0, at) + e + text.slice(to)).slice(0, 2000); setText(next);
    window.setTimeout(() => { el?.focus(); el?.setSelectionRange(at + e.length, at + e.length); }, 0);
  }
  async function saveNote() { await supabase.rpc('admin_site_chat_note', { p_chat: chat.id, p_note: note }); setNoteSaved(true); window.setTimeout(() => setNoteSaved(false), 2000); }
  async function copyAll() {
    const lines = msgs.map((m) => `[${new Date(m.created_at).toLocaleString('en-KE')}] ${m.role === 'visitor' ? label(chat) : m.role === 'ai' ? 'Assistant' : m.agent_name || 'Team'}: ${m.body}`).join('\n');
    try { await navigator.clipboard.writeText(lines); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ }
  }

  const closed = chat.status === 'closed';
  const aiAnswering = chat.status === 'ai';
  const sum = useMemo(() => summarise(chat, msgs), [chat, msgs]);
  const subtitle = closed ? 'Done' : chat.status === 'waiting' ? `Waiting for you${chat.handoff_reason ? ` · ${REASON[chat.handoff_reason]}` : ''}` : chat.status === 'human' ? `${chat.handled_by || 'Our team'} is answering` : 'The assistant is answering';
  return (
    <div className="flex flex-col h-[78vh] lg:h-full min-h-0">
      {/* Top bar */}
      <div className="flex items-center gap-2 px-3 py-2 bg-slate-800/80 border-b border-slate-800">
        <button onClick={onBack} className="lg:hidden w-8 h-8 rounded-full inline-flex items-center justify-center hover:bg-slate-700" aria-label="Back to chats"><ChevronLeft className="w-5 h-5" /></button>
        <Avatar chat={chat} size="w-9 h-9" />
        <div className="min-w-0 flex-1"><p className="text-sm font-medium truncate flex items-center gap-1.5">{label(chat)}<span className={`inline-flex items-center gap-1 text-[10px] rounded-full px-2 py-0.5 shrink-0 ${HANDLER[chat.status].chip}`}>{chat.status === 'ai' ? <><Bot className="w-3 h-3" aria-hidden="true" />AI</> : chat.status === 'human' ? <><UserCheck className="w-3 h-3" aria-hidden="true" />Human · {chat.handled_by || 'Team'}</> : chat.status === 'waiting' ? 'Waiting' : 'Done'}</span></p><p className={`text-[11px] truncate ${chat.status === 'waiting' ? 'text-amber-300' : 'text-slate-400'}`}>{subtitle}</p></div>
        {!closed && (
          <button onClick={() => void setStatus(aiAnswering ? 'human' : 'ai')} disabled={busy} role="switch" aria-checked={aiAnswering} title={aiAnswering ? 'Stop the assistant and answer yourself' : 'Let the assistant answer this chat again'} className="inline-flex items-center gap-2 h-8 pl-2 pr-1.5 rounded-full bg-slate-900/60 text-xs">
            <Bot className="w-3.5 h-3.5" aria-hidden="true" />{aiAnswering ? 'AI answering' : 'AI paused · you answer'}
            <span className={`w-9 h-5 rounded-full relative transition-colors ${aiAnswering ? 'bg-emerald-500' : 'bg-slate-600'}`}><span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${aiAnswering ? 'left-[18px]' : 'left-0.5'}`} /></span>
          </button>
        )}
        {!closed && <button onClick={() => void setStatus('closed')} disabled={busy} className="h-8 px-3 rounded-full bg-slate-900/60 text-xs hover:bg-slate-700">Close</button>}
        {closed && <button onClick={() => void setStatus('ai')} disabled={busy} className="h-8 px-3 rounded-full bg-slate-900/60 text-xs hover:bg-slate-700">Reopen</button>}
        <button onClick={() => setInfo((v) => !v)} aria-label="Chat details" aria-pressed={info} className={`w-8 h-8 rounded-full inline-flex items-center justify-center hover:bg-slate-700 ${info ? 'bg-slate-700' : ''}`}><Info className="w-4 h-4" /></button>
      </div>

      <div className="flex-1 min-h-0 relative">
        {/* Messages, like a WhatsApp chat */}
        <div className="absolute inset-0 overflow-y-auto px-3 py-3 space-y-1.5" style={{ backgroundColor: '#0b141a', backgroundImage: 'radial-gradient(rgba(255,255,255,.035) 1px, transparent 1px)', backgroundSize: '18px 18px' }} aria-label="Conversation">
          {msgs.length === 0 && <p className="text-sm text-slate-400 text-center py-10">No messages yet.</p>}
          {msgs.map((m, i) => {
            const mine = m.role === 'visitor'; // the visitor is on the right, our side (assistant and team) on the left
            const newDay = i === 0 || new Date(m.created_at).toDateString() !== new Date(msgs[i - 1].created_at).toDateString();
            return (
              <div key={m.id}>
                {newDay && <div className="flex justify-center my-2"><span className="text-[11px] rounded-lg bg-slate-800/90 text-slate-300 px-3 py-1">{dayLabel(m.created_at)}</span></div>}
                <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[84%] rounded-xl px-3 py-1.5 text-sm shadow-sm ${m.role === 'visitor' ? 'bg-slate-700/90 text-slate-100 rounded-tr-sm' : m.role === 'ai' ? `${HANDLER.ai.bubble} text-slate-100 rounded-tl-sm` : `${HANDLER.human.bubble} text-white rounded-tl-sm`}`}>
                    {m.role !== 'visitor' && <p className={`text-[11px] font-semibold mb-0.5 flex items-center gap-1.5 ${m.role === 'ai' ? 'text-teal-300' : 'text-indigo-100'}`}>{m.role === 'ai' ? <><span className="inline-flex items-center gap-1 rounded bg-teal-500/25 px-1.5 py-px text-[9px] tracking-wide"><Bot className="w-3 h-3" aria-hidden="true" />AI</span>Assistant</> : <><span className="inline-flex items-center gap-1 rounded bg-white/20 px-1.5 py-px text-[9px] tracking-wide"><UserCheck className="w-3 h-3" aria-hidden="true" />HUMAN</span>{m.agent_name || 'Team'}</>}</p>}
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    <p className="text-[10px] text-slate-300/60 text-right mt-0.5">{when(m.created_at)}{m.role === 'agent' && <CheckCheck className="w-3 h-3 inline ml-1 text-sky-300" aria-hidden="true" />}</p>
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={end} />
        </div>

        {/* Details drawer */}
        {info && (
          <div className="absolute inset-y-0 right-0 w-full sm:w-[340px] bg-slate-900 border-l border-slate-800 overflow-y-auto p-4 space-y-4 shadow-xl">
            <div className="flex items-center justify-between"><p className="font-medium text-sm">Chat details</p><button onClick={() => setInfo(false)} aria-label="Close details" className="w-8 h-8 rounded-full inline-flex items-center justify-center hover:bg-slate-800"><X className="w-4 h-4" /></button></div>
            <div className="text-center space-y-1"><div className="flex justify-center"><Avatar chat={chat} size="w-16 h-16" /></div><p className="font-medium">{label(chat)}</p><p className="text-xs text-slate-400">{[chat.visitor_contact, chat.page, `started ${when(chat.created_at)}`].filter(Boolean).join(' · ')}</p></div>
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Summary</p>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="rounded-full bg-slate-800 px-2 py-0.5">{sum.visitor} from visitor</span>
                <span className="rounded-full bg-slate-800 px-2 py-0.5">{sum.ai} from assistant</span>
                <span className="rounded-full bg-slate-800 px-2 py-0.5">{sum.team} from team</span>
                {sum.mins > 0 && <span className="rounded-full bg-slate-800 px-2 py-0.5">over {sum.mins} min</span>}
                {sum.unanswered && <span className="rounded-full bg-amber-500/20 text-amber-200 px-2 py-0.5">Needs your reply</span>}
                {sum.upset && <span className="rounded-full bg-rose-500/20 text-rose-200 px-2 py-0.5">May be upset</span>}
              </div>
              {chat.handoff_reason && chat.status !== 'ai' && <p className="text-xs text-amber-200">Why it came to you: {REASON[chat.handoff_reason]}</p>}
              {sum.topics.length > 0 && <p className="text-xs text-slate-300"><span className="text-slate-500">About: </span>{sum.topics.join(', ')}</p>}
              {sum.first && <p className="text-xs text-slate-300"><span className="text-slate-500">First question: </span>{sum.first.slice(0, 140)}</p>}
              {sum.last && sum.last.body !== sum.first && <p className="text-xs text-slate-300"><span className="text-slate-500">Latest: </span>{sum.last.body.slice(0, 140)}</p>}
            </div>
            <div className="space-y-1.5">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400"><UserRound className="w-3.5 h-3.5" />Save this person</p>
              <input className="input w-full" maxLength={60} placeholder="Name, e.g. Mary from Westlands" value={pName} onChange={(e) => { setPName(e.target.value); setPSaved(false); }} aria-label="Name" />
              <input className="input w-full" maxLength={80} placeholder="Phone or email (optional)" value={pContact} onChange={(e) => { setPContact(e.target.value); setPSaved(false); }} aria-label="Phone or email" />
              <button type="button" onClick={() => void savePerson()} disabled={!pName.trim() && !pContact.trim()} className="btn-chip disabled:opacity-40">{pSaved ? <><Check className="w-4 h-4" />Saved</> : 'Save person'}</button>
            </div>
            <div className="space-y-1.5">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-400"><StickyNote className="w-3.5 h-3.5" />Private note (only your team sees this)</label>
              <textarea className="input w-full min-h-[70px]" rows={3} maxLength={1000} placeholder="e.g. Called back on 0712…, will register tomorrow." value={note} onChange={(e) => { setNote(e.target.value); setNoteSaved(false); }} />
              <button type="button" onClick={() => void saveNote()} className="btn-chip">{noteSaved ? 'Saved' : 'Save note'}</button>
            </div>
            <div className="flex flex-wrap gap-2 border-t border-slate-800 pt-3">
              <button onClick={() => void copyAll()} className="btn-chip"><Clipboard className="w-4 h-4" />{copied ? 'Copied' : 'Copy the chat'}</button>
              <button onClick={() => void del()} className="btn-chip text-rose-300"><Trash2 className="w-4 h-4" />Delete</button>
            </div>
          </div>
        )}
      </div>

      {/* Composer */}
      {!closed ? (
        <div className="bg-slate-800/80 border-t border-slate-800 px-3 py-2 space-y-1.5">
          {chat.status === 'waiting' && <p className="text-[11px] text-amber-200">The assistant has stopped. This visitor is waiting for you.</p>}
          {quick && (
            <div className="flex flex-wrap gap-1.5" aria-label="Quick replies">
              {QUICK_REPLIES.map((q) => <button key={q} type="button" onClick={() => { setText(q); setQuick(false); }} className="text-[11px] px-2.5 py-1 rounded-full bg-slate-700 text-slate-200 hover:bg-slate-600 text-left max-w-[300px] truncate" title={q}>{q}</button>)}
            </div>
          )}
          {emoji && (
            <div className="flex flex-wrap gap-1 rounded-xl bg-slate-900 border border-slate-700 p-2" aria-label="Emoji">
              {EMOJIS.map((e) => <button key={e} type="button" onClick={() => addEmoji(e)} className="w-9 h-9 rounded-lg text-xl hover:bg-slate-700" aria-label={`Insert ${e}`}>{e}</button>)}
            </div>
          )}
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Headset className="w-3.5 h-3.5" aria-hidden="true" />
            {editName ? (
              <form onSubmit={(e) => { e.preventDefault(); void saveName(nameDraft); setEditName(false); }} className="flex items-center gap-1.5"><input autoFocus className="input py-0.5 px-2 text-xs w-40" maxLength={40} value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} aria-label="Your name on replies" /><button type="submit" className="btn-chip py-0.5">Save</button><button type="button" onClick={() => setEditName(false)} className="underline">Cancel</button></form>
            ) : (
              <>Replying as <span className="text-slate-200 font-medium">{name || 'the team'}</span> · customers see a Human tag<button type="button" onClick={() => { setNameDraft(name); setEditName(true); }} className="inline-flex items-center gap-1 underline ml-1" aria-label="Change the name shown on replies"><Pencil className="w-3 h-3" />Change</button></>
            )}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); void reply(); }} className="flex items-end gap-2">
            <button type="button" onClick={() => setQuick((v) => !v)} aria-label="Quick replies" aria-pressed={quick} className={`w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0 hover:bg-slate-700 ${quick ? 'bg-slate-700' : ''}`}><Zap className="w-5 h-5" /></button>
            <button type="button" onClick={() => setEmoji((v) => !v)} aria-label="Emoji" aria-pressed={emoji} className={`w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0 hover:bg-slate-700 ${emoji ? 'bg-slate-700' : ''}`}><Smile className="w-5 h-5" /></button>
            <textarea ref={taRef} className="flex-1 rounded-2xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm min-h-[42px] max-h-32 resize-none focus:outline-none focus:border-emerald-500" rows={1} maxLength={2000} placeholder={`Reply as ${name || 'the team'}…`} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void reply(); } }} aria-label="Write a reply" />
            <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="w-10 h-10 rounded-full bg-emerald-600 text-white inline-flex items-center justify-center shrink-0 disabled:opacity-40 hover:bg-emerald-500"><Send className="w-5 h-5" /></button>
          </form>
          {err && <p className="text-xs text-rose-300" role="alert">{err}</p>}
        </div>
      ) : <div className="bg-slate-800/80 border-t border-slate-800 px-3 py-3 text-center text-xs text-slate-400">This chat is done. Tap Reopen to write again.</div>}
    </div>
  );
}
