import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Second line of defence: every admin page and action re-checks the role on the server.
export async function requireStaff() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role,is_active,full_name").eq("id", user.id).maybeSingle();
  if (!profile?.is_active || !["staff", "admin", "super_admin"].includes(profile.role)) redirect("/login?error=forbidden");
  return { supabase, user, role: profile.role as string, name: (profile.full_name as string) || user.email || "" };
}
