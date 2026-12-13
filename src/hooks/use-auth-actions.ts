import { useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { lovable } from "@/integrations/lovable-client";
import { errorMessage } from "@/lib/school";

const LOCALE = "en";
const OPTIONS = { callbackURL: "/dashboard", errorCallbackURL: "/", locale: LOCALE };

/** Sign-in controls. Each starts straight from the click so the browser allows its popup. */
export function useAuthActions() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  const finish = (result: { error?: unknown }) => {
    if (result.error) setError(errorMessage(result.error, "That did not complete. Please try again."));
    else void router.invalidate();
  };

  return {
    error,
    signIn: () => {
      setError(null);
      void lovable.auth.signIn(OPTIONS).then(finish);
    },
    signUp: () => {
      setError(null);
      void lovable.auth.signUp(OPTIONS).then(finish);
    },
    signOut: () => {
      setError(null);
      void lovable.auth.signOut({ callbackURL: "/" }).then(finish);
    },
    openAccount: () => {
      const result = lovable.auth.openAccount({ locale: LOCALE });
      setError(result.error ? errorMessage(result.error, "The account page could not be opened.") : null);
    },
  };
}
