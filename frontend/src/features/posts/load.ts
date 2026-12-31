import { isGone, type PostThread } from "@guffin/shared/features/posts/model";
import { postHref } from "@guffin/shared/lib/site";
import { loadAccountPage } from "@/features/account/queries";
import { present } from "@/lib/errors";
import { type HeadProps, shareHead } from "@/lib/head";
import { getAccountPosts, getPostThread } from "./queries";

function headOf({ isPrivate, post }: PostThread): HeadProps {
  if (isGone(post)) return { robots: "noindex", title: "Deleted post" };
  const { author, content, id, isSpoiler, pictures } = post;
  const title = `${author.displayName} (@${author.username})`;
  const description = isSpoiler
    ? "This post may contain spoilers"
    : content || pictures[0]?.alt || "A post on Guffin";
  return isPrivate
    ? { robots: "noindex", title }
    : {
        ...shareHead({ description, image: null, title }),
        canonical: postHref(id),
      };
}

export async function loadPost(id: string) {
  const thread = present(await getPostThread(id));
  return { head: headOf(thread), thread };
}

export async function loadAccountPosts(username: string) {
  const { account, isOwner, visible } = await loadAccountPage(username);
  if (!visible) return null;
  return { account, isOwner, page: await getAccountPosts(username) };
}
