import { useState } from "react";
import { Button, Input } from "@omerdlw/ui-sdk";
import {
  deletePasskey,
  type Passkey,
  registerPasskey,
  renamePasskey,
} from "@/features/auth/api";
import { Mark, PanelNotice, useSecurityTask } from "./panel";
import { HighlightGroup, useHighlight } from "@/design/primitives/highlight";
import { useConfirm } from "@/design/dock/confirm";
import { Icon } from "@/design/primitives/icon";
import {
  SURFACE_STACK,
  SURFACE_TEXT,
  SURFACE_TILE_INNER,
  SURFACE_TITLE,
  SurfaceLoading,
  tileVariants,
} from "@/design/dock/surface";
import { cn } from "@/design/tokens";
import { tipProps } from "@/design/primitives/tip";

function PasskeyRow({
  disabled,
  id,
  name,
  onEdit,
  onRemove,
}: {
  disabled: boolean;
  id: string;
  name: string;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const highlight = useHighlight(id);
  return (
    <div
      className={cn(tileVariants(), "relative isolate")}
      {...highlight.props}
    >
      {highlight.node}
      <Mark icon="solar:key-bold" />
      <span className={SURFACE_TEXT}>
        <span className={SURFACE_TITLE}>{name}</span>
      </span>
      <span className="flex shrink-0 items-center">
        <Button
          {...tipProps("Rename", { kind: "control" })}
          aria-label={`Rename ${name}`}
          className={SURFACE_TILE_INNER}
          icon
          intent="ghost"
          size="md"
          disabled={disabled}
          onClick={onEdit}
        >
          <Icon icon="solar:pen-bold" size={16} />
        </Button>
        <Button
          {...tipProps("Remove", { kind: "control" })}
          aria-label={`Remove ${name}`}
          className={SURFACE_TILE_INNER}
          icon
          intent="ghost"
          size="md"
          disabled={disabled}
          onClick={onRemove}
        >
          <Icon icon="solar:trash-bin-trash-bold" size={16} />
        </Button>
      </span>
    </div>
  );
}

function PasskeyEditor({
  name,
  onCancel,
  onChange,
  onSave,
  pending,
}: {
  name: string;
  onCancel: () => void;
  onChange: (name: string) => void;
  onSave: () => void;
  pending: boolean;
}) {
  return (
    <div className={SURFACE_STACK}>
      <Input
        aria-label="Passkey name"
        onChange={(event) => onChange(event.target.value)}
        placeholder="Passkey name"
        value={name}
        width="full"
      />
      <div className="flex w-full gap-2.5">
        <Button width="full" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
        <Button
          intent="primary"
          width="full"
          disabled={pending || !name.trim()}
          loading={pending}
          onClick={onSave}
        >
          Save
        </Button>
      </div>
    </div>
  );
}

export function PasskeysPanel({
  loading,
  passkeys,
  reload,
}: {
  loading: boolean;
  passkeys: Passkey[];
  reload: () => Promise<void>;
}) {
  const task = useSecurityTask(reload);
  const pending = task.pending;
  const confirm = useConfirm();
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(
    null,
  );

  if (loading && passkeys.length === 0) return <SurfaceLoading />;

  const remove = async (id: string, name: string) => {
    const sure = await confirm({
      action: "Remove",
      description: "You can no longer sign in with it",
      title: `Remove ${name}?`,
    });
    if (sure)
      void task.run(() => deletePasskey(id), {
        fallback: "Couldn't remove this passkey. Please try again",
        success: "Passkey removed",
      });
  };

  const rename = (id: string, name: string) =>
    task.run(
      async () => {
        await renamePasskey(id, name);
        setEditing(null);
      },
      {
        fallback: "Couldn't rename this passkey. Please try again",
        success: "Passkey renamed",
      },
    );

  return (
    <HighlightGroup className={SURFACE_STACK}>
      {passkeys.length === 0 ? (
        <PanelNotice icon="solar:key-bold" text="No passkeys registered" />
      ) : (
        passkeys.map((passkey) => {
          const name = passkey.name || "Passkey";
          if (editing?.id === passkey.id) {
            return (
              <PasskeyEditor
                key={passkey.id}
                name={editing.name}
                onCancel={() => setEditing(null)}
                onChange={(next) => setEditing({ id: passkey.id, name: next })}
                onSave={() => rename(passkey.id, editing.name.trim())}
                pending={pending}
              />
            );
          }
          return (
            <PasskeyRow
              disabled={pending}
              key={passkey.id}
              name={name}
              onEdit={() => setEditing({ id: passkey.id, name })}
              onRemove={() => void remove(passkey.id, name)}
              id={passkey.id}
            />
          );
        })
      )}
      <Button
        intent="primary"
        width="full"
        disabled={pending || editing !== null}
        loading={pending && editing === null}
        onClick={() =>
          task.run(() => registerPasskey(), {
            fallback: "Couldn't add a passkey. Please try again",
            success: "Passkey added",
          })
        }
      >
        <Icon icon="solar:add-bold" size={16} />
        Add passkey
      </Button>
    </HighlightGroup>
  );
}
