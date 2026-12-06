import { Check, Circle } from 'lucide-react';

export const PASSWORD_RULES: { id: string; label: string; test: (p: string) => boolean }[] = [
  { id: 'len', label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { id: 'lower', label: 'A lowercase letter (a-z)', test: (p) => /[a-z]/.test(p) },
  { id: 'upper', label: 'An uppercase letter (A-Z)', test: (p) => /[A-Z]/.test(p) },
  { id: 'num', label: 'A number (0-9)', test: (p) => /\d/.test(p) },
  { id: 'sym', label: 'A special character (! @ # $ …)', test: (p) => /[^A-Za-z0-9]/.test(p) },
];
export const passwordOk = (p: string) => PASSWORD_RULES.every((r) => r.test(p));

export function passwordStrength(p: string): { label: 'Too short' | 'Weak' | 'Fair' | 'Good' | 'Strong'; pct: number; bar: string; text: string } {
  if (!p) return { label: 'Too short', pct: 0, bar: 'bg-slate-600', text: 'text-slate-400' };
  const met = PASSWORD_RULES.filter((r) => r.test(p)).length;
  const bonus = p.length >= 12 ? 1 : 0;
  const score = met + bonus;
  if (p.length < 8) return { label: 'Too short', pct: 15, bar: 'bg-rose-500', text: 'text-rose-400' };
  if (score <= 3) return { label: 'Weak', pct: 35, bar: 'bg-rose-500', text: 'text-rose-400' };
  if (score === 4) return { label: 'Fair', pct: 60, bar: 'bg-amber-400', text: 'text-amber-400' };
  if (score === 5) return { label: 'Good', pct: 80, bar: 'bg-lime-400', text: 'text-lime-400' };
  return { label: 'Strong', pct: 100, bar: 'bg-emerald-400', text: 'text-emerald-400' };
}

/** Ticks each rule off as it is met, with a strength bar and a Weak / Fair / Good / Strong label. */
export function PasswordChecklist({ password }: { password: string }) {
  const st = passwordStrength(password);
  return (
    <div className="space-y-2" aria-live="polite">
      <div className="flex items-center gap-2">
        <div className="h-1.5 flex-1 rounded-full bg-slate-700/70 overflow-hidden"><div className={`h-full rounded-full transition-all duration-300 ${st.bar}`} style={{ width: `${st.pct}%` }} /></div>
        <span className={`text-xs font-semibold w-16 text-right ${st.text}`}>{password ? st.label : ''}</span>
      </div>
      <ul className="grid sm:grid-cols-2 gap-x-3 gap-y-1">
        {PASSWORD_RULES.map((r) => { const ok = r.test(password); return (
          <li key={r.id} className={`flex items-center gap-1.5 text-xs ${ok ? 'text-emerald-400' : 'text-slate-400'}`}>
            {ok ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Circle className="w-3 h-3 shrink-0" />}{r.label}
          </li>); })}
      </ul>
    </div>
  );
}
