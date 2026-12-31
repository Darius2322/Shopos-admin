import { useEffect, useState } from 'react';
import { MessageSquareText, KeyRound, Tag, Clock, Radio, CalendarCheck, ChevronDown, Bell, BellOff, Headphones, Briefcase, Cpu, LayoutDashboard, Users, Building2, Store, ScrollText, LifeBuoy, LogOut, Settings, X, Sparkles, ShieldCheck, Star, RefreshCw, BarChart3, Terminal, Database, Wallet, Bot, Trash2, Package, Palette, Rocket, Globe, Activity   , History, Smartphone, MonitorSmartphone, Link2, Layers } from 'lucide-react';

import { PanelLeftOpen, PanelLeftClose, Hammer, Info, CalendarDays } from 'lucide-react';
import { BadgeDot, badgeFor, groupCount, setSoundOn, soundOn, chime, type Badges } from '../lib/badges';
import { DownloadApp } from './DownloadApp';
import { useBackClose } from '../lib/backStack';

export type Tab = 'aic_chats' | 'aic_settings' | 'calendar' | 'about' | 'changelog' | 'fonts' | 'inbox' | 'inboxpast' | 'bizprofile' | 'promote' | 'lastseen' | 'inactive' | 'notifications' | 'dashboard' | 'requests' | 'businesses' | 'create' | 'branches' | 'features' | 'audit' | 'support' | 'settings' | 'permissions' | 'reviews' | 'releases' | 'bookings' | 'apps' | 'analytics' | 'installers' | 'monitor' | 'database' | 'softdelete' | 'packages' | 'businesstypes' | 'mpesa' | 'assistant' | 'golive' | 'gl_env' | 'gl_builds' | 'gl_release' | 'gl_versions' | 'gl_history' | 'gl_apps' | 'gl_safety' | 'gl_preview' | 'gl_links' | 'gl_activity' | 'gl_analytics' | 'website' | 'live' | 'statusup' | 'statuslog' | 'statuspage' | 'credits' | 'api_apps' | 'api_keys' | 'api_settings' | 'api_commands' | 'api_status' | 'wa_access' | 'msg_overview' | 'msg_activity' | 'msg_shops' | 'msg_settings';

export const TABS: [Tab, string, any][] = [
  ['dashboard', 'Dashboard', LayoutDashboard],
  ['requests', 'Owner Requests', Users],
  ['analytics', 'Analytics', BarChart3],
  ['businesses', 'Businesses', Building2],
  ['inactive', 'Last seen & inactive', Clock],
  ['statusup', 'Uptime', Activity],
  ['statuslog', 'Downtime log', ScrollText],
  ['statuspage', 'Public status page', Globe],
  ['bookings', 'Bookings', CalendarCheck],
  ['mpesa', 'Payments', Wallet],
  ['credits', 'Credit requests', MessageSquareText],
  ['msg_overview', 'Overview', BarChart3],
  ['msg_activity', 'Activity', ScrollText],
  ['msg_shops', 'Shops & limits', Store],
  ['msg_settings', 'Settings', Settings],
  ['api_apps', 'Applications', Users],
  ['api_keys', 'Keys & usage', KeyRound],
  ['api_commands', 'Commands', Terminal],
  ['api_status', 'Status switches', Activity],
  ['api_settings', 'Settings', Settings],
  ['wa_access', 'WhatsApp access', MessageSquareText],
  ['packages', 'Packages', Package],
  ['businesstypes', 'Business Types', Palette],
  ['softdelete', 'Soft Delete', Trash2],
  ['branches', 'Branches', Store],
  ['features', 'Feature Requests', Sparkles],
  ['reviews', 'Reviews', Star],
  ['permissions', 'Role Defaults', ShieldCheck],
  ['apps', 'Apps & Updates', RefreshCw],
  ['database', 'Database', Database],
  ['assistant', 'Assistant', Bot],
  ['inbox', 'New notifications', Bell],
  ['inboxpast', 'Past notifications', Clock],
  ['notifications', 'Push notifications', Bell],
  ['website', 'Website', Globe],
  ['promote', 'Promote (adverts)', Rocket],
  ['golive', 'Overview', LayoutDashboard],
  ['gl_env', 'Environments', Layers],
  ['gl_builds', 'Live builds', Activity],
  ['gl_release', 'Release', Rocket],
  ['gl_versions', 'Versions', Tag],
  ['changelog', 'Change log', ScrollText],
  ['gl_history', 'History & roll back', History],
  ['gl_apps', 'Android & desktop apps', Smartphone],
  ['gl_safety', 'Data safety', ShieldCheck],
  ['gl_preview', 'Preview', MonitorSmartphone],
  ['gl_links', 'Links', Link2],
  ['gl_activity', 'Activity log', ScrollText],
  ['gl_analytics', 'Release analytics', BarChart3],
  ['live', 'Terminal', Radio],
  ['monitor', 'Monitor', Terminal],
  ['aic_chats', 'Conversations', MessageSquareText],
  ['aic_settings', 'Settings', Settings],
  ['calendar', 'Activity calendar', CalendarDays],
  ['audit', 'Audit Logs', ScrollText],
  ['support', 'Support', LifeBuoy],
  ['settings', 'Platform Settings', Settings],
  ['fonts', 'Font preview', Palette],
  ['about', 'About', Info],
];

interface SidebarProps {
  tab: Tab;
  onSelect: (tab: Tab) => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  badges: Badges;
}

/** The menu: groups can hold pages or more groups, to any depth (menu, sub-menu, sub-sub-menu). */
interface Group { id: string; label: string; icon: any; tabs: (Tab | Group)[] }
const GROUPS: Group[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, tabs: ['dashboard', 'analytics'] },
  { id: 'customers', label: 'Businesses & people', icon: Briefcase, tabs: ['requests', 'businesses', 'inactive', 'bookings', 'businesstypes', 'branches', 'softdelete'] },
  { id: 'aic', label: 'AI control', icon: Bot, tabs: ['aic_chats', 'assistant'] },
  { id: 'api', label: 'API', icon: KeyRound, tabs: ['api_apps', 'api_keys', 'api_commands', 'api_settings'] },
  { id: 'money', label: 'Money & plans', icon: Wallet, tabs: ['mpesa', 'packages', { id: 'messaging', label: 'Messaging', icon: MessageSquareText, tabs: ['msg_overview', 'msg_activity', 'msg_shops', 'credits', 'wa_access', 'msg_settings'] }] },
  { id: 'help', label: 'Feedback & support', icon: Headphones, tabs: ['support', 'features', 'reviews'] },
  { id: 'site', label: 'Marketing website', icon: Globe, tabs: ['website', 'promote'] },
  { id: 'status', label: 'Live status', icon: Activity, tabs: ['statusup', 'statuslog', 'statuspage', 'api_status'] },
  { id: 'terminal', label: 'Live terminal', icon: Radio, tabs: ['live', 'monitor', 'database', 'audit'] },
  { id: 'notify', label: 'Notifications', icon: Bell, tabs: ['inbox', 'inboxpast', 'notifications'] },
  { id: 'release', label: 'Go live', icon: Rocket, tabs: ['golive', 'gl_release', 'gl_versions', 'gl_history', 'gl_safety', 'gl_activity', 'gl_analytics'] },
  { id: 'builds', label: 'Builds & apps', icon: Hammer, tabs: ['gl_builds', 'changelog', 'gl_apps', 'apps'] },
  { id: 'envs', label: 'Environments & previews', icon: Layers, tabs: ['gl_env', 'gl_preview', 'gl_links'] },
  { id: 'system', label: 'Platform & system', icon: Cpu, tabs: ['permissions', 'calendar', 'settings', 'fonts'] },
  { id: 'about', label: 'About', icon: Info, tabs: ['about'] },
];
/** The id of the menu section a page belongs to, used by the phone bottom bar to light the right tab. */
export const groupIdOf = (t: Tab): string | null => GROUPS.find((g) => flat(g).includes(t))?.id ?? null;
const isGroup = (n: Tab | Group): n is Group => typeof n !== 'string';
const flat = (g: Group): Tab[] => g.tabs.flatMap((n) => (isGroup(n) ? flat(n) : [n]));
const label = (t: Tab) => TABS.find(([k]) => k === t)![1];
/** Where a page sits in the menu: the groups above it and its own name, for the title at the top of the page. */
export function pathFor(t: Tab): { crumbs: string[]; title: string } | null {
  const walk = (g: Group, trail: string[]): string[] | null => {
    for (const n of g.tabs) {
      if (isGroup(n)) { const r = walk(n, [...trail, n.label]); if (r) return r; } else if (n === t) return trail;
    }
    return null;
  };
  for (const g of GROUPS) { const r = walk(g, [g.label]); if (r) return { crumbs: r, title: TABS.find(([k]) => k === t)?.[1] ?? '' }; }
  return null;
}
const iconOf = (t: Tab) => TABS.find(([k]) => k === t)![2];

function NavList({ tab, onSelect, badges }: { tab: Tab; onSelect: (tab: Tab) => void; badges: Badges }) {
  // One section open at a time, so the list stays short and easy to scan. The section holding the current page opens by itself.
  const groupOf = (t: Tab) => GROUPS.find((g) => flat(g).includes(t))?.id ?? null;
  const [openId, setOpenId] = useState<string | null>(() => groupOf(tab));
  const [sound, setSound] = useState(soundOn());
  useEffect(() => { setOpenId(groupOf(tab)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [tab]);
  const item = (n: Tab) => (
                  <li key={n}>
                    <button onClick={() => onSelect(n)} aria-current={tab === n ? 'page' : undefined}
                      className={`w-full flex items-center gap-2.5 px-3 h-10 rounded-lg text-sm text-left transition-colors ${tab === n ? 'bg-field-600 text-paper font-medium' : 'text-slate-400 hover:bg-slate-800 hover:text-ink'}`}>
                      <span className="flex-1 truncate">{label(n)}</span><BadgeDot n={badgeFor(badges, n)} />
                    </button>
                  </li>
  );
  const subGroup = (sg: Group) => (
    <li key={sg.id} className="pt-1.5">
      <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5"><sg.icon className="w-3.5 h-3.5" />{sg.label}</div>
      <ul className="ml-3 pl-2 border-l border-slate-700 space-y-0.5">{sg.tabs.map((x) => (isGroup(x) ? null : item(x)))}</ul>
    </li>
  );
  return (
    <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-1" aria-label="Main menu">
      {GROUPS.map((g) => {
        const GIcon = g.icon; const expanded = openId === g.id; const inside = flat(g).includes(tab);
        return (
          <div key={g.id} className={`rounded-xl ${expanded ? 'bg-slate-800/40' : ''}`}>
            <div className={`flex items-center rounded-xl transition-colors hover:bg-slate-800 ${inside ? 'text-ink' : 'text-slate-300'}`}>
              {/* Tap the name: go straight to the first page and show the list. The arrow only shows or hides the list. */}
              <button onClick={() => { const first = flat(g)[0]; setOpenId(g.id); if (first && !inside) onSelect(first); }}
                className="flex-1 min-w-0 flex items-center gap-3 pl-3 pr-1 h-11 rounded-l-xl text-left text-sm font-semibold">
                <span className={`w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0 ${inside ? 'bg-field-600 text-paper' : 'bg-slate-800 text-slate-400'}`}><GIcon className="w-4 h-4" /></span>
                <span className="flex-1 truncate">{g.label}</span>
                {!expanded && <BadgeDot n={groupCount(badges, flat(g))} />}
              </button>
              <button onClick={() => setOpenId(expanded ? null : g.id)} aria-expanded={expanded} aria-label={`${expanded ? 'Hide' : 'Show'} ${g.label} pages`}
                className="w-10 h-11 shrink-0 inline-flex items-center justify-center rounded-r-xl text-slate-500 hover:text-ink">
                <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? '' : '-rotate-90'}`} />
              </button>
            </div>
            {expanded && (
              <ul className="pb-1.5 pl-[2.6rem] pr-1 space-y-0.5">
                {g.tabs.map((n) => (isGroup(n) ? subGroup(n) : item(n)))}
              </ul>
            )}
          </div>
        );
      })}
      <button onClick={() => { const next = !sound; setSound(next); setSoundOn(next); if (next) chime(); }}
        className="w-full flex items-center gap-2.5 px-3 h-10 mt-2 rounded-xl text-xs text-slate-400 hover:bg-slate-800 text-left">
        {sound ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />} Alert sound: {sound ? 'on' : 'off'}
      </button>
    </nav>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2 px-4 py-4 shrink-0">
      <img src="/logo-emblem.png" alt="ShopOS" width={28} height={28} className="w-7 h-7 rounded-lg object-contain" />
      <span className="font-display font-semibold">ShopOS Admin</span>
    </div>
  );
}

/** Tablet and desktop: a slim bar of icons. Tap an icon and the names of that section open beside it. Pin it open to keep the full menu. */
function Rail({ tab, onSelect, onSignOut, badges, pinned, setPinned }: { tab: Tab; onSelect: (t: Tab) => void; onSignOut: () => void; badges: Badges; pinned: boolean; setPinned: (v: boolean) => void }) {
  const [fly, setFly] = useState<string | null>(null);
  useEffect(() => { setFly(null); }, [tab]);
  useEffect(() => {
    if (!fly) return;
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') setFly(null); };
    window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on);
  }, [fly]);
  const open = GROUPS.find((g) => g.id === fly) ?? null;
  const railItem = (n: Tab) => (
                <li key={n}>
                  <button role="menuitem" onClick={() => { setFly(null); onSelect(n); }} aria-current={tab === n ? 'page' : undefined}
                    className={`w-full flex items-center gap-2.5 px-3 h-11 rounded-lg text-sm text-left transition-colors ${tab === n ? 'bg-field-600 text-paper font-medium' : 'text-slate-300 hover:bg-slate-800 hover:text-ink'}`}>
                    {(() => { const I = iconOf(n); return <I className="w-4 h-4 shrink-0 opacity-80" />; })()}
                    <span className="flex-1 truncate">{label(n)}</span><BadgeDot n={badgeFor(badges, n)} />
                  </button>
                </li>
  );
  const railSub = (sg: Group) => (
    <li key={sg.id} className="pt-2">
      <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5"><sg.icon className="w-3.5 h-3.5" />{sg.label}</div>
      <ul className="ml-3 pl-2 border-l border-slate-700 space-y-0.5">{sg.tabs.map((x) => (isGroup(x) ? null : railItem(x)))}</ul>
    </li>
  );
  return (
    <aside className="hidden md:flex md:flex-col w-16 shrink-0 h-dvh border-r border-slate-700 bg-paper relative z-40" aria-label="Menu">
      <div className="flex flex-col items-center gap-1 py-3 shrink-0">
        <img src="/logo-emblem.png" alt="ShopOS" width={28} height={28} className="w-7 h-7 rounded-lg object-contain" />
        <button onClick={() => setPinned(true)} title="Show names" aria-label="Show menu names" className="mt-1 w-10 h-10 rounded-xl inline-flex items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-ink"><PanelLeftOpen className="w-5 h-5" /></button>
      </div>
      <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2 py-1 space-y-1" aria-label="Sections">
        {GROUPS.map((g) => {
          const GIcon = g.icon; const inside = flat(g).includes(tab); const isOpen = fly === g.id;
          return (
            <button key={g.id} onClick={() => setFly(isOpen ? null : g.id)} title={g.label} aria-label={g.label} aria-expanded={isOpen}
              className={`relative w-12 h-12 rounded-xl inline-flex items-center justify-center transition-colors ${inside ? 'bg-field-600 text-paper' : isOpen ? 'bg-slate-800 text-ink' : 'text-slate-400 hover:bg-slate-800 hover:text-ink'}`}>
              <GIcon className="w-5 h-5" />
              <span className="absolute top-1 right-1"><BadgeDot n={groupCount(badges, flat(g))} /></span>
            </button>
          );
        })}
      </nav>
      <div className="p-2 border-t border-slate-700 shrink-0 flex justify-center">
        <button onClick={onSignOut} title="Sign out" aria-label="Sign out" className="w-12 h-12 rounded-xl inline-flex items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-ink"><LogOut className="w-5 h-5" /></button>
      </div>
      {open && (
        <>
          <button aria-label="Close menu" className="fixed inset-y-0 right-0 left-16 z-40 cursor-default" onClick={() => setFly(null)} />
          <div className="absolute left-full top-0 h-dvh w-64 z-50 bg-paper border-r border-slate-700 shadow-2xl flex flex-col" role="menu" aria-label={open.label}>
            <div className="px-4 py-4 font-display font-semibold shrink-0 flex items-center gap-2"><open.icon className="w-4 h-4 text-field-500" />{open.label}</div>
            <ul className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5">
              {open.tabs.map((n) => (isGroup(n) ? railSub(n) : railItem(n)))}
            </ul>
          </div>
        </>
      )}
    </aside>
  );
}

export default function Sidebar({ tab, onSelect, onSignOut, mobileOpen, onCloseMobile, badges }: SidebarProps) {
  useBackClose(mobileOpen, onCloseMobile);
  const [pinned, setPinnedState] = useState(() => { try { return localStorage.getItem('admin.nav.pinned') === '1'; } catch { return false; } });
  const setPinned = (v: boolean) => { setPinnedState(v); try { localStorage.setItem('admin.nav.pinned', v ? '1' : '0'); } catch { /* ignore */ } };
  function select(t: Tab) {
    onSelect(t);
    onCloseMobile();
  }

  return (
    <>
      {/* Desktop: permanent column with its own scroll, independent of the
          main content's scroll container. */}
      {pinned ? (
        <aside className="hidden md:flex md:flex-col w-60 shrink-0 h-dvh border-r border-slate-700 bg-paper">
          <div className="flex items-center"><div className="flex-1 min-w-0"><Brand /></div><button onClick={() => setPinned(false)} title="Icons only" aria-label="Show icons only" className="mr-2 w-9 h-9 rounded-xl inline-flex items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-ink shrink-0"><PanelLeftClose className="w-5 h-5" /></button></div>
          <NavList tab={tab} onSelect={select} badges={badges} />
          <div className="p-3 border-t border-slate-700 shrink-0">
            <DownloadApp app="admin" className="mb-2 !min-h-[40px] text-sm" />
            <button onClick={onSignOut} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-400 hover:text-ink">
              <LogOut className="w-4 h-4" /> Sign out
            </button>
          </div>
        </aside>
      ) : (
        <Rail tab={tab} onSelect={select} onSignOut={onSignOut} badges={badges} pinned={pinned} setPinned={setPinned} />
      )}

      {/* Mobile: off-canvas drawer, so every tab is reachable behind one
          menu button instead of a horizontal-scrolling strip that could
          hide items off-screen. */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button aria-label="Close menu" className="absolute inset-0 bg-black/50" onClick={onCloseMobile} />
          <aside className="absolute left-0 top-0 h-full w-72 max-w-[85vw] bg-paper border-r border-slate-700 flex flex-col">
            <div className="flex items-center justify-between px-4 py-4 shrink-0">
              <div className="flex items-center gap-2">
                <img src="/logo-emblem.png" alt="ShopOS" width={28} height={28} className="w-7 h-7 rounded-lg object-contain" />
                <span className="font-display font-semibold">ShopOS Admin</span>
              </div>
              <button aria-label="Close menu" onClick={onCloseMobile} className="p-1 text-slate-400 hover:text-ink">
                <X className="w-5 h-5" />
              </button>
            </div>
            <NavList tab={tab} onSelect={select} badges={badges} />
            <div className="p-3 border-t border-slate-700 shrink-0">
              <DownloadApp app="admin" className="mb-2 !min-h-[40px] text-sm" />
              <button onClick={onSignOut} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-400 hover:text-ink">
                <LogOut className="w-4 h-4" /> Sign out
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
