import {
  createElement,
  type JSX,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import RouteLink from "@/lib/link";
import { usePathname, useRouter } from "@/lib/router";
import { actionModule } from "@omerdlw/core/action";
import { ambientModule, configureAmbient } from "@omerdlw/core/ambient";
import { dataModule } from "@omerdlw/core/data";
import { controlsModule } from "@omerdlw/core/controls";
import { dockModule } from "@omerdlw/core/dock";
import { EVENT_TYPES } from "@omerdlw/core/events";
import { useGlobalEvent } from "@omerdlw/core/hooks";
import { USER_MESSAGES } from "@omerdlw/core/utils";
import { toast } from "@omerdlw/ui-sdk";
import { type AppRegistryEntry, Compose } from "@omerdlw/core/kernel";
import { sceneModule } from "@omerdlw/core/scene";
import { spotlightModule } from "@omerdlw/core/spotlight";
import {
  configureNavigation,
  navigationModule,
  pathOf,
} from "@omerdlw/core/navigation";
import { CoreProvider } from "@omerdlw/core/provider";
import { RouterProvider } from "@omerdlw/core/router";
import { DEFAULT_ACCOUNT_ICON } from "@guffin/shared/features/account/model";
import { AccountDockAhead } from "@/features/account/chrome";
import { FrontDockAhead } from "@/features/feed/chrome";
import {
  AccountGuard,
  AccountProvider,
  AuthListener,
  SocialSync,
} from "@/features/account/provider";
import { AuthProvider, useAuth } from "@/features/auth/provider";
import { LetterboxdImportGuard } from "@/features/letterboxd/hooks";
import { ReviewLinks } from "@/features/reviews/controls";
import { SpotlightCommand } from "@/features/spotlight/command";
import { SearchDockCommand } from "@/features/search/command";
import { useReveal } from "@/motion/effects/reveal";
import { glidePage } from "@/motion/core/scroll";
import { Cursor } from "@/motion/cursor/cursor";
import {
  AMBIENT_ANALYSIS,
  AMBIENT_CSS_VARS,
  SITE,
} from "@guffin/shared/lib/site";
import { BackdropMenu } from "@/features/detail/artwork";
import { TintedFavicon } from "@/features/detail/intermission";
import { HoldActions } from "@/features/hold/hold";
import "@/features/surfaces/handles";
import { BackdropPreloader } from "@/design/primitives/backdrop";
import { DesignProvider, Keyboard } from "@/design/provider";
import { DockArrival } from "@/design/dock/arrival";
import { DockHover } from "@/design/dock/control";
import { Icon, LOGO } from "@/design/primitives/icon";
import { SurfaceStyle } from "@/design/dock/surface";
import { TipHost } from "@/design/primitives/tip-host";

const APP_REGISTRY_ENTRIES: readonly AppRegistryEntry[] = Object.freeze([
  {
    type: "dock",
    items: {
      "/": {
        description: SITE.description,
        icon: createElement(Icon, { size: 22, svg: LOGO }),
        name: "home",
        title: SITE.name,
        path: "/",
        stackOrder: -2,
      },
      "/account": {
        description: "Manage your account",
        icon: DEFAULT_ACCOUNT_ICON,
        name: "account",
        title: "Account",
        path: "/account",
        stackOrder: -1,
      },
    },
  },
]);

const FILM_PAGE = /^\/(?:movie|person)\/[^/]+$/;

configureAmbient({ analysis: AMBIENT_ANALYSIS, cssVars: AMBIENT_CSS_VARS });

configureNavigation({
  intent: { match: (href) => FILM_PAGE.test(pathOf(href)) },
  scroll: false,
});

const MODULES = Object.freeze([
  ambientModule,
  navigationModule,
  dataModule,
  sceneModule,
  actionModule,
  dockModule,
  controlsModule,
  spotlightModule,
]);

function AppRouter({ children }: { children?: ReactNode }): JSX.Element {
  return (
    <RouterProvider
      link={RouteLink}
      pathname={usePathname()}
      router={useRouter()}
    >
      {children}
    </RouterProvider>
  );
}

export function Providers({ children }: { children: ReactNode }): JSX.Element {
  return (
    <Compose
      providers={[
        AppRouter,
        AuthProvider,
        AccountProvider,
        DesignProvider,
        [
          CoreProvider,
          { modules: MODULES, registryEntries: APP_REGISTRY_ENTRIES },
        ],
      ]}
    >
      <Keyboard />
      <AuthListener />
      <AccountGuard />
      <AccountDockAhead />
      <FrontDockAhead />
      <SearchDockCommand />
      <SpotlightCommand />
      <DockEntrance />
      <DockHover />
      <SurfaceStyle />
      <SocialSync />
      <SessionNotice />
      <HoldActions />
      <LetterboxdImportGuard />
      <BackdropPreloader />
      <BackdropMenu>{children}</BackdropMenu>
      <PageGlide />
      <PageReveal />
      <ScrollReset />
      <TintedFavicon />
      <Cursor />
      <TipHost />
      <ReviewLinks />
    </Compose>
  );
}

function DockEntrance(): JSX.Element {
  return <DockArrival ready={useAuth().isReady} />;
}

function SessionNotice(): null {
  useGlobalEvent(EVENT_TYPES.API_UNAUTHORIZED, (data?: { source?: string }) => {
    if (data?.source && data.source !== "app") return;
    toast(USER_MESSAGES.unauthorized, { id: "session-expired" });
  });
  return null;
}

function PageReveal(): null {
  useReveal();
  return null;
}

function PageGlide(): null {
  useEffect(glidePage, []);
  return null;
}

const accountOf = (path: string) => /^\/account\/[^/]+/.exec(path)?.[0];

function keepTabScroll(): void {
  const tabs = document.querySelector('[data-scene-part="tabs"]');
  if (!tabs) return;
  const top = tabs.getBoundingClientRect().top + window.scrollY;
  if (window.scrollY > top) window.scrollTo({ top, behavior: "instant" });
}

function ScrollReset(): null {
  const pathname = usePathname();
  const last = useRef(pathname);
  const traversing = useRef(false);

  useEffect(() => {
    const onPop = () => {
      traversing.current = true;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useLayoutEffect(() => {
    if (last.current === pathname) return;
    const account = accountOf(last.current);
    last.current = pathname;
    const back = traversing.current;
    traversing.current = false;
    if (back || window.location.hash) return;
    if (account && account === accountOf(pathname)) return keepTabScroll();
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  return null;
}
