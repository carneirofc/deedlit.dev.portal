import type { DefaultSession } from "next-auth";
import type { GitHubGrant } from "@/lib/auth/github";

declare module "next-auth" {
  interface Session {
    user: {
      username?: string;
      provider?: string;
      subject?: string;
      access?: string;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    username?: string;
    provider?: string;
    subject?: string;
    verifiedEmail?: string;
    groups?: string[];
    githubGrant?: GitHubGrant;
    signedInAt?: number;
  }
}
