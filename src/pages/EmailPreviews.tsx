import { useEffect, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Send, Smartphone, Monitor, Loader2 } from 'lucide-react';
import { Card } from '../components/ui';

interface Item { live?: boolean; id: string; group: string; label: string; to: string; when: string; subject: string; html: string }

/** Every email the platform sends, shown exactly as built, with a button to send a test copy to your own inbox. */
export default function EmailPreviews({ supabase }: { supabase: SupabaseClient }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [from, setFrom] = useState('');
  const [err, setErr] = useState('');
  const [sel, setSel] = useState('');
  const [wide, setWide] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    void supabase.functions.invoke('email-preview', { body: { action: 'list' } }).then(({ data, error }) => {
      if (error || !data?.ok) { setErr('Could not load the emails. Try again in a moment.'); return; }
      setItems(data.items as Item[]); setFrom(data.from ?? ''); setSel((data.items as Item[])[0]?.id ?? '');
    });
  }, [supabase]);
  const cur = items?.find((x) => x.id === sel);
  const send = async () => {
    if (!cur) return; setBusy(true); setMsg('');
    const { data, error } = await supabase.functions.invoke('email-preview', { body: { action: 'send', id: cur.id } });
    setBusy(false);
    setMsg(error || !data?.ok ? 'Could not send. Try again.' : `Sent to ${data.to}. Check your inbox (and spam, the first time).`);
  };
  if (err) return <p className="text-sm text-rust-500">{err}</p>;
  if (!items) return <div className="text-sm text-slate-400 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Loading emails…</div>;
  const groups = Array.from(new Set(items.map((x) => x.group)));
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-400">All the emails ShopOS sends{from ? `, from ${from}` : ''}. The sample codes are fake. "Send to me" delivers a test copy to your admin email.</p>
      <div className="grid md:grid-cols-[280px_1fr] gap-3">
        <Card className="p-2 space-y-3 self-start">
          {groups.map((g) => (
            <div key={g}><div className="text-xs uppercase tracking-wide text-slate-500 px-2 mb-1">{g}</div>
              {items.filter((x) => x.group === g).map((x) => (
                <button key={x.id} onClick={() => { setSel(x.id); setMsg(''); }} className={`w-full text-left px-2 py-1.5 rounded ${x.id === sel ? 'bg-slate-700' : 'hover:bg-slate-800'}`}>
                  <div className="text-sm text-slate-100">{x.label}{x.live === false && <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 align-middle">Not sent yet</span>}</div><div className="text-xs text-slate-500">{x.when}</div>
                </button>))}
            </div>))}
        </Card>
        {cur && <div className="space-y-2 min-w-0">
          <Card className="p-3 text-sm space-y-1">
            <div><span className="text-slate-500">Subject: </span>{cur.subject}</div>
            <div><span className="text-slate-500">To: </span>{cur.to}</div>
            <div><span className="text-slate-500">Sent: </span>{cur.when}</div>
            {cur.live === false && <div className="text-xs text-amber-300">This design is ready, but ShopOS does not send it yet. Tell me if you want it switched on.</div>}
            <div className="flex flex-wrap gap-2 pt-1">
              <button onClick={() => setWide(false)} className={`text-xs inline-flex items-center gap-1 ${wide ? 'btn-secondary' : 'btn-primary'}`}><Smartphone className="w-3 h-3" />Phone</button>
              <button onClick={() => setWide(true)} className={`text-xs inline-flex items-center gap-1 ${wide ? 'btn-primary' : 'btn-secondary'}`}><Monitor className="w-3 h-3" />Desktop</button>
              <button onClick={() => void send()} disabled={busy} className="btn-secondary text-xs inline-flex items-center gap-1"><Send className="w-3 h-3" />{busy ? 'Sending…' : 'Send to me'}</button>
            </div>
            {msg && <div className="text-xs text-slate-300">{msg}</div>}
          </Card>
          <div className="mx-auto bg-white rounded-lg overflow-hidden border border-slate-700" style={{ width: wide ? '100%' : 390, maxWidth: '100%' }}>
            <iframe key={cur.id} title={cur.label} sandbox="" srcDoc={cur.html} className="w-full border-0" style={{ height: 760 }} />
          </div>
        </div>}
      </div>
    </div>
  );
}
