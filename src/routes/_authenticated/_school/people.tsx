import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMembers } from "@/hooks/use-school-data";
import { supabase } from "@/integrations/supabase/client";
import { privateHead } from "@/lib/head";
import { ROLE_LABEL, errorMessage } from "@/lib/school";

export const Route = createFileRoute("/_authenticated/_school/people")({
  beforeLoad: ({ context }) => {
    if (context.membership.role !== "admin") throw redirect({ to: "/dashboard" });
  },
  head: () => privateHead("People", "Invite teachers and students and manage who belongs to your school."),
  component: People,
});

type InviteRole = "teacher" | "student";

function People() {
  const { membership } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const members = useMembers();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<InviteRole>("teacher");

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
    mutationFn: async () => {
      const address = email.trim().toLowerCase();
      if ((members.data ?? []).some((m) => m.email === address)) {
        throw new Error("That person already belongs to your school.");
      }
      const { error } = await supabase.from("invitations").insert({
        school_id: membership.schoolId,
        email: address,
        role,
        invited_by: membership.userId,
      });
      if (error) {
        throw new Error(
          error.code === "23505" ? "That email has already been invited." : "The invitation could not be saved.",
        );
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["invitations"] });
      setEmail("");
      toast.success("Invitation saved");
    },
    onError: (e) => toast.error(errorMessage(e)),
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
          Invite teachers and students by email. They join {membership.schoolName} when they create an account or
          sign in with that email — Homeroom does not email them, so let them know.
        </p>
        <form
          onSubmit={submit}
          className="mt-5 grid gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-end"
        >
          <div className="space-y-1.5">
            <Label htmlFor="invite-email">Email</Label>
            <Input
              id="invite-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={320}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="invite-role">Role</Label>
            <select
              id="invite-role"
              value={role}
              onChange={(e) => setRole(e.target.value === "student" ? "student" : "teacher")}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="teacher">Teacher</option>
              <option value="student">Student</option>
            </select>
          </div>
          <Button type="submit" disabled={invite.isPending}>
            {invite.isPending ? "Inviting…" : "Invite"}
          </Button>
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
