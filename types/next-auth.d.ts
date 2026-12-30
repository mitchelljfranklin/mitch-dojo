import { type DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    // Set only by the learner Auth.js instance; staff sessions omit it.
    learnerId?: string;
    sessionVersion?: number;
    user: {
      id: string;
      roleId: string;
      roleName: string;
      permissions: string[];
    } & DefaultSession["user"];
  }

  interface User {
    roleId: string;
    roleName?: string;
    learnerId?: string;
    sessionVersion?: number;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    learnerId?: string;
    sessionVersion?: number;
  }
}
