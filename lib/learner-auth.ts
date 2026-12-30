import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";

import { buildSsoProviders } from "@/lib/auth";
import { getClientIp } from "@/lib/client-ip";
import { env } from "@/lib/env";
import { isCurrentSessionVersion, sessionMaxAgeSeconds } from "@/lib/session";
import { getOperationsSettings } from "@/lib/settings";
import { rateLimit } from "@/lib/rate-limit";
import {
  consumeLearnerMagicToken,
  getLearnerAccountById,
  recordLearnerLogin,
  resolveSsoLearner,
  verifyLearnerCredentials,
} from "@/lib/db/learners";
import { toSsoProviderKey } from "@/lib/db/sso";
import {
  learnerLoginSchema,
  learnerMagicTokenSchema,
} from "@/lib/schemas/learner-auth";

// Learner authentication is a second Auth.js instance with its own basePath
// and every cookie name overridden, so a learner session can never be mistaken
// for a staff session (or vice versa). SSO provider credentials are shared with
// staff settings, but the IdP applications need the learner callback URLs
// registered separately (see docs/configuration/sso.md).

const secure = env.APP_URL.startsWith("https://");
export const learnerCookieSecure = secure;
const cookiePrefix = secure ? "__Secure-" : "";
const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure,
};

export const { handlers, auth, signIn, signOut } = NextAuth(async () => {
  const { sessionTimeoutMinutes } = await getOperationsSettings();
  return {
    basePath: "/api/learner-auth",
    // Match the staff instance: AUTH_URL is derived from APP_URL, so trusting
    // the host is safe by default and can be disabled explicitly.
    trustHost: process.env.AUTH_TRUST_HOST !== "false",
    session: {
      strategy: "jwt",
      maxAge: sessionMaxAgeSeconds(sessionTimeoutMinutes),
    },
    pages: { signIn: "/learn/login" },
    cookies: {
      sessionToken: {
        name: `${cookiePrefix}learner_session`,
        options: cookieOptions,
      },
      callbackUrl: {
        name: `${cookiePrefix}learner_callback_url`,
        options: cookieOptions,
      },
      csrfToken: {
        name: `${cookiePrefix}learner_csrf`,
        options: cookieOptions,
      },
      pkceCodeVerifier: {
        name: `${cookiePrefix}learner_pkce`,
        options: cookieOptions,
      },
      state: {
        name: `${cookiePrefix}learner_state`,
        options: cookieOptions,
      },
      nonce: {
        name: `${cookiePrefix}learner_nonce`,
        options: cookieOptions,
      },
    },
    providers: [
      Credentials({
        id: "credentials",
        credentials: {
          email: { label: "Email", type: "email" },
          password: { label: "Password", type: "password" },
        },
        authorize: async (rawCredentials, request) => {
          const clientIp = request?.headers
            ? getClientIp(request.headers)
            : "unknown";
          if (!rateLimit("learner-login", clientIp, 10)) {
            return null;
          }

          const parsed = learnerLoginSchema.safeParse(rawCredentials);
          if (!parsed.success) return null;

          const account = await verifyLearnerCredentials(
            parsed.data.email,
            parsed.data.password,
          );
          if (!account) return null;

          await recordLearnerLogin(account.id);
          return {
            id: account.id,
            email: account.email,
            name: account.name ?? account.email,
            roleId: "",
            sessionVersion: account.sessionVersion,
          };
        },
      }),
      Credentials({
        id: "magic",
        credentials: {
          token: { label: "Token", type: "text" },
        },
        authorize: async (rawCredentials, request) => {
          const clientIp = request?.headers
            ? getClientIp(request.headers)
            : "unknown";
          if (!rateLimit("learner-magic", clientIp, 20)) {
            return null;
          }

          const parsed = learnerMagicTokenSchema.safeParse(rawCredentials);
          if (!parsed.success) return null;

          const account = await consumeLearnerMagicToken(parsed.data.token);
          if (!account || account.disabled) return null;

          await recordLearnerLogin(account.id);
          return {
            id: account.id,
            email: account.email,
            name: account.name ?? account.email,
            roleId: "",
            sessionVersion: account.sessionVersion,
          };
        },
      }),
      ...(await buildSsoProviders()),
    ],
    callbacks: {
      signIn: async ({ user, account }) => {
        if (
          !account ||
          account.provider === "credentials" ||
          account.provider === "magic"
        ) {
          return true;
        }

        const provider = toSsoProviderKey(account.provider);
        if (!provider || !account.providerAccountId) {
          return false;
        }

        const learner = await resolveSsoLearner({
          provider,
          providerId: account.providerAccountId,
          email: user.email,
          name: user.name,
          emailVerified: (user as { emailVerified?: boolean } | undefined)
            ?.emailVerified,
        });
        if (!learner) return false;

        // Carry the local learner account id into the JWT callback. The IdP's
        // `sub` must never become the local identity.
        user.id = learner.id;
        user.email = learner.email;
        user.name = learner.name ?? learner.email;
        user.sessionVersion = learner.sessionVersion;
        await recordLearnerLogin(learner.id);
        return true;
      },
      jwt: async ({ token, user }) => {
        if (user?.id) {
          token.learnerId = user.id;
          token.sessionVersion = user.sessionVersion;
        }
        return token;
      },
      session: async ({ session, token }) => {
        session.learnerId =
          typeof token.learnerId === "string" ? token.learnerId : undefined;
        session.sessionVersion =
          typeof token.sessionVersion === "number"
            ? token.sessionVersion
            : undefined;
        return session;
      },
    },
  };
});

export type LearnerSession = {
  accountId: string;
  email: string;
  name: string | null;
};

export async function getLearnerSession(): Promise<LearnerSession | null> {
  const session = await auth();
  if (!session?.learnerId) return null;

  // Re-check the account on every request so a disabled, deleted, or
  // password-changed learner loses access immediately rather than at JWT expiry.
  const account = await getLearnerAccountById(session.learnerId);
  if (
    !account ||
    account.disabled ||
    !isCurrentSessionVersion(session.sessionVersion, account.sessionVersion)
  ) {
    return null;
  }

  return {
    accountId: account.id,
    email: account.email,
    name: account.name,
  };
}
