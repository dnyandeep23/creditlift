import Workspace from "@/components/workspace-entry";
import Landing from "@/components/landing";
import { redirect, notFound } from "next/navigation";
import { env, googleEnabled } from "@/lib/env";
import AccessScreen from "@/components/access-screen";
import { auth } from "@/lib/auth";
export default async function Page({
  params,
  searchParams,
}: {
  searchParams: Promise<{ demo?: string }>;
  params: Promise<{ section?: string[] }>;
}) {
  const { section } = await params;
  if (
    section &&
    (section.length > 1 ||
      ![
        "overview",
        "credit-health",
        "improvement-plan",
        "simulator",
        "progress",
        "loan-review",
        "profile",
      ].includes(section[0]))
  )
    notFound();
  const session = env.AUTH_SECRET ? await auth() : null;
  const demo = env.DEMO_MODE === "true" && !!env.AUTH_SECRET;
  if (!section?.length) {
    if (session?.user?.id) redirect("/overview");
    return <Landing demo={demo} />;
  }
  if (!session?.user?.id)
    return (
      <AccessScreen
        google={googleEnabled}
        demo={demo}
        showPicker={demo && (await searchParams).demo === "1"}
      />
    );
  return (
    <Workspace
      key={session.user.id}
      authMode={session.authMode}
      initialDemo={session.authMode === "demo" ? (session.user.name ?? "") : ""}
    />
  );
}
