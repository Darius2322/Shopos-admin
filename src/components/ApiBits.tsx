import { useState } from 'react';
import { Check, Copy, Eye, EyeOff } from 'lucide-react';

export const SCOPE: Record<string, string> = { 'products:read': 'Products', 'categories:read': 'Categories', 'customers:read': 'Customers', 'sales:read': 'Sales', 'debts:read': 'Debts', 'expenses:read': 'Expenses', 'branches:read': 'Branches' };
export const API_BASE = 'https://frhhldkotckfexsegtjx.supabase.co/functions/v1/api/v1';

export const Toggle = ({ on, onClick, label, disabled }: { on: boolean; onClick: () => void; label: string; disabled?: boolean }) => (
  <button onClick={onClick} disabled={disabled} role="switch" aria-checked={on} aria-label={label} className={`relative w-12 h-7 rounded-full shrink-0 transition-colors disabled:opacity-50 ${on ? 'bg-emerald-500' : 'bg-slate-600'}`}>
    <span className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white transition-transform ${on ? 'translate-x-5' : ''}`} />
  </button>
);

export function CopyBtn({ text, label = 'Copy', primary = false }: { text: string; label?: string; primary?: boolean }) {
  const [done, setDone] = useState(false);
  async function go() { try { await navigator.clipboard.writeText(text); setDone(true); window.setTimeout(() => setDone(false), 1800); } catch { /* copy by hand */ } }
  return <button type="button" onClick={() => void go()} className={`btn-chip ${primary ? 'btn-chip-primary' : ''}`}>{done ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}{done ? 'Copied' : label}</button>;
}

/** A secret that stays hidden until Show is pressed. Copy works without showing it. */
export function SecretField({ value }: { value: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="flex items-stretch gap-2">
      <code className="flex-1 min-w-0 break-all rounded-lg bg-slate-800 px-3 py-2 text-xs select-all">{show ? value : 'shk_live_' + '•'.repeat(48)}</code>
      <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show} className="btn-chip">{show ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}{show ? 'Hide' : 'Show'}</button>
      <CopyBtn text={value} primary />
    </div>
  );
}

export const curlFor = (key: string, path = '/me') => `curl "${API_BASE}${path}" \\\n  -H "Authorization: Bearer ${key}"`;

export const RESOURCES: { path: string; label: string; scope: string; about: string }[] = [
  { path: '/products', label: 'Products', scope: 'products:read', about: 'Name, price, stock level, category' },
  { path: '/categories', label: 'Categories', scope: 'categories:read', about: 'Product categories' },
  { path: '/branches', label: 'Branches', scope: 'branches:read', about: 'Shop branches' },
  { path: '/customers', label: 'Customers', scope: 'customers:read', about: 'Name, phone, balance' },
  { path: '/sales', label: 'Sales', scope: 'sales:read', about: 'Receipts with totals and dates' },
  { path: '/debts', label: 'Debts', scope: 'debts:read', about: 'Who owes what' },
  { path: '/expenses', label: 'Expenses', scope: 'expenses:read', about: 'Money spent' },
];
export const KEY_PLACEHOLDER = 'YOUR_API_KEY';
export const jsFor = (path: string, key = KEY_PLACEHOLDER) => `const res = await fetch("${API_BASE}${path}", {\n  headers: { Authorization: "Bearer ${key}" },\n});\nconst data = await res.json();\nconsole.log(data);`;
export const pyFor = (path: string, key = KEY_PLACEHOLDER) => `import requests\n\nres = requests.get(\n    "${API_BASE}${path}",\n    headers={"Authorization": "Bearer ${key}"},\n    timeout=20,\n)\nprint(res.json())`;

export const Chevron = () => <span aria-hidden className="text-slate-400 text-lg leading-none">›</span>;
