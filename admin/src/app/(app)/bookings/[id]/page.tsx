import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { UUID_RE, formatDateTime, formatKes } from "@/lib/format";
import { paymentLabel, statusLabel } from "@/lib/labels";

export const metadata: Metadata = { title: "Booking" };
export const dynamic = "force-dynamic";

const notices: Record<string, string> = {
  ok: "Booking updated.",
  invalid_transition: "That change is not allowed from the current status.",
  too_early: "You can only complete a booking or mark a no-show after the appointment has started.",
  slot_unavailable: "That time is not available (working hours, time off or another booking).",
  in_the_past: "Choose a time in the future.",
  invalid_time: "Enter a valid date and time.",
  invalid_state: "This booking can no longer be changed.",
  forbidden: "You do not have permission to do that.",
  failed: "Something went wrong. Please try again.",
};
const known = Object.keys(notices);
const nextStatuses: Record<string, [string, string][]> = {
  pending: [["confirmed", "Confirm"], ["rejected", "Reject"], ["cancelled", "Cancel"]],
  awaiting_payment: [["cancelled", "Cancel"]],
  confirmed: [["completed", "Mark completed"], ["no_show", "No-show"], ["cancelled", "Cancel"]],
};

function mapError(msg: string) {
  return known.find((k) => msg.includes(k)) ?? "failed";
}

type B = {
  id: string; reference: string; service_name: string; starts_at: string; ends_at: string;
  status: string; payment_status: string; payment_option: string;
  price_kes: number; booking_fee_kes: number; deposit_kes: number; total_kes: number; amount_due_now_kes: number; amount_paid_kes: number;
  customer_name: string; customer_phone: string; customer_email: string | null; notes: string | null;
  cancellation_reason: string | null; created_at: string;
  professionals: { display_name: string } | null;
  locations: { name: string; city: string; address: string | null } | null;
};
type Pay = { id: string; method: string; amount_kes: number; status: string; provider_reference: string | null; paid_at: string | null; created_at: string; failure_reason: string | null };
type Hist = { id: string; from_status: string | null; to_status: string; payment_status: string | null; created_at: string; profiles: { full_name: string | null; email: string | null } | null };
type Req = { id: string; type: string; requested_starts_at: string | null; reason: string | null; status: string; created_at: string };

export default async function BookingDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ n?: string }>;
}) {
  const { id } = await params;
  const { n } = await searchParams;
  if (!UUID_RE.test(id)) notFound();
  const { supabase } = await requireStaff();

  const [{ data: bData }, { data: payData }, { data: histData }, { data: reqData }] = await Promise.all([
    supabase.from("bookings").select("*, professionals(display_name), locations(name,city,address)").eq("id", id).maybeSingle(),
    supabase.from("payments").select("id,method,amount_kes,status,provider_reference,paid_at,created_at,failure_reason").eq("booking_id", id).order("created_at", { ascending: false }),
    supabase.from("booking_status_history").select("id,from_status,to_status,payment_status,created_at,profiles(full_name,email)").eq("booking_id", id).order("created_at"),
    supabase.from("booking_change_requests").select("id,type,requested_starts_at,reason,status,created_at").eq("booking_id", id).order("created_at", { ascending: false }),
  ]);
  const b = bData as unknown as B | null;
  if (!b) notFound();
  const pays = (payData ?? []) as unknown as Pay[];
  const hist = (histData ?? []) as unknown as Hist[];
  const reqs = (reqData ?? []) as unknown as Req[];
  const actions = nextStatuses[b.status] ?? [];
  const canMove = ["pending", "confirmed", "awaiting_payment"].includes(b.status);
  const here = `/bookings/${id}`;
  const nairobiInput = new Date(b.starts_at).toLocaleString("sv-SE", { timeZone: "Africa/Nairobi" }).slice(0, 16).replace(" ", "T");

  async function setStatus(formData: FormData) {
    "use server";
    const { supabase: sb } = await requireStaff();
    const status = String(formData.get("status") ?? "");
    const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);
    const { error } = await sb.rpc("admin_set_booking_status", { p_booking_id: id, p_status: status, p_reason: reason || null });
    redirect(`${here}?n=${error ? mapError(error.message) : "ok"}`);
  }

  async function reschedule(formData: FormData) {
    "use server";
    const { supabase: sb } = await requireStaff();
    const v = String(formData.get("when") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) redirect(`${here}?n=invalid_time`);
    const iso = new Date(`${v}:00+03:00`).toISOString();
    const { error } = await sb.rpc("admin_reschedule_booking", { p_booking_id: id, p_new_start: iso, p_reason: String(formData.get("reason") ?? "").slice(0, 300) || null });
    redirect(`${here}?n=${error ? mapError(error.message) : "ok"}`);
  }

  async function resolveRequest(formData: FormData) {
    "use server";
    const { supabase: sb, user } = await requireStaff();
    const rid = String(formData.get("request_id") ?? "");
    const decision = String(formData.get("decision") ?? "");
    if (!UUID_RE.test(rid) || !["approved", "rejected"].includes(decision)) redirect(`${here}?n=failed`);
    const { data: r } = await sb.from("booking_change_requests").select("id,type,requested_starts_at,status,booking_id").eq("id", rid).eq("booking_id", id).maybeSingle();
    if (!r || r.status !== "pending") redirect(`${here}?n=failed`);
    if (decision === "approved") {
      const { error } =
        r.type === "cancel"
          ? await sb.rpc("admin_set_booking_status", { p_booking_id: id, p_status: "cancelled", p_reason: "customer_request" })
          : await sb.rpc("admin_reschedule_booking", { p_booking_id: id, p_new_start: r.requested_starts_at, p_reason: "customer_request" });
      if (error) redirect(`${here}?n=${mapError(error.message)}`);
    }
    await sb.from("booking_change_requests").update({ status: decision, reviewed_by: user.id, reviewed_at: new Date().toISOString() }).eq("id", rid);
    redirect(`${here}?n=ok`);
  }

  const row = (k: string, v: string) => (
    <div key={k} className="flex justify-between gap-4 px-4 py-3"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
  );
  const loc = b.locations ? [b.locations.address, b.locations.name, b.locations.city].filter(Boolean).join(", ") : "";

  return (
    <div className="max-w-4xl">
      <Link href="/bookings" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft className="h-4 w-4" aria-hidden="true" />All bookings</Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{b.reference}</h1>
        <span className="rounded-full bg-brand-100 px-2.5 py-1 text-xs font-semibold text-brand-600">{statusLabel[b.status] ?? b.status}</span>
        <span className="text-sm text-muted">{paymentLabel[b.payment_status] ?? b.payment_status}</span>
      </div>

      {n && notices[n] && (
        <p role="status" className="mt-4 rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-700">{notices[n]}</p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-2 text-sm font-semibold">Appointment</h2>
          <dl className="divide-y divide-line rounded-2xl border border-line text-sm">
            {row("Service", b.service_name)}
            {row("Professional", b.professionals?.display_name ?? "")}
            {row("When", formatDateTime(b.starts_at))}
            {loc && row("Where", loc)}
            {row("Booked", formatDateTime(b.created_at))}
            {b.cancellation_reason && row("Reason", b.cancellation_reason.replaceAll("_", " "))}
          </dl>
        </section>
        <section>
          <h2 className="mb-2 text-sm font-semibold">Customer</h2>
          <dl className="divide-y divide-line rounded-2xl border border-line text-sm">
            {row("Name", b.customer_name)}
            {row("Phone", b.customer_phone)}
            {b.customer_email && row("Email", b.customer_email)}
            {b.notes && row("Notes", b.notes)}
          </dl>
        </section>
        <section>
          <h2 className="mb-2 text-sm font-semibold">Payment summary</h2>
          <dl className="divide-y divide-line rounded-2xl border border-line text-sm">
            {row("Option", b.payment_option.replaceAll("_", " "))}
            {row("Service price", formatKes(b.price_kes))}
            {Number(b.booking_fee_kes) > 0 && row("Booking fee", formatKes(b.booking_fee_kes))}
            {row("Total", formatKes(b.total_kes))}
            {row("Due now", formatKes(b.amount_due_now_kes))}
            {row("Paid", formatKes(b.amount_paid_kes))}
          </dl>
        </section>
        <section>
          <h2 className="mb-2 text-sm font-semibold">Payment records</h2>
          {pays.length === 0 ? (
            <p className="rounded-2xl border border-line px-4 py-3 text-sm text-muted">No online payments.</p>
          ) : (
            <ul className="divide-y divide-line rounded-2xl border border-line text-sm">
              {pays.map((p) => (
                <li key={p.id} className="px-4 py-3">
                  <div className="flex justify-between"><span className="font-medium">{formatKes(p.amount_kes)} &middot; {p.method}</span><span className="text-muted">{p.status}</span></div>
                  <p className="text-xs text-muted">{p.provider_reference ? `Receipt ${p.provider_reference} &middot; ` : ""}{formatDateTime(p.paid_at ?? p.created_at)}{p.failure_reason ? ` &middot; ${p.failure_reason}` : ""}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {reqs.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-semibold">Customer requests</h2>
          <ul className="divide-y divide-line rounded-2xl border border-line text-sm">
            {reqs.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-medium">{r.type === "cancel" ? "Cancellation" : `Reschedule to ${r.requested_starts_at ? formatDateTime(r.requested_starts_at) : ""}`} &middot; {r.status}</p>
                  {r.reason && <p className="text-xs text-muted">{r.reason}</p>}
                </div>
                {r.status === "pending" && (
                  <form action={resolveRequest} className="flex gap-2">
                    <input type="hidden" name="request_id" value={r.id} />
                    <button name="decision" value="approved" className="btn-primary h-10 px-4">Approve</button>
                    <button name="decision" value="rejected" className="btn-secondary h-10 px-4">Decline</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(actions.length > 0 || canMove) && (
        <section className="mt-6 grid gap-6 lg:grid-cols-2">
          {actions.length > 0 && (
            <form action={setStatus} className="rounded-2xl border border-line p-4">
              <h2 className="text-sm font-semibold">Update status</h2>
              <label htmlFor="reason" className="mb-1.5 mt-3 block text-xs text-muted">Reason (optional, kept in the audit log)</label>
              <input id="reason" name="reason" maxLength={300} className="field" />
              <div className="mt-3 flex flex-wrap gap-2">
                {actions.map(([value, label]) => (
                  <button key={value} name="status" value={value} className={value === "confirmed" || value === "completed" ? "btn-primary h-10 px-4" : "btn-secondary h-10 px-4"}>{label}</button>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted">The customer is notified automatically. If money was paid, cancelling or rejecting flags the booking for a refund review.</p>
            </form>
          )}
          {canMove && (
            <form action={reschedule} className="rounded-2xl border border-line p-4">
              <h2 className="text-sm font-semibold">Reschedule</h2>
              <label htmlFor="when" className="mb-1.5 mt-3 block text-xs text-muted">New date and time (Nairobi)</label>
              <input id="when" name="when" type="datetime-local" defaultValue={nairobiInput} className="field" required />
              <label htmlFor="rreason" className="mb-1.5 mt-3 block text-xs text-muted">Reason (optional)</label>
              <input id="rreason" name="reason" maxLength={300} className="field" />
              <button type="submit" className="btn-secondary mt-3 h-10 px-4">Move booking</button>
              <p className="mt-3 text-xs text-muted">Availability is checked against working hours, time off and other bookings.</p>
            </form>
          )}
        </section>
      )}

      <section className="mt-6">
        <h2 className="mb-2 text-sm font-semibold">History</h2>
        <ol className="divide-y divide-line rounded-2xl border border-line text-sm">
          {hist.map((h) => (
            <li key={h.id} className="flex flex-wrap justify-between gap-2 px-4 py-3">
              <span>{h.from_status ? `${statusLabel[h.from_status] ?? h.from_status} to ` : "Created as "}<span className="font-medium">{statusLabel[h.to_status] ?? h.to_status}</span>
                <span className="text-muted"> &middot; {paymentLabel[h.payment_status ?? ""] ?? h.payment_status}</span></span>
              <span className="text-xs text-muted">{formatDateTime(h.created_at)}{h.profiles ? ` &middot; ${h.profiles.full_name || h.profiles.email}` : " &middot; system"}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
