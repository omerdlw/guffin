import {
  createServer,
  type RateLimitStore,
  defineStep,
  provide,
  rateLimit,
  requireSecret,
  sameOrigin,
  ServerFailure,
} from "@omerdlw/core/server";
import { checkRateLimit, apiErrorResponse, getClientIp } from "#lib/security";
import { BAD_REQUEST, RATE_LIMITED } from "@guffin/shared/lib/result";
import { trimToNull, UserError } from "@omerdlw/core/utils";
import type { z } from "zod";
import { SITE } from "@guffin/shared/lib/site";
import { type AuthUser, getOptionalUser, requireUser } from "#lib/auth";

export const kit = createServer({
  messages: {
    forbidden: BAD_REQUEST,
    rateLimited: RATE_LIMITED,
    unauthorized: "Unauthorized",
  },
  name: "Server",
});

export const rateStore: RateLimitStore = {
  async hit(key, limit) {
    const result = await checkRateLimit(key, limit);
    return {
      allowed: result.success,
      remaining: result.remaining,
      resetAt: result.resetTime,
    };
  },
};

type Caller = "anyone" | "cron" | "frontend" | "user" | "viewer";

type Schema = z.ZodType | undefined;

type Parsed<S extends Schema> = S extends z.ZodType ? z.output<S> : undefined;

type UserOf<C extends Caller> = C extends "user"
  ? AuthUser
  : C extends "viewer"
    ? AuthUser | null
    : null;

interface RouteOptions<
  C extends Caller,
  Q extends Schema,
  B extends Schema,
  P extends Schema,
> {
  body?: B;
  caller?: C;
  fallback?: string;
  limit?: { perMinute: number; scope: string };
  name?: string;
  params?: P;
  query?: Q;
  status?: number;
}

interface RouteInput<
  C extends Caller,
  Q extends Schema,
  B extends Schema,
  P extends Schema,
> {
  body: Parsed<B>;
  params: Parsed<P>;
  query: Parsed<Q>;
  request: Request;
  user: UserOf<C>;
}

type RouteContext = { params: Promise<Record<string, string | string[]>> };

function read<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const custom = result.error.issues.find((issue) => issue.code === "custom");
  throw new UserError(custom?.message ?? BAD_REQUEST, 400);
}

async function callerOf(caller: Caller): Promise<AuthUser | null> {
  if (caller === "user") return requireUser();
  if (caller === "viewer") return getOptionalUser();
  return null;
}

const SECRETS: Partial<Record<Caller, () => string | null>> = {
  cron: () => trimToNull(process.env.CRON_SECRET),
  frontend: () => trimToNull(process.env.BACKEND_SECRET),
};

const OWN_ORIGIN = { allowed: [new URL(SITE.url).origin] };

export function route<
  C extends Caller = "anyone",
  Q extends Schema = undefined,
  B extends Schema = undefined,
  P extends Schema = undefined,
>(
  options: RouteOptions<C, Q, B, P>,
  work: (input: RouteInput<C, Q, B, P>) => Promise<object | Response | null>,
): (request: Request, context: RouteContext) => Promise<Response> {
  const { caller = "anyone", fallback, limit, name, status } = options;
  const secret = SECRETS[caller];
  const guarded = kit
    .named(name ?? "API route")
    .use(
      defineStep(async ({ next }) => {
        try {
          return await next();
        } catch (error) {
          if (error instanceof ServerFailure) throw error;
          return apiErrorResponse(error, { fallback, name, status });
        }
      }),
    )
    .use(secret ? requireSecret({ secret }) : sameOrigin(OWN_ORIGIN))
    .use(
      provide(async ({ call }) => ({
        request: call.request as Request,
        user: await callerOf(caller),
      })),
    );
  const steps = limit
    ? guarded.use(
        rateLimit<{ request: Request; user: AuthUser | null }>({
          key: ({ context }) =>
            context.user?.id ?? getClientIp(context.request),
          limit: limit.perMinute,
          scope: limit.scope,
          store: rateStore,
        }),
      )
    : guarded;
  return (request, context) =>
    steps.route(async ({ context: { user } }) => {
      const result = await work({
        body: (options.body &&
          read(
            options.body,
            await request.json().catch(() => ({})),
          )) as Parsed<B>,
        params: (options.params &&
          read(options.params, await context.params)) as Parsed<P>,
        query: (options.query &&
          read(
            options.query,
            Object.fromEntries(new URL(request.url).searchParams),
          )) as Parsed<Q>,
        request,
        user: user as UserOf<C>,
      });
      return result instanceof Response ? result : Response.json(result);
    })(request, context);
}
