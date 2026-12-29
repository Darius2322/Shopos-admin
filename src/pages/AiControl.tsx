import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Bot, ChevronLeft, Clipboard, Hand, Loader2, MessageSquare, Power, RefreshCw, Send, StickyNote, Trash2, UserRound, Zap } from 'lucide-react';
import { Card } from '../components/ui';
import { chime, soundOn } from '../lib/badges';

interface Settings { enabled: boolean; handoff_enabled: boolean; greeting: string; paused_message: string; handoff_message: string; extra_rules: string; extra_knowledge: string; keep_days: number }
interface Chat { id: string; status: 'ai' | 'waiting' | 'human' | 'closed'; visitor_name: string | null; visitor_contact: string | null; page: string | null; created_at: string; last_message_at: string; admin_unread: boolean; handled_by: string | null; handoff_reason: 'asked_for_person' | 'ai_unsure' | 'visitor_button' | null; admin_note: string | null }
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
  return (
    <div className={`${view === 'chats' ? 'max-w-6xl' : 'max-w-4xl'} space-y-4`}>
      <div>
        <h2 className="font-display text-lg font-semibold">{view === 'chats' ? 'Conversations' : 'Assistant settings'}</h2>
        <p className="text-xs text-slate-400">The assistant on the ShopOS website. It only answers about ShopOS and can never see a shop or an account.</p>
      </div>
      {view === 'chats' ? <Chats supabase={supabase} onWaiting={() => undefined} /> : <SettingsForm supabase={supabase} />}
    </div>
  );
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
  const fetchIt = useCallback(async () => { setFailed(false); const { data, error } = await supabase.from('site_ai_settings').select('*').eq('id', 1).maybeSingle(); if (error || !data) setFailed(true); else setS(data as Settings); }, [supabase]);
  useEffect(() => { void fetchIt(); }, [fetchIt]);
  if (failed) return <Card className="py-8 text-center text-sm text-slate-400">Could not load the settings. <button onClick={() => void fetchIt()} className="underline text-ink ml-1">Try again</button></Card>;
  if (!s) return <Card className="py-8 text-center text-sm text-slate-400"><Loader2 className="w-4 h-4 animate-spin inline mr-2" />Loading…</Card>;
  const patch = (p: Partial<Settings>) => { setS({ ...s, ...p }); setMsg(null); };
  async function save() {
    if (!s) return;
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc('admin_ai_site_set', { p_enabled: s.enabled, p_handoff_enabled: s.handoff_enabled, p_greeting: s.greeting, p_paused_message: s.paused_message, p_handoff_message: s.handoff_message, p_extra_rules: s.extra_rules, p_extra_knowledge: s.extra_knowledge, p_keep_days: s.keep_days });
    setBusy(false);
    setMsg(error ? { ok: false, text: 'Could not save. Check your connection and try again.' } : { ok: true, text: 'Saved. The website uses the new settings within a minute.' });
  }
  return (
    <div className="space-y-3">
      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-3"><div><p className="text-sm font-medium">Assistant is on</p><p className="text-xs text-slate-400">Off: the chat bubble still opens but shows the resting message below and does not answer.</p></div><Switch on={s.enabled} label="Assistant is on" onChange={() => patch({ enabled: !s.enabled })} /></div>
        <div className="flex items-center justify-between gap-3 border-t border-slate-800 pt-3"><div><p className="text-sm font-medium">Allow talking to a person</p><p className="text-xs text-slate-400">Visitors can ask for the team, and the assistant offers it when it cannot help.</p></div><Switch on={s.handoff_enabled} label="Allow talking to a person" onChange={() => patch({ handoff_enabled: !s.handoff_enabled })} /></div>
      </Card>
      <Card className="space-y-3">
        <p className="font-medium text-sm">What visitors read</p>
        <label className="block text-xs text-slate-400">First message<textarea className="input mt-1 min-h-[64px]" maxLength={400} value={s.greeting} onChange={(e) => patch({ greeting: e.target.value })} /></label>
        <label className="block text-xs text-slate-400">When the assistant is off<textarea className="input mt-1 min-h-[56px]" maxLength={300} value={s.paused_message} onChange={(e) => patch({ paused_message: e.target.value })} /></label>
        <label className="block text-xs text-slate-400">When a chat is passed to the team<textarea className="input mt-1 min-h-[56px]" maxLength={300} value={s.handoff_message} onChange={(e) => patch({ handoff_message: e.target.value })} /></label>
      </Card>
      <Card className="space-y-3">
        <p className="font-medium text-sm">Teach and guide it</p>
        <p className="text-xs text-slate-400">Rules tell it how to behave. Information tells it facts about ShopOS. Tap an idea to add it, then edit it as you like.</p>
        <div className="flex flex-wrap gap-1.5">{RULE_IDEAS.map((r) => <button key={r} type="button" onClick={() => patch({ extra_rules: (s.extra_rules ? s.extra_rules.trimEnd() + '\n' : '') + '- ' + r })} disabled={s.extra_rules.includes(r)} className="text-[11px] px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40 text-left">+ {r}</button>)}</div>
        <label className="block text-xs text-slate-400">Extra rules (how to behave, what never to say)<textarea className="input mt-1 min-h-[88px]" maxLength={2000} placeholder="e.g. Always mention the free trial when asked about price." value={s.extra_rules} onChange={(e) => patch({ extra_rules: e.target.value })} /></label>
        <div className="flex flex-wrap gap-1.5">{KNOWLEDGE_IDEAS.map((r) => <button key={r} type="button" onClick={() => patch({ extra_knowledge: (s.extra_knowledge ? s.extra_knowledge.trimEnd() + '\n' : '') + '- ' + r })} disabled={s.extra_knowledge.includes(r)} className="text-[11px] px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40 text-left">+ {r}</button>)}</div>
        <label className="block text-xs text-slate-400">Extra information (offers, hours, new features)<textarea className="input mt-1 min-h-[110px]" maxLength={4000} placeholder="e.g. Our office is open Monday to Saturday, 8am to 6pm." value={s.extra_knowledge} onChange={(e) => patch({ extra_knowledge: e.target.value })} /></label>
        <p className="text-[11px] text-slate-500">Prices, packages and contact details are read live from the platform, so you do not need to type those.</p>
      </Card>
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <label className="text-xs text-slate-400">Keep saved chats for <input type="number" min={7} max={365} className="input inline-block w-20 mx-1 py-1" value={s.keep_days} onChange={(e) => patch({ keep_days: Number(e.target.value) || 90 })} /> days, then delete them</label>
        <div className="flex items-center gap-3">{msg && <span className={`text-xs ${msg.ok ? 'text-emerald-300' : 'text-rose-300'}`} role="status">{msg.text}</span>}<button onClick={() => void save()} disabled={busy} className="btn-primary">{busy ? 'Saving…' : 'Save settings'}</button></div>
      </Card>
    </div>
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

function Chats({ supabase, onWaiting }: { supabase: SupabaseClient; onWaiting: (n: number) => void }) {
  const [filter, setFilter] = useState<'all' | Chat['status']>('all');
  const [chats, setChats] = useState<Chat[]>([]);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<Chat | null>(null);
  const [aiOn, setAiOn] = useState<boolean | null>(null);
  const [toggling, setToggling] = useState(false);
  const seenWaiting = useRef<Set<string> | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('site_chats').select('*').order('last_message_at', { ascending: false }).limit(200);
    if (error) { setFailed(true); setBusy(false); return; }
    setFailed(false);
    const list = (data ?? []) as Chat[];
    const waitingNow = list.filter((c) => c.status === 'waiting');
    // A short chime when a new chat starts waiting for a person.
    if (seenWaiting.current && waitingNow.some((c) => !seenWaiting.current!.has(c.id)) && soundOn()) chime();
    seenWaiting.current = new Set(waitingNow.map((c) => c.id));
    setChats(list); setBusy(false); onWaiting(waitingNow.length);
    setOpen((o) => (o ? list.find((c) => c.id === o.id) ?? o : o));
  }, [supabase, onWaiting]);
  useEffect(() => { void load(); const t = window.setInterval(() => void load(), 8000); return () => window.clearInterval(t); }, [load]);
  useEffect(() => { void (async () => { const { data } = await supabase.from('site_ai_settings').select('enabled').eq('id', 1).maybeSingle(); if (data) setAiOn(!!data.enabled); })(); }, [supabase]);

  /** Switch the assistant off or on for the whole website (every chat). */
  async function toggleAi() {
    if (aiOn === null || toggling) return;
    setToggling(true);
    const { data } = await supabase.from('site_ai_settings').select('*').eq('id', 1).maybeSingle();
    if (data) {
      const d = data as Settings;
      const { error } = await supabase.rpc('admin_ai_site_set', { p_enabled: !aiOn, p_handoff_enabled: d.handoff_enabled, p_greeting: d.greeting, p_paused_message: d.paused_message, p_handoff_message: d.handoff_message, p_extra_rules: d.extra_rules, p_extra_knowledge: d.extra_knowledge, p_keep_days: d.keep_days });
      if (!error) setAiOn(!aiOn);
    }
    setToggling(false);
  }

  const shown = useMemo(() => chats.filter((c) => filter === 'all' || c.status === filter), [chats, filter]);
  const today = chats.filter((c) => new Date(c.created_at).toDateString() === new Date().toDateString()).length;
  const count = (st: Chat['status']) => chats.filter((c) => c.status === st).length;
  const stats: [string, number, string][] = [['Waiting for you', count('waiting'), 'text-amber-300'], ['With our team', count('human'), 'text-sky-300'], ['Assistant only', count('ai'), 'text-emerald-300'], ['Started today', today, 'text-slate-200']];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {stats.map(([label, n, tone]) => <div key={label} className="card p-3"><div className={`font-display text-2xl font-semibold ${tone}`}>{n}</div><div className="text-[11px] text-slate-400">{label}</div></div>)}
      </div>
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><p className="text-sm font-medium">Assistant answers on the website: {aiOn === null ? '…' : aiOn ? 'On' : 'Off'}</p><p className="text-xs text-slate-400">Off stops it answering every visitor and shows them your resting message. A chat you take over stays with you either way.</p></div>
        <button onClick={() => void toggleAi()} disabled={aiOn === null || toggling} className={aiOn ? 'btn-chip text-rose-300' : 'btn-primary'}><Power className="w-4 h-4" />{aiOn ? 'Switch the assistant off' : 'Switch the assistant on'}</button>
      </Card>
      <div className="lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-4 lg:items-start">
        <div className={`space-y-3 ${open ? 'hidden lg:block' : ''}`}>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'waiting', 'human', 'ai', 'closed'] as const).map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={`px-3 h-8 rounded-full text-xs ${filter === f ? 'bg-field-600 text-paper font-medium' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>{f === 'all' ? 'All' : STATUS[f].label}{f !== 'all' && count(f) ? ` · ${count(f)}` : ''}</button>
            ))}
            <button onClick={() => void load()} aria-label="Refresh" className="ml-auto w-9 h-9 rounded-full inline-flex items-center justify-center hover:bg-slate-800"><RefreshCw className="w-4 h-4" /></button>
          </div>
          {busy && <Card className="py-8 text-center text-sm text-slate-400"><Loader2 className="w-4 h-4 animate-spin inline mr-2" />Loading…</Card>}
          {failed && !busy && <Card className="py-6 text-center text-sm text-slate-400">Could not load the conversations. <button onClick={() => void load()} className="underline text-ink ml-1">Try again</button></Card>}
          {!busy && !failed && shown.length === 0 && <Card className="py-8 text-center text-sm text-slate-400">No conversations here yet.</Card>}
          <div className="space-y-2">
            {shown.map((c) => (
              <button key={c.id} onClick={() => setOpen(c)} className={`w-full text-left card p-3 hover:bg-slate-800 flex items-center gap-3 ${open?.id === c.id ? 'ring-1 ring-field-600' : ''}`}>
                <span className="w-9 h-9 rounded-full bg-slate-700 grid place-items-center shrink-0"><UserRound className="w-4 h-4" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2"><span className="font-medium text-sm truncate">{c.visitor_name || 'Website visitor'}</span>{c.admin_unread && <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" aria-label="New message" />}</span>
                  <span className="block text-xs text-slate-400 truncate">{c.status === 'waiting' && c.handoff_reason ? REASON[c.handoff_reason] : [c.visitor_contact, c.page, c.handled_by && `with ${c.handled_by}`].filter(Boolean).join(' · ') || 'No contact left'}</span>
                </span>
                <span className="flex flex-col items-end gap-1 shrink-0"><span className={`text-[11px] rounded-full px-2 py-0.5 ${STATUS[c.status].tone}`}>{STATUS[c.status].label}</span><span className="text-[11px] text-slate-500">{c.status === 'waiting' ? `waiting ${ago(c.last_message_at)}` : when(c.last_message_at)}</span></span>
              </button>
            ))}
          </div>
        </div>
        <div className={open ? '' : 'hidden lg:block'}>
          {open ? <Thread key={open.id} supabase={supabase} chat={open} onBack={() => { setOpen(null); void load(); }} onChanged={load} /> : <Card className="py-16 text-center text-sm text-slate-400">Pick a conversation to read it and reply.</Card>}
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
  const [name, setName] = useState(() => { try { return localStorage.getItem('shopos.admin.agentname') ?? ''; } catch { return ''; } });
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (name) return;
    void (async () => { const { data } = await supabase.auth.getUser(); const u = data.user; const n = String(u?.user_metadata?.full_name ?? u?.user_metadata?.name ?? (u?.email ?? '').split('@')[0] ?? ''); if (n) setName(n.slice(0, 40)); })();
  }, [supabase, name]);

  const load = useCallback(async () => {
    const { data } = await supabase.from('site_chat_messages').select('id,role,body,agent_name,created_at').eq('chat_id', chat.id).order('id').limit(300);
    setMsgs((data ?? []) as Msg[]);
  }, [supabase, chat.id]);
  useEffect(() => { void load(); void supabase.rpc('admin_site_chat_read', { p_chat: chat.id }); const t = window.setInterval(() => void load(), 5000); return () => window.clearInterval(t); }, [load, supabase, chat.id]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);

  async function reply(override?: string) {
    const t = (override ?? text).trim(); if (!t || busy) return;
    setBusy(true); setErr(null);
    try { localStorage.setItem('shopos.admin.agentname', name); } catch { /* ignore */ }
    const { error } = await supabase.rpc('admin_site_chat_reply', { p_chat: chat.id, p_text: t, p_agent_name: name });
    setBusy(false);
    if (error) { setErr(/closed/i.test(error.message) ? 'This chat is closed.' : 'Could not send. Try again.'); return; }
    setText(''); await load(); await onChanged();
  }
  async function setStatus(s: 'ai' | 'human' | 'closed') { setBusy(true); await supabase.rpc('admin_site_chat_status', { p_chat: chat.id, p_status: s }); setBusy(false); await onChanged(); }
  async function del() { if (!window.confirm('Delete this whole conversation? This cannot be undone.')) return; await supabase.rpc('admin_site_chat_delete', { p_chat: chat.id }); await onChanged(); onBack(); }
  async function saveNote() { await supabase.rpc('admin_site_chat_note', { p_chat: chat.id, p_note: note }); setNoteSaved(true); window.setTimeout(() => setNoteSaved(false), 2000); }
  async function copyAll() {
    const lines = msgs.map((m) => `[${new Date(m.created_at).toLocaleString('en-KE')}] ${m.role === 'visitor' ? 'Visitor' : m.role === 'ai' ? 'Assistant' : m.agent_name || 'Team'}: ${m.body}`).join('\n');
    try { await navigator.clipboard.writeText(lines); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ }
  }

  const closed = chat.status === 'closed';
  const sum = useMemo(() => summarise(chat, msgs), [chat, msgs]);
  return (
    <div className="space-y-3">
      <button onClick={onBack} className="lg:hidden inline-flex items-center gap-1 text-sm text-slate-400 hover:text-ink"><ChevronLeft className="w-4 h-4" />All conversations</button>
      <Card className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display font-semibold">{chat.visitor_name || 'Website visitor'}</h3>
            <p className="text-xs text-slate-400">{[chat.visitor_contact, chat.page, `started ${when(chat.created_at)}`].filter(Boolean).join(' · ')}</p>
            {chat.handoff_reason && chat.status !== 'ai' && <p className="text-xs text-amber-200 mt-1">Why it came to you: {REASON[chat.handoff_reason]}</p>}
          </div>
          <span className={`text-[11px] rounded-full px-2 py-0.5 ${STATUS[chat.status].tone}`}>{STATUS[chat.status].label}</span>
        </div>

        <div className="rounded-lg border border-slate-700 bg-slate-900/40 p-3 space-y-2" aria-label="Summary">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Summary</p>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            <span className="rounded-full bg-slate-800 px-2 py-0.5">{sum.visitor} from visitor</span>
            <span className="rounded-full bg-slate-800 px-2 py-0.5">{sum.ai} from assistant</span>
            <span className="rounded-full bg-slate-800 px-2 py-0.5">{sum.team} from team</span>
            {sum.mins > 0 && <span className="rounded-full bg-slate-800 px-2 py-0.5">over {sum.mins} min</span>}
            {sum.unanswered && <span className="rounded-full bg-amber-500/20 text-amber-200 px-2 py-0.5">Needs your reply</span>}
            {sum.upset && <span className="rounded-full bg-rose-500/20 text-rose-200 px-2 py-0.5">Visitor may be upset</span>}
          </div>
          {sum.topics.length > 0 && <p className="text-xs text-slate-300"><span className="text-slate-500">About: </span>{sum.topics.join(', ')}</p>}
          {sum.first && <p className="text-xs text-slate-300"><span className="text-slate-500">First question: </span>{sum.first.slice(0, 140)}</p>}
          {sum.last && sum.last.body !== sum.first && <p className="text-xs text-slate-300"><span className="text-slate-500">Latest: </span>{sum.last.body.slice(0, 140)}</p>}
        </div>

        <div className="h-[48vh] lg:h-[52vh] overflow-y-auto space-y-3 rounded-lg bg-paper p-3" aria-label="Conversation">
          {msgs.length === 0 && <p className="text-sm text-slate-500 text-center py-6">No messages yet.</p>}
          {msgs.map((m) => {
            const mine = m.role !== 'visitor';
            return (
              <div key={m.id} className={`flex gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
                <span className={`w-7 h-7 rounded-full grid place-items-center shrink-0 ${m.role === 'visitor' ? 'bg-slate-700' : m.role === 'ai' ? 'bg-emerald-600/30 text-emerald-200' : 'bg-field-600 text-paper'}`} aria-hidden="true">{m.role === 'visitor' ? <UserRound className="w-3.5 h-3.5" /> : m.role === 'ai' ? <Bot className="w-3.5 h-3.5" /> : <Hand className="w-3.5 h-3.5" />}</span>
                <div className={`flex flex-col max-w-[82%] ${mine ? 'items-end' : 'items-start'}`}>
                  <span className="text-[10px] text-slate-500 mb-0.5 px-1">{m.role === 'visitor' ? 'Visitor asked' : m.role === 'ai' ? 'Assistant replied' : `${m.agent_name || 'Team'} replied`} · {when(m.created_at)}</span>
                  <div className={`rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap break-words ${m.role === 'visitor' ? 'bg-slate-700 rounded-tl-sm' : m.role === 'ai' ? 'bg-slate-800 border border-slate-700 rounded-tr-sm' : 'bg-field-600 text-paper rounded-tr-sm'}`}>{m.body}</div>
                </div>
              </div>
            );
          })}
          <div ref={end} />
        </div>

        {!closed && chat.status !== 'human' && (
          <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-amber-100">{chat.status === 'waiting' ? 'The assistant has stopped answering this chat. It is waiting for you.' : 'The assistant is answering this chat.'}</p>
            <button onClick={() => void setStatus('human')} disabled={busy} className="btn-primary inline-flex items-center gap-1.5"><Hand className="w-4 h-4" />{chat.status === 'waiting' ? 'Take over' : 'Take over and stop the assistant'}</button>
          </div>
        )}
        {!closed && chat.status === 'human' && (
          <div className="rounded-lg bg-sky-500/10 border border-sky-500/30 p-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-sky-100">You have this chat. The assistant will stay quiet until you hand it back.</p>
            <button onClick={() => void setStatus('ai')} disabled={busy} className="btn-chip"><Bot className="w-4 h-4" />Hand back to the assistant</button>
          </div>
        )}

        {!closed && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5" aria-label="Quick replies">
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500"><Zap className="w-3 h-3" />Quick replies</span>
              {QUICK_REPLIES.map((q) => <button key={q} type="button" onClick={() => setText(q)} className="text-[11px] px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 hover:bg-slate-700 text-left max-w-[260px] truncate" title={q}>{q}</button>)}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400"><span>Replying as</span><input className="input !w-40 py-1" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} aria-label="Your name shown to the visitor" /><span>(the visitor sees this name)</span></div>
            <form onSubmit={(e) => { e.preventDefault(); void reply(); }} className="flex items-end gap-2">
              <textarea className="input flex-1 min-h-[44px]" rows={2} maxLength={2000} placeholder="Write a reply. Enter sends, Shift+Enter adds a line. The assistant stops answering once you reply." value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void reply(); } }} />
              <button type="submit" disabled={busy || !text.trim()} className="btn-primary h-11 inline-flex items-center gap-1.5"><Send className="w-4 h-4" />Send</button>
            </form>
            {err && <p className="text-xs text-rose-300" role="alert">{err}</p>}
          </div>
        )}

        <div className="space-y-1.5">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-400"><StickyNote className="w-3.5 h-3.5" />Private note (only your team sees this)</label>
          <div className="flex items-start gap-2">
            <textarea className="input flex-1 min-h-[44px]" rows={2} maxLength={1000} placeholder="e.g. Called back on 0712…, will register tomorrow." value={note} onChange={(e) => { setNote(e.target.value); setNoteSaved(false); }} />
            <button type="button" onClick={() => void saveNote()} className="btn-chip">{noteSaved ? 'Saved' : 'Save note'}</button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-slate-800 pt-3">
          {chat.status === 'ai' && !closed && <button onClick={() => void setStatus('human')} disabled={busy} className="btn-chip"><Hand className="w-4 h-4" />Take over</button>}
          {!closed && <button onClick={() => void setStatus('closed')} disabled={busy} className="btn-chip">Mark as done</button>}
          {closed && <button onClick={() => void setStatus('ai')} disabled={busy} className="btn-chip"><Bot className="w-4 h-4" />Reopen with the assistant</button>}
          <button onClick={() => void copyAll()} className="btn-chip"><Clipboard className="w-4 h-4" />{copied ? 'Copied' : 'Copy the chat'}</button>
          <button onClick={() => void del()} className="btn-chip text-rose-300"><Trash2 className="w-4 h-4" />Delete</button>
        </div>
      </Card>
    </div>
  );
}
