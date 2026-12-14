import { Link } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { useAuthActions } from "@/hooks/use-auth-actions";
import { lovable } from "@/integrations/lovable-client";
import { ROLE_LABEL, type Membership } from "@/lib/school";

export function Wordmark() {
  return (
    <span className="font-display text-xl font-semibold tracking-tight text-foreground">
      Home<span className="bg-highlight px-0.5 text-highlight-foreground">room</span>
    </span>
  );
}

const navClass =
  "rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground data-[status=active]:bg-accent data-[status=active]:text-accent-foreground";

export function AppHeader({ membership }: { membership: Membership }) {
  const { data: session } = lovable.auth.useSession();
  const { signOut, openAccount, error } = useAuthActions();
  const user = session?.user;
  const name = membership.displayName || user?.name || user?.email || "Signed in";

  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <Link to="/dashboard" className="shrink-0">
          <Wordmark />
        </Link>
        <nav className="flex items-center gap-1" aria-label="Main">
          <Link to="/dashboard" className={navClass}>
            Courses
          </Link>
          {membership.role === "student" && (
            <Link to="/grades" className={navClass}>
              Grades
            </Link>
          )}
          {membership.role === "admin" && (
            <Link to="/people" className={navClass}>
              People
            </Link>
          )}
          <Link to="/profile" className={navClass}>
            Profile
          </Link>
        </nav>
        <div className="ml-auto flex min-w-0 flex-wrap items-center gap-2">
          {user?.image && <img src={user.image} alt="" className="size-7 shrink-0 rounded-full" />}
          <div className="min-w-0 text-right text-sm leading-tight">
            <p className="truncate font-medium text-foreground">{name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {ROLE_LABEL[membership.role]} · {membership.schoolName}
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={openAccount}>
            Manage account
          </Button>
          <Button variant="outline" size="sm" onClick={signOut}>
            Sign out
          </Button>
        </div>
        {error && (
          <p role="alert" className="w-full text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </header>
  );
}
