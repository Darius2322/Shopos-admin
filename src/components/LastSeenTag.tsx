import { useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';

export interface SeenRow { kind: 'shop' | 'booking'; id: string; last_seen: string | null; last_sign_in: string | null }

/** Last seen for every shop and booking business, loaded once and refreshed every minute. */
export function useLastSeen(supabase: SupabaseClient): Record<string, SeenRow> {
  const [m, setM] = useState<Record<string, SeenRow>>({});
  useEffect(() => {
    let live = true;
    const load = async () => { const { data } = await supabase.rpc('admin_business_last_seen'); if (live && Array.isArray(data)) setM(Object.fromEntries((data as SeenRow[]).map((r) => [r.id, r]))); };
    void load(); const t = window.setInterval(() => { if (!document.hidden) void load(); }, 60000);
    return () => { live = false; window.clearInterval(t); };
  }, [supabase]);
  return m;
}

export const agoText = (iso: string | null | undefined): string => {
  if (!iso) return 'never';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  return s < 300 ? 'online now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : s < 86400 * 60 ? `${Math.round(s / 86400)} d ago` : `${Math.round(s / 86400 / 30)} months ago`;
};

/** A small "Last seen 3 h ago" line, green while someone is online and grey when quiet for a month. */
export function LastSeenTag({ row, className = '' }: { row?: SeenRow; className?: string }) {
  const iso = row?.last_seen ?? null;
  const age = iso ? (Date.now() - new Date(iso).getTime()) / 86400000 : 9999;
  const tone = !iso ? 'text-slate-500' : age < 0.004 ? 'text-emerald-400' : age < 7 ? 'text-slate-300' : age < 30 ? 'text-amber-300' : 'text-rose-300';
  return <span className={`text-xs ${tone} ${className}`}>{iso ? `Last seen ${agoText(iso)}` : 'Never signed in'}</span>;
}
