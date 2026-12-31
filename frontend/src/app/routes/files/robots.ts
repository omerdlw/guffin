import { SITE } from "@guffin/shared/lib/site";

const BLOCKED_BOTS = [
  "AhrefsBot",
  "Amazonbot",
  "anthropic-ai",
  "Applebot-Extended",
  "Bytespider",
  "CCBot",
  "ClaudeBot",
  "Claude-Web",
  "cohere-ai",
  "DataForSeoBot",
  "Diffbot",
  "DotBot",
  "FacebookBot",
  "Google-Extended",
  "GPTBot",
  "ImagesiftBot",
  "meta-externalagent",
  "MJ12bot",
  "OAI-SearchBot",
  "omgili",
  "PerplexityBot",
  "PetalBot",
  "SemrushBot",
  "Timpibot",
  "YouBot",
];

export function loader() {
  const lines = [
    ...BLOCKED_BOTS.map((name) => `User-Agent: ${name}`),
    "Disallow: /",
    "",
    "User-Agent: *",
    "Allow: /",
    "Disallow: /api/",
    "Disallow: /auth/",
    "",
    `Sitemap: ${SITE.url}/sitemap.xml`,
    "",
  ];
  return new Response(lines.join("\n"), {
    headers: { "content-type": "text/plain" },
  });
}
