import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMembers } from "@/hooks/use-school-data";
import { supabase } from "@/integrations/supabase/client";
import { privateHead } from "@/lib/head";
import { MAX_INVITES_PER_PASTE, parseEmailList, splitNewInvites } from "@/lib/invites";
import { ROLE_LABEL, errorMessage } from "@/lib/school";

export const Route = createFileRoute("/_authenticated/_school/people")({
  beforeLoad: ({ context }) => {
    if (context.membership.role !== "admin") throw redirect({ to: "/dashboard" });
  },
  head: () => privateHead("People", "Invite teachers and students and manage who belongs to your school."),
  component: People,
});

type InviteRole = "teacher" | "student";

type InviteResult = { invited: number; role: InviteRole; skipped: string[]; invalid: string[] };

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function People() {
  const { membership } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const members = useMembers();
  const [pasted, setPasted] = useState("");
  const [role, setRole] = useState<InviteRole>("student");
  const [result, setResult] = useState<InviteResult | null>(null);
  const parsed = parseEmailList(pasted);

  const invitations = useQuery({
    queryKey: ["invitations"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invitations")
        .select("id, email, role")
        .is("used_at", null)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const invite = useMutation({
    mutationFn: async (): Promise<InviteResult> => {
      const { emails, invalid } = parseEmailList(pasted);
      if (emails.length === 0) throw new Error("Paste at least one email address.");
      if (emails.length > MAX_INVITES_PER_PASTE) {
        throw new Error(`Invite up to ${MAX_INVITES_PER_PASTE} people at a time.`);
      }

      // An email can be invited once per school, so look up the ones already on file.
      const known = (members.data ?? []).flatMap((m) => (m.email ? [m.email] : []));
      for (let start = 0; start < emails.length; start += 100) {
        const { data, error } = await supabase
          .from("invitations")
          .select("email")
          .in("email", emails.slice(start, start + 100));
        if (error) throw new Error("The invitations could not be checked. Please try again.");
        known.push(...data.map((row) => row.email));
      }

      const { toInvite, skipped } = splitNewInvites(emails, known);
      if (toInvite.length > 0) {
        const { error } = await supabase.from("invitations").insert(
          toInvite.map((address) => ({
            school_id: membership.schoolId,
            email: address,
            role,
            invited_by: membership.userId,
          })),
        );
        if (error) {
          throw new Error(
            error.code === "23505"
              ? "Someone on the list was invited a moment ago. Nobody was invited — please try again."
              : "The invitations could not be saved. Nobody was invited.",
          );
        }
      }
      return { invited: toInvite.length, role, skipped, invalid };
    },
    onSuccess: async (outcome) => {
      await queryClient.invalidateQueries({ queryKey: ["invitations"] });
      setResult(outcome);
      // Leave the addresses that need fixing in the box.
      setPasted(outcome.invalid.join("\n"));
      if (outcome.invited > 0) toast.success(`${plural(outcome.invited, "invitation")} saved`);
    },
    onError: (e) => {
      setResult(null);
      toast.error(errorMessage(e));
    },
  });

  const cancelInvite = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("invitations").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["invitations"] }),
    onError: (e) => toast.error(errorMessage(e, "The invitation could not be cancelled.")),
  });

  const removeMember = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("school_members").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["members"] });
      toast.success("Removed from your school");
    },
    onError: (e) => toast.error(errorMessage(e, "That person could not be removed.")),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    invite.mutate();
  };

  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-3xl font-semibold">People</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Invite teachers and students by email — one person or a whole class at once. They join{" "}
          {membership.schoolName} when they create an account or sign in with that email. Homeroom does not email
          them, so let them know.
        </p>
        <form onSubmit={submit} className="mt-5 space-y-3 rounded-lg border border-border bg-card p-4">
          <div className="space-y-1.5">
            <Label htmlFor="invite-emails">Email addresses</Label>
            <Textarea
              id="invite-emails"
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              rows={5}
              placeholder={"amy.lee@school.org\nbo.chen@school.org"}
              aria-describedby="invite-emails-hint"
              className="font-mono text-sm"
            />
            <p id="invite-emails-hint" className="text-xs text-muted-foreground">
              Paste a list — one per line, or separated by commas or spaces.
              {parsed.emails.length > 0 && (
                <span className="font-medium text-foreground"> {plural(parsed.emails.length, "email")} found.</span>
              )}
              {parsed.invalid.length > 0 && (
                <span className="text-destructive">
                  {" "}
                  {parsed.invalid.length === 1 ? "1 doesn't" : `${parsed.invalid.length} don't`} look like an email:{" "}
                  {parsed.invalid.slice(0, 5).join(", ")}
                  {parsed.invalid.length > 5 ? "…" : ""}
                </span>
              )}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-[10rem_auto] sm:items-end sm:justify-start">
            <div className="space-y-1.5">
              <Label htmlFor="invite-role">Invite as</Label>
              <select
                id="invite-role"
                value={role}
                onChange={(e) => setRole(e.target.value === "teacher" ? "teacher" : "student")}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="student">Students</option>
                <option value="teacher">Teachers</option>
              </select>
            </div>
            <Button type="submit" disabled={invite.isPending || members.isPending || parsed.emails.length === 0}>
              {invite.isPending
                ? "Inviting…"
                : parsed.emails.length > 1
                  ? `Invite ${parsed.emails.length} ${role}s`
                  : `Invite ${role}`}
            </Button>
          </div>
          {result && (
            <div role="status" className="rounded-md border border-border bg-background p-3 text-sm">
              <p className="font-medium">
                {result.invited > 0
                  ? `${plural(result.invited, result.role)} invited.`
                  : "Nobody new was invited."}
              </p>
              {result.skipped.length > 0 && (
                <p className="mt-1 break-words text-muted-foreground">
                  Already a member or invited, so left as they are: {result.skipped.join(", ")}
                </p>
              )}
              {result.invalid.length > 0 && (
                <p className="mt-1 break-words text-destructive">
                  Not invited because they don't look like an email (still in the box to fix):{" "}
                  {result.invalid.join(", ")}
                </p>
              )}
            </div>
          )}
        </form>
      </section>

      <section>
        <h2 className="text-xl font-semibold">Waiting to join</h2>
        {invitations.isPending ? (
          <p className="mt-3 text-sm text-muted-foreground">Loading invitations…</p>
        ) : invitations.isError ? (
          <p role="alert" className="mt-3 text-sm text-destructive">
            The invitations could not be loaded.
          </p>
        ) : invitations.data.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No open invitations.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border rounded-lg border border-border bg-card">
            {invitations.data.map((invitation) => (
              <li
                key={invitation.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5"
              >
                <p className="min-w-0 truncate text-sm">
                  <span className="font-medium">{invitation.email}</span>{" "}
                  <span className="text-muted-foreground">· {ROLE_LABEL[invitation.role]}</span>
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => cancelInvite.mutate(invitation.id)}
                  aria-label={`Cancel invitation for ${invitation.email}`}
                >
                  Cancel
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-xl font-semibold">Members</h2>
        {members.isPending ? (
          <p className="mt-3 text-sm text-muted-foreground">Loading members…</p>
        ) : members.isError ? (
          <p role="alert" className="mt-3 text-sm text-destructive">
            The members could not be loaded.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border rounded-lg border border-border bg-card">
            {members.data.map((member) => (
              <li key={member.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {member.display_name || member.email || "Member"}
                    {member.user_id === membership.userId && (
                      <span className="font-normal text-muted-foreground"> (you)</span>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {ROLE_LABEL[member.role]}
                    {member.email ? ` · ${member.email}` : ""}
                  </p>
                  {member.about && <p className="mt-1 line-clamp-2 text-xs text-foreground">{member.about}</p>}
                </div>
                {member.user_id !== membership.userId && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (window.confirm(`Remove ${member.display_name || member.email} from your school?`)) {
                        removeMember.mutate(member.id);
                      }
                    }}
                  >
                    Remove
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
