import { report, USER_MESSAGES, UserError } from "@omerdlw/core/utils";
import { dbErrorMessage, pgErrorCode } from "#lib/db";

const WINDOW_MS = 60_000;

const MAX_ENTRIES = 10_000;

interface RateLimitResult {
  limit: number;
  remaining: number;
  resetTime: number;
  success: boolean;
}

const memory = new Map<string, { count: number; resetTime: number }>();

function pruneMemory(now: number): void {
  for (const [key, record] of memory) {
    if (record.resetTime <= now) memory.delete(key);
  }
  for (const key of memory.keys()) {
    if (memory.size < MAX_ENTRIES) break;
    memory.delete(key);
  }
}

function checkMemory(key: string, limit: number): RateLimitResult {
  const now = Date.now();
  let record = memory.get(key);
  memory.delete(key);
  if (!record || record.resetTime <= now) {
    if (memory.size >= MAX_ENTRIES) pruneMemory(now);
    record = { count: 0, resetTime: now + WINDOW_MS };
  }
  record.count += 1;
  memory.set(key, record);

  return {
    limit,
    remaining: Math.max(0, limit - record.count),
    resetTime: record.resetTime,
    success: record.count <= limit,
  };
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "127.0.0.1"
  );
}

export async function checkRateLimit(
  key: string,
  perMinute: number,
): Promise<RateLimitResult> {
  return checkMemory(key, perMinute);
}

export function apiErrorResponse(
  error: unknown,
  {
    fallback = USER_MESSAGES.server,
    name = "API route",
    status = 500,
  }: { fallback?: string; name?: string; status?: number } = {},
): Response {
  if (error instanceof UserError) {
    return Response.json(
      { error: error.message },
      { status: error.status ?? 400 },
    );
  }

  report(name, error);
  const refused = dbErrorMessage(error);
  if (refused) {
    const forbidden = pgErrorCode(error) === "42501";
    return Response.json({ error: refused }, { status: forbidden ? 403 : 409 });
  }
  return Response.json({ error: fallback }, { status });
}
