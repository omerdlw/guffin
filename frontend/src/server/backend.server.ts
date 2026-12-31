import { trimToNull } from "@omerdlw/core/utils";
import { endpointOf, type Remote } from "@guffin/shared/lib/endpoint";
import { notFound } from "@/lib/errors";
import { BACKEND_URL } from "./edge";
import { oncePerRequest, requestHeaders } from "./request";

const PASSED_ON = [
  "cookie",
  "user-agent",
  "cf-connecting-ip",
  "x-real-ip",
  "x-forwarded-for",
];

async function ask(path: string, body: string): Promise<unknown> {
  const incoming = requestHeaders();
  const sent = new Headers({
    authorization: `Bearer ${process.env.BACKEND_SECRET ?? ""}`,
    "content-type": "application/json",
  });
  for (const name of PASSED_ON) {
    const value = incoming.get(name);
    if (value) sent.set(name, value);
  }
  const url = trimToNull(process.env.BACKEND_URL) ?? BACKEND_URL;
  const response = await fetch(`${url}/internal/${path}`, {
    body,
    headers: sent,
    method: "POST",
  });
  if (response.status === 404) throw notFound();
  if (!response.ok)
    throw new Error(`Backend answered ${response.status} to ${path}`);
  return ((await response.json()) as { value: unknown }).value;
}

export function reads<T extends object>(group: string): Remote<T> {
  return new Proxy({} as Remote<T>, {
    get:
      (_, name) =>
      async (...args: unknown[]) => {
        const path = `${group}/${endpointOf(String(name))}`;
        const body = JSON.stringify({ args });
        return oncePerRequest(`${path} ${body}`, () => ask(path, body));
      },
  });
}
