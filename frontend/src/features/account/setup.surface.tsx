import { type ChangeEvent, useActionState, useState } from "react";
import { Button, Input, toast } from "@omerdlw/ui-sdk";
import { useAuth } from "@/features/auth/provider";
import { accountHref, SITE } from "@guffin/shared/lib/site";
import { updateAccountAction } from "./actions";
import {
  getUsernameError,
  normalizeUsername,
} from "@guffin/shared/features/account/model";
import { defineSurface } from "@/design/dock/define";
import { Icon, LOGO } from "@/design/primitives/icon";
import {
  SURFACE_STACK,
  SurfacePart,
  SurfaceStage,
} from "@/design/dock/surface";

const SETUP_SURFACE_WIDTH = 340;

function AccountSetupSurface({
  close,
}: {
  close?: (result?: { success?: boolean }) => void;
}) {
  const auth = useAuth();
  const [fields, setFields] = useState(() => ({
    displayName: (auth.user?.name ?? "").trim(),
    username: "",
  }));

  const [, submit, pending] = useActionState<null, FormData>(async () => {
    const username = normalizeUsername(fields.username);
    const problem = getUsernameError(username);
    if (problem) {
      toast(problem);
      return null;
    }
    const update = await updateAccountAction({
      displayName: fields.displayName.trim() || username,
      username,
    });
    if (!update.success) {
      toast(
        update.error ||
          "Couldn't finish setting up your account. Please try again",
      );
      return null;
    }
    close?.({ success: true });
    window.location.replace(accountHref(update.account.username || username));
    return null;
  }, null);

  const bindField =
    (name: keyof typeof fields) => (event: ChangeEvent<HTMLInputElement>) =>
      setFields((current) => ({ ...current, [name]: event.target.value }));

  const handle = fields.username.trim();

  return (
    <SurfaceStage>
      <form action={submit}>
        <div className={SURFACE_STACK}>
          <SurfacePart
            className="flex w-full flex-col items-center gap-3 py-4 text-center"
            name="item"
          >
            <Icon className="text-ui-foreground" size={48} svg={LOGO} />
            <span className="text-title text-ui-foreground">
              {`Welcome to ${SITE.name}`}
            </span>
          </SurfacePart>

          <SurfacePart className={SURFACE_STACK} name="item">
            <Input
              aria-label="Username"
              autoCapitalize="none"
              autoComplete="username"
              disabled={pending}
              name="username"
              onChange={bindField("username")}
              placeholder="Username"
              required
              spellCheck={false}
              start="@"
              value={fields.username}
              width="full"
            />
            <Input
              aria-label="Name"
              autoComplete="name"
              disabled={pending}
              name="displayName"
              onChange={bindField("displayName")}
              placeholder="Name (optional)"
              value={fields.displayName}
              width="full"
            />
          </SurfacePart>

          <SurfacePart className="flex w-full" name="item">
            <Button
              disabled={pending || !handle}
              intent="primary"
              loading={pending}
              type="submit"
              width="full"
            >
              Create account
            </Button>
          </SurfacePart>
        </div>
      </form>
    </SurfaceStage>
  );
}

export const accountSetupSurface = defineSurface({
  component: AccountSetupSurface,
  description: "One step left",
  icon: <Icon size={20} svg={LOGO} />,
  title: "Set up account",
  width: SETUP_SURFACE_WIDTH,
});
