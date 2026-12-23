import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { StaffLoginForm } from "@/components/staff/StaffLoginForm";
import { StaffShell, type StaffSessionUser } from "@/components/staff/StaffShell";

export const metadata: Metadata = {
  title: "Not Found",
  robots: { index: false, follow: false },
};

function getConfiguredStaffSlug(): string | null {
  const raw = (process.env.STAFF_ROUTE_SLUG || "").trim().replace(/^\/+|\/+$/g, "");
  if (!raw) return null;
  if (process.env.NODE_ENV === "production" && raw === "change-me-staff-slug") {
    return null;
  }
  return raw;
}

async function fetchServerStaffSession(): Promise<StaffSessionUser | null> {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  if (!cookieHeader) return null;

  const apiBase = (
    process.env.API_PROXY_TARGET ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:4000"
  ).replace(/\/+$/, "");

  try {
    const res = await fetch(`${apiBase}/api/auth/get-session`, {
      headers: { cookie: cookieHeader },
      cache: "no-store",
    });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      user?: {
        id?: string;
        name?: string;
        email?: string;
        role?: string;
        isActive?: boolean;
      };
    } | null;

    const user = data?.user;
    if (
      !user ||
      !user.id ||
      !user.email ||
      user.isActive !== true ||
      (user.role !== "ADMIN" && user.role !== "MODERATOR")
    ) {
      return null;
    }

    return {
      id: user.id,
      name: user.name || user.email,
      email: user.email,
      role: user.role,
    };
  } catch {
    return null;
  }
}

async function StaffRouteGate({
  params,
}: {
  params: Promise<{ staff: string[] }>;
}) {
  const { staff } = await params;
  const configuredSlug = getConfiguredStaffSlug();

  // Zero leakage: any unknown path (/admin, /mod, /dashboard, extra segments) returns 404
  if (!configuredSlug || staff.length !== 1 || staff[0] !== configuredSlug) {
    notFound();
  }

  const sessionUser = await fetchServerStaffSession();
  if (!sessionUser) {
    return <StaffLoginForm />;
  }

  return <StaffShell user={sessionUser} />;
}

export default function HiddenStaffPage({
  params,
}: {
  params: Promise<{ staff: string[] }>;
}) {
  return (
    <Suspense fallback={null}>
      <StaffRouteGate params={params} />
    </Suspense>
  );
}
