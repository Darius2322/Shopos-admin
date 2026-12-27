import { useCallback, useEffect, useMemo, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, List as ListIcon, Loader2, RefreshCw, X } from 'lucide-react';
import { Card } from '../components/ui';

type Group = 'releases' | 'applications' | 'businesses' | 'maintenance' | 'website' | 'admin';
interface Ev { id: string; at: string; group: Group; title: string; summary?: string; facts: [string, string][] }

const GROUPS: { id: Group; label: string }[] = [
  { id: 'releases', label: 'Releases' },
  { id: 'applications', label: 'Applications and approvals' },
  { id: 'businesses', label: 'Businesses, plans and accounts' },
  { id: 'maintenance', label: 'Maintenance and feature switches' },
  { id: 'website', label: 'Website content' },
  { id: 'admin', label: 'Other admin actions' },
];
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const keyOf = (iso: string) => ymd(new Date(iso));
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' });
const nice = (t: string) => { const x = t.replace(/[._-]+/g, ' ').trim(); return x ? x.charAt(0).toUpperCase() + x.slice(1) : 'Action'; };
const clip = (t: string | null | undefined, n = 120) => (t ?? '').length > n ? `${(t ?? '').slice(0, n)}…` : (t ?? '');

/** A diary of everything done in the admin: releases, approvals, plan changes, closures, content edits and more. */
export default function ActivityCalendar({ supabase }: { supabase: SupabaseClient }) {
  const today = ymd(new Date());
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [selected, setSelected] = useState(today);
  const [view, setView] = useState<'calendar' | 'list'>(() => { try { return localStorage.getItem('shopos.admin.cal') === 'list' ? 'list' : 'calendar'; } catch { return 'calendar'; } });
  const [events, setEvents] = useState<Ev[]>([]);
  const [busy, setBusy] = useState(true);
  const [partial, setPartial] = useState(false);
  const [shut, setShut] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState<Ev | null>(null);

  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
  const from = new Date(first.getFullYear(), first.getMonth(), 1, 0, 0, 0).toISOString();
  const to = new Date(last.getFullYear(), last.getMonth(), last.getDate(), 23, 59, 59, 999).toISOString();

  const load = useCallback(async () => {
    setBusy(true); setPartial(false);
    const out: Ev[] = []; let missed = false;
    const q = async <T,>(run: () => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> => { try { const r = await run(); if (r.error) { missed = true; return []; } return r.data ?? []; } catch { missed = true; return []; } };
    const range = (table: string, cols: string, col = 'created_at') => supabase.from(table).select(cols).gte(col, from).lte(col, to).order(col, { ascending: false }).limit(500);

    const [actions, maint, site, pkgs, dels, reqs, rels, biz] = await Promise.all([
      q<Record<string, string | null>>(() => range('admin_actions', 'id,admin_id,action,entity_type,entity_id,reason,created_at') as never),
      q<Record<string, unknown>>(() => range('maintenance_history', 'id,scope,business_id,action,closed,parts,message,back_at,created_at') as never),
      q<Record<string, string | null>>(() => range('site_content_history', 'id,key,title,action,created_at') as never),
      q<Record<string, unknown>>(() => range('business_package_history', 'id,business_id,package_name,price,currency,started_at,ends_at,source,note,created_at') as never),
      q<Record<string, string | null>>(() => range('account_deletions', 'id,business_name,email,scope,action,reason,created_at') as never),
      q<Record<string, unknown>>(() => range('owner_requests', 'id,full_name,business_name,email,phone,status,decided_at,decision_reason,auto_approved,created_at', 'created_at') as never),
      q<Record<string, unknown>>(() => range('app_releases', 'id,target_app,version,summary,published,created_at') as never),
      q<Record<string, string | null>>(() => supabase.from('businesses').select('id,name').limit(1000) as never),
    ]);
    const bizName = new Map(biz.map((b) => [String(b.id), String(b.name)]));

    for (const a of actions) out.push({ id: `act:${a.id}`, at: a.created_at as string, group: a.action?.includes('restore') || a.entity_type === 'business' ? 'businesses' : 'admin', title: nice(a.action ?? 'action'), summary: clip(a.reason), facts: [['Action', nice(a.action ?? '')], ['Record', nice(a.entity_type ?? '—')], ...(a.reason ? [['Note', a.reason] as [string, string]] : [])] });
    for (const m of maint) {
      const parts = (m.parts as string[] | null) ?? [];
      out.push({ id: `mnt:${m.id}`, at: m.created_at as string, group: 'maintenance', title: nice(String(m.action ?? 'Maintenance')), summary: [m.scope === 'business' ? (bizName.get(String(m.business_id)) ?? 'One business') : 'Whole platform', parts.length ? parts.join(', ') : null].filter(Boolean).join(' · '), facts: [['Scope', m.scope === 'business' ? (bizName.get(String(m.business_id)) ?? 'One business') : 'Whole platform'], ['Closed', m.closed ? 'Yes' : 'No'], ...(parts.length ? [['Parts', parts.join(', ')] as [string, string]] : []), ...(m.message ? [['Message', String(m.message)] as [string, string]] : [])] });
    }
    for (const s of site) out.push({ id: `site:${s.id}`, at: s.created_at as string, group: 'website', title: `${nice(s.action ?? 'edit')}: ${s.title || s.key}`, summary: s.key ?? undefined, facts: [['Page', s.key ?? '—'], ['Action', nice(s.action ?? '')]] });
    for (const p of pkgs) out.push({ id: `pkg:${p.id}`, at: p.created_at as string, group: 'businesses', title: `Plan: ${p.package_name}`, summary: [bizName.get(String(p.business_id)), p.source ? nice(String(p.source)) : null].filter(Boolean).join(' · '), facts: [['Business', bizName.get(String(p.business_id)) ?? '—'], ['Plan', String(p.package_name)], ['Price', `${p.currency ?? 'KES'} ${p.price ?? 0}`], ['Starts', p.started_at ? new Date(String(p.started_at)).toLocaleDateString('en-KE') : '—'], ['Ends', p.ends_at ? new Date(String(p.ends_at)).toLocaleDateString('en-KE') : 'No end'], ...(p.note ? [['Note', String(p.note)] as [string, string]] : [])] });
    for (const d of dels) out.push({ id: `del:${d.id}`, at: d.created_at as string, group: 'businesses', title: `${nice(d.action ?? 'account')}: ${d.business_name ?? 'account'}`, summary: d.scope ? nice(d.scope) : undefined, facts: [['Business', d.business_name ?? '—'], ['Action', nice(d.action ?? '')], ['Scope', nice(d.scope ?? '')], ...(d.reason ? [['Reason', d.reason] as [string, string]] : [])] });
    for (const r of reqs) {
      const decided = r.decided_at as string | null; const status = String(r.status);
      out.push({ id: `req:${r.id}`, at: r.created_at as string, group: 'applications', title: `Application: ${r.business_name ?? r.full_name}`, summary: `${status}${r.auto_approved ? ' · automatic' : ''}`, facts: [['Owner', String(r.full_name ?? '')], ['Business', String(r.business_name ?? '')], ['Email', String(r.email ?? '')], ['Phone', String(r.phone ?? '')], ['Status', status + (r.auto_approved ? ' (automatic)' : '')], ...(r.decision_reason ? [['Reason', String(r.decision_reason)] as [string, string]] : [])] });
      if (decided && decided >= from && decided <= to && decided !== r.created_at) out.push({ id: `reqd:${r.id}`, at: decided, group: 'applications', title: `Application ${status}: ${r.business_name ?? r.full_name}`, summary: r.auto_approved ? 'Automatic' : 'By an admin', facts: [['Business', String(r.business_name ?? '')], ['Decision', status], ['How', r.auto_approved ? 'Automatically' : 'By an admin']] });
    }
    for (const r of rels) out.push({ id: `rel:${r.id}`, at: r.created_at as string, group: 'releases', title: `${String(r.target_app ?? 'App')} ${r.version}`, summary: r.published ? 'Published' : 'Draft', facts: [['Version', String(r.version)], ['App', String(r.target_app ?? '')], ['Published', r.published ? 'Yes' : 'No'], ...(r.summary ? [['What changed', clip(String(r.summary), 400)] as [string, string]] : [])] });

    out.sort((a, b) => a.at.localeCompare(b.at));
    setEvents(out); setPartial(missed); setBusy(false);
  }, [supabase, from, to]);
  useEffect(() => { void load(); }, [load]);

  const pickView = (v: 'calendar' | 'list') => { setView(v); try { localStorage.setItem('shopos.admin.cal', v); } catch { /* ignore */ } };
  const counts = useMemo(() => { const m: Record<string, number> = {}; for (const e of events) { const k = keyOf(e.at); m[k] = (m[k] ?? 0) + 1; } return m; }, [events]);
  const dayEvents = useMemo(() => events.filter((e) => keyOf(e.at) === selected), [events, selected]);
  const grouped = useMemo(() => GROUPS.map((g) => ({ ...g, items: dayEvents.filter((e) => e.group === g.id) })).filter((g) => g.items.length), [dayEvents]);
  const byDay = useMemo(() => { const m = new Map<string, Ev[]>(); for (const e of events) { const k = keyOf(e.at); (m.get(k) ?? m.set(k, []).get(k)!).push(e); } return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])); }, [events]);

  const cells: (string | null)[] = [];
  for (let i = 0; i < (first.getDay() + 6) % 7; i++) cells.push(null);
  for (let d = 1; d <= last.getDate(); d++) cells.push(ymd(new Date(cursor.getFullYear(), cursor.getMonth(), d)));
  const sel = new Date(`${selected}T12:00:00`);

  const Row = ({ e, showGroup }: { e: Ev; showGroup?: boolean }) => (
    <button onClick={() => setOpen(e)} className="w-full flex items-center justify-between gap-3 py-2.5 border-b border-slate-700/60 last:border-0 text-left hover:bg-slate-800 rounded px-1 -mx-1">
      <span className="min-w-0"><span className="font-medium text-sm block truncate">{e.title}</span><span className="text-xs text-slate-400 block truncate">{timeOf(e.at)}{showGroup ? ` · ${GROUPS.find((g) => g.id === e.group)?.label}` : ''}{e.summary ? ` · ${e.summary}` : ''}</span></span>
      <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
    </button>
  );

  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-display text-lg font-semibold">Activity calendar</h2><p className="text-xs text-slate-400">Everything done in the admin, by day. Tap an item for the details.</p></div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-full border border-slate-700 p-0.5 text-sm" role="tablist" aria-label="View">
            <button role="tab" aria-selected={view === 'calendar'} onClick={() => pickView('calendar')} className={`px-3 h-8 rounded-full inline-flex items-center gap-1.5 ${view === 'calendar' ? 'bg-field-600 text-paper' : 'hover:bg-slate-800'}`}><CalendarDays className="w-4 h-4" />Calendar</button>
            <button role="tab" aria-selected={view === 'list'} onClick={() => pickView('list')} className={`px-3 h-8 rounded-full inline-flex items-center gap-1.5 ${view === 'list' ? 'bg-field-600 text-paper' : 'hover:bg-slate-800'}`}><ListIcon className="w-4 h-4" />List</button>
          </div>
          <button onClick={() => void load()} aria-label="Refresh" className="w-9 h-9 rounded-full inline-flex items-center justify-center hover:bg-slate-800">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}</button>
        </div>
      </div>

      <Card>
        <div className="flex items-center justify-between mb-2">
          <button aria-label="Previous month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} className="w-10 h-10 rounded-full inline-flex items-center justify-center hover:bg-slate-800"><ChevronLeft className="w-5 h-5" /></button>
          <div className="text-center"><div className="font-semibold">{MONTHS[cursor.getMonth()]} {cursor.getFullYear()}</div>
            <button className="text-xs text-field-700" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); setSelected(today); }}>Go to today</button></div>
          <button aria-label="Next month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} className="w-10 h-10 rounded-full inline-flex items-center justify-center hover:bg-slate-800"><ChevronRight className="w-5 h-5" /></button>
        </div>
        {view === 'calendar' && (<>
          <div className="grid grid-cols-7 text-center text-[11px] text-slate-400 mb-1">{DOW.map((d) => <div key={d}>{d}</div>)}</div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((k, i) => {
              if (!k) return <div key={`e${i}`} />;
              const on = k === selected; const n = counts[k];
              return (
                <button key={k} onClick={() => setSelected(k)} aria-pressed={on} aria-label={`${new Date(`${k}T12:00:00`).toDateString()}${n ? `, ${n} things` : ''}`}
                  className={`relative h-12 rounded-xl flex flex-col items-center justify-center text-sm ${on ? 'bg-field-600 text-paper font-semibold' : k === today ? 'border border-field-600 text-field-700 font-semibold hover:bg-slate-800' : 'hover:bg-slate-800'}`}>
                  {Number(k.slice(8))}
                  <span className="h-3 text-[10px] leading-3 tabular-nums">{n ? <span className={on ? 'text-paper/80' : 'text-slate-400'}>{n}</span> : null}</span>
                </button>
              );
            })}
          </div>
        </>)}
      </Card>
      {partial && <p className="text-xs text-amber-300">Some activity could not load, so this day may be missing items. Refresh to try again.</p>}

      {view === 'calendar' && (
        <div className="space-y-3">
          <div><h3 className="font-display font-semibold">{sel.toLocaleDateString('en-KE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h3><p className="text-xs text-slate-400">{busy ? 'Loading…' : `${dayEvents.length} thing${dayEvents.length === 1 ? '' : 's'} recorded`}</p></div>
          {!busy && dayEvents.length === 0 && <Card className="text-center text-sm text-slate-400 py-8">Nothing was done in the admin on this day.</Card>}
          {grouped.map((g) => {
            const closed = !!shut[g.id];
            return (
              <Card key={g.id}>
                <button onClick={() => setShut({ ...shut, [g.id]: !closed })} aria-expanded={!closed} className="w-full flex items-center justify-between gap-2 text-left">
                  <h4 className="text-xs uppercase tracking-wide text-slate-400">{g.label} <span className="normal-case tracking-normal">· {g.items.length}</span></h4>
                  <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${closed ? '-rotate-90' : ''}`} />
                </button>
                {!closed && <div className="mt-1">{[...g.items].reverse().map((e) => <Row key={e.id} e={e} />)}</div>}
              </Card>
            );
          })}
        </div>
      )}

      {view === 'list' && (
        <div className="space-y-3">
          {!busy && byDay.length === 0 && <Card className="text-center text-sm text-slate-400 py-8">Nothing was done in {MONTHS[cursor.getMonth()]}.</Card>}
          {byDay.map(([k, list]) => (
            <Card key={k}>
              <button onClick={() => { setSelected(k); pickView('calendar'); }} className="w-full flex items-center justify-between text-left hover:text-ink">
                <h4 className="font-semibold text-sm">{new Date(`${k}T12:00:00`).toLocaleDateString('en-KE', { weekday: 'long', day: 'numeric', month: 'short' })}</h4>
                <span className="text-xs text-slate-400">{list.length} recorded</span>
              </button>
              <div className="mt-1">{[...list].reverse().map((e) => <Row key={e.id} e={e} showGroup />)}</div>
            </Card>
          ))}
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={open.title}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(null)} />
          <div className="relative card w-full sm:max-w-md p-4 rounded-b-none sm:rounded-b-card space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><p className="text-[11px] uppercase tracking-wide text-slate-400">{GROUPS.find((g) => g.id === open.group)?.label}</p><h3 className="font-display font-semibold break-words">{open.title}</h3>
                <p className="text-xs text-slate-400">{new Date(open.at).toLocaleString('en-KE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p></div>
              <button onClick={() => setOpen(null)} aria-label="Close" className="w-9 h-9 rounded-full inline-flex items-center justify-center hover:bg-slate-700 shrink-0"><X className="w-4 h-4" /></button>
            </div>
            <dl className="divide-y divide-slate-700/60 text-sm">{open.facts.filter(([, v]) => v).map(([k, v]) => (<div key={k} className="flex justify-between gap-4 py-2"><dt className="text-slate-400">{k}</dt><dd className="text-right break-words min-w-0">{v}</dd></div>))}</dl>
          </div>
        </div>
      )}
    </div>
  );
}
