import { useEffect, useEffectEvent, useRef, useState } from "react";
import { globalEvents } from "@omerdlw/core/events";
import { Button, CodeInput, toast } from "@omerdlw/ui-sdk";
import { useReducedMotion } from "@/motion";
import {
  confirmEmailChange,
  hasAccountUsername,
  requestEmailChange,
  requestEmailCode,
  verifyEmailCode,
} from "./api";
import { sanitizeNextPath } from "@guffin/shared/features/auth/model";
import { AUTH_EVENTS, getAuthErrorMessage } from "./client.model";
import { defineSurface } from "@/design/dock/define";
import { SurfaceHeaderActions, SurfaceHeaderCard } from "@/design/dock/header";
import {
  SURFACE_STACK,
  SurfacePart,
  SurfaceStage,
} from "@/design/dock/surface";
import { Icon } from "@/design/primitives/icon";

interface VerificationData {
  email: string;
  purpose?: "change-email" | "sign-in";
  next?: string | null;
  onVerified?: () => Promise<void> | void;
}

interface OtpState {
  code: string;
  invalid: boolean;
}

type VerificationBusy = "resending" | "submitting" | null;

interface VerificationSurfaceProps {
  close?: (result?: { success?: boolean }) => void;
  data: VerificationData;
}

const SHAKE = [0, -8, 8, -5, 5, -2, 2, 0].map((x) => ({
  translate: `${x}px`,
}));
const OTP_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 60;
const ERROR_RESET_DELAY_MS = 700;
const VERIFICATION_SURFACE_WIDTH = 340;

const INITIAL_OTP_STATE: OtpState = { code: "", invalid: false };

function normalizeOtpValue(value?: string): string {
  return (value ?? "").replace(/\D/g, "").slice(0, OTP_LENGTH);
}

export const verificationSurface = defineSurface<{ data: VerificationData }>({
  component: VerificationSurface,
  description: ({ data }) => data.email,
  icon: "solar:shield-check-bold",
  title: ({ data }) =>
    data.purpose === "change-email" ? "Confirm email" : "Verify email",
  width: VERIFICATION_SURFACE_WIDTH,
});

function useResendCooldown(cooldownSeconds: number) {
  const startCooldown = () => Date.now() + cooldownSeconds * 1000;
  const [availableAt, setAvailableAt] = useState(startCooldown);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  const remainingSeconds = Math.max(0, Math.ceil((availableAt - now) / 1000));

  const restart = () => {
    setAvailableAt(Date.now() + cooldownSeconds * 1000);
    setNow(Date.now());
  };

  return { canResend: remainingSeconds === 0, remainingSeconds, restart };
}

function VerificationSurface({ close, data }: VerificationSurfaceProps) {
  const shouldReduceMotion = useReducedMotion();
  const { next, onVerified, purpose = "sign-in" } = data;
  const email = data.email.trim();
  const postAuthRedirect = sanitizeNextPath(next, "/account");

  const inputRef = useRef<HTMLInputElement | null>(null);
  const submission = useRef({ inFlight: false, lastCode: "" });
  const resetErrorTimeout = useRef<number | null>(null);

  const [otp, setOtp] = useState<OtpState>(INITIAL_OTP_STATE);
  const [busy, setBusy] = useState<VerificationBusy>(null);
  const cooldown = useResendCooldown(RESEND_COOLDOWN_SECONDS);

  const cancelErrorReset = () => {
    if (!resetErrorTimeout.current) return;
    window.clearTimeout(resetErrorTimeout.current);
    resetErrorTimeout.current = null;
  };

  const field = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!otp.invalid || shouldReduceMotion) return;
    const shake = field.current?.animate(SHAKE, {
      duration: 380,
      easing: "cubic-bezier(0.42, 0, 0.58, 1)",
    });
    return () => shake?.cancel();
  }, [otp.invalid, shouldReduceMotion]);

  const cancelOnUnmount = useEffectEvent(cancelErrorReset);
  useEffect(() => () => cancelOnUnmount(), []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      inputRef.current?.focus?.();
    }, 60);
    return () => window.clearTimeout(timer);
  }, []);

  const resendCode = async () => {
    if (busy || !cooldown.canResend) return;

    setBusy("resending");
    try {
      if (purpose === "change-email") await requestEmailChange(email);
      else await requestEmailCode(email);
      setOtp(INITIAL_OTP_STATE);
      cooldown.restart();
      toast("New code sent. Check your email");
    } catch (error) {
      toast(
        getAuthErrorMessage(
          error,
          "Couldn't send a new code. Please try again",
        ),
      );
    } finally {
      setBusy(null);
    }
  };

  const rejectCode = (error: unknown) => {
    submission.current.lastCode = "";
    setOtp((current) => ({ ...current, invalid: true }));
    toast(
      getAuthErrorMessage(error, "That code didn't work. Please try again"),
    );

    cancelErrorReset();
    resetErrorTimeout.current = window.setTimeout(() => {
      setOtp(INITIAL_OTP_STATE);
      inputRef.current?.focus?.();
      resetErrorTimeout.current = null;
    }, ERROR_RESET_DELAY_MS);
  };

  const completeVerification = async (value: string) => {
    const code = normalizeOtpValue(value);
    if (
      code.length !== OTP_LENGTH ||
      busy ||
      submission.current.inFlight ||
      submission.current.lastCode === code
    ) {
      return;
    }

    submission.current = { inFlight: true, lastCode: code };
    setBusy("submitting");

    try {
      if (purpose === "change-email") await confirmEmailChange(email, code);
      else await verifyEmailCode(email, code);

      if (onVerified) {
        await onVerified();
        close?.({ success: true });
      } else if (await hasAccountUsername()) {
        close?.({ success: true });
        window.location.replace(postAuthRedirect);
      } else {
        globalEvents.emit(AUTH_EVENTS.SETUP_REQUIRED);
      }
    } catch (error) {
      rejectCode(error);
    } finally {
      submission.current.inFlight = false;
      setBusy(null);
    }
  };

  const changeCode = (value?: string) => {
    cancelErrorReset();
    const code = normalizeOtpValue(value);
    setOtp({ code, invalid: false });
    if (code.length === OTP_LENGTH) void completeVerification(code);
  };

  const resendLabel = cooldown.canResend
    ? "Send a new code"
    : `New code in ${cooldown.remainingSeconds}s`;

  return (
    <SurfaceStage>
      <SurfaceHeaderActions>
        <SurfaceHeaderCard
          detail={`We sent a ${OTP_LENGTH}-digit code`}
          media={
            <span className="center size-9 shrink-0 rounded-tile bg-ui-control text-ui-foreground-muted">
              <Icon icon="solar:letter-bold" size={18} />
            </span>
          }
          title={email}
        />
      </SurfaceHeaderActions>

      <form
        aria-busy={Boolean(busy)}
        className={SURFACE_STACK}
        onSubmit={(event) => {
          event.preventDefault();
          void completeVerification(otp.code);
        }}
      >
        <SurfacePart name="item">
          <div ref={field}>
            <CodeInput
              aria-label="Verification code"
              className="flex w-full"
              disabled={Boolean(busy)}
              invalid={otp.invalid}
              length={OTP_LENGTH}
              look={{
                slot: "aspect-square h-auto w-auto flex-1 rounded-shell",
              }}
              onChange={changeCode}
              ref={inputRef}
              value={otp.code}
            />
          </div>
        </SurfacePart>
        <SurfacePart name="item">
          <Button
            className="tabular-nums"
            disabled={Boolean(busy) || !cooldown.canResend}
            loading={busy === "resending"}
            onClick={() => void resendCode()}
            width="full"
          >
            {resendLabel}
          </Button>
        </SurfacePart>
      </form>
    </SurfaceStage>
  );
}
