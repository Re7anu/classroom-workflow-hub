import { queryOptions } from "@tanstack/react-query";

import { getMembership } from "@/lib/membership.functions";

/** Keyed by user so one browser never shows another account's school. */
export const membershipQuery = (userId: string) =>
  queryOptions({
    queryKey: ["membership", userId],
    queryFn: () => getMembership(),
    staleTime: 30_000,
  });
