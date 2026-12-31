import { err, ok, type Result } from "@omerdlw/core/result";
import { report } from "@omerdlw/core/utils";
import {
  TMDB_API_BASE_URL,
  TMDB_RETRY,
  TMDB_SEARCH_LIMITS,
  TMDB_TIMEOUT_MS,
} from "@guffin/shared/lib/tmdb";
import type { z } from "zod";
import { getTmdbConfig } from "#env";
import { cachedFetch } from "#lib/cache";

export type TmdbError =
  | { kind: "misconfigured"; message: string }
  | { kind: "invalid_request"; message: string }
  | { kind: "not_found"; message: string }
  | { kind: "unauthorized"; message: string; status: number }
  | {
      kind: "rate_limited";
      message: string;
      retryAfterMs: number | null;
    }
  | { kind: "upstream"; message: string; status: number }
  | { kind: "timeout"; message: string }
  | { kind: "network"; message: string }
  | { kind: "invalid_response"; message: string; issues: string[] };

type TmdbErrorKind = TmdbError["kind"];

const EXPECTED_KINDS: ReadonlySet<TmdbErrorKind> = new Set([
  "invalid_request",
  "not_found",
]);

function isExpectedTmdbError(error: TmdbError): boolean {
  return EXPECTED_KINDS.has(error.kind);
}

export const tmdbErrors = {
  misconfigured: (message: string): TmdbError => ({
    kind: "misconfigured",
    message,
  }),
  invalidRequest: (message: string): TmdbError => ({
    kind: "invalid_request",
    message,
  }),
  notFound: (message = "The requested resource was not found"): TmdbError => ({
    kind: "not_found",
    message,
  }),
  unauthorized: (status: number): TmdbError => ({
    kind: "unauthorized",
    message: "TMDB rejected the access token",
    status,
  }),
  rateLimited: (retryAfterMs: number | null): TmdbError => ({
    kind: "rate_limited",
    message: "TMDB rate limit exceeded",
    retryAfterMs,
  }),
  upstream: (status: number): TmdbError => ({
    kind: "upstream",
    message: `TMDB responded with status ${status}`,
    status,
  }),
  timeout: (timeoutMs: number): TmdbError => ({
    kind: "timeout",
    message: `TMDB did not respond within ${timeoutMs}ms`,
  }),
  network: (message: string): TmdbError => ({ kind: "network", message }),
  invalidResponse: (path: string, issues: string[]): TmdbError => ({
    kind: "invalid_response",
    message: `TMDB returned an unexpected payload for ${path}`,
    issues,
  }),
} as const;

const LANGUAGE_TAG = /^[a-z]{2}(?:-[A-Z]{2})?$/;

export function isTmdbId(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0;
}

export function checkId(
  id: unknown,
  noun: string,
  requirement = "a positive integer",
): TmdbError | null {
  return isTmdbId(id)
    ? null
    : tmdbErrors.invalidRequest(`${noun} id must be ${requirement}`);
}

export function checkLanguage(language: string): TmdbError | null {
  return LANGUAGE_TAG.test(language)
    ? null
    : tmdbErrors.invalidRequest(`Unsupported language "${language}"`);
}

export function checkPage(page: number): TmdbError | null {
  return Number.isInteger(page) &&
    page >= 1 &&
    page <= TMDB_SEARCH_LIMITS.maxPage
    ? null
    : tmdbErrors.invalidRequest(
        `Page must be an integer from 1 to ${TMDB_SEARCH_LIMITS.maxPage}`,
      );
}

export function firstProblem(
  rules: readonly (readonly [broken: boolean, message: string])[],
): TmdbError | null {
  const found = rules.find(([broken]) => broken);
  return found ? tmdbErrors.invalidRequest(found[1]) : null;
}

export function checkSearchInput(
  query: string,
  page: number,
  language: string,
): { query: string } | { error: TmdbError } {
  const normalized =
    typeof query === "string" ? query.trim().replace(/\s+/g, " ") : "";
  const { maxQueryLength } = TMDB_SEARCH_LIMITS;
  const invalid =
    firstProblem([
      [
        normalized.length === 0 || normalized.length > maxQueryLength,
        `Search query must be 1-${maxQueryLength} characters`,
      ],
    ]) ??
    checkPage(page) ??
    checkLanguage(language);
  return invalid ? { error: invalid } : { query: normalized };
}

export interface TmdbConfig {
  accessToken: string;
  baseUrl?: string;
}

type TmdbQuery = Record<string, string | number | boolean | null | undefined>;

export interface TmdbRequest<T> {
  path: string;
  query?: TmdbQuery;
  schema: z.ZodType<T, unknown>;
  revalidate?: number;
  signal?: AbortSignal;
}

interface TmdbTransportOptions {
  config: () => TmdbConfig | null;
  onError?: (error: TmdbError, path: string) => void;
}

interface TmdbTransport {
  request<T>(request: TmdbRequest<T>): Promise<Result<T, TmdbError>>;
}

const RETRYABLE_STATUSES: ReadonlySet<number> = new Set([
  429, 500, 502, 503, 504,
]);

interface Attempt<T> {
  result: Result<T, TmdbError>;
  retryable: boolean;
  retryAfterMs: number | null;
}

function buildTmdbUrl(
  baseUrl: string,
  path: string,
  query: TmdbQuery = {},
): URL {
  const url = new URL(
    `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`,
  );
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    url.searchParams.set(key, String(value));
  }
  return url;
}

function parseRetryAfter(
  header: string | null,
  now: number = Date.now(),
): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, Math.round(seconds * 1000));
  const date = Date.parse(header);
  return Number.isNaN(date) ? null : Math.max(0, date - now);
}

function describeIssues(error: z.ZodError): string[] {
  return error.issues
    .slice(0, 10)
    .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

function backoff(attempt: number): number {
  const ceiling = Math.min(
    TMDB_RETRY.maxDelayMs,
    TMDB_RETRY.baseDelayMs * 2 ** attempt,
  );
  return Math.round(Math.random() * ceiling);
}

const fail = <T>(
  error: TmdbError,
  retryable = false,
  retryAfterMs: number | null = null,
): Attempt<T> => ({ result: err(error), retryable, retryAfterMs });

export const causeMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : "Network request failed";

function statusFailure<T>(response: Response, path: string): Attempt<T> | null {
  const { status } = response;
  if (status === 401 || status === 403) {
    return fail(tmdbErrors.unauthorized(status));
  }
  if (status === 404) return fail(tmdbErrors.notFound());
  if (status === 400 || status === 422) {
    return fail(tmdbErrors.invalidRequest(`TMDB rejected ${path}`));
  }
  if (status === 429) {
    const retryAfterMs = parseRetryAfter(response.headers.get("retry-after"));
    return fail(tmdbErrors.rateLimited(retryAfterMs), true, retryAfterMs);
  }
  if (!response.ok) {
    return fail(tmdbErrors.upstream(status), RETRYABLE_STATUSES.has(status));
  }
  return null;
}

async function attemptOnce<T>(
  request: TmdbRequest<T>,
  config: TmdbConfig,
): Promise<Attempt<T>> {
  const timeoutSignal = AbortSignal.timeout(TMDB_TIMEOUT_MS);
  const interrupted = (cause: unknown): Attempt<T> => {
    if (timeoutSignal.aborted) {
      return fail(tmdbErrors.timeout(TMDB_TIMEOUT_MS), true);
    }
    return request.signal?.aborted
      ? fail(tmdbErrors.network("The request was aborted"))
      : fail(tmdbErrors.network(causeMessage(cause)), true);
  };

  let response: Response;
  try {
    const url = buildTmdbUrl(
      config.baseUrl ?? TMDB_API_BASE_URL,
      request.path,
      request.query,
    );
    const init: RequestInit = {
      method: "GET",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${config.accessToken}`,
      },
      signal: request.signal
        ? AbortSignal.any([request.signal, timeoutSignal])
        : timeoutSignal,
    };
    response = await cachedFetch(url, init, request.revalidate);
  } catch (cause) {
    return interrupted(cause);
  }

  const failure = statusFailure<T>(response, request.path);
  if (failure) return failure;

  const invalid = (issues: string[]) =>
    fail<T>(tmdbErrors.invalidResponse(request.path, issues));
  let body: unknown;
  try {
    body = await response.json();
  } catch (cause) {
    return cause instanceof SyntaxError
      ? invalid(["body is not valid JSON"])
      : interrupted(cause);
  }

  const parsed = request.schema.safeParse(body);
  return parsed.success
    ? { result: ok(parsed.data), retryable: false, retryAfterMs: null }
    : invalid(describeIssues(parsed.error));
}

export function createTmdbTransport(
  options: TmdbTransportOptions,
): TmdbTransport {
  return {
    async request<T>(request: TmdbRequest<T>): Promise<Result<T, TmdbError>> {
      const config = options.config();
      if (!config?.accessToken) {
        const error = tmdbErrors.misconfigured(
          "TMDB_READ_ACCESS_TOKEN is not set",
        );
        options.onError?.(error, request.path);
        return err(error);
      }

      for (let attempt = 0; ; attempt++) {
        const { result, retryable, retryAfterMs } = await attemptOnce(
          request,
          config,
        );
        if (result.success) return result;

        const exhausted = attempt >= TMDB_RETRY.maxRetries;
        const tooLong =
          retryAfterMs !== null && retryAfterMs > TMDB_RETRY.maxRetryAfterMs;
        if (!retryable || exhausted || tooLong) {
          reportTmdbError(result.error, request.path, options.onError);
          return result;
        }
        await sleep(retryAfterMs ?? backoff(attempt));
      }
    },
  };
}

export function reportTmdbError(
  error: TmdbError,
  path: string,
  onError: TmdbTransportOptions["onError"],
): void {
  if (!isExpectedTmdbError(error)) onError?.(error, path);
}

export const transportOptions: TmdbTransportOptions = {
  config: getTmdbConfig,
  onError: (error, path) => report(`TMDB ${path}`, error),
};

let transport: TmdbTransport | undefined;

export function getTmdbTransport(): TmdbTransport {
  transport ??= createTmdbTransport(transportOptions);
  return transport;
}
