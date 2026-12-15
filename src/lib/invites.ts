/** Most emails one paste may invite. */
export const MAX_INVITES_PER_PASTE = 500;

export type ParsedEmails = {
  /** Lower-cased, each address once, in the order pasted. */
  emails: string[];
  /** Pieces that contain an @ but are not a usable address. */
  invalid: string[];
};

const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;.]+$/;

/**
 * Pulls the addresses out of a pasted list. Addresses may be separated by new
 * lines, spaces, commas or semicolons, and may come as "Name <address>".
 * Words without an @ (names, a column heading) are ignored.
 */
export function parseEmailList(text: string): ParsedEmails {
  const seen = new Set<string>();
  const emails: string[] = [];
  const invalid: string[] = [];
  for (const piece of text.split(/[\s,;]+/)) {
    if (!piece.includes("@")) continue;
    const address = piece
      .replace(/^mailto:/i, "")
      .replace(/^[<("']+|[>)"'.]+$/g, "")
      .toLowerCase();
    if (!EMAIL.test(address) || address.length > 320) {
      if (!invalid.includes(piece)) invalid.push(piece);
      continue;
    }
    if (seen.has(address)) continue;
    seen.add(address);
    emails.push(address);
  }
  return { emails, invalid };
}

/** Splits the pasted addresses into those to invite and those who are already members or invited. */
export function splitNewInvites(
  emails: string[],
  alreadyKnown: Iterable<string>,
): { toInvite: string[]; skipped: string[] } {
  const known = new Set([...alreadyKnown].map((e) => e.trim().toLowerCase()));
  const toInvite: string[] = [];
  const skipped: string[] = [];
  for (const email of emails) (known.has(email) ? skipped : toInvite).push(email);
  return { toInvite, skipped };
}
