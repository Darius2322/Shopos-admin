import { useEffect, type ReactNode } from 'react';
import { X, ArrowRight } from 'lucide-react';

/** One look for the "change email" and "change phone" dialogs: icon header, labelled fields, a from → to preview. */
export function ChangeDialog({ icon, title, subtitle, onClose, children }: { icon: ReactNode; title: string; subtitle: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-3" onClick={onClose}>
      <div className="card w-full max-w-md max-h-[92svh] overflow-y-auto rounded-2xl shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-5 pt-5 pb-4 border-b border-slate-800">
          <div className="w-10 h-10 rounded-xl bg-field-600/15 text-field-500 flex items-center justify-center shrink-0">{icon}</div>
          <div className="flex-1 min-w-0">
            <h3 className="font-display font-semibold leading-tight">{title}</h3>
            <p className="text-xs text-slate-400 truncate">{subtitle}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-xl inline-flex items-center justify-center text-slate-400 hover:text-ink hover:bg-slate-800/60"><X className="w-4 h-4" /></button>
        </div>
        <div className="px-5 py-4 space-y-4">{children}</div>
      </div>
    </div>
  );
}

export function Field({ label, optional, required, hint, error, children }: { label: string; optional?: boolean; required?: boolean; hint?: string; error?: string | null; children: ReactNode }) {
  return (
    <label className="block">
      <span className="flex items-center gap-2 text-xs font-medium text-slate-300 mb-1.5">
        {label}
        {optional && <span className="text-[10px] font-normal px-1.5 py-0.5 rounded-full bg-slate-800 text-slate-400">Optional</span>}
        {required && <span className="text-[10px] font-normal px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-400">Required</span>}
      </span>
      {children}
      {error ? <span className="block text-xs text-red-400 mt-1.5">{error}</span> : hint ? <span className="block text-xs text-slate-500 mt-1.5">{hint}</span> : null}
    </label>
  );
}

/** Shows the old value, an arrow and the new value, so the change is clear before it is saved. */
export function FromTo({ from, to }: { from: string; to: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-3 flex flex-col sm:flex-row sm:items-center gap-2" aria-label="What will change">
      <div className="min-w-0 flex-1"><div className="text-[10px] uppercase tracking-wide text-slate-500">From</div><div className="text-sm text-slate-400 line-through decoration-slate-600 break-all">{from || 'none'}</div></div>
      <ArrowRight className="w-4 h-4 text-slate-500 shrink-0 rotate-90 sm:rotate-0" aria-hidden />
      <div className="min-w-0 flex-1"><div className="text-[10px] uppercase tracking-wide text-field-500">To</div><div className="text-sm font-medium break-all">{to}</div></div>
    </div>
  );
}
