import type { Metadata } from "next";
import Logo from "@/components/Logo";
import LoginForm from "@/components/LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-5 py-10">
      <Logo />
      <h1 className="mt-8 text-2xl font-semibold">Admin sign in</h1>
      <p className="mt-1 text-sm text-muted">For authorised staff only.</p>
      {error === "forbidden" && (
        <p role="alert" className="mt-4 rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-700">
          This account does not have admin access.
        </p>
      )}
      <div className="mt-6"><LoginForm /></div>
    </div>
  );
}
