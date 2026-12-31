import { useActionState, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "@/lib/router";
import { DOCK_EVENTS, useDockActions } from "@omerdlw/core/dock";
import { globalEvents } from "@omerdlw/core/events";
import {
  requestEmailCode,
  signInSeedAccount,
  signInWithOAuth,
  signInWithPasskey,
  signInWithPasskeyAutofill,
} from "./api";
import {
  OAUTH_PROVIDERS,
  type OAuthProvider,
  SEED_EMAIL_DOMAIN,
} from "@guffin/shared/lib/site";
import { sanitizeNextPath } from "@guffin/shared/features/auth/model";
import { getAuthCallbackUrl, getAuthErrorMessage } from "./client.model";
import { verificationSurface } from "@/features/surfaces/handles";
import { defineSurface } from "@/design/dock/define";
import { useSurfacePreload } from "@omerdlw/core/dock";
import { Button, Input, toast } from "@omerdlw/ui-sdk";
import { Icon } from "@/design/primitives/icon";
import {
  SURFACE_HALVES,
  SurfacePart,
  SurfaceStage,
} from "@/design/dock/surface";
import { tipProps } from "@/design/primitives/tip";
import { Link } from "@/design/primitives/link";
import { Spinner } from "@/design/primitives/spinner";

type SignInMethod = OAuthProvider | "passkey";

interface SignInData {
  email?: string;
  next?: string | null;
}

interface SignInSurfaceProps {
  close?: (result?: { success?: boolean }) => void;
  data?: SignInData;
}

const SIGN_IN_SURFACE_WIDTH = 340;

const REDIRECT_TIMEOUT_MS = 12000;

const SIGN_IN_METHODS: Record<SignInMethod, { icon: string; label: string }> = {
  github: { icon: "simple-icons:github", label: "GitHub" },
  google: { icon: "simple-icons:google", label: "Google" },
  passkey: { icon: "solar:key-bold", label: "Passkey" },
};

function isSeedEmail(email: string): boolean {
  return (
    process.env.SEED_LOGIN === "1" &&
    email.trim().toLowerCase().endsWith(`@${SEED_EMAIL_DOMAIN}`)
  );
}

function showSigningIn(description: string) {
  globalEvents.emit(DOCK_EVENTS.STATUS_SET, {
    description,
    duration: 0,
    flow: "login",
    icon: <Spinner size={24} />,
    priority: 110,
    themeType: "LOGIN",
    title: "Signing In",
    type: "LOGIN",
  });
}

function clearSigningIn() {
  globalEvents.emit(DOCK_EVENTS.STATUS_CLEAR, { flow: "login", type: "LOGIN" });
}

function usePostAuthRedirect(next?: string | null): string {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  const current = `${pathname || "/"}${query ? `?${query}` : ""}`;
  return sanitizeNextPath(next || current, "/");
}

const QUICK_METHODS = ["passkey", ...OAUTH_PROVIDERS] as const;

function MethodButton({
  busy,
  disabled,
  method,
  onSelect,
}: {
  busy: boolean;
  disabled: boolean;
  method: OAuthProvider | "passkey";
  onSelect: (method: OAuthProvider | "passkey") => void;
}) {
  const { icon, label } = SIGN_IN_METHODS[method];
  return (
    <Button
      {...tipProps(`Continue with ${label}`, { kind: "control" })}
      aria-label={`Continue with ${label}`}
      disabled={disabled}
      loading={busy}
      onClick={() => onSelect(method)}
      width="full"
    >
      <Icon className="shrink-0" icon={icon} size={18} />
    </Button>
  );
}

function SignInSurface({ close, data = {} }: SignInSurfaceProps) {
  const { openSurface } = useDockActions();
  useSurfacePreload(verificationSurface);
  const [active, setActive] = useState<OAuthProvider | "passkey" | null>(null);
  const [email, setEmail] = useState(() => data.email?.trim() ?? "");
  const redirectTimer = useRef<number | null>(null);
  const postAuthRedirect = usePostAuthRedirect(data.next);

  useEffect(
    () => () => {
      if (redirectTimer.current) clearTimeout(redirectTimer.current);
    },
    [],
  );

  useEffect(() => {
    let mounted = true;
    signInWithPasskeyAutofill()
      .then((signedIn) => {
        if (signedIn && mounted) window.location.replace(postAuthRedirect);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [postAuthRedirect]);

  async function startSignIn(method: OAuthProvider | "passkey") {
    setActive(method);
    showSigningIn(
      method === "passkey"
        ? "Preparing passkey sign-in"
        : `Redirecting to ${SIGN_IN_METHODS[method].label} sign-in`,
    );

    let redirecting = false;
    try {
      if (method === "passkey") {
        await signInWithPasskey();
        close?.({ success: true });
        window.location.replace(postAuthRedirect);
        return;
      }
      await signInWithOAuth(method, getAuthCallbackUrl(postAuthRedirect));
      redirecting = true;
      redirectTimer.current = window.setTimeout(
        clearSigningIn,
        REDIRECT_TIMEOUT_MS,
      );
    } catch (error) {
      clearSigningIn();
      toast(
        getAuthErrorMessage(error, "Couldn't sign you in. Please try again"),
      );
    } finally {
      if (!redirecting) setActive(null);
    }
  }

  const [, submit, pending] = useActionState<null, FormData>(async () => {
    const target = email.trim();
    if (!target) {
      toast("Enter your email address");
      return null;
    }
    try {
      if (isSeedEmail(target)) {
        await signInSeedAccount(target);
        window.location.replace(postAuthRedirect);
        return null;
      }
      await requestEmailCode(target);
    } catch (error) {
      toast(
        getAuthErrorMessage(error, "Couldn't send your code. Please try again"),
      );
      return null;
    }
    verificationSurface.open(openSurface, {
      data: { email: target, next: postAuthRedirect },
    });
    return null;
  }, null);

  const locked = pending || active !== null;

  return (
    <SurfaceStage className="flex flex-col gap-2.5">
      <form action={submit} className="flex flex-col gap-2.5">
        <SurfacePart name="item">
          <Input
            aria-label="Email"
            autoComplete="email webauthn"
            data-dock-autofocus=""
            disabled={locked}
            name="email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Email"
            required
            type="email"
            value={email}
            width="full"
          />
        </SurfacePart>
        <SurfacePart name="item">
          <Button
            disabled={locked}
            intent="primary"
            loading={pending}
            type="submit"
            width="full"
          >
            Continue
          </Button>
        </SurfacePart>
      </form>
      <SurfacePart className={SURFACE_HALVES} name="item">
        {QUICK_METHODS.map((method) => (
          <MethodButton
            busy={active === method}
            disabled={locked}
            key={method}
            method={method}
            onSelect={(chosen) => void startSignIn(chosen)}
          />
        ))}
      </SurfacePart>
      <SurfacePart
        as="p"
        className="px-4 pt-0.5 text-center text-ui-xs text-balance text-ui-foreground-muted"
        index={3}
        name="note"
      >
        By continuing you agree to the{" "}
        <Link variant="inline" href="/terms" onClick={() => close?.()}>
          Terms
        </Link>{" "}
        and the{" "}
        <Link variant="inline" href="/privacy" onClick={() => close?.()}>
          Privacy Policy
        </Link>
        .
      </SurfacePart>
    </SurfaceStage>
  );
}

export const signInSurface = defineSurface<{ data: SignInData }>({
  component: SignInSurface,
  title: "Sign In",
  width: SIGN_IN_SURFACE_WIDTH,
});
