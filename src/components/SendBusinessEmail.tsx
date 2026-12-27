import { useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { Send } from 'lucide-react';
import { Modal } from './ui';

const TEMPLATES: [string, string, string][] = [
  ['Welcome', 'Welcome to ShopOS, {business}', 'Hello {business},\n\nWelcome to ShopOS. Your account is ready and our team is here if you need a hand getting set up.\n\nReply to this email any time.'],
  ['Payment reminder', 'A reminder about your ShopOS plan', 'Hello {business},\n\nThis is a friendly reminder that your ShopOS plan is due. To keep everything running without a break, please renew from the Packages page in the app.\n\nIf you have already paid, thank you, and please ignore this note.'],
  ['Plan ending soon', 'Your ShopOS plan ends soon', 'Hello {business},\n\nYour ShopOS plan is ending soon. Renew from the Packages page in the app so selling is never interrupted.\n\nWe are happy to help if you have any questions.'],
  ['We are fixing something', 'A quick update from ShopOS', 'Hello {business},\n\nWe are making a few improvements to ShopOS. Your data is safe, and everything will be back to normal shortly.\n\nThank you for your patience.'],
  ['Follow up', 'Checking in from ShopOS', 'Hello {business},\n\nWe wanted to check in and see how ShopOS is working for you. Is there anything we can help with or make easier?\n\nJust reply to this email.'],
];

/** Write an email to a business and send it in the ShopOS look. It always goes to the address saved for that business. */
export function SendBusinessEmail({ supabase, businessId, name, email, onClose }: { supabase: SupabaseClient; businessId: string; name: string; email: string | null; onClose: () => void }) {
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [btnLabel, setBtnLabel] = useState('');
  const [btnUrl, setBtnUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fill = (s: string) => s.replace(/\{business\}/g, name);

  async function send() {
    setBusy(true); setMsg(null);
    const { data, error } = await supabase.functions.invoke('admin-send-email', { body: { businessId, subject, message, buttonLabel: btnLabel, buttonUrl: btnUrl } });
    setBusy(false);
    const d = data as { ok?: boolean; to?: string; error?: string } | null;
    if (error && !d) { setMsg({ ok: false, text: 'Could not reach the email service.' }); return; }
    if (d?.ok) { setMsg({ ok: true, text: `Sent to ${d.to}.` }); setSubject(''); setMessage(''); setBtnLabel(''); setBtnUrl(''); return; }
    setMsg({ ok: false, text: d?.error ?? 'The email could not be sent.' });
  }

  const ready = !!email && subject.trim().length > 0 && message.trim().length > 0 && (!btnLabel !== !btnUrl ? false : true);
  return (
    <Modal title={`Email ${name}`} subtitle={email ? `Goes to ${email}` : 'This business has no email address saved'} onClose={onClose} wide>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {TEMPLATES.map(([label, sub, body]) => (
            <button key={label} type="button" onClick={() => { setSubject(fill(sub)); setMessage(fill(body)); }} className="text-xs rounded-full border border-slate-700 px-3 py-1.5 text-slate-300 hover:bg-slate-800">{label}</button>
          ))}
        </div>
        <input className="input" maxLength={120} placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
        <textarea className="input min-h-[170px]" maxLength={3000} placeholder="Write your message. Leave a blank line between paragraphs." value={message} onChange={(e) => setMessage(e.target.value)} />
        <div className="grid sm:grid-cols-2 gap-2">
          <input className="input" maxLength={30} placeholder="Button words (optional)" value={btnLabel} onChange={(e) => setBtnLabel(e.target.value)} />
          <input className="input" maxLength={300} placeholder="Button link, starts with https://" value={btnUrl} onChange={(e) => setBtnUrl(e.target.value)} />
        </div>
        {(subject || message) && (
          <div className="rounded-xl bg-white text-slate-900 p-4 text-sm" aria-label="Preview">
            <p className="text-[11px] uppercase tracking-wide text-slate-400 mb-2">Preview</p>
            <p className="font-semibold mb-2">{subject || 'Subject'}</p>
            {message.split(/\n{2,}/).map((p, i) => <p key={i} className="mb-2 whitespace-pre-line text-slate-700">{p}</p>)}
            {btnLabel && btnUrl && <p className="text-center mt-3"><span className="inline-block rounded-lg bg-emerald-700 text-white px-4 py-2">{btnLabel}</span></p>}
          </div>
        )}
        {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>{msg.text}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary text-sm">Close</button>
          <button type="button" disabled={busy || !ready} onClick={() => void send()} className="btn-primary text-sm inline-flex items-center gap-1.5 disabled:opacity-50"><Send className="w-4 h-4" />{busy ? 'Sending…' : 'Send email'}</button>
        </div>
      </div>
    </Modal>
  );
}
