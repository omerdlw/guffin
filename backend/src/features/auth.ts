import { z } from "zod";
import { isSeedLoginEnabled } from "#env";
import { route } from "#lib/route";
import {
  signInSeedAccount,
  listSessions,
  revokeOtherSessions,
  revokeSession,
  getOptionalUser,
  auth,
} from "#lib/auth";
import { UserError } from "@omerdlw/core/utils";
import { SITE } from "@guffin/shared/lib/site";
import { eq } from "drizzle-orm";
import { sanitizeNextPath } from "@guffin/shared/features/auth/model";
import { admin } from "#lib/db";
import { accounts } from "#lib/schema";

const redirectTo = (path: string, query: Record<string, string>) => {
  const url = new URL(path, SITE.url);
  for (const [key, value] of Object.entries(query)) {
    url.searchParams.set(key, value);
  }
  return new Response(null, { headers: { location: url.href }, status: 307 });
};

async function readUsername(userId: string): Promise<string | null> {
  const [account] = await admin()
    .db.select({ username: accounts.username })
    .from(accounts)
    .where(eq(accounts.id, userId))
    .limit(1);
  return account?.username ?? null;
}

async function finishSignIn(request: Request): Promise<Response> {
  const next = sanitizeNextPath(new URL(request.url).searchParams.get("next"));
  const user = await getOptionalUser();
  if (!user) return redirectTo("/", { reason: "callback-failed" });
  if (!(await readUsername(user.id))) {
    return redirectTo("/", { setup: "account", next });
  }
  return redirectTo(next, { auth: "login" });
}

const handleAuth = (request: Request) => auth.handler(request);

export const routes = {
  "/api/auth/seed": {
    POST: route(
      {
        body: z.object({ email: z.unknown() }),
        limit: { perMinute: 20, scope: "seed-login" },
      },
      async ({ body }) => {
        if (!isSeedLoginEnabled()) return new Response(null, { status: 404 });
        return { userId: await signInSeedAccount(body.email) };
      },
    ),
  },
  "/api/auth/sessions": {
    GET: route({ caller: "user" }, async ({ user }) => ({
      sessions: await listSessions(user),
    })),
  },
  "/api/auth/sessions/others": {
    POST: route({ caller: "user" }, async ({ user }) => {
      await revokeOtherSessions(user);
      return { revoked: true };
    }),
  },
  "/api/auth/sessions/:sessionId": {
    DELETE: route(
      { caller: "user", params: z.object({ sessionId: z.string().min(1) }) },
      async ({ params: { sessionId }, user }) => {
        if (sessionId === user.sessionId) {
          throw new UserError("To sign out of this device, use Sign out", 400);
        }
        await revokeSession(user.id, sessionId);
        return { revoked: true };
      },
    ),
  },
  "/auth/callback": { GET: finishSignIn },
  "/api/auth/*": { GET: handleAuth, POST: handleAuth },
};
