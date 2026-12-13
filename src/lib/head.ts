/** head() for signed-in pages: named, described, and kept out of search results. */
export function privateHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} — Homeroom` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} — Homeroom` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  };
}

export function formatDue(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
