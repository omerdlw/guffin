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

export function startReports(): void {
  setReportSink((scope, error, level) => {
    const log = level === "warn" ? console.warn : console.error;
    const info = describeError(error);
    const summary =
      info && typeof info === "object" && "message" in info
        ? ` ${[(info as { code?: unknown }).code, (info as { message?: unknown }).message].filter(Boolean).join(" ")}`
        : "";
    log(`[${scope}]${summary}`, info);
  });
}
