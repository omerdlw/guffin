import { Component, type JSX, type ReactNode } from "react";
import { Links, Outlet, Scripts, ScrollRestoration } from "react-router";
import newsreaderItalic from "@fontsource-variable/newsreader/files/newsreader-latin-opsz-italic.woff2?url";
import geist from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import { report } from "@omerdlw/core/utils";
import { Button } from "@omerdlw/ui-sdk";
import zuume from "@/design/fonts/zuume-bold.woff2?url";
import { TMDB_IMAGE_BASE_URL } from "@guffin/shared/lib/tmdb";
import { CORNERS } from "@/design/tokens";
import { inRequest } from "@/server/request";
import type { Route } from "./+types/root";
import { LOADING_HANDOFF_SCRIPT } from "./handoff";
import { enterDark, PageHistory, recallPage } from "./history";
import { AppError } from "./page";
import { Providers } from "./providers";
import "./globals.css";

const IMAGE_ORIGIN = new URL(TMDB_IMAGE_BASE_URL).origin;

export const middleware: Route.MiddlewareFunction[] = [inRequest];

export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  enterDark,
  recallPage,
];

export const links: Route.LinksFunction = () => [
  { href: IMAGE_ORIGIN, rel: "preconnect" },
  { crossOrigin: "anonymous", href: IMAGE_ORIGIN, rel: "preconnect" },
  ...[geist, newsreaderItalic, zuume].map((href) => ({
    as: "font" as const,
    crossOrigin: "anonymous" as const,
    href,
    rel: "preload",
    type: "font/woff2",
  })),
  { href: "/favicon.ico", rel: "icon", sizes: "48x48", type: "image/x-icon" },
  { href: "/icon.svg", rel: "icon", sizes: "any", type: "image/svg+xml" },
  {
    href: "/apple-icon.png",
    rel: "apple-touch-icon",
    sizes: "180x180",
    type: "image/png",
  },
  { href: "/manifest.webmanifest", rel: "manifest" },
];

class Backstop extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  componentDidCatch(error: unknown) {
    report("App", error);
  }

  render(): ReactNode {
    if (!this.state.broken) return this.props.children;
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6">
        <p className="text-ui-foreground-muted">Something went wrong.</p>
        <Button
          intent="primary"
          onClick={() => this.setState({ broken: false })}
        >
          Try again
        </Button>
      </main>
    );
  }
}

export function Layout({ children }: { children: ReactNode }): JSX.Element {
  return (
    <html
      className="ui-dark"
      lang="en"
      style={CORNERS}
      suppressHydrationWarning
    >
      <head>
        <meta charSet="utf-8" />
        <meta content="width=device-width, initial-scale=1" name="viewport" />
        <Links />
      </head>
      <body
        className="bg-ui-background text-ui-foreground antialiased"
        suppressHydrationWarning
      >
        <script
          dangerouslySetInnerHTML={{ __html: LOADING_HANDOFF_SCRIPT }}
          suppressHydrationWarning
        />
        <Backstop>
          <Providers>{children}</Providers>
        </Backstop>
        <PageHistory />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App(): JSX.Element {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <AppError error={error} />;
}
