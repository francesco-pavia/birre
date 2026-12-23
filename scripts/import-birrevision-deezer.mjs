// Temporary Birrevision dev/test catalogue importer backed by Deezer's
// 30-second public previews. Run after applying migration
// 20261222120000_birrevision_deezer_provider.sql:
//
//   node scripts/import-birrevision-deezer.mjs
//
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (server-only) in the
// environment or .env.local. Songs without a working preview are skipped.
// Deezer preview terms are not cleared for production quiz use; this is for
// private development/testing only.
import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].trim();
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!url || !secretKey) {
  throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are required");
}
const admin = createClient(url, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// Curated Italian catalogue across the ten game categories.
const SONGS = [
  { category: "sanremo", title: "Nel blu dipinto di blu", artist: "Domenico Modugno", aliases: ["Volare"] },
  { category: "sanremo", title: "Ti amo", artist: "Umberto Tozzi" },
  { category: "sanremo", title: "L'italiano", artist: "Toto Cutugno" },
  { category: "classici", title: "O sole mio", artist: "Luciano Pavarotti", aliases: ["'O sole mio"] },
  { category: "classici", title: "La canzone del sole", artist: "Lucio Battisti", aliases: ["La canzone del sole Remastered"] },
  { category: "classici", title: "Amore che vieni, amore che vai", artist: "Fabrizio De André" },
  { category: "anni_80", title: "Gloria", artist: "Umberto Tozzi" },
  { category: "anni_80", title: "Senza una donna", artist: "Zucchero" },
  { category: "anni_80", title: "C'è chi dice no", artist: "Vasco Rossi" },
  { category: "anni_90", title: "Con te partirò", artist: "Andrea Bocelli" },
  { category: "anni_90", title: "Hanno ucciso l'uomo ragno", artist: "883" },
  { category: "anni_90", title: "Un'estate italiana", artist: "Edoardo Bennato & Gianna Nannini", aliases: ["Un'Estate Italiana (Notti Magiche)", "Notti magiche"] },
  { category: "anni_90", title: "Urlando contro il cielo", artist: "Ligabue" },
  { category: "anni_2000", title: "Luce (tramonti a nord est)", artist: "Elisa", aliases: ["Luce"] },
  { category: "anni_2000", title: "Il battito animale", artist: "Negramaro" },
  { category: "anni_2000", title: "Dove si vola", artist: "Marco Mengoni" },
  { category: "pop", title: "A te", artist: "Jovanotti" },
  { category: "pop", title: "Bellissima", artist: "Cesare Cremonini" },
  { category: "rock", title: "Albachiara", artist: "Vasco Rossi" },
  { category: "rock", title: "Tutti i miei sbagli", artist: "Subsonica" },
  { category: "rock", title: "Bravi ragazzi", artist: "Ligabue" },
  { category: "rap", title: "Penso positivo", artist: "Jovanotti" },
  { category: "rap", title: "Ohi Maria", artist: "Articolo 31", aliases: ["Maria", "Maria Maria"] },
  { category: "estati", title: "Un'estate al mare", artist: "Giuni Russo" },
  { category: "estati", title: "Estate", artist: "Bruno Martino" },
  { category: "eurovision", title: "Insieme: 1992", artist: "Toto Cutugno", aliases: ["Insieme"] },
  { category: "eurovision", title: "Fiumi di parole", artist: "Jalisse" },
  { category: "eurovision", title: "L'amore è femmina", artist: "Nina Zilli" },

  // Additional curated Italian hits across the ten categories.
  { category: "sanremo", title: "La solitudine", artist: "Laura Pausini" },
  { category: "sanremo", title: "Il mare calmo della sera", artist: "Andrea Bocelli" },
  { category: "sanremo", title: "Laura non c'è", artist: "Nek" },
  { category: "sanremo", title: "Sarà perché ti amo", artist: "Ricchi e Poveri" },
  { category: "sanremo", title: "Uomini soli", artist: "Pooh" },
  { category: "sanremo", title: "Sinceramente", artist: "Willie Peyote" },
  { category: "classici", title: "Azzurro", artist: "Adriano Celentano" },
  { category: "classici", title: "Il cielo in una stanza", artist: "Mina" },
  { category: "classici", title: "Se telefonando", artist: "Mina" },
  { category: "classici", title: "Il ragazzo della via Gluck", artist: "Adriano Celentano" },
  { category: "classici", title: "La cura", artist: "Franco Battiato" },
  { category: "classici", title: "Generale", artist: "Fabrizio De André" },
  { category: "classici", title: "Ma il cielo è sempre più blu", artist: "Rino Gaetano" },
  { category: "classici", title: "Tanta voglia di lei", artist: "Pooh" },
  { category: "anni_80", title: "Cara", artist: "Lucio Dalla" },
  { category: "anni_80", title: "Sei bellissima", artist: "Loredana Bertè" },
  { category: "anni_80", title: "Vamos a la playa", artist: "Righeira" },
  { category: "anni_90", title: "Nord Sud Ovest Est", artist: "883" },
  { category: "anni_90", title: "50 special", artist: "Lùnapop" },
  { category: "anni_90", title: "Cercami", artist: "Renato Zero" },
  { category: "anni_90", title: "Sotto il segno dei pesci", artist: "Biagio Antonacci" },
  { category: "anni_2000", title: "Ti vorrei sollevare", artist: "Elisa & Giuliano Sangiorgi" },
  { category: "anni_2000", title: "Senza nuvole", artist: "Alessandra Amoroso" },
  { category: "anni_2000", title: "Immobile", artist: "Alessandra Amoroso" },
  { category: "pop", title: "Baciami ancora", artist: "Jovanotti" },
  { category: "pop", title: "Per tutta la vita", artist: "Noemi" },
  { category: "pop", title: "Soldi", artist: "Mahmood" },
  { category: "pop", title: "Due vite", artist: "Marco Mengoni" },
  { category: "rock", title: "Buonanotte all'Italia", artist: "Ligabue" },
  { category: "rock", title: "Niente è come sembra", artist: "Bluvertigo" },
  { category: "rock", title: "Zitti e buoni", artist: "Måneskin" },
  { category: "rap", title: "Vieni a ballare in Puglia", artist: "Caparezza" },
  { category: "estati", title: "L'estate sta finendo", artist: "Righeira" },
  { category: "eurovision", title: "Madness of Love", artist: "Raphael Gualazzi", aliases: ["Follia d'amore"] },
  { category: "eurovision", title: "Non mi avete fatto niente", artist: "Ermal Meta & Fabrizio Moro" },
  { category: "eurovision", title: "Soldi", artist: "Mahmood" },
  { category: "eurovision", title: "Zitti e buoni", artist: "Måneskin" },
  { category: "eurovision", title: "Due vite", artist: "Marco Mengoni" },
];

function normalize(value) {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function deezerSearch(query) {
  const endpoint = `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=8&country=IT`;
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 8000);
  try {
    const response = await fetch(endpoint, { signal: abort.signal });
    if (!response.ok) return [];
    const payload = await response.json();
    return Array.isArray(payload.data) ? payload.data : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

function score(track, song) {
  const title = normalize(track.title);
  const artist = normalize(track.artist?.name);
  const accepted = [song.title, ...(song.aliases ?? [])].map(normalize);
  if (!accepted.includes(title)) return 0;
  const wantedArtist = normalize(song.artist);
  if (artist !== wantedArtist && !wantedArtist.includes(artist) && !artist.includes(wantedArtist)) {
    return 0;
  }
  return 100 + (title === normalize(song.title) ? 10 : 0);
}

const { data: categories } = await admin.from("birrevision_categories").select("id, slug");
const categoryIds = new Map((categories ?? []).map((row) => [row.slug, row.id]));

let imported = 0;
let skipped = 0;
for (const song of SONGS) {
  const categoryId = categoryIds.get(song.category);
  if (!categoryId) {
    console.warn(`Skip ${song.title}: unknown category ${song.category}`);
    skipped += 1;
    continue;
  }
  const results = await deezerSearch(`${song.artist} ${song.title}`);
  const match = results
    .map((track) => ({ track, points: score(track, song) }))
    .sort((a, b) => b.points - a.points)
    .find((entry) => entry.points > 0 && typeof entry.track.preview === "string" && entry.track.preview.startsWith("https://"));

  if (!match) {
    console.warn(`Skip ${song.title} — ${song.artist}: no matching 30s preview`);
    skipped += 1;
    continue;
  }

  const track = match.track;
  const row = {
    title: song.title,
    artist: song.artist,
    category_id: categoryId,
    title_aliases: [...new Set([...(song.aliases ?? []), track.title].map((value) => String(value).trim()).filter(Boolean))],
    artist_aliases: track.artist?.name ? [track.artist.name] : [],
    clip_path: `deezer:${track.id}`,
    provider_url: track.preview,
    clip_offset_seconds: 0,
    clip_duration_seconds: 30,
    artwork_path: track.album?.cover_medium ?? null,
    active: true,
  };
  const { error } = await admin
    .from("birrevision_songs")
    .upsert(row, { onConflict: "clip_path" });
  if (error) {
    console.warn(`Skip ${song.title}: ${error.message}`);
    skipped += 1;
    continue;
  }
  imported += 1;
  console.log(`OK ${song.title} — ${song.artist} (deezer:${track.id})`);
}

// Deactivate the synthesized dev clips so games only draw the real catalogue.
const { error: devError } = await admin
  .from("birrevision_songs")
  .update({ active: false })
  .like("clip_path", "/birrevision/audio/brv-%");
if (devError) throw devError;

console.log(`\nImported ${imported} Deezer previews, skipped ${skipped}; dev clips deactivated.`);
