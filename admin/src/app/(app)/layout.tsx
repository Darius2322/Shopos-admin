import AdminNav from "@/components/AdminNav";
import ThemeToggle from "@/components/ThemeToggle";
import { requireStaff } from "@/lib/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { name, role } = await requireStaff();
  return (
    <div className="min-h-screen md:flex">
      <AdminNav />
      <div className="min-w-0 flex-1">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3 md:px-8">
          <p className="min-w-0 truncate text-sm text-muted">
            <span className="font-medium text-ink">{name}</span> &middot; {role.replace("_", " ")}
          </p>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <form action="/auth/logout" method="post">
              <button type="submit" className="btn-secondary h-10 px-4">Sign out</button>
            </form>
          </div>
        </header>
        <main className="px-5 py-6 pb-24 md:px-8 md:pb-10">{children}</main>
      </div>
    </div>
  );
}
