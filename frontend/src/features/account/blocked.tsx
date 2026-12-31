import type { JSX } from "react";
import { Button } from "@omerdlw/ui-sdk";
import type { PublicAccount } from "@guffin/shared/features/account/model";
import { SurfaceNote } from "@/design/dock/surface";
import { setBlockAction } from "@/features/safety/actions";
import { announceBlock } from "@/features/safety/hooks";
import { useTask } from "@/lib/feedback";
import { useRouter } from "@/lib/router";

export function AccountBlocked({
  account: { id, username },
}: {
  account: PublicAccount;
}): JSX.Element {
  const router = useRouter();
  const task = useTask({
    fallback: "Couldn't unblock this account. Please try again",
    name: "Unblock from profile",
  });

  const unblock = async () => {
    const result = await task.run(() => setBlockAction(id, false, username), {
      success: `Unblocked @${username}`,
    });
    if (!result) return;
    announceBlock(id);
    router.refresh();
  };

  return (
    <div className="flex flex-col items-center pt-8">
      <SurfaceNote
        description="You can't see or follow each other until you unblock them"
        icon="solar:forbidden-circle-bold"
        title={`You blocked @${username}`}
      />
      <Button loading={task.pending} onClick={() => void unblock()}>
        Unblock
      </Button>
    </div>
  );
}
