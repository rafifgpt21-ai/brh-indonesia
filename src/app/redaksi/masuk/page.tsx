import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { LoginForm } from "@/components/studio/LoginForm";

export const metadata: Metadata = {
  title: "Masuk Ruang Redaksi",
  description: "Autentikasi editor dan tim redaksi BRH Indonesia.",
};

export const dynamic = "force-dynamic";

export default async function RedaksiLoginPage(props: PageProps<"/redaksi/masuk">) {
  const session = await getCurrentSession();
  const sp = await props.searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;

  if (session) {
    const safeNext =
      next && next.startsWith("/redaksi") && !next.startsWith("/redaksi/masuk")
        ? next
        : "/redaksi";
    redirect(safeNext);
  }

  return <LoginForm nextPath={next} />;
}
