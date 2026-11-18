const state = {
  route: "home",
  demoState: "normal",
  dailyType: "photo",
  dailyDone: false,
  photoGuess: null,
  pollSelection: null,
  pollVoted: false,
  pollClosed: false,
  birre: 860,
  rsvps: { "home-event": "yes", aperitivo: "yes", cena: "maybe" },
  challenges: [],
  games: [],
  toastTimer: null,
};

const routeTitles = {
  home: ["Home", "MERCOLEDÌ 18 NOVEMBRE"],
  play: ["Gioca", "IL TUO SPAZIO DI GIOCO"],
  events: ["Eventi", "INCONTRIAMOCI"],
  ranking: ["Classifica", "CHI SALE QUESTO MESE"],
  profile: ["Profilo", "IL TUO SPAZIO PERSONALE"],
};

const dailyContent = {
  photo: {
    label: "FOTO DEL GIORNO",
    title: "Quando è stata scattata?",
    description: "Guarda la foto del gruppo e indovina mese e anno. Il giorno preciso non serve.",
    reward: "50 Birre se indovini",
    art: "photo-art",
    action: "Indovina la data",
    deadline: "La risposta si chiude a mezzanotte",
  },
  poll: {
    label: "SONDAGGIO",
    title: "Chi arriva sempre per ultimo?",
    description: "La risposta più votata vince. Puoi cambiare voto fino alla chiusura.",
    reward: "25 Birre per il voto · +25 per il voto più popolare",
    art: "poll-art",
    action: "Vota nel sondaggio",
    deadline: "Il sondaggio si chiude a mezzanotte",
  },
  custom: {
    label: "SFIDA DEL GIORNO",
    title: "Una passeggiata dopo cena",
    description: "Fai una passeggiata di almeno 20 minuti. La prova viene controllata da un Admin.",
    reward: "50 Birre se completi la sfida",
    art: "custom-art",
    action: "Invia il risultato",
    deadline: "La sfida si chiude a mezzanotte",
  },
};

const monthOptions = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"];
const activeMembers = ["Lucia", "Giulia", "Luca", "Sara", "Paolo", "Anna", "Enzo"];

function dailyArt(type, className = "") {
  const label = type === "photo" ? "FOTO" : type === "poll" ? "VOTA" : "FATTO";
  return `<div class="daily-art ${dailyContent[type].art} ${className}" aria-hidden="true"><span class="art-stamp">${label}<br>OGGI</span></div>`;
}

function currentActivityStatus() {
  if (state.dailyDone) {
    return `<span class="daily-state"><i class="status-dot"></i> COMPLETATA · ${state.dailyDone}</span>`;
  }
  return `<span class="daily-state"><i class="status-dot"></i> APERTA FINO A MEZZANOTTE</span>`;
}

function renderHomeDaily() {
  const item = dailyContent[state.dailyType];
  const pollPending = state.dailyType === "poll" && state.pollVoted && !state.pollClosed;
  const completedText = state.dailyDone || (pollPending ? "Hai già votato · puoi cambiare risposta fino alla chiusura" : "");
  const action = state.dailyDone ? "Vedi il risultato" : pollPending ? "Cambia il tuo voto" : item.action;
  document.querySelector("#home-daily").innerHTML = `
    <article class="daily-card">
      <div class="daily-copy">
        <span class="eyebrow">${item.label} · MERCOLEDÌ 18</span>
          ${completedText ? `<span class="daily-state home-daily-state"><i class="status-dot"></i>${escapeHtml(completedText)}</span>` : ""}
        <h2 class="daily-title">${item.title}</h2>
        <p class="daily-desc">${item.description}</p>
        <span class="daily-reward">✳ ${item.reward}</span>
        <div class="daily-action-row">
          <button class="primary-button" type="button" data-action="daily-cta">${action} <span aria-hidden="true">↗</span></button>
          <span class="daily-deadline">${item.deadline}</span>
        </div>
      </div>
      ${dailyArt(state.dailyType)}
    </article>`;
}

function renderPollOptions() {
  const options = ["Marco", "Luca", "Sara", "Non faccio nomi"];
  const counts = [3, 2, 1, 1];
  return options.map((option, index) => {
    const selected = state.pollSelection === option || (!state.pollSelection && state.pollVoted && option === "Marco");
    const count = counts[index] + (state.pollVoted && selected ? 1 : 0);
    const cls = ["poll-option", selected ? "is-selected" : "", state.pollClosed && index === 0 ? "is-leading" : ""].filter(Boolean).join(" ");
    return `<button class="${cls}" type="button" data-poll-option="${option}" ${state.pollClosed || state.dailyDone ? "disabled" : ""}><span class="poll-radio" aria-hidden="true"></span><span>${option === "Marco" ? "Marco (tu)" : option}</span><small>${state.pollClosed ? `${count} voti` : ""}</small></button>`;
  }).join("");
}

function renderPlayDaily() {
  const item = dailyContent[state.dailyType];
  const art = dailyArt(state.dailyType, "daily-card-art");
  let interaction = "";
  if (state.dailyDone) {
    interaction = `<div class="form-success">${state.dailyDone}</div>`;
  } else if (state.dailyType === "photo") {
    interaction = `<div class="quiz-controls"><label class="form-field">Mese<select id="guess-month" aria-label="Scegli il mese">${monthOptions.map((month) => `<option>${month}</option>`).join("")}</select></label><label class="form-field">Anno<select id="guess-year" aria-label="Scegli l'anno"><option>2026</option><option>2025</option><option>2024</option><option>2023</option><option>2022</option></select></label></div><button class="primary-button dark-button" type="button" data-action="submit-guess">Conferma il mese e l’anno</button><p class="form-hint">Una sola risposta. Anche chi ha proposto la foto può giocare.</p>`;
  } else if (state.dailyType === "poll") {
    interaction = `<div class="poll-options" role="group" aria-label="Scegli una risposta">${renderPollOptions()}</div><div class="poll-note"><i class="status-dot"></i> ${state.pollClosed ? "Sondaggio chiuso · 8 voti su 8" : "7 di 8 membri attivi hanno votato"}</div>${state.pollClosed ? `<div class="poll-result">La risposta più votata è <strong>Marco</strong>. ${state.pollSelection === "Marco" ? "Hai ricevuto 25 Birre bonus." : "Nessun bonus questa volta."}</div>` : `<button class="primary-button dark-button poll-vote-button" type="button" data-action="cast-vote" ${!state.pollSelection && !state.pollVoted ? "disabled" : ""}>${state.pollVoted ? "Aggiorna il voto" : "Conferma il voto"}</button><button class="text-button card-action" type="button" data-action="close-poll">Simula chiusura del sondaggio</button>`}`;
  } else {
    interaction = `<div class="daily-team-list"><span class="team-chip team-birre"><span class="team-dot"></span>Obiettivo: 20 minuti</span><span>Prova con testo o foto</span></div><button class="primary-button dark-button" type="button" data-action="submit-custom">Invia la prova</button><p class="form-hint">Un Admin controlla le prove che non possono essere verificate automaticamente.</p>`;
  }
  document.querySelector("#play-daily").innerHTML = `<article class="play-daily-card"><div class="daily-card-copy"><span class="eyebrow">${item.label}</span><h3>${item.title}</h3><p>${item.description}</p><span class="daily-reward" style="color:#a87516">✳ ${item.reward}</span>${interaction}</div>${art}</article>`;
}

function renderPool() {
  const list = document.querySelector("#pool-list");
  if (state.demoState === "empty") {
    list.innerHTML = `<div class="pool-empty-state"><strong>Il pool è vuoto.</strong><br>Proponi una sfida per riattivare le estrazioni.</div>`;
    return;
  }
  const entries = [
    ["photo-type", "F", "Quando è stata scattata?", "Foto del giorno · proposta da Lucia"],
    ["poll-type", "S", "Chi arriva sempre per ultimo?", "Sondaggio · proposto da Marco"],
    ["challenge-type", "C", "Una passeggiata dopo cena", "Sfida del giorno · proposta da Giulia"],
    ...state.challenges.map((challenge) => [challenge.entryType === "photo" ? "photo-type" : challenge.entryType === "poll" ? "poll-type" : "challenge-type", challenge.entryType === "photo" ? "F" : challenge.entryType === "poll" ? "S" : challenge.entryType === "daily" ? "C" : "T", challenge.title, `${challenge.scopeLabel} · proposta da te`]),
  ];
  list.innerHTML = entries.map(([type, letter, title, subtitle]) => `<div class="pool-row"><span class="pool-type ${type}">${letter}</span><div><strong>${escapeHtml(title)}</strong><small>${escapeHtml(subtitle)}</small></div><span class="pool-status">Nel pool</span></div>`).join("");
}

function setRoute(route) {
  if (!routeTitles[route]) return;
  state.route = route;
  document.querySelectorAll(".page").forEach((page) => page.classList.toggle("is-visible", page.id === `page-${route}`));
  document.querySelectorAll("[data-route]").forEach((button) => button.classList.toggle("is-active", button.dataset.route === route));
  document.querySelector("#page-title").textContent = routeTitles[route][0];
  document.querySelector("#page-kicker").textContent = routeTitles[route][1];
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setDailyType(type) {
  if (!dailyContent[type]) return;
  state.dailyType = type;
  state.dailyDone = false;
  state.photoGuess = null;
  state.pollSelection = null;
  state.pollVoted = false;
  state.pollClosed = false;
  document.querySelector("#daily-preview").value = type;
  renderHomeDaily();
  renderPlayDaily();
}

function setDemoState(value) {
  state.demoState = value;
  const notice = document.querySelector("#app-notice");
  notice.className = "app-notice";
  notice.hidden = value === "normal" || value === "empty";
  if (value === "offline") {
    notice.textContent = "Sei offline. Riconnettiti per votare, inviare prove o modificare i tuoi eventi.";
  } else if (value === "error") {
    notice.classList.add("is-error");
    notice.innerHTML = `Non siamo riusciti a caricare le attività. <button type="button" class="inline-link" data-demo-state="normal">Riprova</button>`;
    notice.hidden = false;
  } else if (value === "access") {
    notice.classList.add("is-access");
    notice.textContent = "Accesso riservato ai membri attivi del gruppo. Questa schermata non mostra dati del gruppo.";
    notice.hidden = false;
  }
  renderPool();
}

function updateBirre(amount) {
  state.birre += amount;
  document.querySelector("#birre-total").textContent = state.birre.toLocaleString("it-IT");
}

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 3000);
}

function openDialog(title, body) {
  document.querySelector("#dialog-content").innerHTML = `<span class="eyebrow">BIRRE CALDE</span><h2 id="dialog-title">${title}</h2>${body}`;
  const dialog = document.querySelector("#action-dialog");
  dialog.showModal();
  const focusTarget = dialog.querySelector("input,select,textarea,button:not(.dialog-close)");
  if (focusTarget) focusTarget.focus();
}

function closeDialog() {
  document.querySelector("#action-dialog").close();
}

function openGuessDialog() {
  openDialog("Quando è stata scattata?", `<p>Indovina mese e anno. Anche chi ha proposto la foto può giocare.</p><form id="guess-form" class="form-stack"><label class="form-field">Mese<select name="month" required><option value="">Scegli il mese</option>${monthOptions.map((month) => `<option>${month}</option>`).join("")}</select></label><label class="form-field">Anno<select name="year" required><option value="">Scegli l’anno</option><option>2026</option><option>2025</option><option>2024</option><option>2023</option><option>2022</option></select></label><p class="form-hint">Puoi inviare una sola risposta.</p><div class="dialog-actions"><button class="secondary-button" type="button" data-action="dismiss">Annulla</button><button class="primary-button" type="submit">Conferma</button></div></form>`);
}

function openChallengeDialog() {
  openDialog("Proponi al pool", `<p>Ogni membro può proporre attività. Dopo la prima estrazione, la proposta e le sue regole si bloccano.</p><form id="challenge-form" class="form-stack"><label class="form-field">Tipo di proposta<select name="entryType" id="entry-type"><option value="photo">Foto del giorno</option><option value="poll">Sondaggio</option><option value="daily" selected>Sfida del giorno</option><option value="head">Testa a testa tra squadre</option><option value="within">Sfida dentro la squadra</option></select></label><div id="pool-format-fields"></div><div class="dialog-actions"><button class="secondary-button" type="button" data-action="dismiss">Annulla</button><button class="primary-button" type="submit">Aggiungi al pool</button></div></form>`);
  const entryType = document.querySelector("#entry-type");
  entryType.addEventListener("change", () => renderChallengeFormFields(entryType.value));
  renderChallengeFormFields(entryType.value);
}

function renderChallengeFormFields(type) {
  const target = document.querySelector("#pool-format-fields");
  if (!target) return;
  if (type === "photo") {
    target.innerHTML = `<label class="form-field">Scegli una foto<input name="photo" type="file" accept="image/*" required><span class="form-hint">Rimuoviamo la posizione dalla foto. La conserviamo per 30 giorni dopo la chiusura.</span></label><label class="form-field">Mese corretto<select name="month" required><option value="">Scegli il mese</option>${monthOptions.map((month) => `<option>${month}</option>`).join("")}</select></label><label class="form-field">Anno corretto<select name="year" required><option value="">Scegli l’anno</option><option>2026</option><option>2025</option><option>2024</option><option>2023</option><option>2022</option></select><span class="form-hint">La risposta resta nascosta. Anche tu puoi partecipare e vincere 50 Birre.</span></label>`;
  } else if (type === "poll") {
    target.innerHTML = `<label class="form-field">Domanda<input name="title" maxlength="90" required placeholder="Es. Chi arriva sempre per ultimo?"></label><label class="form-field">Risposte<input name="options" maxlength="140" required placeholder="Scrivi almeno due opzioni separate da virgola"><span class="form-hint">Chi vota riceve 25 Birre. Chi sceglie la risposta più votata ne riceve altre 25.</span></label>`;
  } else if (type === "daily") {
    target.innerHTML = `<label class="form-field">Titolo<input name="title" maxlength="70" required placeholder="Es. Una passeggiata dopo cena"></label>${objectiveFields()}<label class="form-field">Premio Birre<select name="reward"><option>25</option><option selected>50</option><option>100</option></select><span class="form-hint">Il premio e le regole si bloccano quando invii la proposta. Puoi partecipare anche alla tua sfida.</span></label>`;
  } else if (type === "head") {
    target.innerHTML = `<label class="form-field">Titolo<input name="title" maxlength="70" required placeholder="Es. Passi di squadra"></label>${objectiveFields(true)}<div class="form-hint">La stessa metrica e la stessa prova valgono per Birre e Salsicce. Premio fisso: 200 punti squadra.</div>`;
  } else {
    target.innerHTML = `<label class="form-field">Titolo<input name="title" maxlength="70" required placeholder="Es. Una foto con tutta la squadra"></label>${objectiveFields()}<div class="form-hint">Ogni squadra viene valutata separatamente. Premio fisso: 200 punti squadra al completamento.</div>`;
  }
}

function objectiveFields(headToHead = false) {
  return `<label class="form-field">Obiettivo<select name="objective"><option value="metric">Risultato numerico con unità e obiettivo</option><option value="completion">Attività da completare</option></select></label><label class="form-field">Regola misurabile<input name="criteria" maxlength="150" required placeholder="Es. Almeno 20 minuti di camminata"></label><label class="form-field">Unità o prova<input name="evidenceDetail" maxlength="100" required placeholder="${headToHead ? "Es. passi per membro" : "Es. testo o foto da verificare"}"></label><label class="form-field">Come si verifica?<select name="evidence"><option value="measured">Risultato misurabile nell’app</option><option value="review">Testo o foto da verificare con un Admin</option></select></label>`;
}

function openCustomResultDialog() {
  openDialog("La tua prova", `<p>Completa la passeggiata e descrivi in breve il risultato. Un Admin controlla la prova.</p><form id="result-form" class="form-stack"><label class="form-field">Com’è andata?<textarea name="proof" required placeholder="Racconta la tua passeggiata..."></textarea></label><label class="form-field">Aggiungi una foto (facoltativo)<input type="file" accept="image/*" name="photo"></label><div class="prize-callout"><span>Se approvata</span><strong>+50 Birre</strong></div><div class="dialog-actions"><button class="secondary-button" type="button" data-action="dismiss">Annulla</button><button class="primary-button" type="submit">Invia la prova</button></div></form>`);
}

function openGameDialog(gameType = "bet") {
  const config = {
    bet: ["Crea un Bet", "Una domanda, più opzioni. Le quote cambiano con le puntate."],
    wheel: ["Crea una ruota", "Scegli chi partecipa. Il nome estratto vince il premio."],
    impostor: ["Crea una partita a Impostore", "Il gruppo discute fuori dall’app e vota in segreto qui."],
  }[gameType] || ["Nuova partita", "Scegli un gioco speciale."];
  const extra = gameType === "bet"
    ? `<label class="form-field">Opzioni separate da virgola<input name="options" required value="Vincerà Birre, Vincerà Salsicce"></label><label class="form-field">Come si determina il risultato?<textarea name="outcome" required placeholder="Descrivi la regola per decidere il risultato"></textarea></label><label class="form-field">Chi può puntare? <span class="form-hint">Chi crea il Bet non può puntare. Servono almeno 2 partecipanti che puntano.</span></label><label class="form-field">Chiude il<input name="closeAt" type="datetime-local" required></label>`
    : `<label class="form-field">${gameType === "wheel" ? "Nome della ruota" : "Nome della partita"}<input name="title" required value="${gameType === "wheel" ? "Chi sceglie la pizza?" : "Chi è l’impostore?"}"></label>`;
  const prizeLabel = gameType === "impostor" ? "Premio (massimo 100 Birre)" : "Premio per il vincitore";
  const minNote = gameType === "wheel" ? "Servono almeno 2 partecipanti." : gameType === "impostor" ? "Servono almeno 4 giocatori." : "Il Bet parte quando tutti accettano l’invito.";
  openDialog(config[0], `<p>${config[1]}</p><form id="game-form" class="form-stack" data-game-type="${gameType}">${extra}<label class="form-field">${prizeLabel}<select name="prize"><option>0</option><option>25</option><option selected>50</option><option>100</option></select><span class="form-hint">Il premio viene riservato dal tuo saldo all’avvio della partita.</span></label><fieldset class="form-field invite-field"><legend>Invita i tuoi amici <span class="form-hint">${minNote}</span></legend><div class="choice-list">${activeMembers.map((name) => `<label class="choice-item"><input type="checkbox" name="invitees" value="${name}" ${["Lucia", "Giulia", "Luca"].includes(name) ? "checked" : ""}><span>${name}</span></label>`).join("")}</div></fieldset><div class="dialog-actions"><button class="secondary-button" type="button" data-action="dismiss">Annulla</button><button class="primary-button" type="submit">Invia gli inviti</button></div></form>`);
}

function openEventDialog() {
  openDialog("Crea un evento", `<p>Un appuntamento semplice, per stare insieme.</p><form id="event-form" class="form-stack"><label class="form-field">Titolo<input name="title" required placeholder="Es. Cena di fine anno"></label><label class="form-field">Data e ora<input name="date" type="datetime-local" required></label><label class="form-field">Luogo<input name="location" required placeholder="Es. Milano"></label><label class="form-field">Descrizione<textarea name="description" placeholder="Qualche dettaglio utile"></textarea></label><div class="dialog-actions"><button class="secondary-button" type="button" data-action="dismiss">Annulla</button><button class="primary-button" type="submit">Crea evento</button></div></form>`);
}

function handleClick(event) {
  const demoStateButton = event.target.closest("[data-demo-state]");
  if (demoStateButton) {
    setDemoState(demoStateButton.dataset.demoState);
    return;
  }
  const routeButton = event.target.closest("[data-route]");
  if (routeButton) {
    setRoute(routeButton.dataset.route);
    return;
  }

  const option = event.target.closest("[data-poll-option]");
  if (option && !state.pollClosed && !state.dailyDone) {
    state.pollSelection = option.dataset.pollOption;
    renderPlayDaily();
    return;
  }

  const gameButton = event.target.closest("[data-game]");
  if (gameButton) {
    openGameDialog(gameButton.dataset.game);
    return;
  }

  const rsvpButton = event.target.closest(".rsvp-button");
  if (rsvpButton) {
    if (state.demoState === "offline") {
      showToast("Riconnettiti per aggiornare la tua risposta");
      return;
    }
    changeRsvp(rsvpButton.dataset.event);
    return;
  }

  const createChallenge = event.target.closest(".create-challenge-open");
  if (createChallenge) {
    openChallengeDialog();
    return;
  }

  const actionButton = event.target.closest("[data-action]");
  if (!actionButton) return;
  const action = actionButton.dataset.action;
  if (state.demoState === "offline" && !["dismiss"].includes(action)) {
    showToast("Riconnettiti per completare questa azione");
    return;
  }
  if (action === "daily-cta") {
    if (state.dailyDone) {
      setRoute("play");
    } else if (state.dailyType === "photo") {
      openGuessDialog();
    } else {
      setRoute("play");
    }
  } else if (action === "dismiss") {
    closeDialog();
  } else if (action === "submit-guess") {
    submitInlineGuess();
  } else if (action === "cast-vote") {
    castPollVote();
  } else if (action === "close-poll") {
    state.pollClosed = true;
    if (state.pollVoted && state.pollSelection === "Marco") updateBirre(25);
    state.dailyDone = state.pollSelection === "Marco" ? "Hai scelto la risposta più votata. +25 Birre bonus." : "Hai votato. Nessun bonus questa volta.";
    renderDaily();
    showToast("Sondaggio chiuso · risultati aggiornati");
  } else if (action === "submit-custom") {
    openCustomResultDialog();
  } else if (action === "add-progress") {
    openDialog("Aggiungi i tuoi passi", `<p>Inserisci il numero di passi che vuoi contribuire alla tua squadra.</p><form id="steps-form" class="form-stack"><label class="form-field">Passi<input name="steps" type="number" min="0" step="100" required placeholder="Es. 8500"></label><div class="dialog-actions"><button class="secondary-button" type="button" data-action="dismiss">Annulla</button><button class="primary-button" type="submit">Aggiungi contributo</button></div></form>`);
  } else if (action === "complete-team") {
    openDialog("Carica una prova", `<p>La prova va verificata da un Admin prima che la squadra riceva 200 punti.</p><form id="team-proof-form" class="form-stack"><label class="form-field">Descrizione<textarea name="proof" required placeholder="Chi c’era nella foto?"></textarea></label><label class="form-field">Foto<input type="file" accept="image/*" required></label><div class="dialog-actions"><button class="secondary-button" type="button" data-action="dismiss">Annulla</button><button class="primary-button" type="submit">Invia per verifica</button></div></form>`);
  } else if (action === "new-game") {
    openGameDialog("bet");
  } else if (action === "accept-invite") {
    openDialog("Invito a un Bet", `<p>Giulia ti invita a: <strong>Vincerà Birre o Salsicce?</strong></p><div class="prize-callout"><span>Chiusura</span><strong>Domani · 21:00</strong></div><label class="form-field" style="margin-top:13px">Scegli una risposta<select id="invite-option"><option>Vincerà Birre</option><option>Vincerà Salsicce</option></select></label><label class="form-field" style="margin-top:10px">Punta Birre<input id="invite-stake" type="number" min="1" max="860" value="25"></label><div class="prize-callout" style="margin-top:12px"><span>Quota indicativa</span><strong id="mock-odds">1,8×</strong></div><div class="dialog-actions"><button class="secondary-button" type="button" data-action="dismiss">Dopo</button><button class="primary-button" type="button" data-action="join-bet">Accetta e punta</button></div>`);
  } else if (action === "join-bet") {
    closeDialog();
    showToast("Invito accettato · la quota continua ad aggiornarsi fino alla chiusura");
  } else if (action === "simulate-accepts") {
    if (state.games[0]) state.games[0].status = "started";
    renderGameStatus();
    showToast("Tutti hanno accettato · la partita è iniziata");
  } else if (action === "resolve-game") {
    if (state.games[0]) {
      state.games[0].status = "resolved";
      const game = state.games[0];
      game.result = game.type === "wheel" ? "È uscito Luca. Il premio demo è stato assegnato." : game.type === "impostor" ? "L’impostore era Giulia. La maggioranza l’ha individuata." : "Ha vinto Birre. Le puntate vincenti dividono il pool.";
    }
    renderGameStatus();
    showToast("Partita conclusa · risultato registrato");
  } else if (action === "new-event") {
    openEventDialog();
  } else if (action === "rsvp") {
    changeRsvp(actionButton.dataset.event);
  }
}

function submitInlineGuess() {
  const month = document.querySelector("#guess-month")?.value || "Gennaio";
  const year = document.querySelector("#guess-year")?.value || "2026";
  const correct = month === "Aprile" && year === "2023";
  finishPhotoGuess(correct);
}

function finishPhotoGuess(correct) {
  state.dailyDone = correct ? "Hai indovinato: la foto è di aprile 2023. +50 Birre." : "Non è la data giusta. La risposta era aprile 2023.";
  if (correct) updateBirre(50);
  renderDaily();
  closeDialog();
  showToast(correct ? "Risposta corretta · hai ricevuto 50 Birre" : "Risposta inviata · la prossima va meglio");
}

function castPollVote() {
  if (!state.pollSelection) return;
  if (!state.pollVoted) updateBirre(25);
  state.pollVoted = true;
  state.dailyDone = null;
  renderDaily();
  showToast(state.pollVoted ? "Voto aggiornato · 25 Birre di partecipazione" : "Voto registrato");
}

function renderDaily() {
  renderHomeDaily();
  renderPlayDaily();
}

function renderGameStatus() {
  const panel = document.querySelector("#created-game-status");
  if (!state.games.length) {
    panel.hidden = true;
    panel.innerHTML = "";
    return;
  }
  const game = state.games[0];
  const started = game.status === "started";
  const resolved = game.status === "resolved";
  const gameName = escapeHtml(game.title);
  panel.hidden = false;
  panel.innerHTML = `<span class="invite-icon">${resolved ? "✓" : started ? "◈" : "✉"}</span><div><strong>${resolved ? `Risultato · ${gameName}` : started ? `Partita iniziata · ${gameName}` : `Inviti inviati · ${gameName}`}</strong><small>${resolved ? escapeHtml(game.result) : started ? `Partecipanti bloccati: ${game.invitees.join(", ")}` : `${game.invitees.length} amici devono ancora accettare`}</small></div>${resolved ? `<span class="pool-status">Conclusa</span>` : started ? `<button class="small-button" type="button" data-action="resolve-game">Simula risultato</button>` : `<button class="small-button" type="button" data-action="simulate-accepts">Simula accettazione</button>`}`;
}

function changeRsvp(key) {
  const current = state.rsvps[key] || "no";
  const next = current === "yes" ? "maybe" : "yes";
  state.rsvps[key] = next;
  document.querySelectorAll(`[data-event="${key}"]`).forEach((button) => {
    button.textContent = next === "yes" ? "Ci sono" : "Forse";
    button.classList.toggle("is-going", next === "yes");
  });
  showToast(next === "yes" ? "Hai risposto: ci sono" : "Hai risposto: forse");
}

function resetDemo() {
  state.demoState = "normal";
  state.dailyType = "photo";
  state.dailyDone = false;
  state.photoGuess = null;
  state.pollSelection = null;
  state.pollVoted = false;
  state.pollClosed = false;
  state.birre = 860;
  state.challenges = [];
  state.games = [];
  state.rsvps = { "home-event": "yes", aperitivo: "yes", cena: "maybe" };
  document.querySelector("#birre-total").textContent = "860";
  document.querySelector("#daily-preview").value = "photo";
  renderDaily();
  renderPool();
  setDemoState("normal");
  renderGameStatus();
  showToast("Demo azzerata");
}

function handleSubmit(event) {
  const form = event.target;
  if (form.classList.contains("dialog-dismiss")) return;
  event.preventDefault();
  if (state.demoState === "offline") {
    showToast("Riconnettiti per inviare questa informazione");
    return;
  }
  const data = new FormData(form);
  if (form.id === "guess-form") {
    finishPhotoGuess(data.get("month") === "Aprile" && data.get("year") === "2023");
  } else if (form.id === "challenge-form") {
    const entryType = data.get("entryType");
    const scopeLabels = { photo: "Foto del giorno", poll: "Sondaggio", daily: "Sfida del giorno", head: "Testa a testa", within: "Dentro la squadra" };
    const options = entryType === "poll" ? String(data.get("options") || "").split(",").map((option) => option.trim()).filter(Boolean) : [];
    if (entryType === "poll" && options.length < 2) {
      const error = document.createElement("p");
      error.className = "form-error";
      error.textContent = "Aggiungi almeno due risposte, separate da virgola.";
      form.querySelector("#pool-format-fields").append(error);
      return;
    }
    const photo = data.get("photo");
    const title = entryType === "photo" ? `Foto proposta da Marco${photo?.name ? ` · ${escapeHtml(photo.name)}` : ""}` : data.get("title");
    state.challenges.unshift({ entryType, title, scopeLabel: scopeLabels[entryType], reward: data.get("reward"), criteria: data.get("criteria"), options, hiddenAnswer: entryType === "photo" ? `${data.get("month")} ${data.get("year")}` : undefined });
    if (state.demoState === "empty") setDemoState("normal");
    renderPool();
    closeDialog();
    showToast("Proposta aggiunta al pool · le regole sono bloccate");
  } else if (form.id === "result-form") {
    state.dailyDone = "Prova inviata. Un Admin la controllerà prima di assegnare le Birre.";
    renderDaily();
    closeDialog();
    showToast("Prova inviata per la verifica");
  } else if (form.id === "game-form") {
    const invitees = data.getAll("invitees");
    const type = form.dataset.gameType;
    const min = type === "wheel" ? 2 : type === "impostor" ? 4 : 2;
    if (invitees.length < min) {
      const error = document.createElement("p");
      error.className = "form-error";
      error.textContent = `Seleziona almeno ${min} partecipanti oltre a te.`;
      form.querySelector(".invite-field").append(error);
      return;
    }
    state.games.unshift({ type, invitees, title: data.get("title") || (type === "bet" ? "Vincerà Birre o Salsicce?" : type === "wheel" ? "La tua ruota" : "Impostore"), prize: data.get("prize"), status: "pending" });
    renderGameStatus();
    closeDialog();
    showToast(`Inviti inviati a ${invitees.length} amici · la partita parte quando tutti accettano`);
  } else if (form.id === "event-form") {
    const title = escapeHtml(data.get("title"));
    const location = escapeHtml(data.get("location"));
    const dateText = data.get("date") ? new Date(data.get("date")).toLocaleString("it-IT", { weekday: "long", hour: "2-digit", minute: "2-digit" }) : "Data da definire";
    const card = document.createElement("article");
    card.className = "event-card";
    card.innerHTML = `<div class="event-date blue-date"><b>—</b><span>NUOVO</span></div><div class="event-info"><span class="eyebrow">${escapeHtml(dateText)}</span><h3>${title}</h3><p>${location} · Organizza Marco</p><div class="event-count">Hai creato questo evento</div></div><button type="button" class="small-button rsvp-button is-going" data-event="event-${Date.now()}">Ci sono</button>`;
    document.querySelector("#event-list").prepend(card);
    closeDialog();
    showToast("Evento creato · il gruppo può rispondere");
  } else if (form.id === "steps-form") {
    closeDialog();
    showToast(`${Number(data.get("steps")).toLocaleString("it-IT")} passi aggiunti al risultato demo`);
  } else if (form.id === "team-proof-form") {
    closeDialog();
    showToast("Prova inviata · in attesa del controllo Admin");
  }
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

document.addEventListener("click", handleClick);
document.addEventListener("submit", handleSubmit);
document.querySelector("#daily-preview").addEventListener("change", (event) => setDailyType(event.target.value));
document.querySelector("#reset-demo").addEventListener("click", resetDemo);
document.querySelector("#action-dialog").addEventListener("click", (event) => {
  if (event.target === event.currentTarget) closeDialog();
});
document.querySelector("#action-dialog").addEventListener("change", (event) => {
  if (event.target.id === "invite-stake") {
    const stake = Math.max(1, Number(event.target.value || 1));
    document.querySelector("#mock-odds").textContent = `${(2.2 - Math.min(stake / 1000, .8)).toFixed(1).replace(".", ",")}×`;
  }
});

renderDaily();
renderPool();
