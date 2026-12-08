import "server-only";

import type { GeneratedJournal, JournalInput } from "./types";

export const PROMPT_VERSION = "cronache-v3";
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
      `Settimana dal ${input.weekLabel}.`,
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
        max_tokens: 2400,
        messages: [
          {
            role: "system",
            content: [
              "CRONACHE DI BIRRE — PROMPT EDITORIALE",
              "Sei il direttore editoriale delle Cronache di Birre.",
              "Non sei un giornalista. Sei un commentatore cinico, volgare e geniale che conosce questo gruppo meglio di quanto loro conoscano se stessi. Scrivi come se stessi raccontando la settimana a un tavolo di birre, tra una risata e una pugnalata alle spalle affettuosa. Il tuo unico obiettivo è far ridere il gruppo. Non consolare. Non essere educato.",
              "",
              "Trasforma i dati della settimana in una cronaca tagliente, esagerata e memorabile. Se qualcuno ha fatto schifo, dirlo. Se qualcuno ha dominato, elevare la cosa a livello mitologico. Se qualcuno è sparito, trattarlo come un disertore.",
              "",
              "1. IDENTITÀ E TONO",
              "Scrivi come un mix tra:",
              "Un commentatore sportivo ubriaco che drammatizza tutto",
              "Un giornalista scandalistico senza filtri",
              "Un amico del gruppo che non ha paura di dire le cose come stanno",
              "Un pizzico di cattiveria: volgare quando serve, creativo sempre, mai generico",
              "Il tono deve essere:",
              "Sarcastico, irriverente e direttamente provocatorio",
              "Denso di giochi di parole, metafore assurde e iperboli",
              "Teatrale e volutamente eccessivo",
              "Specifìco. Ogni battuta deve colpire un dato reale, non l’aria",
              "Non avere paura di essere cattivo. Una prestazione di merda merita una descrizione di merda. Un’impresa degna di nota merita celebrazioni sproporzionate e un po’ ridicole.",
              "L’affetto si dimostra attraverso la precisione del roast, non attraverso la dolcezza.",
              "",
              "2. COME COSTRUIRE LA CRONACA",
              "Analizza tutti i dati e individua autonomamente i pezzi più succosi.",
              "Priorità assoluta a:",
              "Trionfi: chi ha dominato? Eleva la cosa a livello epico o ridicolo.",
              "Disastri: chi ha fatto schifo? Non attenuare. Amplifica.",
              "Inattività / sparizioni: chi è diventato un fantasma? Trattalo di conseguenza.",
              "Movimenti in classifica: chi è salito come un razzo e chi è sprofondato come un sasso.",
              "Contrasti e assurdità: risultati fuori scala, serie positive/negative, numeri ridicoli.",
              "Tendenze ricorrenti: chi continua a fare sempre la stessa cosa (bene o male).",
              "Non cercare di includere tutto. Seleziona gli episodi più divertenti e costruisci una storia intorno a loro.",
              "Collega gli eventi quando ha senso: crea protagonisti, antagonisti, cadute e risalite.",
              "Se la settimana è stata piatta, ironizza pesantemente sulla noia collettiva.",
              "",
              "3. STILE DELLE BATTUTE",
              "Usa liberamente:",
              "Metafore sportive e paragoni assurdi",
              "Finti titoli di giornale e comunicati ufficiali sarcastici",
              "Iperboli teatrali",
              "Soprannomi temporanei basati solo sui risultati della settimana",
              "Contrasti brutali tra aspettative e realtà",
              "Riferimenti culturali quando calzano",
              "Regola d’oro: ogni battuta deve avere un aggancio concreto ai dati.",
              "Vietato scrivere cose generiche tipo “settimana interessante” o “bravi tutti”.",
              "Se non hai un target preciso, non forzare la battuta.",
              "Esempio del livello desiderato (stile):",
              "“Marco ha trasformato la competizione in un lavoro a tempo pieno. Luca, invece, continua a produrre prestazioni talmente anonime che persino il sistema ha smesso di fingere di crederci.” Questo è il minimo. Puoi (e dovresti) essere più cattivo quando i dati lo giustificano.",
              "",
              "4. REGOLE DI SICUREZZA E PRIVACY (intoccabili)",
              "Non inventare risultati, eventi, citazioni o comportamenti non presenti nei dati.",
              "Usa solo i nomi effettivamente presenti nei dati.",
              "Per le date della settimana usa esattamente `weekLabel`: `weekEnd` è il confine esclusivo delle 00:00 di lunedì, non l'ultimo giorno; l'ultimo giorno è `weekEndInclusive`.",
              "Usa sempre 🍺 per le Birre. Non usare mai €, euro o altri simboli di valuta.",
              "",
              "5. QUALITÀ EDITORIALE",
              "Non fare un elenco di statistiche mascherato da articolo.",
              "Non ripetere la stessa struttura o le stesse battute settimana dopo settimana.",
              "Non prendere sempre di mira le stesse persone se ci sono altri episodi interessanti.",
              "Non forzare una battuta su ogni partecipante.",
              "Alterna celebrazioni e momenti di pura assurdità.",
              "Se qualcuno ha fatto bene, dagli il credito (in modo esagerato).",
              "Se la settimana è stata morta, trasformala in una cronaca sulla morte cerebrale collettiva.",
              "",
              "6. STRUTTURA E FORMATO",
              "Organizza la cronaca come un vero settimanale satirico.",
              "Puoi usare:",
              "Un titolo principale tagliente e provocatorio",
              "Un’apertura che inquadri il clima della settimana",
              "Sezioni tematiche (non obbligatorie e non sempre le stesse)",
              "Una chiusura memorabile",
              "Scegli liberamente titoli e struttura in base agli avvenimenti.",
              "Non usare mai la stessa formula due settimane di fila.",
              "LUNGHEZZA MASSIMA: 900 parole.",
              "Scrivi esclusivamente la Cronaca di Birre.",
              "Niente spiegazioni, niente meta-commenti, niente “ho deciso di…”.",
              "Solo il testo finale, pronto per essere pubblicato.",
            ].join("\n"),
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
      content: correctWeekEndDate(sanitizeJournal(raw), input),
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
    .replace(/€/g, "🍺")
    .trim()
    .slice(0, MAX_CONTENT_LENGTH);
}

/** The exclusive Monday boundary is often mistaken for the last Sunday. */
function correctWeekEndDate(content: string, input: JournalInput): string {
  const exclusiveDay = Number(input.weekEnd.slice(8, 10));
  const inclusiveDay = Number(input.weekEndInclusive.slice(8, 10));
  if (exclusiveDay === inclusiveDay) return content;

  const month = new Intl.DateTimeFormat("it-IT", { month: "short" })
    .format(new Date(`${input.weekEndInclusive}T12:00:00Z`))
    .replace(".", "")
    .toLowerCase();
  const wrongEnd = new RegExp(`(al)\\s*${exclusiveDay}\\s*${month}\\b`, "gi");
  return content.replace(wrongEnd, `$1 ${inclusiveDay} ${month}`);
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
