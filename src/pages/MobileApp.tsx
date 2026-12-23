import { useCallback, useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { CheckCircle2, Download, ExternalLink, Loader2, RefreshCw, XCircle, Clock } from 'lucide-react';
import { Card } from '../components/ui';

interface Note { kind: string; text: string }
interface Run { id: number; number: number; state: string; branch: string; sha: string; message: string; notes: Note[]; by: string | null; event: string; created_at: string; started_at: string | null; finished_at: string | null; duration_ms: number | null; url: string }
interface Build { tag: string; version: string; title: string; published_at: string; notes: Note[]; notes_text: string; size: number | null; apk_url: string | null; page_url: string; preview: boolean }
interface Reply { ok?: boolean; error?: string; runs: Run[] | null; runs_error: string | null; builds: Build[] | null; builds_error: string | null }

const KIND: Record<string, string> = { New: 'bg-emerald-500/15 text-emerald-300', Improved: 'bg-sky-500/15 text-sky-300', Fixed: 'bg-amber-500/15 text-amber-200', Faster: 'bg-violet-500/20 text-violet-200' };
const stamp = (iso?: string | null) => iso ? new Date(iso).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
const dur = (ms: number | null) => { if (ms == null) return ''; const s = Math.round(ms / 1000); return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`; };
const mb = (n: number | null) => n ? `${(n / 1048576).toFixed(1)} MB` : '';

function NoteList({ notes }: { notes: Note[] }) {
  if (notes.length === 0) return null;
  return (
    <ul className="space-y-1.5">
      {notes.map((n, k) => (
        <li key={k} className="flex items-start gap-2 text-sm">
          <span className={`mt-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${KIND[n.kind] ?? 'bg-slate-700 text-slate-200'}`}>{n.kind}</span>
          <span className="text-slate-200">{n.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** The native Flutter app: its build runs, its versions with what changed, and the APK to download. */
export default function MobileApp({ supabase }: { supabase: SupabaseClient }) {
  const [tab, setTab] = useState<'builds' | 'versions' | 'download'>('builds');
  const [d, setD] = useState<Reply | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true); setErr('');
    const { data, error } = await supabase.functions.invoke('mobile-status', { body: {} });
    setBusy(false);
    if (error || !data) { setErr('Could not load the mobile app status. Check your connection and try again.'); return; }
    if (data.error === 'token_missing') { setErr('The GitHub token is not set up on the server yet.'); return; }
    if (data.error) { setErr('Something went wrong. Try again in a minute.'); return; }
    setD(data as Reply);
  }, [supabase]);
  useEffect(() => { void load(); }, [load]);
  // Keep watching while a build is running.
  useEffect(() => {
    if (!d?.runs?.some((r) => r.state === 'building' || r.state === 'queued')) return;
    const t = window.setTimeout(() => void load(), 15000);
    return () => window.clearTimeout(t);
  }, [d, load]);

  const latest = d?.builds?.[0] ?? null;
  const running = d?.runs?.find((r) => r.state === 'building' || r.state === 'queued');

  return (
    <div className="space-y-4 max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Mobile app</h1>
          <p className="text-sm text-slate-400 mt-1">The native Flutter app: builds, versions and the APK.</p>
        </div>
        <button onClick={() => void load()} disabled={busy} className="btn-secondary min-h-[40px] inline-flex items-center gap-2"><RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} /> Refresh</button>
      </div>

      <div className="flex gap-1 p-1 rounded-card bg-slate-800/70 w-fit" role="tablist" aria-label="Mobile app sections">
        {([['builds', 'Builds'], ['versions', 'Versions & changes'], ['download', 'Download']] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`px-3 min-h-[36px] rounded-card text-sm font-medium ${tab === k ? 'bg-slate-700 text-white' : 'text-slate-400'}`}>{l}</button>
        ))}
      </div>

      {err && <p role="alert" className="text-sm text-rose-300">{err}</p>}
      {!d && !err && <div className="py-10 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>}

      {d && tab === 'builds' && (<>
        {running && (
          <div role="status" className="rounded-card border border-amber-400/50 bg-amber-500/10 px-4 py-3 flex items-center gap-3">
            <Loader2 className="w-5 h-5 text-amber-300 animate-spin shrink-0" />
            <div className="min-w-0 text-sm"><span className="font-semibold text-amber-200">Building now</span> <span className="text-amber-100/80">· run {running.number} on {running.branch}</span></div>
          </div>
        )}
        {d.runs_error && <p className="text-sm text-slate-400 rounded-card border border-slate-700 px-3 py-2">{d.runs_error}</p>}
        {d.runs && d.runs.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">No builds yet. Start one in GitHub: Actions, Build Flutter APK, Run workflow.</Card>}
        {d.runs?.map((r) => {
          const ok = r.state === 'success'; const bad = r.state === 'failure' || r.state === 'cancelled';
          return (
            <Card key={r.id} className="space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-3 min-w-0">
                  {ok ? <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" /> : bad ? <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" /> : <Clock className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />}
                  <div className="min-w-0">
                    <div className="font-medium truncate">Run {r.number} · {r.branch}</div>
                    <div className="text-xs text-slate-400">{stamp(r.created_at)}{r.duration_ms != null ? ` · took ${dur(r.duration_ms)}` : ''}{r.by ? ` · by ${r.by}` : ''}</div>
                  </div>
                </div>
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${ok ? 'bg-emerald-500/15 text-emerald-300' : bad ? 'bg-rose-500/25 text-rose-200' : 'bg-amber-400 text-amber-950'}`}>{ok ? 'Ready' : r.state === 'cancelled' ? 'Cancelled' : bad ? 'Failed' : r.state === 'queued' ? 'Queued' : 'Building'}</span>
              </div>
              {r.message && <p className="text-sm text-slate-300">{r.message} <span className="text-xs text-slate-500">({r.sha})</span></p>}
              <NoteList notes={r.notes} />
              {bad && <p className="text-xs text-rose-300">Open the log and copy the red lines to see what went wrong.</p>}
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm text-sky-300 hover:underline">Open the build log <ExternalLink className="w-3.5 h-3.5" /></a>
            </Card>
          );
        })}
      </>)}

      {d && tab === 'versions' && (<>
        {d.builds_error && <p className="text-sm text-slate-400 rounded-card border border-slate-700 px-3 py-2">{d.builds_error}</p>}
        {d.builds && d.builds.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">No versions published yet. A version appears here after a build finishes with the RELEASES_TOKEN secret set.</Card>}
        {d.builds?.map((b) => (
          <Card key={b.tag} className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-medium">Version {b.version}</div>
              <div className="flex items-center gap-2">
                {b.preview && <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-200">Preview</span>}
                <span className="text-xs text-slate-400">{stamp(b.published_at)}</span>
              </div>
            </div>
            {b.notes.length > 0 ? <NoteList notes={b.notes} /> : <p className="text-sm text-slate-300">{b.notes_text || 'No notes were written for this version.'}</p>}
          </Card>
        ))}
      </>)}

      {d && tab === 'download' && (<>
        {d.builds_error && <p className="text-sm text-slate-400 rounded-card border border-slate-700 px-3 py-2">{d.builds_error}</p>}
        {!latest && !d.builds_error && <Card className="p-8 text-center text-sm text-slate-400">No APK published yet.</Card>}
        {latest && (
          <Card className="space-y-3">
            <div className="text-sm text-slate-400">Latest build</div>
            <div className="text-lg font-semibold">Version {latest.version}</div>
            <p className="text-xs text-slate-400">{stamp(latest.published_at)}{latest.size ? ` · ${mb(latest.size)}` : ''}</p>
            <p className="text-sm text-amber-200 rounded-card border border-amber-500/30 bg-amber-500/10 px-3 py-2">This is a preview build, signed with a test key. Use it to try the app on your own phone. It is not the Play Store version.</p>
            <NoteList notes={latest.notes} />
            <div className="flex flex-wrap gap-2">
              {latest.apk_url && <a href={latest.apk_url} className="btn-primary min-h-[44px] inline-flex items-center gap-2"><Download className="w-4 h-4" /> Download APK</a>}
              <a href={latest.page_url} target="_blank" rel="noopener noreferrer" className="btn-secondary min-h-[44px] inline-flex items-center gap-2">Release page <ExternalLink className="w-4 h-4" /></a>
            </div>
            <p className="text-xs text-slate-500">If the download link asks you to sign in to GitHub, the releases repository is private. Open the release page while signed in, or make that repository public.</p>
          </Card>
        )}
      </>)}
    </div>
  );
}
