import Link from "next/link";

export default function SetupPage() {
  return (
    <>
      <div className="auth-heading">
        <span className="eyebrow">CONFIGURAZIONE</span>
        <h1>Quasi pronto</h1>
        <p>
          L&apos;applicazione è avviata, ma non è ancora collegata al progetto Supabase.
          Servono le credenziali per accedere al gruppo.
        </p>
      </div>

      <div className="auth-steps" aria-label="Passaggi">
        <span>1 · Copia .env.example in .env.local</span>
        <span>2 · Inserisci URL e chiavi del progetto</span>
        <span>3 · Riavvia il server di sviluppo</span>
      </div>

      <ul className="auth-setup-notes">
        <li>
          Le variabili <code>NEXT_PUBLIC_SUPABASE_URL</code> e{" "}
          <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> sono pubbliche.
        </li>
        <li>
          <code>SUPABASE_SECRET_KEY</code> e <code>CREATOR_EMAIL</code> restano solo sul
          server: non condividerle e non committarle.
        </li>
        <li>
          Le istruzioni complete sono in <code>supabase/README.md</code>.
        </li>
      </ul>

      <Link className="button button-outline full-width" href="/login">
        Ho già configurato tutto
      </Link>
    </>
  );
}
