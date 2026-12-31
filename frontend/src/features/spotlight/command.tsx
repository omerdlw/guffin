import { useRouter } from "@/lib/router";
import { useDockActions } from "@omerdlw/core/dock";
import { useStore } from "@omerdlw/core/hooks";
import { useSpotlight, useSpotlightAction } from "@omerdlw/core/spotlight";
import { openTitle } from "@/features/log/open-title";
import { holdOwner } from "@guffin/shared/features/hold/model";
import { useAuth, useOpenSignIn } from "@/features/auth/provider";
import { useAccount } from "@/features/account/provider";
import { SpotlightCard } from "./cards";
import { findAnything, titleValue } from "./lookups";
import {
  type SpotlightResult,
  SPOTLIGHT,
} from "@guffin/shared/features/spotlight/model";
import { createSpotlightSentences } from "./sentences";
import { spotlightSurface } from "@/features/surfaces/handles";

const SPOTLIGHT_ORDER = -19;

const renderCard = (result: SpotlightResult) => (
  <SpotlightCard result={result} />
);

export function SpotlightCommand(): null {
  const auth = useAuth();
  const { account } = useAccount();
  const { navigate } = useDockActions();
  const openSignIn = useOpenSignIn();
  const router = useRouter();
  const title = useStore(openTitle);

  const owner = holdOwner(auth);
  const username = owner ? (account?.username ?? owner) : null;

  useSpotlight({
    about: title ? titleValue(title.kind, title) : null,
    find: (query, signal) => findAnything(query, signal, username),
    onSignIn: openSignIn,
    owner,
    sentences: createSpotlightSentences({
      navigate,
      refresh: router.refresh,
      render: renderCard,
      username,
    }),
  });

  useSpotlightAction({
    icon: SPOTLIGHT.icon,
    label: SPOTLIGHT.label,
    order: SPOTLIGHT_ORDER,
    surface: spotlightSurface,
  });

  return null;
}
