import type { Metadata } from "next";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { formatKes } from "@/lib/format";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

type Stats = {
  total_bookings: number;
  today_bookings: number;
  upcoming: number;
  needs_confirmation: number;
  completed: number;
  cancelled: number;
  revenue_kes: number;
  pending_payments_kes: number;
  customers: number;
  active_professionals: number;
  popular_services: { name: string; bookings: number }[];
  daily: { day: string; bookings: number; revenue: number }[];
};

function Bars({ data, label, format }: { data: { day: string; value: number }[]; label: string; format: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <figure>
      <figcaption className="text-sm font-semibold">{label}</figcaption>
      <div className="mt-3 flex h-32 items-end gap-1" role="img" aria-label={`${label}, last 14 days`}>
        {data.map((d) => (
          <div
            key={d.day}
            title={`${d.day}: ${format(d.value)}`}
            className="flex-1 rounded-t bg-brand-500/80"
            style={{ height: `${Math.max(2, (d.value / max) * 100)}%` }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted">
        <span>{data[0]?.day.slice(5)}</span>
        <span>{data[data.length - 1]?.day.slice(5)}</span>
      </div>
    </figure>
  );
}

export default async function Dashboard() {
  const { supabase } = await requireStaff();
  const { data } = await supabase.rpc("admin_dashboard_stats");
  const s = data as Stats | null;
  if (!s) return <p className="text-sm text-muted">Could not load the dashboard.</p>;

  const top = [
    ["Today's bookings", String(s.today_bookings)],
    ["Upcoming", String(s.upcoming)],
    ["Revenue", formatKes(s.revenue_kes)],
    ["Pending payments", formatKes(s.pending_payments_kes)],
  ];
  const rest = [
    ["Total bookings", s.total_bookings],
    ["Completed", s.completed],
    ["Cancelled or rejected", s.cancelled],
    ["Registered customers", s.customers],
    ["Active professionals", s.active_professionals],
  ];
  const maxPop = Math.max(1, ...s.popular_services.map((p) => p.bookings));

  return (
    <div className="max-w-5xl">
      <h1 className="text-2xl font-semibold">Dashboard</h1>

      {s.needs_confirmation > 0 && (
        <Link href="/bookings?status=pending" className="mt-4 flex items-center gap-3 rounded-2xl bg-brand-50 px-4 py-3 text-sm text-brand-700">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {s.needs_confirmation} booking{s.needs_confirmation === 1 ? "" : "s"} waiting for confirmation
        </Link>
      )}

      <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line lg:grid-cols-4">
        {top.map(([k, v]) => (
          <div key={k} className="bg-page p-4">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="mt-1 text-xl font-semibold">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-line p-5">
          <Bars label="Bookings created per day" data={s.daily.map((d) => ({ day: d.day, value: d.bookings }))} format={(n) => `${n} bookings`} />
        </section>
        <section className="rounded-2xl border border-line p-5">
          <Bars label="Revenue per day" data={s.daily.map((d) => ({ day: d.day, value: Number(d.revenue) }))} format={formatKes} />
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-line p-5">
          <h2 className="text-sm font-semibold">Popular services</h2>
          {s.popular_services.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No bookings yet.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {s.popular_services.map((p) => (
                <li key={p.name}>
                  <div className="flex justify-between text-sm"><span>{p.name}</span><span className="text-muted">{p.bookings}</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-surface"><div className="h-1.5 rounded-full bg-brand-500" style={{ width: `${(p.bookings / maxPop) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-2xl border border-line p-5">
          <h2 className="text-sm font-semibold">Overview</h2>
          <dl className="mt-3 divide-y divide-line text-sm">
            {rest.map(([k, v]) => (
              <div key={String(k)} className="flex justify-between py-2"><dt className="text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
