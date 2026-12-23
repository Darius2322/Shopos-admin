import { useEffect, useState } from 'react';

/** A look at some fonts before choosing one. Preview only: nothing here changes the live apps. Tell Claude which one to use. */
const FONTS: { name: string; css: string; note: string }[] = [
  { name: 'Inter', css: 'Inter', note: 'Clean and neutral. Used for body text now.' },
  { name: 'Space Grotesk', css: 'Space Grotesk', note: 'Slightly quirky. Used for headings now.' },
  { name: 'Plus Jakarta Sans', css: 'Plus Jakarta Sans', note: 'Friendly and modern, very readable on phones.' },
  { name: 'DM Sans', css: 'DM Sans', note: 'Soft and round, good for dashboards.' },
  { name: 'Manrope', css: 'Manrope', note: 'Sharp numbers, good for money and reports.' },
  { name: 'Outfit', css: 'Outfit', note: 'Geometric and bold, good for big titles.' },
  { name: 'Sora', css: 'Sora', note: 'Wide and techy.' },
  { name: 'Nunito Sans', css: 'Nunito Sans', note: 'Warm and gentle.' },
  { name: 'Poppins', css: 'Poppins', note: 'Popular, rounded and clear.' },
  { name: 'Work Sans', css: 'Work Sans', note: 'Plain and sturdy, good for tables.' },
  { name: 'IBM Plex Sans', css: 'IBM Plex Sans', note: 'Serious and precise.' },
  { name: 'System font', css: 'system-ui', note: 'No download. Whatever the device uses, so it loads instantly.' },
];

const IN_USE: Record<string, string> = { 'Inter': 'Body text', 'Space Grotesk': 'Headings and numbers' };

export default function FontPreview() {
  const [text, setText] = useState('Sold 12 items today for KSh 48,250.00');
  const [size, setSize] = useState(22);
  const [weight, setWeight] = useState(600);
  const [pick, setPick] = useState<string | null>(null);

  useEffect(() => {
    const id = 'font-preview-link';
    if (document.getElementById(id)) return;
    const fam = FONTS.filter((f) => f.css !== 'system-ui').map((f) => `family=${f.css.replace(/ /g, '+')}:wght@400;500;600;700`).join('&');
    const l = document.createElement('link'); l.id = id; l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?${fam}&display=swap`;
    document.head.appendChild(l);
  }, []);

  return (
    <div className="space-y-4">
      <div className="card p-4 space-y-3">
        <label className="block text-xs text-slate-400">Your own text
          <input value={text} onChange={(e) => setText(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-paper px-3 py-2 text-sm text-ink" />
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="text-xs text-slate-400">Size: {size}px
            <input type="range" min={14} max={44} value={size} onChange={(e) => setSize(Number(e.target.value))} className="w-full" />
          </label>
          <label className="text-xs text-slate-400">Weight: {weight}
            <input type="range" min={400} max={700} step={100} value={weight} onChange={(e) => setWeight(Number(e.target.value))} className="w-full" />
          </label>
        </div>
      </div>

      <ul className="grid md:grid-cols-2 gap-3">
        {FONTS.map((f) => (
          <li key={f.name} className={`card p-4 ${pick === f.name ? 'ring-2 ring-field-500' : ''}`}>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-slate-400 flex items-center gap-2">{f.name}{IN_USE[f.name] && <span className="px-2 py-0.5 rounded-full bg-field-600 text-paper text-[10px] font-semibold uppercase tracking-wide">In use · {IN_USE[f.name]}</span>}</span>
              <button onClick={() => setPick(pick === f.name ? null : f.name)} className={`text-xs px-2.5 py-1 rounded-full border ${pick === f.name ? 'bg-field-600 text-paper border-transparent' : 'border-slate-600 text-slate-300'}`}>{pick === f.name ? 'Marked' : 'Mark as favourite'}</button>
            </div>
            <p style={{ fontFamily: `"${f.css}", sans-serif`, fontSize: size, fontWeight: weight, lineHeight: 1.25 }} className="text-ink break-words">{text || 'Type something above'}</p>
            <p style={{ fontFamily: `"${f.css}", sans-serif` }} className="mt-2 text-sm text-slate-400">ABCDEFGHIJKLM nopqrstuvwxyz 0123456789 KSh 1,250.00</p>
            <p className="mt-2 text-xs text-slate-500">{f.note}</p>
          </li>
        ))}
      </ul>
      {pick && <p className="text-sm text-slate-300">Marked: <b>{pick}</b>. Tell Claude “use {pick}” and it will be applied to the apps and websites.</p>}
    </div>
  );
}
