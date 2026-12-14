import { queryOptions, useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

export const membersQuery = queryOptions({
  queryKey: ["members"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("school_members")
      .select("id, user_id, role, display_name, about, email, created_at")
      .order("display_name");
    if (error) throw error;
    return data;
  },
});

/** People of the school the signed-in user may see, with a name lookup by user id. */
export function useMembers() {
  const query = useQuery(membersQuery);
  const byUserId = new Map((query.data ?? []).map((m) => [m.user_id, m]));
  const nameOf = (userId: string) => {
    const member = byUserId.get(userId);
    return member?.display_name || member?.email || "Former member";
  };
  return { ...query, nameOf };
}
