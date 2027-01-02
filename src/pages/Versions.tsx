import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CheckCircle2, ArrowUpCircle, Pencil, RefreshCw, Loader2, FileText } from 'lucide-react';
import { Card, ErrorText, Skeleton } from '../components/ui';
import { ChangeDialog, Field } from '../components/ChangeDialog';

interface Row { id: string; version: string; summary: string; release_notes: string | null; release_date: string; commit_sha: string | null; created_at: string; notes_filled: boolean }
interface Info {
  nextVersion: string;
  production: { version: string | null; matched: boolean; sha: string; short: string; message: string; date: string | null; summary: string | null; notes?: string | null };
  staging: { sha: string; short: string; message: string; date: string | null } | null;
  ahead: number; inSync: boolean; stagingLabel: string | null; pending: string[];
  pendingCommits: { short: string; message: string; date: string | null }[];
  running: { production: { commit: string | null; builtAt: string | null } | null; staging: { commit: string | null; builtAt: string | null } | null };
  runningMatches: { production: boolean | null; staging: boolean | null };
  releases: Row[];
}

const when = (d?: string | null) => (d ? new Date(d).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const KIND: Record<string, string> = { new: 'bg-emerald-500/15 text-emerald-400', improved: 'bg-sky-500/15 text-sky-400', fixed: 'bg-amber-500/15 text-amber-500', faster: 'bg-violet-500/15 text-violet-400', security: 'bg-slate-600/40 text-slate-300' };

/** One release note line, "New: Contact history tab", as a small label plus the text. */
function NoteLine({ line }: { line: string }) {
  const m = /^([A-Za-z]+) ?: ?(.*)$/.exec(line);
  const kind = m ? m[1].toLowerCase() : '';
  return (
    <li className="flex items-start gap-2 text-sm">
      {m && KIND[kind] ? <span className={`mt-0.5 shrink-0 text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded ${KIND[kind]}`}>{m[1]}</span> : <span className="mt-2 w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0" />}
      <span className="min-w-0 break-words">{m && KIND[kind] ? m[2] : line}</span>
    </li>
  );
}
const NoteList = ({ text }: { text: string | null | undefined }) => {
  const lines = (text ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return <p className="text-xs text-slate-500">No notes yet.</p>;
  return <ul className="space-y-1.5">{lines.map((l, i) => <NoteLine key={i} line={l} />)}</ul>;
};

/** Go live → Versions: which number production and staging are on, how they compare, what the next release will tell users, and every release so far. */
export default function Versions({ supabase }: { supabase: SupabaseClient }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [nextEdit, setNextEdit] = useState(false);
  const [nextVal, setNextVal] = useState('');
  const [nextErr, setNextErr] = useState('');
  const [edit, setEdit] = useState<Row | null>(null);
  const [filling, setFilling] = useState<string | null>(null);
  const [tab, setTab] = useState<'overview' | 'next' | 'history'>('overview');
  const [gh, setGh] = useState<{ busy: boolean; text: string; bad: boolean }>({ busy: false, text: '', bad: false });

  const load = useCallback(async () => {
    setBusy(true); setErr('');
    const { data, error } = await supabase.functions.invoke('release-versions', { body: { action: 'info' } });
    const d = (data ?? {}) as Partial<Info> & { error?: string };
    if (error || d.error) setErr(d.error === 'token_missing' ? 'The GitHub key is not set on the server, so versions cannot be read.' : 'Could not load the versions. Try again.');
    else setInfo(d as Info);
    setBusy(false);
  }, [supabase]);
  useEffect(() => { void load(); }, [load]);

  // The newest release starts with a plain line. Fill it from the real commits once, without anyone pressing anything.
  const [autoDone, setAutoDone] = useState(false);
  useEffect(() => {
    if (!info || autoDone) return;
    setAutoDone(true);
    if (info.releases[0] && !info.releases[0].notes_filled) void fill(info.releases[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info, autoDone]);

  /** Makes sure every version has its GitHub Release, so GitHub and the apps show the same numbers. */
  async function syncGithub(quiet = false) {
    if (!quiet) setGh({ busy: true, text: '', bad: false });
    const { data, error } = await supabase.functions.invoke('release-versions', { body: { action: 'sync' } });
    const d = (data ?? {}) as { ok?: boolean; made?: number; existed?: number; errors?: string[]; more?: boolean; error?: string };
    if (error || !d.ok) { if (!quiet) setGh({ busy: false, bad: true, text: d.error === 'token_missing' ? 'The GitHub key is not set on the server.' : 'Could not reach GitHub. Try again.' }); return; }
    if (d.errors && d.errors.length) { if (!quiet) setGh({ busy: false, bad: true, text: d.errors[0].includes('token_cannot_write') ? 'The GitHub key cannot create releases. Give it Contents: write access.' : `Some versions could not be added: ${d.errors[0]}` }); return; }
    if (quiet && !d.made) return;
    setGh({ busy: false, bad: false, text: d.made ? `Added ${d.made} release${d.made === 1 ? '' : 's'} to GitHub${d.more ? '. Press again for the rest' : ''}.` : 'GitHub already has every version.' });
  }
  const [synced, setSynced] = useState(false);
  useEffect(() => { if (info && !synced) { setSynced(true); void syncGithub(true); } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info, synced]);
  async function fill(id: string) {
    setFilling(id);
    await supabase.functions.invoke('release-versions', { body: { action: 'fill', id } });
    setFilling(null); await load();
  }
  async function saveNext() {
    setNextErr('');
    const { error } = await supabase.rpc('admin_set_next_version', { p_target: 'shopos_app', p_version: nextVal.trim() });
    if (error) { setNextErr(error.message || 'Could not save.'); return; }
    setNextEdit(false); await load();
  }

  if (!info) return err ? <div className="space-y-2"><ErrorText>{err}</ErrorText><button onClick={() => void load()} className="btn-secondary text-sm">Try again</button></div> : <Skeleton rows={4} />;
  const p = info.production;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-400 max-w-xl">Every release to production gets the next number by itself, and the same number appears on GitHub Releases. Staging shows the number it will get when you release it.</p>
        <div className="flex items-center gap-1">
          <button onClick={() => void syncGithub()} disabled={gh.busy} className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-ink min-h-[36px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-60"><ArrowUpCircle className={`w-3.5 h-3.5 ${gh.busy ? 'animate-pulse' : ''}`} />{gh.busy ? 'Syncing…' : 'Sync to GitHub'}</button>
          <button onClick={() => void load()} disabled={busy} className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-ink min-h-[36px] px-2"><RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />Refresh</button>
        </div>
      </div>
      {gh.text && <p role="status" className={`text-xs ${gh.bad ? 'text-rose-300' : 'text-emerald-300'}`}>{gh.text} <a href="https://github.com/Darius2322/shopos-app/releases" target="_blank" rel="noopener noreferrer" className="underline">Open GitHub releases</a></p>}
      <ErrorText>{err}</ErrorText>

      <div role="tablist" aria-label="Versions" className="flex gap-1 border-b border-slate-700/60 overflow-x-auto">
        {([['overview', 'Overview'], ['next', `Next release${info.pending.length ? ` (${info.pending.length})` : ''}`], ['history', `History (${info.releases.length})`]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`whitespace-nowrap px-4 min-h-[44px] text-sm font-medium border-b-2 -mb-px transition-colors ${tab === k ? 'border-field-500 text-ink' : 'border-transparent text-slate-400 hover:text-ink'}`}>{l}</button>
        ))}
      </div>

      {tab === 'overview' && <>
      <div className="grid md:grid-cols-2 gap-3">
        <Card className="p-4 space-y-1.5">
          <div className="text-[11px] uppercase tracking-wide text-slate-500">Production · what users have</div>
          <div className="text-3xl font-display font-semibold tnum">{p.version ? `v${p.version}` : 'No number yet'}</div>
          <div className="text-xs text-slate-400">Commit <span className="font-mono">{p.short}</span> · {when(p.date)}</div>
          <div className="text-sm text-slate-300 break-words">{p.summary || p.message}</div>
          {p.notes && <div className="pt-1.5"><NoteList text={p.notes} /></div>}
          {!p.matched && <p className="text-xs text-amber-500">This code was released before numbers were recorded. The next release gets a number.</p>}
        </Card>
        <Card className="p-4 space-y-1.5">
          <div className="text-[11px] uppercase tracking-wide text-slate-500">Staging · what you are testing</div>
          <div className="text-3xl font-display font-semibold tnum">{info.stagingLabel ? `v${info.stagingLabel}` : '—'}</div>
          {info.staging ? <div className="text-xs text-slate-400">Commit <span className="font-mono">{info.staging.short}</span> · {when(info.staging.date)}</div> : <div className="text-xs text-slate-500">No staging copy found.</div>}
          <div className="text-sm text-slate-300 break-words">{info.staging?.message}</div>
        </Card>
      </div>

      <div className={`rounded-xl border px-4 py-3 flex items-start gap-3 ${info.inSync ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-amber-500/30 bg-amber-500/10'}`}>
        {info.inSync ? <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" /> : <ArrowUpCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />}
        <div className="text-sm">
          {info.inSync
            ? <><div className="font-medium text-emerald-300">Staging is the same as production</div><div className="text-xs text-slate-400">Nothing is waiting to be released.</div></>
            : <><div className="font-medium text-amber-400">Staging is {info.ahead} change{info.ahead === 1 ? '' : 's'} ahead of production</div><div className="text-xs text-slate-400">Releasing now will publish <b>v{info.nextVersion}</b>.</div></>}
        </div>
      </div>


      <Card className="p-4">
        <div className="text-sm font-medium mb-2">Running right now</div>
        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          {([['Production', info.running.production, info.runningMatches.production], ['Staging', info.running.staging, info.runningMatches.staging]] as const).map(([label, r, ok]) => (
            <div key={label} className="rounded-lg border border-slate-700/60 p-3">
              <div className="flex items-center justify-between"><span className="text-slate-400">{label}</span>
                {ok === null ? <span className="text-slate-500">unknown</span> : ok ? <span className="text-emerald-400">up to date</span> : <span className="text-amber-500">still building or older</span>}</div>
              <div className="mt-1">Commit <span className="font-mono">{r?.commit?.slice(0, 7) ?? '—'}</span> · built {when(r?.builtAt)}</div>
            </div>
          ))}
        </div>
      </Card>

      </>}

      {tab === 'next' && <>
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><div className="text-sm font-medium">Next release number</div><div className="text-2xl font-display font-semibold tnum">v{info.nextVersion}</div></div>
          {!nextEdit && <button onClick={() => { setNextVal(info.nextVersion); setNextErr(''); setNextEdit(true); }} className="btn-secondary text-sm inline-flex items-center gap-1.5"><Pencil className="w-4 h-4" />Change number</button>}
        </div>
        {nextEdit && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <input className="input !w-40 tnum" inputMode="decimal" value={nextVal} onChange={(e) => setNextVal(e.target.value)} placeholder="1.0.45" aria-label="Next version number" />
              <button onClick={() => void saveNext()} className="btn-primary text-sm">Save</button>
              <button onClick={() => setNextEdit(false)} className="btn-secondary text-sm">Cancel</button>
            </div>
            <p className="text-xs text-slate-500">Used once for the next release, then it counts up from there. It must be higher than the latest number.</p>
            {nextErr && <p className="text-xs text-red-400" role="alert">{nextErr}</p>}
          </div>
        )}
        <div>
          <div className="text-xs font-medium text-slate-400 mb-2">What users will read in this release</div>
          {info.pending.length ? <ul className="space-y-1.5">{info.pending.map((l, i) => <NoteLine key={i} line={l} />)}</ul> : <p className="text-xs text-slate-500">Nothing is waiting on staging.</p>}
          {info.pendingCommits.length > 0 && (
            <details className="mt-3 text-xs text-slate-400">
              <summary className="cursor-pointer hover:text-ink">Commits waiting ({info.pendingCommits.length})</summary>
              <ul className="mt-2 space-y-1">{info.pendingCommits.map((c) => <li key={c.short} className="break-words"><span className="font-mono text-slate-500">{c.short}</span> {c.message}</li>)}</ul>
            </details>
          )}
        </div>
      </Card>

      </>}

      {tab === 'history' &&       <div>
        
        {info.releases.length === 0 && <Card className="p-5 text-center text-sm text-slate-400">No releases recorded yet. The next release you make gets its number and notes here.</Card>}
        <ol className="space-y-2.5">
          {info.releases.map((r, i) => (
            <li key={r.id}><Card className="p-4 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2"><span className="text-lg font-display font-semibold tnum">v{r.version}</span>
                    {i === 0 && <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">Latest</span>}</div>
                  <div className="text-xs text-slate-500">{when(r.created_at)}{r.commit_sha ? <> · <span className="font-mono">{r.commit_sha.slice(0, 7)}</span></> : null}</div>
                </div>
                <div className="flex items-center gap-1">
                  {!r.notes_filled && <button onClick={() => void fill(r.id)} disabled={filling === r.id} className="text-xs text-field-500 hover:underline inline-flex items-center gap-1 min-h-[36px] px-2">{filling === r.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}Fill from commits</button>}
                  <button onClick={() => setEdit(r)} className="text-xs text-slate-400 hover:text-ink inline-flex items-center gap-1 min-h-[36px] px-2"><Pencil className="w-3.5 h-3.5" />Edit notes</button>
                </div>
              </div>
              <NoteList text={r.release_notes} />
            </Card></li>
          ))}
        </ol>
      </div>}

      {edit && <EditNotes supabase={supabase} row={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void load(); }} />}
    </div>
  );
}

function EditNotes({ supabase, row, onClose, onSaved }: { supabase: SupabaseClient; row: Row; onClose: () => void; onSaved: () => void }) {
  const [summary, setSummary] = useState(row.summary);
  const [notes, setNotes] = useState(row.release_notes ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function save() {
    setBusy(true); setErr('');
    const { error } = await supabase.rpc('admin_set_release_notes', { p_id: row.id, p_summary: summary, p_notes: notes });
    setBusy(false);
    if (error) setErr(error.message || 'Could not save.'); else onSaved();
  }
  return (
    <ChangeDialog icon={<FileText className="w-5 h-5" />} title={`Notes for v${row.version}`} subtitle="What users read in the app" onClose={onClose}>
      <Field label="Short line" hint="Shown in the notification people get about this version.">
        <input className="input" value={summary} maxLength={140} onChange={(e) => setSummary(e.target.value)} />
      </Field>
      <Field label="What changed" hint="One line each. Start with New:, Improved:, Fixed: or Faster:. Links, emails and technical details are removed automatically.">
        <textarea className="input min-h-[160px]" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={'New: Call and message buttons on a business\nFixed: Phone numbers are checked before saving'} />
      </Field>
      {err && <p className="text-xs text-red-400" role="alert">{err}</p>}
      <div className="flex gap-2">
        <button onClick={() => void save()} disabled={busy} className="btn-primary text-sm flex-1 inline-flex items-center justify-center gap-2">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}Save notes</button>
        <button onClick={onClose} disabled={busy} className="btn-secondary text-sm">Cancel</button>
      </div>
    </ChangeDialog>
  );
}
