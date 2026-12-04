import type { Metadata } from "next";
import Link from "next/link";
import { SearchX } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { UUID_RE, formatDateTime, formatKes } from "@/lib/format";
import { paymentLabel, statusLabel } from "@/lib/labels";

export const metadata: Metadata = { title: "Bookings" };
export const dynamic = "force-dynamic";
const PAGE = 20;

type Row = {
  id: string;
  reference: string;
  customer_name: string;
  customer_phone: string;
  service_name: string;
  starts_at: string;
  status: string;
  payment_status: string;
  total_kes: number;
  professionals: { display_name: string } | null;
};

export default async function Bookings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase } = await requireStaff();
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const dateOk = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const q = sp.q?.replace(/[^\p{L}\p{N}\s@.+-]/gu, "").trim().slice(0, 60);

  const [{ data: pros }, { data: svcs }] = await Promise.all([
    supabase.from("professionals").select("id,display_name").order("display_name"),
    supabase.from("services").select("id,name").order("name").limit(200),
  ]);

  let query = supabase
    .from("bookings")
    .select("id,reference,customer_name,customer_phone,service_name,starts_at,status,payment_status,total_kes,professionals(display_name)", { count: "exact" })
    .order("starts_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (sp.status && sp.status in statusLabel) query = query.eq("status", sp.status);
  if (sp.payment && sp.payment in paymentLabel) query = query.eq("payment_status", sp.payment);
  if (sp.pro && UUID_RE.test(sp.pro)) query = query.eq("professional_id", sp.pro);
  if (sp.service && UUID_RE.test(sp.service)) query = query.eq("service_id", sp.service);
  if (dateOk(sp.from)) query = query.gte("starts_at", `${sp.from}T00:00:00+03:00`);
  if (dateOk(sp.to)) query = query.lte("starts_at", `${sp.to}T23:59:59+03:00`);
  if (q) query = query.or(`reference.ilike.%${q}%,customer_name.ilike.%${q}%,customer_phone.ilike.%${q}%`);

  const { data, count } = await query;
  const rows = (data ?? []) as unknown as Row[];
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));

  const link = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...over })) if (v) p.set(k, v);
    return `/bookings?${p.toString()}`;
  };

  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-semibold">Bookings</h1>

      <form action="/bookings" className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <input name="q" defaultValue={q ?? ""} placeholder="Reference, name or phone" aria-label="Search" className="field sm:col-span-2" />
        <select name="status" defaultValue={sp.status ?? ""} aria-label="Booking status" className="field">
          <option value="">All statuses</option>
          {Object.entries(statusLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select name="payment" defaultValue={sp.payment ?? ""} aria-label="Payment status" className="field">
          <option value="">All payments</option>
          {Object.entries(paymentLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select name="pro" defaultValue={sp.pro ?? ""} aria-label="Professional" className="field">
          <option value="">All professionals</option>
          {(pros ?? []).map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
        </select>
        <select name="service" defaultValue={sp.service ?? ""} aria-label="Service" className="field">
          <option value="">All services</option>
          {(svcs ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <input name="from" type="date" defaultValue={sp.from ?? ""} aria-label="From date" className="field" />
        <input name="to" type="date" defaultValue={sp.to ?? ""} aria-label="To date" className="field" />
        <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
          <button type="submit" className="btn-primary">Apply filters</button>
          <Link href="/bookings" className="btn-secondary">Clear</Link>
        </div>
      </form>

      {rows.length === 0 ? (
        <div className="mt-8 flex flex-col items-center gap-3 rounded-2xl bg-surface px-6 py-14 text-center">
          <SearchX className="h-8 w-8 text-muted" aria-hidden="true" />
          <p className="text-base font-semibold">No bookings match</p>
          <p className="text-sm text-muted">Try changing or clearing the filters.</p>
        </div>
      ) : (
        <>
          <ul className="mt-6 divide-y divide-line rounded-2xl border border-line">
            {rows.map((b) => (
              <li key={b.id}>
                <Link href={`/bookings/${b.id}`} className="grid gap-1 px-4 py-3 text-sm transition-colors hover:bg-surface md:grid-cols-[110px_1.2fr_1.3fr_1fr_130px_120px_90px] md:items-center md:gap-3">
                  <span className="font-semibold">{b.reference}</span>
                  <span className="min-w-0 truncate">{b.customer_name}<span className="block text-xs text-muted">{b.customer_phone}</span></span>
                  <span className="min-w-0 truncate">{b.service_name}<span className="block text-xs text-muted">{b.professionals?.display_name}</span></span>
                  <span>{formatDateTime(b.starts_at)}</span>
                  <span><span className="rounded-full bg-brand-100 px-2.5 py-1 text-xs font-semibold text-brand-600">{statusLabel[b.status] ?? b.status}</span></span>
                  <span className="text-muted">{paymentLabel[b.payment_status] ?? b.payment_status}</span>
                  <span className="font-medium md:text-right">{formatKes(b.total_kes)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="text-muted">{count} booking{count === 1 ? "" : "s"} &middot; page {page} of {pages}</span>
            <span className="flex gap-2">
              {page > 1 && <Link href={link({ page: String(page - 1) })} className="btn-secondary h-10 px-4">Previous</Link>}
              {page < pages && <Link href={link({ page: String(page + 1) })} className="btn-secondary h-10 px-4">Next</Link>}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
