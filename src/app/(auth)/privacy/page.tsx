import Link from "next/link";

import { getIdentity } from "@/lib/auth/identity";

import { AdminRoleRequest } from "./admin-role-request";

export const metadata = {
  title: "La privacy del gruppo · Birre Calde",
};

export default async function PrivacyPage() {
  const identity = await getIdentity();
  const signedIn = Boolean(identity);
  const canRequest = identity?.membership?.status === "active";

  return (
    <>
      <div className="auth-heading">
        <span className="eyebrow">GRUPPO PRIVATO</span>
        <h1>La privacy del gruppo</h1>
        <p className="privacy-tagline">
          <em>Quello che succede a Birre Calde resta a Birre Calde. Più o meno.</em>
        </p>
        <p className="privacy-intro">
          Birre Calde è un&apos;applicazione privata, riservata a un solo gruppo di
          amici. Non è un social network, non cerca nuovi utenti, non vende
          pubblicità e non ha alcun interesse a sapere quante volte apri l&apos;app
          per controllare la classifica.
        </p>
        <p className="privacy-intro">
          Il nostro obiettivo è semplice: organizzare giochi, eventi, sfide e
          competizioni tra amici. Non costruire un dossier sulla tua vita (ma
          attenzione alle Cronache di Birre).
        </p>
      </div>

      <div className="privacy-copy">
        <section>
          <h2>🍺 Cosa finisce nel boccale?</h2>
          <p>Per far funzionare l&apos;app dobbiamo conservare alcune informazioni:</p>
          <ul>
            <li>
              <strong>Email:</strong> serve esclusivamente per accedere all&apos;app e
              ricevere gli inviti.
            </li>
            <li>
              <strong>Profilo:</strong> nome, eventuale biografia e informazioni
              necessarie a identificarti nel gruppo.
            </li>
            <li>
              <strong>Attività:</strong> eventi, RSVP, voti, contributi, partite e
              movimenti delle Birre. Senza questi dati sarebbe difficile stabilire
              chi sta vincendo e chi deve offrire da bere.
            </li>
            <li>
              <strong>Fotografie:</strong> le immagini caricate vengono conservate
              senza dati di posizione (geolocalizzazione). Le foto della Bacheca
              delle Memorie restano nella storia del gruppo e puoi salvare una
              singola foto sul tuo dispositivo.
            </li>
          </ul>

          <h3>Le Cronache di Birre e l&apos;intelligenza artificiale</h3>
          <p>
            Ogni settimana le Cronache di Birre vengono redatte con l&apos;aiuto di un
            provider di intelligenza artificiale, configurato da chi gestisce il
            gruppo.
          </p>
          <p>
            Per scrivere un resoconto sufficientemente imbarazzante, il provider
            può ricevere:
          </p>
          <ul>
            <li>Nomi e biografie dei membri.</li>
            <li>Statistiche e risultati delle attività.</li>
            <li>Movimenti delle Birre, comprese le relative note.</li>
            <li>Voti individuali.</li>
            <li>Confessioni, compreso il nome del loro autore.</li>
            <li>Ruoli segreti assegnati durante i giochi.</li>
          </ul>
          <p>
            Non vengono invece inviati indirizzi email, identificativi degli
            account o impostazioni personali.
          </p>
          <p>
            In altre parole, l&apos;IA può sapere che hai perso una sfida, ma non ha
            bisogno di conoscere la tua email per prenderti in giro.
          </p>
        </section>

        <section>
          <h2>👀 Chi può vedere cosa?</h2>
          <p>
            La trasparenza è importante. Anche quando si parla di chi ha
            accumulato più Birre.
          </p>
          <p>
            <strong>Gli altri membri possono vedere:</strong>
          </p>
          <ul>
            <li>Il tuo nome e l&apos;eventuale biografia.</li>
            <li>I risultati e le partecipazioni condivise.</li>
            <li>Gli ultimi cinque movimenti delle Birre, incluse le relative note.</li>
            <li>Le tue serie di partecipazione.</li>
          </ul>
          <p>
            <strong>Restano invece privati:</strong>
          </p>
          <ul>
            <li>Il tuo indirizzo email.</li>
            <li>La cronologia completa dei movimenti delle Birre.</li>
            <li>Le tue preferenze e le impostazioni dell&apos;account.</li>
          </ul>

          <h3>I segreti sono segreti (almeno per un po&apos;)</h3>
          <p>
            Voti e ruoli segreti non sono visibili agli altri membri mentre una
            partita è in corso. Verranno rivelati soltanto quando previsto dalle
            regole del gioco.
          </p>
          <p>
            Le confessioni hanno una protezione aggiuntiva: chi risponde male non
            può conoscere l&apos;identità dell&apos;autore, nemmeno dopo la chiusura della
            partita.
          </p>
          <p>
            Gli inviti al gruppo sono visibili esclusivamente a chi gestisce il
            gruppo. Non tutti possono invitare il cugino, l&apos;ex coinquilino o
            quello conosciuto al pub.
          </p>
        </section>

        <section>
          <h2>⏳ Quanto durano le nostre sbornie digitali?</h2>
          <p>
            Non conserviamo tutto per sempre. Alcune cose hanno una scadenza,
            altre entrano nella storia del gruppo.
          </p>
          <ul>
            <li>
              <strong>Foto e prove dei giochi:</strong> vengono eliminate 30 giorni
              dopo la chiusura della relativa attività. Il risultato della partita
              rimane nella storia.
            </li>
            <li>
              <strong>Eventi chiusi:</strong> restano consultabili per 30 giorni.
            </li>
            <li>
              <strong>Punti e distintivi:</strong> vengono conservati per tutta la
              vita del gruppo, così nessuno può riscrivere la classifica a proprio
              piacimento.
            </li>
            <li>
              <strong>Cronache di Birre:</strong> quelle pubblicate rimangono nella
              storia del gruppo.
            </li>
            <li>
              <strong>Inviti:</strong> quelli utilizzati o revocati perdono il proprio
              indirizzo email e token.
            </li>
          </ul>
          <p>La gloria è temporanea. La classifica, invece, è permanente.</p>
        </section>

        <section>
          <h2>🌍 Dove vivono i nostri dati?</h2>
          <p>
            I dati non sono conservati in un misterioso pub sotterraneo.
            Utilizziamo servizi tecnologici esterni:
          </p>
          <ul>
            <li>
              <strong>Supabase:</strong> ospita database e file, nella regione di
              Zurigo, in Svizzera.
            </li>
            <li>
              <strong>Vercel:</strong> ospita l&apos;applicazione.
            </li>
            <li>
              <strong>Provider SMTP:</strong> gestisce le email di accesso, tramite
              un servizio configurato per il gruppo.
            </li>
            <li>
              <strong>Provider di intelligenza artificiale:</strong> elabora i
              contenuti necessari a generare le Cronache di Birre.
            </li>
          </ul>
          <p>
            Il provider di intelligenza artificiale viene scelto da chi gestisce
            il gruppo e potrebbe trovarsi al di fuori dell&apos;Unione europea. Di
            conseguenza, i dati trasmessi per generare le Cronache potrebbero
            essere elaborati anche al di fuori dell&apos;UE.
          </p>
        </section>

        <section>
          <h2>🫵 E se volessi andarmene dal gruppo?</h2>
          <p>Anche i bevitori più fedeli hanno diritto a cambiare pub.</p>
          <p>Puoi chiedere a chi gestisce il gruppo:</p>
          <ul>
            <li>Una copia dei tuoi dati personali.</li>
            <li>La rimozione del tuo account.</li>
          </ul>
          <p>
            La rimozione dell&apos;account blocca il tuo accesso a Birre Calde.
            Tuttavia, le voci storiche della classifica vengono conservate, per
            non alterare i risultati e le statistiche degli altri membri.
          </p>
          <p>
            Insomma, puoi lasciare il gruppo, ma non puoi cancellare
            retroattivamente tutte le sconfitte che hai collezionato.
          </p>
        </section>

        <p className="privacy-signoff">
          <em>
            Birre Calde è un&apos;app privata tra amici. Trattiamo i dati per far
            funzionare il gruppo, non per trasformare i suoi membri in prodotti.
            Bevi responsabilmente, gioca onestamente e ricorda: la privacy è
            sacra, la classifica è spietata.
          </em>
        </p>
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
