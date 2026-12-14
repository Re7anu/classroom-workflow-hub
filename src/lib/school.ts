import type { Database } from "@/integrations/supabase/types";

export type SchoolRole = Database["public"]["Enums"]["school_role"];

export type Membership = {
  userId: string;
  schoolId: string;
  schoolName: string;
  role: SchoolRole;
  displayName: string;
  about: string;
  email: string | null;
};

export const ROLE_LABEL: Record<SchoolRole, string> = {
  admin: "Admin",
  teacher: "Teacher",
  student: "Student",
};

export function isStaff(role: SchoolRole): boolean {
  return role === "admin" || role === "teacher";
}

/** A one-to-one embed arrives as an object, an array or null depending on the relation. */
export function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message: unknown }).message;
    if (typeof message === "string" && message.length > 0) return message;
  }
  return fallback;
}
