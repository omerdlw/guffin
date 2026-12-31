import { EVENT_TYPES, globalEvents } from "@omerdlw/core/events";
import { toUserMessage } from "@omerdlw/core/utils";

const REQUEST_TIMEOUT_MS = 20_000;

export function withTimeout(
  signal?: AbortSignal | null,
  ms: number = REQUEST_TIMEOUT_MS,
): AbortSignal {
  const timeout = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

interface RequestJsonOptions extends RequestInit {
  notifyOnError?: boolean;
  notifyOnUnauthorized?: boolean;
}

interface HttpError extends Error {
  payload?: unknown;
  status?: number;
}

export async function requestJson<T = unknown>(
  path: string,
  options: RequestJsonOptions = {},
): Promise<T> {
  const {
    notifyOnError = true,
    notifyOnUnauthorized = true,
    ...requestOptions
  } = options;
  const response = await fetch(path, {
    ...requestOptions,
    signal: withTimeout(requestOptions.signal),
    headers: {
      ...(requestOptions.body ? { "content-type": "application/json" } : {}),
      ...requestOptions.headers,
    },
  });
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error: HttpError = new Error(
      (payload as Record<string, string>)?.error ||
        `Request failed with status ${response.status}`,
    );
    error.status = response.status;
    error.payload = payload;

    if (notifyOnError && (response.status !== 401 || notifyOnUnauthorized)) {
      globalEvents.emit(
        response.status === 401
          ? EVENT_TYPES.API_UNAUTHORIZED
          : EVENT_TYPES.API_ERROR,
        {
          error,
          message: toUserMessage(error),
          path,
          source: "app",
          status: response.status,
        },
      );
    }
    throw error;
  }

  return payload as T;
}

export function sendJson(
  url: string,
  method: "DELETE" | "PATCH",
  body: object,
): Promise<unknown> {
  return requestJson(url, { body: JSON.stringify(body), method });
}

export function shareInFlight<T>(load: () => Promise<T>): () => Promise<T> {
  let inFlight: Promise<T> | null = null;
  return () => (inFlight ??= load().finally(() => (inFlight = null)));
}
