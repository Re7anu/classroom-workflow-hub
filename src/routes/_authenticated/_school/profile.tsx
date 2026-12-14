import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuthActions } from "@/hooks/use-auth-actions";
import { updateProfile } from "@/lib/membership.functions";
import { privateHead } from "@/lib/head";
import { ROLE_LABEL, errorMessage } from "@/lib/school";

export const Route = createFileRoute("/_authenticated/_school/profile")({
  head: () => privateHead("Your profile", "Update your name and details on Homeroom."),
  component: Profile,
});

function Profile() {
  const { membership } = Route.useRouteContext();
  const router = useRouter();
  const queryClient = useQueryClient();
  const saveProfile = useServerFn(updateProfile);
  const { openAccount, error: accountError } = useAuthActions();
  const [displayName, setDisplayName] = useState(membership.displayName);
  const [about, setAbout] = useState(membership.about);
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () => saveProfile({ data: { displayName, about } }),
    onSuccess: async (result) => {
      if (!result.ok) return setError(result.error);
      setError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["membership"] }),
        queryClient.invalidateQueries({ queryKey: ["members"] }),
      ]);
      await router.invalidate();
      toast.success("Profile saved");
    },
    onError: (e) => setError(errorMessage(e, "Your profile could not be saved.")),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  const unchanged = displayName.trim() === membership.displayName && about.trim() === membership.about;

  return (
    <div className="max-w-2xl space-y-8">
      <header>
        <h1 className="text-3xl font-semibold">Your profile</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          This is how you appear to others at {membership.schoolName}.
        </p>
      </header>

      <form onSubmit={submit} className="space-y-5 rounded-lg border border-border bg-card p-5">
        <div className="space-y-1.5">
          <Label htmlFor="profile-name">Name</Label>
          <Input
            id="profile-name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={80}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-about">About me</Label>
          <Textarea
            id="profile-about"
            value={about}
            onChange={(e) => setAbout(e.target.value)}
            maxLength={500}
            rows={4}
            aria-describedby="profile-about-hint"
          />
          <p id="profile-about-hint" className="text-xs text-muted-foreground">
            Optional. {about.length}/500
          </p>
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={save.isPending || unchanged || displayName.trim() === ""}>
          {save.isPending ? "Saving…" : "Save profile"}
        </Button>
      </form>

      <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">Account</h2>
        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[8rem_minmax(0,1fr)]">
          <dt className="text-muted-foreground">Email</dt>
          <dd className="min-w-0 truncate">{membership.email ?? "Not set"}</dd>
          <dt className="text-muted-foreground">Role</dt>
          <dd>{ROLE_LABEL[membership.role]}</dd>
          <dt className="text-muted-foreground">School</dt>
          <dd className="min-w-0 truncate">{membership.schoolName}</dd>
        </dl>
        <p className="mt-4 text-sm text-muted-foreground">
          Your sign-in email and password are changed on your account page.
        </p>
        <Button variant="outline" size="sm" className="mt-3" onClick={openAccount}>
          Manage account
        </Button>
        {accountError && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {accountError}
          </p>
        )}
      </section>
    </div>
  );
}
