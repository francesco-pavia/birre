import "server-only";

import { cache } from "react";

import { signDailyPhotoUrl } from "@/lib/daily/photos";
import { MONTH_NAMES } from "@/lib/daily/format";
import { getMemberDirectory } from "@/lib/profile/data";
import type { MemoryBoardPhotoSource } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type BachecaPhoto = {
  id: string;
  url: string | null;
  caption: string;
  month: number;
  year: number;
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

/** Reads the board through RLS and signs images server-side, one hour at a time. */
export const getBachecaPhotos = cache(
  async (viewerId: string, canDeleteAny: boolean): Promise<BachecaMonthGroup[]> => {
    const supabase = await createClient();
    const [photos, directory] = await Promise.all([
      supabase
        .from("memory_board_photos")
        .select(
          "id, object_path, source, uploader_id, caption, taken_month, taken_year, created_at",
        )
        .order("taken_year", { ascending: false })
        .order("taken_month", { ascending: false })
        .order("created_at", { ascending: false }),
      getMemberDirectory(),
    ]);

    if (photos.error) throw new Error(photos.error.message);

    // A Foto del giorno image can be drawn on several dates. Its board rows
    // share one object path, so show the image once rather than six times.
    const seenPaths = new Set<string>();
    const uniquePhotos = photos.data.filter((photo) => {
      if (seenPaths.has(photo.object_path)) return false;
      seenPaths.add(photo.object_path);
      return true;
    });

    const names = new Map(directory.map((member) => [member.id, member.displayName]));
    const urls = await Promise.all(
      uniquePhotos.map((photo) => signDailyPhotoUrl(photo.object_path)),
    );

    const groups = new Map<string, BachecaPhoto[]>();
    uniquePhotos.forEach((photo, index) => {
      const key = `${photo.taken_year}-${photo.taken_month}`;
      const group = groups.get(key) ?? [];
      group.push({
        id: photo.id,
        url: urls[index] ?? null,
        caption: photo.caption,
        month: photo.taken_month,
        year: photo.taken_year,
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
