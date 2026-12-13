import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { AppHeader } from "@/components/app-header";
import { membershipQuery } from "@/lib/membership-query";

// Pages for people who belong to a school. Anyone signed in without a school
// goes to onboarding to register one or pick up their invitation.
export const Route = createFileRoute("/_authenticated/_school")({
  beforeLoad: async ({ context }) => {
    const membership = await context.queryClient.fetchQuery(membershipQuery(context.userId));
    if (!membership) throw redirect({ to: "/onboarding" });
    return { membership };
  },
  component: SchoolLayout,
});

function SchoolLayout() {
  const { membership } = Route.useRouteContext();
  return (
    <div className="min-h-screen bg-background">
      <AppHeader membership={membership} />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
