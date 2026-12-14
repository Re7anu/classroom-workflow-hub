import { supabaseAdmin } from "@/integrations/supabase/client.server";

type SignedInUser = { id: string; email: string | null; name: string | null };

function fallbackName(user: SignedInUser): string {
  return user.name?.trim() || user.email?.split("@")[0] || "Member";
}

/**
 * Gives the user the school and role of the oldest open invitation for their
 * sign-in email. Callers pass an id and email the server verified itself.
 * A used invitation never grants again.
 */
export async function claimInvitation(user: SignedInUser): Promise<boolean> {
  if (!user.email) return false;
  const email = user.email.trim().toLowerCase();

  const { data: invitation, error } = await supabaseAdmin
    .from("invitations")
    .select("id, school_id, role")
    .eq("email", email)
    .is("used_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error("Could not read invitations", error);
    return false;
  }
  if (!invitation || invitation.role === "admin") return false;

  // user_id is unique, so someone who already belongs to a school is left alone.
  const { error: memberError } = await supabaseAdmin.from("school_members").insert({
    school_id: invitation.school_id,
    user_id: user.id,
    role: invitation.role,
    display_name: fallbackName(user),
    email,
  });
  if (memberError) {
    console.error("Could not add invited member", memberError);
    return false;
  }

  const { error: usedError } = await supabaseAdmin
    .from("invitations")
    .update({ used_at: new Date().toISOString() })
    .eq("id", invitation.id);
  if (usedError) console.error("Could not mark invitation used", usedError);
  return true;
}

/** Creates a school with the given user as its admin. The caller checks they have no school yet. */
export async function createSchoolWithAdmin(
  user: SignedInUser,
  schoolName: string,
  displayName: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: school, error } = await supabaseAdmin
    .from("schools")
    .insert({ name: schoolName, created_by: user.id })
    .select("id")
    .single();
  if (error || !school) {
    console.error("Could not create school", error);
    return { ok: false, error: "The school could not be created. Please try again." };
  }

  const { error: memberError } = await supabaseAdmin.from("school_members").insert({
    school_id: school.id,
    user_id: user.id,
    role: "admin",
    display_name: displayName,
    email: user.email?.trim().toLowerCase() ?? null,
  });
  if (memberError) {
    console.error("Could not add school admin", memberError);
    await supabaseAdmin.from("schools").delete().eq("id", school.id);
    return { ok: false, error: "You already belong to a school." };
  }
  return { ok: true };
}

/** Saves a member's own name and details. Only these fields: school and role stay as they are. */
export async function updateOwnProfile(
  userId: string,
  profile: { displayName: string; about: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await supabaseAdmin
    .from("school_members")
    .update({ display_name: profile.displayName, about: profile.about })
    .eq("user_id", userId)
    .select("id");
  if (error) {
    console.error("Could not update profile", error);
    return { ok: false, error: "Your profile could not be saved. Please try again." };
  }
  if (data.length === 0) return { ok: false, error: "You do not belong to a school yet." };
  return { ok: true };
}
