import { createFileRoute, redirect } from "@tanstack/react-router";

import { Wordmark } from "@/components/app-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { useAuthActions } from "@/hooks/use-auth-actions";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { error?: string; error_description?: string } => {
    const error = search["error"];
    const description = search["error_description"];
    return {
      ...(typeof error === "string" ? { error } : {}),
      ...(typeof description === "string" ? { error_description: description } : {}),
    };
  },
  beforeLoad: ({ context, search }) => {
    if (context.session && !search.error) throw redirect({ to: "/dashboard" });
  },
  head: () => ({
    meta: [
      { title: "Homeroom — homework for schools, handed in and graded" },
      {
        name: "description",
        content:
          "Register your school on Homeroom. Teachers make courses and post homework, students hand in their work, and teachers grade it.",
      },
      { property: "og:title", content: "Homeroom — homework for schools" },
      {
        property: "og:description",
        content: "Teachers post homework, students hand it in, teachers grade it. One place for the whole school.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const STEPS = [
  {
    who: "Schools",
    title: "Register in a minute",
    text: "Whoever registers the school runs it: invite your teachers and students by email.",
  },
  {
    who: "Teachers",
    title: "Post homework, grade it",
    text: "Make a course, add your students, set a due date and points. Read the work and grade it with feedback.",
  },
  {
    who: "Students",
    title: "Hand it in on time",
    text: "See everything that is due across your courses, hand in your work and get your grade back.",
  },
];

function Index() {
  const search = Route.useSearch();
  const { signIn, signUp, error } = useAuthActions();
  const failed = search.error !== undefined;

  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-5">
        <Wordmark />
        <Button variant="ghost" onClick={signIn}>
          Sign in
        </Button>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-20">
        {(failed || error) && (
          <div role="alert" className="mb-6 rounded-lg border border-destructive/30 bg-destructive/10 p-4">
            <p className="font-medium text-destructive">Sign-in did not complete.</p>
            <p className="mt-1 text-sm text-foreground">
              {error ?? search.error_description ?? "Nothing was changed. You can try again."}
            </p>
            <Button className="mt-3" size="sm" onClick={signIn}>
              Try signing in again
            </Button>
          </div>
        )}

        <section className="grid items-center gap-10 py-10 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] md:py-16">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-primary">The school homework app</p>
            <h1 className="mt-4 text-5xl font-semibold leading-[1.05] text-foreground sm:text-6xl">
              Homework, <span className="bg-highlight px-1 text-highlight-foreground">handed in</span> and graded.
            </h1>
            <p className="mt-6 max-w-lg text-lg text-muted-foreground">
              One place for your whole school. Teachers post homework, students hand in their work, and grades come
              back with feedback.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" onClick={signUp}>
                Register your school
              </Button>
              <Button size="lg" variant="outline" onClick={signIn}>
                Sign in
              </Button>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              Invited by your school? Create an account with the email your school invited.
            </p>
          </div>

          <div aria-hidden="true" className="relative mx-auto w-full max-w-sm">
            <div className="absolute inset-0 translate-x-3 translate-y-3 rounded-lg bg-primary" />
            <div className="relative -rotate-1 rounded-lg border border-border bg-card p-6 shadow-lg">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                    Biology · Year 9
                  </p>
                  <p className="mt-1 font-display text-2xl font-semibold">Leaf structure essay</p>
                </div>
                <StatusBadge status="graded" />
              </div>
              <p className="paper-ruled mt-4 text-sm text-foreground">
                The palisade layer sits just below the upper epidermis, where most light arrives. Its cells are packed
                with chloroplasts, which is why…
              </p>
              <div className="mt-5 flex items-end justify-between border-t border-border pt-4">
                <p className="max-w-[60%] text-sm italic text-muted-foreground">
                  “Clear and well argued. Label your diagram next time.”
                </p>
                <p className="rotate-3 rounded-md border-2 border-destructive px-3 py-1 font-display text-2xl font-bold text-destructive">
                  18/20
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="grid gap-4 border-t border-border pt-10 md:grid-cols-3">
          {STEPS.map((step) => (
            <article key={step.who} className="rounded-lg border border-border bg-card p-6">
              <p className="text-xs font-semibold uppercase tracking-widest text-primary">{step.who}</p>
              <h2 className="mt-2 text-xl font-semibold">{step.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{step.text}</p>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
