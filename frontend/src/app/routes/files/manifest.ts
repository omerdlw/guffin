import { SITE } from "@guffin/shared/lib/site";
import { PAGE_NEUTRAL } from "@/design/tokens";

export function loader() {
  return Response.json(
    {
      background_color: PAGE_NEUTRAL,
      categories: ["entertainment", "lifestyle"],
      description: SITE.description,
      display: "standalone",
      icons: [
        { sizes: "192x192", src: "/icons/icon-192.png", type: "image/png" },
        { sizes: "512x512", src: "/icons/icon-512.png", type: "image/png" },
        {
          purpose: "maskable",
          sizes: "512x512",
          src: "/icons/maskable-512.png",
          type: "image/png",
        },
      ],
      name: SITE.name,
      scope: "/",
      short_name: SITE.name,
      start_url: "/",
      theme_color: PAGE_NEUTRAL,
    },
    { headers: { "content-type": "application/manifest+json" } },
  );
}
