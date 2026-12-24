import type { Session } from "next-auth";

/** Two letters to stand for a user where there is no room for a name. */
export function initials(user: Session["user"]): string {
  const source = user?.name || user?.username || user?.email || "?";
  const parts = source.replace(/@.*$/, "").split(/[\s._-]+/).filter(Boolean);
  const letters = parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : source.slice(0, 2);
  return letters.toUpperCase();
}
