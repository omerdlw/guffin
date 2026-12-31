import { setReportSink } from "@omerdlw/core/utils";

function describeError(error: unknown): unknown {
  if (!(error instanceof Error)) {
    if (error && typeof error === "object") {
      const { message, code, details, hint } = error as Record<string, unknown>;
      if (message !== undefined || code !== undefined) {
        return { message, code, details, hint };
      }
    }
    return error;
  }
  const { code, details, hint } = error as Error & Record<string, unknown>;
  const cause = (error as { cause?: unknown }).cause;
  return {
    name: error.name,
    message: error.message,
    ...(code !== undefined && { code }),
    ...(details ? { details } : {}),
    ...(hint ? { hint } : {}),
    ...(cause !== undefined && { cause: describeError(cause) }),
    stack: error.stack,
  };
}

function summaryOf(info: unknown): string {
  if (!info || typeof info !== "object" || !("message" in info)) return "";
  const { code, message } = info as { code?: unknown; message?: unknown };
  return ` ${[code, message].filter(Boolean).join(" ")}`;
}

export function startReports(): void {
  setReportSink((scope, error, level) => {
    const info = describeError(error);
    const log = level === "warn" ? console.warn : console.error;
    log(`[${scope}]${summaryOf(info)}`, info);
  });
}
