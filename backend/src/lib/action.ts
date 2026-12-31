import {
  defineStep,
  failure,
  optionalAuth,
  provide,
  rateLimit,
  SERVER_CODE,
  type ServerBuilder,
  ServerFailure,
} from "@omerdlw/core/server";
import { report } from "@omerdlw/core/utils";
import { z } from "zod";
import {
  type AuthUser,
  getOptionalUser,
  requireUser,
  getViewerSession,
} from "#lib/auth";
import { type Session, toServerMessage, viewer } from "#lib/db";
import { kit, rateStore } from "#lib/route";
import { UUID_PATTERN } from "@guffin/shared/lib/params";
import {
  type ActionResult,
  BAD_REQUEST,
  fail,
  ok,
} from "@guffin/shared/lib/result";

export const TMDB_ID = z.int().positive();

export const ID = z.string().regex(UUID_PATTERN);

export const OFFSET = z.int().nonnegative().catch(0);

export const oneOf = <K extends string>(
  table: Record<K, unknown>,
  fallback: NoInfer<K>,
) => z.enum(Object.keys(table) as [K, ...K[]]).catch(fallback);

interface Page {
  items: unknown[];
  next: number | null;
  total: number;
}

export function pageLoader<I extends z.ZodType, P extends Page>(
  input: I,
  work: (input: z.output<I>) => Promise<P>,
): (raw: z.input<I>) => Promise<P> {
  return async (raw) => {
    const parsed = input.safeParse(raw);
    return parsed.success
      ? work(parsed.data)
      : ({ items: [], next: null, total: 0 } as Page as P);
  };
}

type Inputs = readonly z.core.SomeType[];

type Args<I extends Inputs> = z.input<z.ZodTuple<I, null>>;

type Parsed<I extends Inputs> = z.output<z.ZodTuple<I, null>>;

interface ActionOptions<I extends Inputs> {
  fallback: string;
  input: I;
  invalid?: string;
  message?: (error: unknown) => string | null;
  name: string;
}

interface WriteOptions<I extends Inputs> extends ActionOptions<I> {
  perMinute?: number | null;
  scope?: string;
}

function parse<I extends Inputs>(
  options: ActionOptions<I>,
  args: readonly unknown[],
): { args: Parsed<I> } | { error: string } {
  const result = z
    .tuple(options.input as unknown as [z.ZodType])
    .safeParse([...args]);
  if (result.success) return { args: result.data as unknown as Parsed<I> };
  const custom = result.error.issues.find((issue) => issue.code === "custom");
  return { error: custom?.message ?? options.invalid ?? BAD_REQUEST };
}

function recover(options: ActionOptions<Inputs>) {
  return defineStep(async ({ next }) => {
    try {
      return await next();
    } catch (error) {
      if (error instanceof ServerFailure) throw error;
      report(options.name, error);
      return failure(
        SERVER_CODE.FAILED,
        options.message?.(error) ??
          toServerMessage(error, { fallback: options.fallback }),
      );
    }
  });
}

async function run<C extends object, T extends object>(
  steps: ServerBuilder<C>,
  work: (context: C) => Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  const outcome = await steps.action(async ({ context }) =>
    ok(await work(context)),
  )();
  return outcome.success
    ? (outcome.data as ActionResult<T>)
    : fail(String(outcome.error));
}

function checked<I extends Inputs, T extends object>(
  options: ActionOptions<I>,
  execute: (args: Parsed<I>) => Promise<ActionResult<T>>,
): (...args: Args<I>) => Promise<ActionResult<T>> {
  return async (...raw) => {
    const input = parse(options, raw);
    return "error" in input ? fail(input.error) : execute(input.args);
  };
}

export function action<const I extends Inputs, T extends object = object>(
  options: ActionOptions<I>,
  work: (args: Parsed<I>) => Promise<ActionResult<T>>,
): (...args: Args<I>) => Promise<ActionResult<T>> {
  const steps = kit.named(options.name).use(recover(options));
  return checked(options, (args) => run(steps, () => work(args)));
}

export function readAction<const I extends Inputs, T extends object = object>(
  options: ActionOptions<I>,
  work: (
    args: Parsed<I>,
    context: { session: Session; userId: string | null },
  ) => Promise<ActionResult<T>>,
): (...args: Args<I>) => Promise<ActionResult<T>> {
  const steps = kit
    .named(options.name)
    .use(recover(options))
    .use(optionalAuth(() => getOptionalUser()));
  return checked(options, (args) =>
    run(steps, ({ user }) => {
      const userId = user?.id ?? null;
      return work(args, { session: viewer(userId), userId });
    }),
  );
}

export function writeAction<const I extends Inputs, T extends object = object>(
  options: WriteOptions<I>,
  work: (
    args: Parsed<I>,
    context: { session: Session; userId: string },
  ) => Promise<ActionResult<T>>,
): (...args: Args<I>) => Promise<ActionResult<T>> {
  const { perMinute = 120, scope = "account-change" } = options;
  const signedIn = kit
    .named(options.name)
    .use(recover(options))
    .use(provide(async () => ({ user: await requireUser() })));
  const steps =
    perMinute === null
      ? signedIn
      : signedIn.use(
          rateLimit<{ user: AuthUser }>({
            key: ({ context }) => context.user.id,
            limit: perMinute,
            scope,
            store: rateStore,
          }),
        );
  return checked(options, (args) =>
    run(steps, ({ user }) =>
      work(args, { session: viewer(user.id), userId: user.id }),
    ),
  );
}

type Viewer = "session" | "viewerId";

export function forViewer<I extends { session: Session }, T>(
  work: (input: I) => Promise<T>,
): (input: Omit<I, Viewer>) => Promise<T> {
  return async (input) => {
    const user = await getOptionalUser();
    const viewerId = user?.id ?? null;
    return work({ ...input, session: viewer(viewerId), viewerId } as never);
  };
}

export function withSession<A extends unknown[], T>(
  work: (session: Session, ...args: A) => PromiseLike<T>,
): (...args: A) => Promise<T> {
  return async (...args) => work(await getViewerSession(), ...args);
}
