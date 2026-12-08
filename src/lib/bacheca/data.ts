import "server-only";

import { cache } from "react";

import { MONTH_NAMES, formatFullPhotoDate } from "@/lib/daily/format";
import { signDailyPhotoUrl } from "@/lib/daily/photos";
import { getMemberDirectory } from "@/lib/profile/data";
import type { MemoryBoardPhotoSource } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type BachecaPhoto = {
  id: string;
  url: string | null;
  caption: string;
  month: number;
  year: number;
  dateLabel: string;
  source: MemoryBoardPhotoSource;
  uploaderName: string;
  canDelete: boolean;
  createdAt: string;
};

export type BachecaMonthGroup = {
  key: string;
  label: string;
  photos: BachecaPhoto[];
};

function monthLabel(month: number, year: number): string {
  const name = MONTH_NAMES[month - 1] ?? "";
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`;
}

/** Unknown days sort at the bottom of their month, not at its start. */
function effectiveTime(row: {
  taken_date: string | null;
  taken_month: number;
  taken_year: number;
}): number {
  if (row.taken_date) return Date.parse(`${row.taken_date}T00:00:00Z`);
  return Date.UTC(row.taken_year, row.taken_month, 0);
}

/** Reads the board through RLS and signs images server-side, one hour at a time. */
export const getBachecaPhotos = cache(
  async (viewerId: string, canDeleteAny: boolean): Promise<BachecaMonthGroup[]> => {
    const supabase = await createClient();
    const [photos, directory] = await Promise.all([
      supabase
        .from("memory_board_photos")
        .select(
          "id, object_path, source, uploader_id, caption, taken_month, taken_year, taken_date, created_at",
        )
        .order("taken_year", { ascending: false })
        .order("taken_month", { ascending: false })
        .order("created_at", { ascending: false }),
      getMemberDirectory(),
    ]);

    if (photos.error) throw new Error(photos.error.message);

    // A Foto del giorno image can be drawn on several dates. Keep the row that
    // joined the board first, then deduplicate by stored image path.
    const rows = photos.data;
    const seenPaths = new Set<string>();
    const uniqueRows = [...rows]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .filter((photo) => {
        if (seenPaths.has(photo.object_path)) return false;
        seenPaths.add(photo.object_path);
        return true;
      });

    uniqueRows.sort(
      (a, b) =>
        b.taken_year - a.taken_year ||
        b.taken_month - a.taken_month ||
        effectiveTime(b) - effectiveTime(a) ||
        b.created_at.localeCompare(a.created_at) ||
        b.id.localeCompare(a.id),
    );

    const names = new Map(directory.map((member) => [member.id, member.displayName]));
    const urls = await Promise.all(
      uniqueRows.map((photo) => signDailyPhotoUrl(photo.object_path)),
    );

    const groups = new Map<string, BachecaPhoto[]>();
    uniqueRows.forEach((photo, index) => {
      const key = `${photo.taken_year}-${photo.taken_month}`;
      const group = groups.get(key) ?? [];
      const day = photo.taken_date ? Number(photo.taken_date.slice(-2)) : null;
      group.push({
        id: photo.id,
        url: urls[index] ?? null,
        caption: photo.caption,
        month: photo.taken_month,
        year: photo.taken_year,
        dateLabel: formatFullPhotoDate(day, photo.taken_month, photo.taken_year),
        source: photo.source,
        uploaderName: photo.uploader_id
          ? (names.get(photo.uploader_id) ?? "Membro del gruppo")
          : "Membro del gruppo",
        canDelete: canDeleteAny || photo.uploader_id === viewerId,
        createdAt: photo.created_at,
      });
      groups.set(key, group);
    });

    return Array.from(groups, ([key, groupPhotos]) => ({
      key,
      label: monthLabel(groupPhotos[0].month, groupPhotos[0].year),
      photos: groupPhotos,
    }));
  },
);
