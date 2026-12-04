import Link from "next/link";

import { getIdentity } from "@/lib/auth/identity";

import { AdminRoleRequest } from "./admin-role-request";

export const metadata = {
  title: "Privacy · Birre Calde",
};

export default async function PrivacyPage() {
  const identity = await getIdentity();
  const signedIn = Boolean(identity);
  const canRequest = identity?.membership?.status === "active";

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
          <p>
            Ogni settimana le Cronache di Birre vengono scritte da un provider di
            intelligenza artificiale configurato da chi gestisce il gruppo. Il
            testo inviato può contenere nomi, biografie, statistiche, movimenti
            delle Birre con note, voti individuali, confessioni con il loro autore
            e ruoli segreti di gioco. Email, identificativi dell’account e
            impostazioni personali non vengono inviati.
          </p>
        </section>

        <section>
          <h2>Chi può vedere cosa</h2>
          <p>
            Gli altri membri vedono nome, eventuale biografia, risultati,
            partecipazioni condivise, le ultime cinque movimenti delle Birre con
            le relative note e le serie di partecipazione. La tua email, la
            cronologia completa delle Birre, le preferenze e le impostazioni
            dell’account restano private.
          </p>
          <p>
            Voti e ruoli segreti non sono visibili agli altri membri finché la
            partita è aperta: vengono rivelati solo quando lo prevedono le regole
            del gioco. L’autore di una confessione resta nascosto a chi ha
            risposto male, anche dopo la chiusura. Gli inviti sono visibili solo a
            chi gestisce il gruppo.
          </p>
        </section>

        <section>
          <h2>Quanto teniamo i dati</h2>
          <p>
            Le foto e le prove dei giochi vengono eliminate 30 giorni dopo la
            chiusura; il risultato resta nella storia. Gli eventi chiusi restano
            leggibili per 30 giorni. I punti e i distintivi restano per tutta la
            vita del gruppo, così la classifica resta corretta. Le Cronache
            pubblicate restano nella storia del gruppo. Gli inviti usati o
            revocati perdono email e token.
          </p>
        </section>

        <section>
          <h2>Dove sono i dati</h2>
          <p>
            Database e file stanno in Supabase, regione Zurigo (Svizzera). L’app
            è ospitata su Vercel, le email di accesso passano tramite un provider
            SMTP configurato per il gruppo e il testo delle Cronache viene
            elaborato da un provider di intelligenza artificiale scelto da chi
            gestisce il gruppo, che può trovarsi fuori dall’Unione europea.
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

      {canRequest ? <AdminRoleRequest /> : null}

      <Link
        className="button button-outline full-width"
        href={signedIn ? "/profile/impostazioni" : "/login"}
      >
        {signedIn ? "Torna alle impostazioni" : "Torna all’accesso"}
      </Link>
    </>
  );
}
