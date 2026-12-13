import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";

import { Wordmark } from "@/components/app-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuthActions } from "@/hooks/use-auth-actions";
import { lovable } from "@/integrations/lovable-client";
import { membershipQuery } from "@/lib/membership-query";
import { createSchool } from "@/lib/membership.functions";
import { errorMessage } from "@/lib/school";

export const Route = createFileRoute("/_authenticated/onboarding")({
  beforeLoad: async ({ context }) => {
    const membership = await context.queryClient.fetchQuery(membershipQuery(context.userId));
    if (membership) throw redirect({ to: "/dashboard" });
  },
  head: () => ({
    meta: [
      { title: "Set up your school — Homeroom" },
      { name: "description", content: "Register your school on Homeroom or join the one that invited you." },
      { property: "og:title", content: "Set up your school — Homeroom" },
      { property: "og:description", content: "Register your school on Homeroom or join the one that invited you." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Onboarding,
});

function Onboarding() {
  const { userId } = Route.useRouteContext();
  const { data: session } = lovable.auth.useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useServerFn(createSchool);
  const { signOut, error: authError } = useAuthActions();
  const [schoolName, setSchoolName] = useState("");
  const [yourName, setYourName] = useState(session?.user.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [checkNote, setCheckNote] = useState<string | null>(null);
  const email = session?.user.email;

  const goToSchool = async () => {
    await queryClient.invalidateQueries({ queryKey: ["membership"] });
    await navigate({ to: "/dashboard" });
  };

  const register = useMutation({
    mutationFn: () => create({ data: { schoolName, yourName } }),
    onSuccess: async (result) => {
      if (!result.ok) return setError(result.error);
      await goToSchool();
    },
    onError: (e) => setError(errorMessage(e)),
  });

  const check = useMutation({
    mutationFn: async () => {
      await queryClient.invalidateQueries({ queryKey: ["membership"] });
      return queryClient.fetchQuery(membershipQuery(userId));
    },
    onSuccess: async (membership) => {
      if (membership) await navigate({ to: "/dashboard" });
      else setCheckNote("No invitation found for your email yet.");
    },
    onError: (e) => setCheckNote(errorMessage(e)),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    register.mutate();
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-5">
        <Wordmark />
        <Button variant="ghost" size="sm" onClick={signOut}>
          Sign out
        </Button>
      </header>
      <main className="mx-auto grid max-w-3xl gap-6 px-4 pb-16 md:grid-cols-2">
        <section className="rounded-lg border border-border bg-card p-6">
          <h1 className="text-2xl font-semibold">Register your school</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            You will be the school's admin and can invite teachers and students.
          </p>
          <form onSubmit={submit} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="school-name">School name</Label>
              <Input
                id="school-name"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                maxLength={120}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="your-name">Your name</Label>
              <Input
                id="your-name"
                value={yourName}
                onChange={(e) => setYourName(e.target.value)}
                maxLength={80}
                required
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={register.isPending}>
              {register.isPending ? "Creating…" : "Create school"}
            </Button>
          </form>
        </section>

        <section className="rounded-lg border border-dashed border-border p-6">
          <h2 className="text-xl font-semibold">Joining a school?</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Teachers and students join by invitation. Ask your school's admin to invite{" "}
            {email ? <strong className="text-foreground">{email}</strong> : "the email you signed in with"}, then
            check again.
          </p>
          <Button className="mt-4" variant="outline" onClick={() => check.mutate()} disabled={check.isPending}>
            {check.isPending ? "Checking…" : "Check for my invitation"}
          </Button>
          {checkNote && (
            <p role="status" className="mt-3 text-sm text-muted-foreground">
              {checkNote}
            </p>
          )}
          {authError && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {authError}
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
