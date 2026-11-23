import { avatarColor } from "@/lib/events/format";
import { getAvatarUrl } from "@/lib/profile/data";

/** A member's photo when they have one, otherwise a stable coloured initial. */
export async function MemberAvatar({
  userId,
  displayName,
  className,
}: {
  userId: string;
  displayName: string;
  className?: string;
}) {
  const url = await getAvatarUrl(userId);
  const classes = className ?? `avatar avatar-${avatarColor(displayName)}`;

  if (url) {
    // Private, short-lived signed URL: keep it out of the image optimizer.
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={classes} src={url} alt="" width={39} height={39} />;
  }

  return <span className={classes}>{Array.from(displayName)[0]?.toUpperCase() ?? "?"}</span>;
}
