import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Membership } from "@/lib/school";
import { claimInvitation, createSchoolWithAdmin, updateOwnProfile } from "@/lib/membership.server";

/** The signed-in user as the auth server sees them; null when the session does not match the caller. */
async function sessionUser(userId: string) {
  const { getRequest } = await import("@tanstack/react-start/server");
  const { lovable } = await import("@/integrations/lovable.server");
  const request = getRequest();
  const session = request ? await lovable.auth.getClientSession({ request }) : null;
  if (!session || session.user.id !== userId) return null;
  return { id: userId, email: session.user.email ?? null, name: session.user.name ?? null };
}

/** The caller's school and role. Claims an open invitation for their email first when they have none. */
export const getMembership = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Membership | null> => {
    const read = async () => {
      const { data, error } = await context.supabase
        .from("school_members")
        .select("school_id, role, display_name, about, email, schools(name)")
        .eq("user_id", context.userId)
        .maybeSingle();
      if (error) throw new Error("Could not load your school.");
      return data;
    };

    let row = await read();
    if (!row) {
      const user = await sessionUser(context.userId);
      if (user && (await claimInvitation(user))) row = await read();
    }
    if (!row) return null;

    const school = Array.isArray(row.schools) ? row.schools[0] : row.schools;
    return {
      userId: context.userId,
      schoolId: row.school_id,
      schoolName: school?.name ?? "Your school",
      role: row.role,
      displayName: row.display_name,
      about: row.about,
      email: row.email,
    };
  });

/** Registers a new school. Whoever registers it becomes its admin. */
export const createSchool = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        schoolName: z.string().trim().min(1, "Enter the school's name.").max(120),
        yourName: z.string().trim().min(1, "Enter your name.").max(80),
      })
      .parse(data),
  )
  .handler(async ({ data, context }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const { data: existing, error } = await context.supabase
      .from("school_members")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) return { ok: false, error: "Could not check your account. Please try again." };
    if (existing) return { ok: false, error: "You already belong to a school." };

    const user = (await sessionUser(context.userId)) ?? { id: context.userId, email: null, name: null };
    return createSchoolWithAdmin(user, data.schoolName, data.yourName);
  });

/** Saves the caller's own name and details. Their school and role are never touched. */
export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        displayName: z.string().trim().min(1, "Enter your name.").max(80),
        about: z.string().trim().max(500),
      })
      .parse(data),
  )
  .handler(async ({ data, context }): Promise<{ ok: true } | { ok: false; error: string }> =>
    updateOwnProfile(context.userId, data),
  );
