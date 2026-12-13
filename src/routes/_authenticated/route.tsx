import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

// Everything under this folder needs a signed-in user. This only guards the
// pages: the database rules and server functions check access themselves.
export const Route = createFileRoute("/_authenticated")({
  beforeLoad: ({ context }) => {
    if (!context.session) throw redirect({ to: "/" });
    return { userId: context.session.user.id };
  },
  component: () => <Outlet />,
});
