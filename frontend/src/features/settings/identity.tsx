import { type ReactNode, useActionState, useRef, useState } from "react";
import { useRouter } from "@/lib/router";
import {
  Button,
  Field,
  Image,
  Input,
  Switch,
  Textarea,
  toast,
} from "@omerdlw/ui-sdk";
import { accountHref } from "@guffin/shared/lib/site";
import { updateAccountAction } from "@/features/account/actions";
import {
  LINK_LENGTH_MAX,
  LINKS_MAX,
  LOCATION_LENGTH_MAX,
  normalizeLink,
  profileLink,
} from "@guffin/shared/features/account/links";
import {
  MEDIA_ACCEPT,
  MEDIA_KINDS,
  type MediaKind,
} from "@guffin/shared/features/settings/media";
import {
  getUsernameError,
  normalizeUsername,
  type PublicAccount,
} from "@guffin/shared/features/account/model";
import { useAccount } from "@/features/account/provider";
import { Mark } from "./panel";
import { prepareImage, uploadImage } from "./upload";
import { Icon } from "@/design/primitives/icon";
import {
  SURFACE_META,
  SURFACE_STACK,
  SURFACE_TEXT,
  SURFACE_TILE_END,
  SURFACE_TITLE,
  tileVariants,
} from "@/design/dock/surface";
import { cn } from "@/design/tokens";
import { tipProps } from "@/design/primitives/tip";

function profileProblem(
  name: string,
  handle: string,
  links: readonly string[],
): string | null {
  if (!name) return "Add your name";
  const problem = getUsernameError(handle);
  if (problem) return problem;
  const broken = links.find((link) => link.trim() && !normalizeLink(link));
  return broken ? `"${broken.trim()}" isn't a valid link` : null;
}

function InputAction({
  disabled,
  icon,
  label,
  loading,
  onClick,
}: {
  disabled: boolean;
  icon: string;
  label: string;
  loading?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      {...tipProps(label, { kind: "control" })}
      aria-label={label}
      className="rounded-ui-sm text-ui-foreground-muted"
      disabled={disabled}
      icon
      intent="ghost"
      loading={loading}
      onClick={onClick}
      size="sm"
    >
      <Icon icon={icon} size={14} />
    </Button>
  );
}

export function AccountForm({
  account,
  onSaved,
  profileHref = accountHref,
}: {
  account: PublicAccount;
  onSaved: () => void;
  profileHref?: (username: string) => string;
}) {
  const { refresh } = useAccount();
  const router = useRouter();

  const [fields, setFields] = useState({
    bio: account.bio ?? "",
    displayName: account.displayName,
    isPrivate: account.isPrivate,
    links: account.links,
    location: account.location ?? "",
    username: account.username,
  });
  const { bio, displayName, isPrivate, links, location, username } = fields;
  const setField =
    <K extends keyof typeof fields>(name: K) =>
    (value: (typeof fields)[K]) =>
      setFields((current) => ({ ...current, [name]: value }));

  const [, submit, pending] = useActionState<null, FormData>(async () => {
    const name = displayName.trim();
    const handle = normalizeUsername(username);
    const problem = profileProblem(name, handle, links);
    if (problem) {
      toast(problem);
      return null;
    }

    const update = await updateAccountAction({
      bio: bio.trim(),
      displayName: name,
      isPrivate,
      links: links.filter((link) => link.trim()),
      location: location.trim(),
      username: handle,
    });
    if (!update.success) {
      toast(update.error || "Couldn't save your profile. Please try again");
      return null;
    }
    await refresh();
    toast("Profile updated");
    router.refresh();
    const saved = update.account.username || handle;
    if (saved !== account.username) router.replace(profileHref(saved));
    onSaved();
    return null;
  }, null);

  return (
    <form action={submit} className={SURFACE_STACK}>
      <div className="grid items-start gap-2.5 sm:grid-cols-2">
        <Field label="Display name">
          <Input
            disabled={pending}
            maxLength={80}
            name="displayName"
            onChange={(event) => setField("displayName")(event.target.value)}
            placeholder="Display Name"
            required
            value={displayName}
            width="full"
          />
        </Field>
        <Field description="3 to 30 letters, numbers, _ or -" label="Username">
          <Input
            disabled={pending}
            maxLength={30}
            name="username"
            onChange={(event) => setField("username")(event.target.value)}
            pattern="[a-zA-Z0-9_\-]{3,30}"
            placeholder="Username"
            required
            spellCheck={false}
            value={username}
            width="full"
          />
        </Field>
      </div>
      <Field label="Bio">
        <Textarea
          count
          disabled={pending}
          maxLength={500}
          name="bio"
          onChange={(event) => setField("bio")(event.target.value)}
          placeholder="Bio"
          rows={4}
          value={bio}
          width="full"
        />
      </Field>
      <Field label="Location">
        <Input
          disabled={pending}
          maxLength={LOCATION_LENGTH_MAX}
          name="location"
          onChange={(event) => setField("location")(event.target.value)}
          placeholder="City, country"
          value={location}
          start={<Icon icon="solar:map-point-bold" size={16} />}
          width="full"
        />
      </Field>
      <LinksField
        disabled={pending}
        links={links}
        onChange={setField("links")}
      />
      <label
        className={cn(
          tileVariants(),
          tileVariants({ interactive: true }),
          SURFACE_TILE_END,
          "group cursor-pointer select-none",
        )}
      >
        <Mark icon={isPrivate ? "solar:lock-bold" : "solar:eye-bold"} />
        <span className={SURFACE_TEXT}>
          <span className={SURFACE_TITLE}>
            {isPrivate ? "Private profile" : "Public profile"}
          </span>
          <span className={SURFACE_META}>
            {isPrivate
              ? "Only people you approve can see your activity"
              : "Anyone can see your activity"}
          </span>
        </span>
        <Switch
          aria-label="Private profile"
          checked={isPrivate}
          disabled={pending}
          onChange={setField("isPrivate")}
        />
      </label>
      <Button
        intent="primary"
        width="full"
        disabled={pending}
        loading={pending}
        type="submit"
      >
        Save changes
      </Button>
    </form>
  );
}

function LinksField({
  disabled,
  links,
  onChange,
}: {
  disabled: boolean;
  links: string[];
  onChange: (links: string[]) => void;
}) {
  const rows = links.length < LINKS_MAX ? [...links, ""] : links;
  const change = (at: number, value: string) =>
    onChange(
      at === links.length
        ? [...links, value]
        : links.map((link, index) => (index === at ? value : link)),
    );
  const remove = (at: number) =>
    onChange(links.filter((_, index) => index !== at));

  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="mb-1.5 px-1 text-ui-sm font-medium text-ui-foreground-muted">
        Links
      </legend>
      {rows.map((link, index) => (
        <Input
          aria-label={`Link ${index + 1}`}
          autoCapitalize="none"
          disabled={disabled}
          end={
            index < links.length ? (
              <InputAction
                disabled={disabled}
                icon="solar:close-bold"
                label={`Remove link ${index + 1}`}
                onClick={() => remove(index)}
              />
            ) : undefined
          }
          inputMode="url"
          key={index}
          maxLength={LINK_LENGTH_MAX}
          onChange={(event) => change(index, event.target.value)}
          placeholder={
            index === 0 ? "instagram.com/you or your website" : "Add another"
          }
          spellCheck={false}
          value={link}
          start={
            <Icon
              icon={profileLink(link)?.icon ?? "solar:link-bold"}
              size={16}
            />
          }
          width="full"
        />
      ))}
      <p className="px-1 text-ui-sm text-ui-foreground-muted">
        Up to {LINKS_MAX}. Instagram, X, Letterboxd and others get their own
        icon
      </p>
    </fieldset>
  );
}

function UrlInput({
  disabled,
  kind,
  onChange,
  placeholder,
  value,
}: {
  disabled: boolean;
  kind: MediaKind;
  onChange: (value: string) => void;
  placeholder: string;
  value: string;
}) {
  return (
    <Input
      disabled={disabled}
      end={
        <>
          {value ? (
            <InputAction
              disabled={disabled}
              icon="solar:close-bold"
              label="Clear input"
              onClick={() => onChange("")}
            />
          ) : null}
          <UploadButton disabled={disabled} kind={kind} onUploaded={onChange} />
        </>
      }
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      type="url"
      value={value}
      width="full"
    />
  );
}

const UPLOAD_LABEL: Record<MediaKind, string> = {
  avatar: "Upload an avatar",
  background: "Upload a cover",
};

function UploadButton({
  disabled,
  kind,
  onUploaded,
}: {
  disabled: boolean;
  kind: MediaKind;
  onUploaded: (url: string) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const send = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const result = await uploadImage(
        kind,
        await prepareImage(file, MEDIA_KINDS[kind]),
      );
      if ("error" in result) toast(result.error);
      else onUploaded(result.url);
    } catch {
      toast("Couldn't read that image. Try another one");
    } finally {
      setBusy(false);
      if (picker.current) picker.current.value = "";
    }
  };

  return (
    <>
      <input
        accept={MEDIA_ACCEPT}
        aria-hidden
        className="hidden"
        onChange={(event) => void send(event.target.files?.[0])}
        ref={picker}
        tabIndex={-1}
        type="file"
      />
      <InputAction
        disabled={disabled || busy}
        icon="solar:gallery-edit-bold"
        label={UPLOAD_LABEL[kind]}
        loading={busy}
        onClick={() => picker.current?.click()}
      />
    </>
  );
}

function MediaField({
  children,
  ...input
}: Parameters<typeof UrlInput>[0] & { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="relative flex h-32 w-full items-center justify-center overflow-hidden rounded-ui-md bg-ui-control ring-1 ring-inset ring-ui-border">
        {children}
      </div>
      <UrlInput {...input} />
    </div>
  );
}

export function MediaForm({
  account,
  onSaved,
}: {
  account: PublicAccount;
  onSaved: () => void;
}) {
  const { refresh } = useAccount();
  const router = useRouter();

  const [images, setImages] = useState({
    avatarUrl: account.avatarUrl ?? "",
    backgroundUrl: account.backgroundUrl ?? "",
  });
  const { avatarUrl, backgroundUrl } = images;
  const setImage = (name: keyof typeof images) => (value: string) =>
    setImages((current) => ({ ...current, [name]: value }));

  const [, submit, pending] = useActionState<null, FormData>(async () => {
    const update = await updateAccountAction({
      avatarUrl: avatarUrl.trim() || null,
      backgroundUrl: backgroundUrl.trim() || null,
    });
    if (!update.success) {
      toast(update.error || "Couldn't save your images. Please try again");
      return null;
    }
    await refresh();
    toast("Images updated");
    router.refresh();
    onSaved();
    return null;
  }, null);

  return (
    <form action={submit} className="flex flex-col gap-2.5">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <MediaField
          disabled={pending}
          kind="avatar"
          onChange={setImage("avatarUrl")}
          placeholder="Upload or paste an image URL"
          value={avatarUrl}
        >
          <div className="center relative size-20 shrink-0 overflow-hidden rounded-full bg-ui-background/45 text-ui-foreground-muted">
            {avatarUrl ? (
              <Image alt="Avatar preview" src={avatarUrl} radius="none" />
            ) : (
              <Icon icon="solar:user-circle-bold" size={24} />
            )}
          </div>
        </MediaField>
        <MediaField
          disabled={pending}
          kind="background"
          onChange={setImage("backgroundUrl")}
          placeholder="Upload or paste a cover URL"
          value={backgroundUrl}
        >
          {backgroundUrl ? (
            <Image alt="Cover preview" src={backgroundUrl} radius="none" />
          ) : (
            <Icon
              className="text-ui-foreground-muted"
              icon="solar:wallpaper-bold"
              size={24}
            />
          )}
        </MediaField>
      </div>

      <Button
        intent="primary"
        width="full"
        disabled={pending}
        loading={pending}
        type="submit"
      >
        Save changes
      </Button>
    </form>
  );
}
