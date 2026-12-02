import "server-only";

import type { GeneratedJournal, JournalInput } from "./types";

export const PROMPT_VERSION = "cronache-v1";
const MAX_CONTENT_LENGTH = 12000;

export interface JournalGenerator {
  generate(input: JournalInput): Promise<GeneratedJournal>;
}

/** Deterministic local generator used until an AI provider is configured. */
export class StubGenerator implements JournalGenerator {
  async generate(input: JournalInput): Promise<GeneratedJournal> {
    const names = input.members.map((member) => member.displayName);
    const roster = names.length ? names.join(", ") : "nessuno, ma la birra è già pronta";
    const leader = input.topEarners[0];
    const slacker = [...input.topEarners].sort((a, b) => a.amount - b.amount)[0];
    const games = input.games.length;
    const activities = input.dailyActivities.length;
    const events = input.events.length;
    const confessions = input.confessions.length;

    const content = [
      "CRONACHE DI BIRRE — CRONACA DIMOSTRATIVA",
      "",
      `Settimana dal ${input.weekStart} al ${input.weekEnd}.`,
      "",
      "Modalità dimostrativa: il generatore AI non è ancora configurato. Queste righe sono scritte in casa, senza mandare nulla a nessuno.",
      "",
      `Il gruppo è ${roster}.`,
      "",
      leader && slacker && leader.displayName !== slacker.displayName
        ? `${leader.displayName} ha chiuso la settimana con ${leader.amount} 🍺. ${slacker.displayName}, invece, ha stabilito un nuovo standard di modestia con ${slacker.amount} 🍺: un capolavoro di understatement.`
        : "Il mercato delle Birre è rimasto in equilibrio, il che è già una notizia.",
      "",
      `Attività del giorno: ${activities}. Partite speciali: ${games}. Eventi: ${events}. Confessioni anonime: ${confessions}.`,
      "",
      confessions > 0
        ? "Qualcuno ha confessato qualcosa. Qualcun altro ha fatto finta di niente. Il solito teatro, ma con più birra."
        : "Nessuna confessione: o il gruppo è innocente, oppure ha paura delle conseguenze.",
      "",
      "La vera Cronache di Birre, con battute più cattive e zero peli sulla lingua, arriva quando il Mastro Birraio configura il generatore AI.",
    ].join("\n");

    return { content, model: null, generator: "stub", promptVersion: PROMPT_VERSION };
  }
}

/** Provider-agnostic adapter: any service exposing OpenAI-style chat completions. */
export class OpenAICompatGenerator implements JournalGenerator {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly model: string,
  ) {}

  async generate(input: JournalInput): Promise<GeneratedJournal> {
    const response = await fetch(`${this.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 1,
        max_tokens: 1400,
        messages: [
          {
            role: "system",
            content: [
              "Scrivi la Cronache di Birre: un riassunto settimanale in italiano, spiritoso e con battute anche taglienti.",
              "Prendi in giro solo numeri, risultati e partecipazione del gruppo.",
              "Non citare mai: email, dettagli d'account, ruoli segreti di giochi, assassini, assegnazioni di Natale segreto, date nascoste delle foto, indirizzi o autori delle confessioni.",
              "Non attaccare caratteristiche personali o protette: aspetto, genere, origine, religione, salute, disabilità o soldi.",
              "Usa i soli nomi presenti nei dati. Massimo 900 parole, tono divertente ma non cattivo gratuitamente.",
            ].join(" "),
          },
          { role: "user", content: JSON.stringify(input) },
        ],
      }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
      throw new Error(`Journal generator returned ${response.status}`);
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = payload.choices?.[0]?.message?.content;
    if (!raw || !raw.trim()) throw new Error("Journal generator returned no content");

    return {
      content: sanitizeJournal(raw),
      model: this.model,
      generator: "ai",
      promptVersion: PROMPT_VERSION,
    };
  }
}

/** Deterministic safety net applied to both local and remote output. */
export function sanitizeJournal(raw: string): string {
  return raw
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email rimosso]")
    .replace(/https?:\/\/\S+/g, "[link rimosso]")
    .trim()
    .slice(0, MAX_CONTENT_LENGTH);
}

/** The provider is chosen only by server-only environment variables. */
export function getJournalGenerator(): JournalGenerator {
  const baseUrl = process.env.CRONACHE_AI_BASE_URL;
  const apiKey = process.env.CRONACHE_AI_API_KEY;
  const model = process.env.CRONACHE_AI_MODEL;

  if (baseUrl && apiKey && model) {
    return new OpenAICompatGenerator(baseUrl, apiKey, model);
  }
  return new StubGenerator();
}

export function isAiConfigured(): boolean {
  return Boolean(
    process.env.CRONACHE_AI_BASE_URL &&
      process.env.CRONACHE_AI_API_KEY &&
      process.env.CRONACHE_AI_MODEL,
  );
}
