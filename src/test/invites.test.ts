import { describe, expect, it } from "vitest";

import { parseEmailList, splitNewInvites } from "@/lib/invites";

describe("parseEmailList", () => {
  it("reads addresses separated by new lines, commas, semicolons and spaces", () => {
    const { emails, invalid } = parseEmailList("a@school.org\nb@school.org, c@school.org;d@school.org  e@school.org");
    expect(emails).toEqual(["a@school.org", "b@school.org", "c@school.org", "d@school.org", "e@school.org"]);
    expect(invalid).toEqual([]);
  });

  it("lower-cases addresses and keeps each one once", () => {
    expect(parseEmailList("Amy@School.org\namy@school.org\nAMY@SCHOOL.ORG").emails).toEqual(["amy@school.org"]);
  });

  it("reads 'Name <address>' entries and ignores names and headings", () => {
    const { emails, invalid } = parseEmailList('Email\nAmy Lee <amy@school.org>,\n"Bo Chen" <bo@school.org>');
    expect(emails).toEqual(["amy@school.org", "bo@school.org"]);
    expect(invalid).toEqual([]);
  });

  it("reports pieces that look like an address but are not one", () => {
    const { emails, invalid } = parseEmailList("amy@school.org\nbo@school\n@school.org\ncy@@school.org");
    expect(emails).toEqual(["amy@school.org"]);
    expect(invalid).toEqual(["bo@school", "@school.org", "cy@@school.org"]);
  });

  it("finds nothing in an empty paste", () => {
    expect(parseEmailList("  \n ")).toEqual({ emails: [], invalid: [] });
  });
});

describe("splitNewInvites", () => {
  it("skips people who are already members or invited, whatever the letter case", () => {
    expect(splitNewInvites(["amy@school.org", "bo@school.org", "cy@school.org"], ["Bo@School.org"])).toEqual({
      toInvite: ["amy@school.org", "cy@school.org"],
      skipped: ["bo@school.org"],
    });
  });
});
