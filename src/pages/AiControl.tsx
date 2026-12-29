import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Bot, ChevronLeft, CheckCheck, Clipboard, Hand, Info, Loader2, MessageSquare, Power, RefreshCw, Send, StickyNote, Trash2, UserRound, X, Zap } from 'lucide-react';
import { Card } from '../components/ui';
import { chime, soundOn, toast } from '../lib/badges';

interface Settings { enabled: boolean; handoff_enabled: boolean; greeting: string; paused_message: string; handoff_message: string; extra_rules: string; extra_knowledge: string; keep_days: number }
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

const label = (c: Pick<Chat, 'visitor_name' | 'visitor_no'>) => (c.visitor_name ? c.visitor_name : `Visitor ${c.visitor_no ?? ''}`.trim());
const HUES = [152, 200, 262, 24, 330, 48, 180, 292];
const hue = (n: number | null) => HUES[((n ?? 0) % HUES.length + HUES.length) % HUES.length];
function Avatar({ chat, size = 'w-11 h-11' }: { chat: Pick<Chat, 'visitor_no' | 'visitor_name'>; size?: string }) {
  return <span className={`${size} rounded-full grid place-items-center shrink-0 text-sm font-semibold text-white`} style={{ background: `hsl(${hue(chat.visitor_no)} 45% 38%)` }} aria-hidden="true">{chat.visitor_name ? chat.visitor_name.trim().charAt(0).toUpperCase() : `#${chat.visitor_no ?? ''}`}</span>;
}
const dayLabel = (iso: string) => { const d = new Date(iso); const t = new Date(); const y = new Date(Date.now() - 86400000); if (d.toDateString() === t.toDateString()) return 'Today'; if (d.toDateString() === y.toDateString()) return 'Yesterday'; return d.toLocaleDateString('en-KE', { weekday: 'long', day: 'numeric', month: 'long' }); };

function Chats({ supabase, onWaiting }: { supabase: SupabaseClient; onWaiting: (n: number) => void }) {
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

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('site_chats').select('*').order('last_message_at', { ascending: false }).limit(200);
    if (error) { setFailed(true); setBusy(false); return; }
    setFailed(false);
    const list = (data ?? []) as Chat[];
    const waitingNow = list.filter((c) => c.status === 'waiting');
    // A short chime when a new chat starts waiting for a person.
    const fresh = seenWaiting.current ? waitingNow.filter((c) => !seenWaiting.current!.has(c.id)) : [];
    if (fresh.length) {
      const text = `🙋 ${label(fresh[0])} needs a person${fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ''}`;
      toast(text);
      if (soundOn()) chime([[659, 0], [784, 0.14], [988, 0.28], [1319, 0.42]]);
      try { navigator.vibrate?.([250, 100, 250]); } catch { /* ignore */ }
      try { if (document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification('ShopOS Admin', { body: text.replace('🙋 ', '') }); } catch { /* ignore */ }
    }
    seenWaiting.current = new Set(waitingNow.map((c) => c.id));
    setChats(list); setBusy(false); onWaiting(waitingNow.length); setUpdated(new Date());
    setOpen((o) => (o ? list.find((c) => c.id === o.id) ?? o : o));
  }, [supabase, onWaiting]);
  useEffect(() => { void load(); const t = window.setInterval(() => void load(), 6000); return () => window.clearInterval(t); }, [load]);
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
      if (!error) { setAiOn(!aiOn); toast(!aiOn ? '🤖 Assistant is ON. It will answer visitors on the website.' : '😴 Assistant is OFF. Visitors see your resting message.'); }
    }
    setToggling(false);
  }

  const shown = useMemo(() => chats.filter((c) => filter === 'all' || c.status === filter), [chats, filter]);
  const count = (st: Chat['status']) => chats.filter((c) => c.status === st).length;
  const unread = chats.filter((c) => c.admin_unread).length;
  const tabs: ['all' | Chat['status'], string, number][] = [['all', 'All', chats.length], ['waiting', 'Waiting', count('waiting')], ['human', 'With team', count('human')], ['ai', 'Assistant', count('ai')], ['closed', 'Done', count('closed')]];

  const today = chats.filter((c) => new Date(c.created_at).toDateString() === new Date().toDateString()).length;
  const stats: [string, string, number, string][] = [['💬', 'Chats today', today, 'text-slate-100'], ['🙋', 'Waiting for you', count('waiting'), 'text-amber-300'], ['🧑‍💼', 'With our team', count('human'), 'text-sky-300'], ['🤖', 'Handled by the assistant', count('ai'), 'text-emerald-300']];
  return (
    <div className="space-y-3">
      <div className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${aiOn === false ? 'border-rose-500/40 bg-rose-500/10' : 'border-emerald-500/40 bg-emerald-500/10'}`}>
        <div className="flex items-center gap-3 min-w-0">
          <span className="relative flex w-3 h-3 shrink-0" aria-hidden="true"><span className={`absolute inset-0 rounded-full animate-ping opacity-60 ${aiOn === false ? 'bg-rose-400' : 'bg-emerald-400'}`} /><span className={`relative w-3 h-3 rounded-full ${aiOn === false ? 'bg-rose-400' : 'bg-emerald-400'}`} /></span>
          <div className="min-w-0">
            <p className="font-medium text-sm">{aiOn === null ? 'Checking the assistant…' : aiOn ? '🤖 The assistant is ON and answering visitors' : '😴 The assistant is OFF. Visitors see your resting message'}</p>
            <p className="text-[11px] text-slate-400">Live{updated ? ` · updated ${updated.toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : ''} · refreshes by itself every few seconds</p>
          </div>
        </div>
        <button onClick={() => void toggleAi()} disabled={aiOn === null || toggling} role="switch" aria-checked={!!aiOn} aria-label="Assistant on the website" className="inline-flex items-center gap-2.5 h-10 pl-4 pr-2 rounded-full bg-slate-900/70 text-sm font-medium">
          {aiOn ? 'ON' : 'OFF'}
          <span className={`w-12 h-7 rounded-full relative transition-colors ${aiOn ? 'bg-emerald-500' : 'bg-slate-600'}`}><span className={`absolute top-1 w-5 h-5 rounded-full bg-white transition-all ${aiOn ? 'left-6' : 'left-1'}`} /></span>
        </button>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {stats.map(([emoji, name, n, tone]) => <div key={name} className="card p-3 flex items-center gap-3"><span className="text-2xl" aria-hidden="true">{emoji}</span><div><div className={`font-display text-xl font-semibold leading-none ${tone}`}>{n}</div><div className="text-[11px] text-slate-400 mt-1">{name}</div></div></div>)}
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
            <button key={c.id} onClick={() => setOpen(c)} className={`w-full text-left px-3 py-2.5 flex items-center gap-3 border-b border-slate-800/70 hover:bg-slate-800/60 ${open?.id === c.id ? 'bg-slate-800' : ''}`}>
              <Avatar chat={c} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2"><span className={`text-sm truncate ${c.admin_unread ? 'font-semibold' : 'font-medium'}`}>{label(c)}</span><span className={`text-[11px] shrink-0 ${c.admin_unread ? 'text-emerald-400' : 'text-slate-500'}`}>{when(c.last_message_at)}</span></span>
                <span className="flex items-center justify-between gap-2 mt-0.5">
                  <span className="text-xs text-slate-400 truncate">{c.last_role === 'agent' && <CheckCheck className="w-3.5 h-3.5 inline mr-1 text-sky-400" aria-hidden="true" />}{c.last_role === 'ai' ? 'Assistant: ' : ''}{c.last_preview || 'No messages yet'}</span>
                  {c.admin_unread ? <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-white text-[10px] font-semibold grid place-items-center shrink-0" aria-label="Unread">●</span> : null}
                </span>
                {c.status !== 'ai' && <span className={`inline-block mt-1 text-[10px] rounded-full px-2 py-0.5 ${STATUS[c.status].tone}`}>{c.status === 'waiting' ? `Waiting ${ago(c.last_message_at)}${c.handoff_reason ? ` · ${REASON[c.handoff_reason]}` : ''}` : STATUS[c.status].label}</span>}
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
  useEffect(() => { void load(); void supabase.rpc('admin_site_chat_read', { p_chat: chat.id }); const t = window.setInterval(() => void load(), 4000); return () => window.clearInterval(t); }, [load, supabase, chat.id]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);

  async function reply(override?: string) {
    const t = (override ?? text).trim(); if (!t || busy) return;
    setBusy(true); setErr(null);
    try { localStorage.setItem('shopos.admin.agentname', name); } catch { /* ignore */ }
    const { error } = await supabase.rpc('admin_site_chat_reply', { p_chat: chat.id, p_text: t, p_agent_name: name });
    setBusy(false);
    if (error) { setErr(/closed/i.test(error.message) ? 'This chat is closed.' : 'Could not send. Try again.'); return; }
    setText(''); setQuick(false); await load(); await onChanged();
  }
  async function setStatus(st: 'ai' | 'human' | 'closed') { setBusy(true); const { error } = await supabase.rpc('admin_site_chat_status', { p_chat: chat.id, p_status: st }); setBusy(false); if (!error) toast(st === 'ai' ? '🤖 AI is answering this chat again' : st === 'human' ? '🙋 AI is off for this chat. You are answering.' : '✅ Chat marked as done'); await onChanged(); }
  async function del() { if (!window.confirm('Delete this whole chat? This cannot be undone.')) return; await supabase.rpc('admin_site_chat_delete', { p_chat: chat.id }); await onChanged(); onBack(); }
  async function saveNote() { await supabase.rpc('admin_site_chat_note', { p_chat: chat.id, p_note: note }); setNoteSaved(true); window.setTimeout(() => setNoteSaved(false), 2000); }
  async function copyAll() {
    const lines = msgs.map((m) => `[${new Date(m.created_at).toLocaleString('en-KE')}] ${m.role === 'visitor' ? label(chat) : m.role === 'ai' ? 'Assistant' : m.agent_name || 'Team'}: ${m.body}`).join('\n');
    try { await navigator.clipboard.writeText(lines); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ }
  }

  const closed = chat.status === 'closed';
  const aiAnswering = chat.status === 'ai';
  const sum = useMemo(() => summarise(chat, msgs), [chat, msgs]);
  const subtitle = closed ? 'Done' : chat.status === 'waiting' ? `Waiting for you${chat.handoff_reason ? ` · ${REASON[chat.handoff_reason]}` : ''}` : chat.status === 'human' ? `With ${chat.handled_by || 'our team'}` : 'The assistant is answering';
  return (
    <div className="flex flex-col h-[78vh] lg:h-full min-h-0">
      {/* Top bar */}
      <div className="flex items-center gap-2 px-3 py-2 bg-slate-800/80 border-b border-slate-800">
        <button onClick={onBack} className="lg:hidden w-8 h-8 rounded-full inline-flex items-center justify-center hover:bg-slate-700" aria-label="Back to chats"><ChevronLeft className="w-5 h-5" /></button>
        <Avatar chat={chat} size="w-9 h-9" />
        <div className="min-w-0 flex-1"><p className="text-sm font-medium truncate">{label(chat)}</p><p className={`text-[11px] truncate ${chat.status === 'waiting' ? 'text-amber-300' : 'text-slate-400'}`}>{subtitle}</p></div>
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
            const mine = m.role !== 'visitor';
            const newDay = i === 0 || new Date(m.created_at).toDateString() !== new Date(msgs[i - 1].created_at).toDateString();
            return (
              <div key={m.id}>
                {newDay && <div className="flex justify-center my-2"><span className="text-[11px] rounded-lg bg-slate-800/90 text-slate-300 px-3 py-1">{dayLabel(m.created_at)}</span></div>}
                <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[84%] rounded-xl px-3 py-1.5 text-sm shadow-sm ${m.role === 'visitor' ? 'bg-[#202c33] text-slate-100 rounded-tl-sm' : m.role === 'ai' ? 'bg-[#1f3d3a] text-slate-100 rounded-tr-sm' : 'bg-[#005c4b] text-white rounded-tr-sm'}`}>
                    {m.role !== 'visitor' && <p className={`text-[11px] font-semibold mb-0.5 ${m.role === 'ai' ? 'text-teal-300' : 'text-emerald-200'}`}>{m.role === 'ai' ? 'Assistant' : m.agent_name || 'Team'}</p>}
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
          <form onSubmit={(e) => { e.preventDefault(); void reply(); }} className="flex items-end gap-2">
            <button type="button" onClick={() => setQuick((v) => !v)} aria-label="Quick replies" aria-pressed={quick} className={`w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0 hover:bg-slate-700 ${quick ? 'bg-slate-700' : ''}`}><Zap className="w-5 h-5" /></button>
            <textarea className="flex-1 rounded-2xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm min-h-[42px] max-h-32 resize-none focus:outline-none focus:border-emerald-500" rows={1} maxLength={2000} placeholder={`Reply as ${name || 'the team'}…`} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void reply(); } }} aria-label="Write a reply" />
            <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="w-10 h-10 rounded-full bg-emerald-600 text-white inline-flex items-center justify-center shrink-0 disabled:opacity-40 hover:bg-emerald-500"><Send className="w-5 h-5" /></button>
          </form>
          {err && <p className="text-xs text-rose-300" role="alert">{err}</p>}
        </div>
      ) : <div className="bg-slate-800/80 border-t border-slate-800 px-3 py-3 text-center text-xs text-slate-400">This chat is done. Tap Reopen to write again.</div>}
    </div>
  );
}
