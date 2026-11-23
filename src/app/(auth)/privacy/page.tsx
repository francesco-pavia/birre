import Link from "next/link";

export const metadata = {
  title: "Privacy · Birre Calde",
};

export default function PrivacyPage() {
  return (
    <>
      <div className="auth-heading">
        <span className="eyebrow">GRUPPO PRIVATO</span>
        <h1>Privacy del gruppo</h1>
        <p>
          Birre Calde serve un solo gruppo di amici. Non ci sono profili pubblici,
          social pubblici, pubblicità né tracciamento commerciale.
        </p>
      </div>

      <div className="privacy-copy">
        <section>
          <h2>Cosa salviamo</h2>
          <p>
            L’indirizzo email serve solo per accedere e per gli inviti. Profilo,
            ruolo, eventi, RSVP, voti, contributi, partite e Birre servono a far
            funzionare il gruppo e i giochi. Le foto caricate vengono salvate
            senza dati di posizione.
          </p>
        </section>

        <section>
          <h2>Chi può vedere cosa</h2>
          <p>
            Gli altri membri vedono nome, eventuale biografia, risultati e
            partecipazioni condivise. La tua email, la cronologia delle Birre, i
            voti segreti e i ruoli dell’Impostore restano privati. Gli inviti sono
            visibili solo a chi gestisce il gruppo.
          </p>
        </section>

        <section>
          <h2>Quanto teniamo i dati</h2>
          <p>
            Le foto e le prove dei giochi vengono eliminate 30 giorni dopo la
            chiusura; il risultato resta nella storia. Gli eventi chiusi restano
            leggibili per 30 giorni. I punti e i distintivi restano per tutta la
            vita del gruppo, così la classifica resta corretta. Gli inviti usati
            o revocati perdono email e token.
          </p>
        </section>

        <section>
          <h2>Dove sono i dati</h2>
          <p>
            Database e file stanno in Supabase, regione Zurigo (Svizzera). L’app
            è ospitata su Vercel e le email di accesso passano tramite un
            provider SMTP configurato per il gruppo.
          </p>
        </section>

        <section>
          <h2>I tuoi dati</h2>
          <p>
            Per una copia dei tuoi dati o per chiedere la rimozione del tuo
            account, scrivi a chi gestisce il gruppo. La rimozione blocca
            l’accesso, ma le voci della classifica restano per non alterare i
            risultati degli altri.
          </p>
        </section>
      </div>

      <Link className="button button-outline full-width" href="/login">
        Torna all’accesso
      </Link>
    </>
  );
}
