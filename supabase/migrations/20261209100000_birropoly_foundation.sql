-- Birropoly — foundation schema, board/card configuration and lobby engine.
--
-- All game state lives in PostgreSQL. Every mutation runs in a SECURITY
-- DEFINER function under a per-game advisory transaction lock, so concurrent
-- actions are serialised. Clients never submit dice, money, ownership, turn
-- ownership, card order or winners. Hidden deck order has no client SELECT
-- grant; the card effect is resolved server-side and broadcast through the
-- shared Realtime signal.

create type public.birropoly_mode as enum ('individual', 'teams');
create type public.birropoly_phase as enum (
  'lobby', 'active', 'awaiting_purchase', 'auction', 'awaiting_team_vote',
  'resolving_card', 'paused', 'finished', 'cancelled'
);
create type public.birropoly_space_kind as enum (
  'start', 'property', 'birrificio', 'servizio', 'serata', 'cassa',
  'tax', 'jail', 'free_parking', 'go_to_jail'
);
create type public.birropoly_auction_status as enum ('open', 'closed', 'cancelled');
create type public.birropoly_trade_status as enum (
  'pending', 'accepted', 'declined', 'cancelled', 'executed'
);
create type public.birropoly_vote_kind as enum (
  'buy', 'auction', 'build', 'mortgage', 'trade', 'card'
);

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.birropoly_games (
  game_id uuid primary key references public.special_games (id) on delete cascade,
  mode public.birropoly_mode not null,
  phase public.birropoly_phase not null default 'lobby',
  host_id uuid not null references auth.users (id) on delete cascade,
  turn_user_id uuid references auth.users (id) on delete set null,
  turn_index integer not null default 0,
  consecutive_doubles integer not null default 0,
  pending_space integer,
  pending_card_id text,
  pending_vote_kind public.birropoly_vote_kind,
  pending_vote_round integer not null default 0,
  pending_vote_payload jsonb,
  pending_trade_id uuid,
  pending_keep_turn boolean not null default false,
  auction_seconds integer not null default 30 check (auction_seconds between 10 and 300),
  conversion_rate integer not null default 100 check (conversion_rate > 0),
  turn_seconds integer not null default 90 check (turn_seconds between 15 and 600),
  vote_seconds integer not null default 30 check (vote_seconds between 5 and 300),
  starting_capital integer not null default 1500 check (starting_capital between 100 and 10000),
  rules jsonb not null default '{}'::jsonb,
  started_at timestamptz,
  finished_at timestamptz,
  winner_user_id uuid references auth.users (id) on delete set null,
  winner_team public.team_name,
  result jsonb,
  created_at timestamptz not null default now(),
  constraint birropoly_games_doubles check (consecutive_doubles between 0 and 3)
);

create index birropoly_games_phase_idx on public.birropoly_games (phase, created_at desc);

create table public.birropoly_players (
  game_id uuid not null references public.birropoly_games (game_id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  team public.team_name,
  position integer not null default 0 check (position between 0 and 39),
  balance bigint not null default 0,
  turn_order integer not null,
  jail_rolls integer not null default 0 check (jail_rolls between 0 and 3),
  jail_cards integer not null default 0 check (jail_cards >= 0),
  bankrupt boolean not null default false,
  rent_collected bigint not null default 0,
  rent_paid bigint not null default 0,
  last_seen_at timestamptz,
  primary key (game_id, user_id),
  constraint birropoly_players_team check (
    (team is null) or (team in ('birre', 'salsicce'))
  )
);

create index birropoly_players_game_order_idx
  on public.birropoly_players (game_id, turn_order);

create table public.birropoly_teams (
  game_id uuid not null references public.birropoly_games (game_id) on delete cascade,
  team public.team_name not null,
  balance bigint not null default 0,
  primary key (game_id, team)
);

create table public.birropoly_groups (
  id text primary key,
  label_it text not null,
  color text not null,
  building_cost integer not null check (building_cost > 0)
);

create table public.birropoly_spaces (
  space_index integer primary key check (space_index between 0 and 39),
  kind public.birropoly_space_kind not null,
  name_it text not null,
  group_id text references public.birropoly_groups (id),
  price integer,
  base_rent integer,
  rents jsonb,
  mortgage_value integer,
  tax_amount integer,
  card_deck text check (card_deck in ('serata', 'cassa')),
  constraint birropoly_spaces_purchasable check (
    (kind in ('property', 'birrificio', 'servizio') and price is not null and price > 0)
    or (kind not in ('property', 'birrificio', 'servizio') and price is null)
  ),
  constraint birropoly_spaces_group check (
    (kind = 'property' and group_id is not null)
    or (kind <> 'property' and group_id is null)
  ),
  constraint birropoly_spaces_tax check (
    (kind = 'tax' and tax_amount is not null and tax_amount > 0)
    or (kind <> 'tax' and tax_amount is null)
  ),
  constraint birropoly_spaces_cards check (
    (kind in ('serata', 'cassa') and card_deck = kind::text)
    or (kind not in ('serata', 'cassa') and card_deck is null)
  )
);

create table public.birropoly_properties (
  game_id uuid not null references public.birropoly_games (game_id) on delete cascade,
  space_index integer not null references public.birropoly_spaces (space_index),
  owner_user_id uuid references auth.users (id) on delete set null,
  owner_team public.team_name,
  mortgaged boolean not null default false,
  tavoli integer not null default 0 check (tavoli between 0 and 4),
  birrificio boolean not null default false,
  primary key (game_id, space_index),
  constraint birropoly_properties_owner check (
    (owner_user_id is null and owner_team is null)
    or (owner_user_id is not null and owner_team is null)
    or (owner_user_id is null and owner_team is not null)
  ),
  constraint birropoly_properties_build check (
    not (tavoli > 0 and birrificio)
  )
);

create index birropoly_properties_owner_idx
  on public.birropoly_properties (game_id, owner_user_id, owner_team);

create table public.birropoly_cards (
  id text primary key,
  deck text not null check (deck in ('serata', 'cassa')),
  text_it text not null,
  effect jsonb not null,
  constraint birropoly_cards_effect check (
    effect ? 'kind' and jsonb_typeof(effect->'kind') = 'string'
  )
);

create table public.birropoly_game_cards (
  game_id uuid not null references public.birropoly_games (game_id) on delete cascade,
  deck text not null check (deck in ('serata', 'cassa')),
  draw_order integer not null check (draw_order > 0),
  card_id text not null references public.birropoly_cards (id),
  drawn boolean not null default false,
  primary key (game_id, deck, draw_order),
  unique (game_id, card_id)
);

create table public.birropoly_dice_rolls (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.birropoly_games (game_id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  die1 integer not null check (die1 between 1 and 6),
  die2 integer not null check (die2 between 1 and 6),
  consecutive_doubles integer not null default 0,
  in_jail boolean not null default false,
  created_at timestamptz not null default now()
);

create index birropoly_dice_game_idx on public.birropoly_dice_rolls (game_id, created_at desc);

create table public.birropoly_auctions (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.birropoly_games (game_id) on delete cascade,
  space_index integer not null references public.birropoly_spaces (space_index),
  status public.birropoly_auction_status not null default 'open',
  current_bid integer not null default 0,
  leader_user_id uuid references auth.users (id) on delete set null,
  leader_team public.team_name,
  ends_at timestamptz not null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.birropoly_bids (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null references public.birropoly_auctions (id) on delete cascade,
  bidder_user_id uuid not null references auth.users (id) on delete cascade,
  amount integer not null check (amount > 0),
  created_at timestamptz not null default now()
);

create index birropoly_bids_auction_idx on public.birropoly_bids (auction_id, amount desc);

create table public.birropoly_trades (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.birropoly_games (game_id) on delete cascade,
  from_user_id uuid not null references auth.users (id) on delete cascade,
  to_user_id uuid not null references auth.users (id) on delete cascade,
  offer jsonb not null,
  request jsonb not null,
  status public.birropoly_trade_status not null default 'pending',
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  constraint birropoly_trades_assets check (
    jsonb_typeof(offer) = 'object' and jsonb_typeof(request) = 'object'
  )
);

create table public.birropoly_votes (
  game_id uuid not null references public.birropoly_games (game_id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  vote_round integer not null,
  approve boolean not null,
  created_at timestamptz not null default now(),
  primary key (game_id, user_id, vote_round)
);

create table public.birropoly_actions (
  idempotency_key text primary key,
  game_id uuid not null references public.birropoly_games (game_id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null,
  created_at timestamptz not null default now()
);

create table public.birropoly_events (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.birropoly_games (game_id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index birropoly_events_game_idx on public.birropoly_events (game_id, created_at desc);

create table public.birropoly_rewards (
  game_id uuid not null references public.birropoly_games (game_id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  eligible_salsicce integer not null,
  conversion_rate integer not null,
  birre_awarded integer not null,
  salsicce_remainder integer not null,
  source_id uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  primary key (game_id, user_id),
  constraint birropoly_rewards_values check (
    eligible_salsicce >= 0 and conversion_rate > 0
    and birre_awarded >= 0 and salsicce_remainder >= 0
    and salsicce_remainder < conversion_rate
    and birre_awarded = eligible_salsicce / conversion_rate
  )
);

create table public.birropoly_presence (
  game_id uuid not null references public.birropoly_games (game_id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  primary key (game_id, user_id)
);

-- Host's team assignments while the lobby is open. Kept separate from the
-- final player rows, which are created atomically at start.
create table public.birropoly_lobby_teams (
  game_id uuid not null references public.birropoly_games (game_id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  team public.team_name not null,
  primary key (game_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Configuration data
-- ---------------------------------------------------------------------------

insert into public.birropoly_groups (id, label_it, color, building_cost) values
  ('brown', 'Marrone', '#6b4a2f', 50),
  ('light_blue', 'Azzurro chiaro', '#7fb7d6', 60),
  ('pink', 'Rosa', '#d47ca8', 80),
  ('orange', 'Arancione', '#e08b38', 90),
  ('red', 'Rosso', '#c0392b', 100),
  ('yellow', 'Giallo', '#e3c02f', 110),
  ('green', 'Verde', '#4f9b52', 120),
  ('dark_blue', 'Blu scuro', '#3730a3', 140)
on conflict (id) do nothing;

insert into public.birropoly_spaces
  (space_index, kind, name_it, group_id, price, base_rent, rents, mortgage_value, tax_amount, card_deck)
values
  (0, 'start', 'Partenza', null, null, null, null, null, null, null),
  (1, 'property', 'Birreria Centrale', 'brown', 60, 4, '[4,8,22,34,48,62,80]'::jsonb, 30, null, null),
  (2, 'cassa', 'Cassa Comune', null, null, null, null, null, null, 'cassa'),
  (3, 'property', 'Bar dello Studente', 'brown', 80, 6, '[6,12,28,42,58,74,94]'::jsonb, 40, null, null),
  (4, 'tax', 'Tassa sullo svago', null, null, null, null, null, 100, null),
  (5, 'birrificio', 'Birrificio del Nord', null, 200, 50, '[50,100,200,400]'::jsonb, 100, null, null),
  (6, 'property', 'Pub del Caos', 'light_blue', 100, 8, '[8,16,32,48,66,84,106]'::jsonb, 50, null, null),
  (7, 'serata', 'Serata Imprevista', null, null, null, null, null, null, 'serata'),
  (8, 'property', 'Giardino della Birra', 'light_blue', 120, 10, '[10,20,38,56,76,96,120]'::jsonb, 60, null, null),
  (9, 'property', 'Cantina dei Poeti', 'light_blue', 140, 12, '[12,24,44,64,86,108,134]'::jsonb, 70, null, null),
  (10, 'jail', 'Centro di Disintossicazione', null, null, null, null, null, null, null),
  (11, 'property', 'Griglieria Centrale', 'pink', 160, 14, '[14,28,50,72,96,120,148]'::jsonb, 80, null, null),
  (12, 'servizio', 'Servizio Taxi', null, 150, 4, '[4,10]'::jsonb, 75, null, null),
  (13, 'property', 'Salsicceria del Corso', 'pink', 180, 16, '[16,32,56,80,106,132,162]'::jsonb, 90, null, null),
  (14, 'property', 'Trattoria della Nonna', 'pink', 200, 18, '[18,36,62,88,116,144,176]'::jsonb, 100, null, null),
  (15, 'birrificio', 'Birrificio della Città', null, 200, 50, '[50,100,200,400]'::jsonb, 100, null, null),
  (16, 'property', 'Locanda del Fico', 'orange', 220, 20, '[20,40,68,96,126,156,190]'::jsonb, 110, null, null),
  (17, 'cassa', 'Cassa Comune', null, null, null, null, null, null, 'cassa'),
  (18, 'property', 'Osteria del Portone', 'orange', 240, 22, '[22,44,74,104,136,168,204]'::jsonb, 120, null, null),
  (19, 'property', 'Caffè del Teatro', 'orange', 240, 22, '[22,44,74,104,136,168,204]'::jsonb, 120, null, null),
  (20, 'free_parking', 'Parcheggio Gratis', null, null, null, null, null, null, null),
  (21, 'property', 'Palazzo della Birra', 'red', 260, 24, '[24,48,80,112,148,182,222]'::jsonb, 130, null, null),
  (22, 'serata', 'Serata Imprevista', null, null, null, null, null, null, 'serata'),
  (23, 'property', 'Regno delle Salsicce', 'red', 280, 26, '[26,52,86,120,158,194,236]'::jsonb, 140, null, null),
  (24, 'property', 'Ristorante del Duomo', 'red', 300, 28, '[28,56,92,128,166,204,248]'::jsonb, 150, null, null),
  (25, 'birrificio', 'Birrificio del Porto', null, 200, 50, '[50,100,200,400]'::jsonb, 100, null, null),
  (26, 'property', 'Casa dei Comunisti', 'yellow', 320, 30, '[30,60,98,136,176,214,260]'::jsonb, 160, null, null),
  (27, 'property', 'Paradiso', 'yellow', 340, 32, '[32,64,104,144,186,226,274]'::jsonb, 170, null, null),
  (28, 'servizio', 'Servizio Birra', null, 150, 4, '[4,10]'::jsonb, 75, null, null),
  (29, 'property', 'Albergo del Birraio', 'yellow', 360, 34, '[34,68,110,152,196,238,288]'::jsonb, 180, null, null),
  (30, 'go_to_jail', 'Vai al Centro', null, null, null, null, null, null, null),
  (31, 'property', 'Bosco della Birra', 'green', 380, 36, '[36,72,116,160,206,250,302]'::jsonb, 190, null, null),
  (32, 'property', 'Taverna dei Miti', 'green', 400, 38, '[38,76,122,168,216,262,316]'::jsonb, 200, null, null),
  (33, 'cassa', 'Cassa Comune', null, null, null, null, null, null, 'cassa'),
  (34, 'property', 'Castello del Luppolo', 'green', 420, 40, '[40,80,128,176,226,274,330]'::jsonb, 210, null, null),
  (35, 'birrificio', 'Birrificio dellacollina', null, 200, 50, '[50,100,200,400]'::jsonb, 100, null, null),
  (36, 'serata', 'Serata Imprevista', null, null, null, null, null, null, 'serata'),
  (37, 'property', 'Impero del Malto', 'dark_blue', 450, 45, '[45,90,145,200,258,312,375]'::jsonb, 225, null, null),
  (38, 'tax', 'Tassa sul birrificio', null, null, null, null, null, 200, null),
  (39, 'property', 'Palazzo del Birraio', 'dark_blue', 500, 50, '[50,100,160,220,283,342,410]'::jsonb, 250, null, null)
on conflict (space_index) do nothing;

insert into public.birropoly_cards (id, deck, text_it, effect) values
  ('serata-01', 'serata', 'Il giro lo offri tu! Paga 50 🌭 a ogni avversario.', '{"kind":"pay_each","amount":50}'::jsonb),
  ('serata-02', 'serata', 'Hai perso il portafoglio! Paga 100 🌭.', '{"kind":"pay","amount":100}'::jsonb),
  ('serata-03', 'serata', 'Serata memorabile! Ricevi 150 🌭.', '{"kind":"receive","amount":150}'::jsonb),
  ('serata-04', 'serata', 'La serata è degenerata! Vai al Centro di Disintossicazione.', '{"kind":"go_to_jail"}'::jsonb),
  ('serata-05', 'serata', 'Il taxi è arrivato! Torna a Partenza.', '{"kind":"go_to_start"}'::jsonb),
  ('serata-06', 'serata', 'Il tuo amico ti deve dei soldi! Incassa 100 🌭 da ogni avversario.', '{"kind":"collect_each","amount":100}'::jsonb),
  ('serata-07', 'serata', 'Hai ordinato un altro giro. Paga 75 🌭.', '{"kind":"pay","amount":75}'::jsonb),
  ('serata-08', 'serata', 'Il DJ ha fatto un errore: ricevi un lasciapassare per il Centro.', '{"kind":"jail_card"}'::jsonb),
  ('serata-09', 'serata', 'Il kebab era buono, ma lo paghi tu: 50 🌭.', '{"kind":"pay","amount":50}'::jsonb),
  ('serata-10', 'serata', 'Brindisi della casa! Ogni avversario ti dà 25 🌭.', '{"kind":"collect_each","amount":25}'::jsonb),
  ('serata-11', 'serata', 'Ti hanno lasciato il conto. Paga 125 🌭.', '{"kind":"pay","amount":125}'::jsonb),
  ('serata-12', 'serata', 'Hai vinto alla lotteria del pub! Ricevi 200 🌭.', '{"kind":"receive","amount":200}'::jsonb),
  ('serata-13', 'serata', 'Il cane ha bevuto la tua birra. Paga 60 🌭.', '{"kind":"pay","amount":60}'::jsonb),
  ('serata-14', 'serata', 'Hai trovato un biglietto fortunato: ricevi 80 🌭.', '{"kind":"receive","amount":80}'::jsonb),
  ('serata-15', 'serata', 'La sosta è finita! Vai al Centro di Disintossicazione.', '{"kind":"go_to_jail"}'::jsonb),
  ('serata-16', 'serata', 'Ritorno a casa: torna a Partenza.', '{"kind":"go_to_start"}'::jsonb),
  ('cassa-01', 'cassa', 'Grigliata riuscita! Ricevi 100 🌭.', '{"kind":"receive","amount":100}'::jsonb),
  ('cassa-02', 'cassa', 'Multa per rumore! Paga 50 🌭.', '{"kind":"pay","amount":50}'::jsonb),
  ('cassa-03', 'cassa', 'Secret Santa! Ricevi 150 🌭.', '{"kind":"receive","amount":150}'::jsonb),
  ('cassa-04', 'cassa', 'Hai rotto il boccale! Paga 75 🌭.', '{"kind":"pay","amount":75}'::jsonb),
  ('cassa-05', 'cassa', 'Festa di compleanno! Ogni avversario ti dà 25 🌭.', '{"kind":"collect_each","amount":25}'::jsonb),
  ('cassa-06', 'cassa', 'Premio Mastro Birraio! Ricevi 200 🌭.', '{"kind":"receive","amount":200}'::jsonb),
  ('cassa-07', 'cassa', 'Il vicino ha chiamato. Paga 60 🌭.', '{"kind":"pay","amount":60}'::jsonb),
  ('cassa-08', 'cassa', 'Hai vinto la scommessa: ricevi 90 🌭.', '{"kind":"receive","amount":90}'::jsonb),
  ('cassa-09', 'cassa', 'Tavolo già prenotato. Paga 40 🌭.', '{"kind":"pay","amount":40}'::jsonb),
  ('cassa-10', 'cassa', 'Il pub ti offre da bere: ricevi 50 🌭.', '{"kind":"receive","amount":50}'::jsonb),
  ('cassa-11', 'cassa', 'Cena di squadra: paga 30 🌭 a ogni avversario.', '{"kind":"pay_each","amount":30}'::jsonb),
  ('cassa-12', 'cassa', 'Regalo inatteso! Ricevi 120 🌭.', '{"kind":"receive","amount":120}'::jsonb),
  ('cassa-13', 'cassa', 'Hai dimenticato il portafoglio. Paga 110 🌭.', '{"kind":"pay","amount":110}'::jsonb),
  ('cassa-14', 'cassa', 'Serata di beneficenza: incassa 20 🌭 da ogni avversario.', '{"kind":"collect_each","amount":20}'::jsonb),
  ('cassa-15', 'cassa', 'Il cameriere è generoso: ricevi un lasciapassare per il Centro.', '{"kind":"jail_card"}'::jsonb),
  ('cassa-16', 'cassa', 'Pulizie extra. Paga 80 🌭.', '{"kind":"pay","amount":80}'::jsonb)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Security model
-- ---------------------------------------------------------------------------

alter table public.birropoly_games enable row level security;
alter table public.birropoly_players enable row level security;
alter table public.birropoly_teams enable row level security;
alter table public.birropoly_groups enable row level security;
alter table public.birropoly_spaces enable row level security;
alter table public.birropoly_properties enable row level security;
alter table public.birropoly_cards enable row level security;
alter table public.birropoly_game_cards enable row level security;
alter table public.birropoly_dice_rolls enable row level security;
alter table public.birropoly_auctions enable row level security;
alter table public.birropoly_bids enable row level security;
alter table public.birropoly_trades enable row level security;
alter table public.birropoly_votes enable row level security;
alter table public.birropoly_actions enable row level security;
alter table public.birropoly_events enable row level security;
alter table public.birropoly_rewards enable row level security;
alter table public.birropoly_presence enable row level security;
alter table public.birropoly_lobby_teams enable row level security;

revoke all on table public.birropoly_games from anon, authenticated;
revoke all on table public.birropoly_players from anon, authenticated;
revoke all on table public.birropoly_teams from anon, authenticated;
revoke all on table public.birropoly_groups from anon, authenticated;
revoke all on table public.birropoly_spaces from anon, authenticated;
revoke all on table public.birropoly_properties from anon, authenticated;
revoke all on table public.birropoly_cards from anon, authenticated;
revoke all on table public.birropoly_game_cards from anon, authenticated;
revoke all on table public.birropoly_dice_rolls from anon, authenticated;
revoke all on table public.birropoly_auctions from anon, authenticated;
revoke all on table public.birropoly_bids from anon, authenticated;
revoke all on table public.birropoly_trades from anon, authenticated;
revoke all on table public.birropoly_votes from anon, authenticated;
revoke all on table public.birropoly_actions from anon, authenticated;
revoke all on table public.birropoly_events from anon, authenticated;
revoke all on table public.birropoly_rewards from anon, authenticated;
revoke all on table public.birropoly_presence from anon, authenticated;
revoke all on table public.birropoly_lobby_teams from anon, authenticated;

grant select on table public.birropoly_games to authenticated;
grant select on table public.birropoly_players to authenticated;
grant select on table public.birropoly_teams to authenticated;
grant select on table public.birropoly_groups to authenticated;
grant select on table public.birropoly_spaces to authenticated;
grant select on table public.birropoly_properties to authenticated;
grant select on table public.birropoly_cards to authenticated;
grant select on table public.birropoly_dice_rolls to authenticated;
grant select on table public.birropoly_auctions to authenticated;
grant select on table public.birropoly_bids to authenticated;
grant select on table public.birropoly_trades to authenticated;
grant select on table public.birropoly_votes to authenticated;
grant select on table public.birropoly_events to authenticated;
grant select on table public.birropoly_presence to authenticated;
grant select on table public.birropoly_lobby_teams to authenticated;

-- Hidden deck order and idempotency keys are never readable by clients.
-- Rewards are owner-only: other players see the ranking, not another member's
-- private Birre ledger entry.

create policy birropoly_games_select_member on public.birropoly_games
  for select to authenticated
  using ((select private.is_active_member()));

create policy birropoly_players_select_member on public.birropoly_players
  for select to authenticated
  using ((select private.is_active_member()));

create policy birropoly_teams_select_member on public.birropoly_teams
  for select to authenticated
  using ((select private.is_active_member()));

create policy birropoly_groups_select_member on public.birropoly_groups
  for select to authenticated
  using ((select private.is_active_member()));

create policy birropoly_spaces_select_member on public.birropoly_spaces
  for select to authenticated
  using ((select private.is_active_member()));

create policy birropoly_properties_select_member on public.birropoly_properties
  for select to authenticated
  using ((select private.is_active_member()));

create policy birropoly_cards_select_member on public.birropoly_cards
  for select to authenticated
  using ((select private.is_active_member()));

create policy birropoly_dice_select_member on public.birropoly_dice_rolls
  for select to authenticated
  using ((select private.is_active_member()));

create policy birropoly_auctions_select_member on public.birropoly_auctions
  for select to authenticated
  using ((select private.is_active_member()));

create policy birropoly_bids_select_member on public.birropoly_bids
  for select to authenticated
  using ((select private.is_active_member()));

create policy birropoly_trades_select_member on public.birropoly_trades
  for select to authenticated
  using ((select private.is_active_member()));

create policy birropoly_votes_select_member on public.birropoly_votes
  for select to authenticated
  using ((select private.is_active_member()));

create policy birropoly_events_select_member on public.birropoly_events
  for select to authenticated
  using ((select private.is_active_member()));

create policy birropoly_presence_select_member on public.birropoly_presence
  for select to authenticated
  using ((select private.is_active_member()));

create policy birropoly_lobby_teams_select_member on public.birropoly_lobby_teams
  for select to authenticated
  using ((select private.is_active_member()));

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'birropoly_games', 'birropoly_players', 'birropoly_teams',
    'birropoly_properties', 'birropoly_dice_rolls', 'birropoly_auctions',
    'birropoly_bids', 'birropoly_trades', 'birropoly_votes',
    'birropoly_events', 'birropoly_presence'
  ]
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------

create or replace function private.birropoly_lock(p_game_id uuid)
returns public.birropoly_games
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.birropoly_games;
begin
  perform pg_advisory_xact_lock(hashtext(p_game_id::text));
  select game.* into v_game
  from public.birropoly_games game
  where game.game_id = p_game_id;
  if v_game.game_id is null then
    raise exception 'Partita non trovata' using errcode = '22023';
  end if;
  return v_game;
end;
$$;

revoke all on function private.birropoly_lock(uuid) from public;
grant execute on function private.birropoly_lock(uuid) to service_role;

-- Register an idempotency key and return the locked game. Retrying the same
-- key is rejected before any mutation occurs.
create or replace function private.birropoly_begin_action(
  p_game_id uuid,
  p_user uuid,
  p_key text,
  p_action text
)
returns public.birropoly_games
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.birropoly_games;
begin
  if p_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;
  if p_key is null or char_length(btrim(p_key)) < 8 or char_length(p_key) > 120 then
    raise exception 'Chiave azione non valida' using errcode = '22023';
  end if;

  v_game := private.birropoly_lock(p_game_id);

  insert into public.birropoly_actions (idempotency_key, game_id, user_id, action)
  values (p_key, p_game_id, p_user, p_action);

  if not exists (
    select 1 from public.birropoly_players player
    where player.game_id = p_game_id and player.user_id = p_user
  ) then
    raise exception 'Non giochi in questa partita' using errcode = '42501';
  end if;

  if v_game.phase in ('finished', 'cancelled') then
    raise exception 'La partita è terminata' using errcode = '55000';
  end if;

  return v_game;
end;
$$;

revoke all on function private.birropoly_begin_action(uuid, uuid, text, text) from public;
grant execute on function private.birropoly_begin_action(uuid, uuid, text, text) to service_role;

create or replace function private.birropoly_balance(
  p_game public.birropoly_games,
  p_user uuid
)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_game.mode = 'teams' then coalesce((
      select team.balance
      from public.birropoly_teams team
      join public.birropoly_players player
        on player.game_id = team.game_id and player.team = team.team
      where team.game_id = p_game.game_id and player.user_id = p_user
    ), 0)
    else coalesce((
      select player.balance
      from public.birropoly_players player
      where player.game_id = p_game.game_id and player.user_id = p_user
    ), 0)
  end;
$$;

revoke all on function private.birropoly_balance(public.birropoly_games, uuid) from public;
grant execute on function private.birropoly_balance(public.birropoly_games, uuid) to service_role;

-- Signed money movement. Negative balances are never allowed.
create or replace function private.birropoly_move(
  p_game public.birropoly_games,
  p_user uuid,
  p_amount integer,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team public.team_name;
  v_balance bigint;
begin
  if p_amount = 0 then
    return;
  end if;

  if p_game.mode = 'teams' then
    select player.team into v_team
    from public.birropoly_players player
    where player.game_id = p_game.game_id and player.user_id = p_user;

    if v_team is null then
      raise exception 'Squadra non assegnata' using errcode = '22023';
    end if;

    update public.birropoly_teams team
    set balance = team.balance + p_amount
    where team.game_id = p_game.game_id and team.team = v_team
    returning team.balance into v_balance;
  else
    update public.birropoly_players player
    set balance = player.balance + p_amount
    where player.game_id = p_game.game_id and player.user_id = p_user
    returning player.balance into v_balance;
  end if;

  if v_balance < 0 then
    raise exception 'Salsicce insufficienti' using errcode = '22023';
  end if;

  insert into public.birropoly_events (game_id, user_id, kind, payload)
  values (p_game.game_id, p_user, 'money', jsonb_build_object(
    'reason', p_reason, 'amount', p_amount, 'balance', v_balance
  ));
end;
$$;

revoke all on function private.birropoly_move(public.birropoly_games, uuid, integer, text) from public;
grant execute on function private.birropoly_move(public.birropoly_games, uuid, integer, text) to service_role;

create or replace function private.birropoly_log(
  p_game_id uuid,
  p_user uuid,
  p_kind text,
  p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.birropoly_events (game_id, user_id, kind, payload)
  values (p_game_id, p_user, p_kind, coalesce(p_payload, '{}'::jsonb));
end;
$$;

revoke all on function private.birropoly_log(uuid, uuid, text, jsonb) from public;
grant execute on function private.birropoly_log(uuid, uuid, text, jsonb) to service_role;

create or replace function private.birropoly_shuffle_cards(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.birropoly_game_cards where game_id = p_game_id;

  insert into public.birropoly_game_cards (game_id, deck, draw_order, card_id)
  select p_game_id,
         card.deck,
         row_number() over (partition by card.deck order by gen_random_uuid()),
         card.id
  from public.birropoly_cards card;
end;
$$;

revoke all on function private.birropoly_shuffle_cards(uuid) from public;
grant execute on function private.birropoly_shuffle_cards(uuid) to service_role;

create or replace function private.birropoly_next_turn(p_game public.birropoly_games)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select player.user_id
  from public.birropoly_players player
  where player.game_id = p_game.game_id
    and not player.bankrupt
    and player.turn_order > p_game.turn_index
  order by player.turn_order
  limit 1;
$$;

revoke all on function private.birropoly_next_turn(public.birropoly_games) from public;
grant execute on function private.birropoly_next_turn(public.birropoly_games) to service_role;

-- ---------------------------------------------------------------------------
-- Public lobby and read models
-- ---------------------------------------------------------------------------

create or replace function public.birropoly_create(
  p_title text,
  p_mode public.birropoly_mode,
  p_invitees uuid[],
  p_creator_plays boolean default true,
  p_conversion_rate integer default 100,
  p_turn_seconds integer default 90,
  p_vote_seconds integer default 30,
  p_starting_capital integer default 1500
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_title text := btrim(coalesce(p_title, ''));
  v_invitees uuid[];
  v_game_id uuid;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;
  if char_length(v_title) < 3 or char_length(v_title) > 140 then
    raise exception 'Titolo non valido' using errcode = '22023';
  end if;
  if p_mode is null or p_conversion_rate is null or p_conversion_rate < 10
     or p_turn_seconds is null or p_vote_seconds is null or p_starting_capital is null then
    raise exception 'Impostazioni non valide' using errcode = '22023';
  end if;

  select array(
    select distinct lower(member::text)::uuid
    from unnest(coalesce(p_invitees, '{}'::uuid[])) as member
    where member is not null
      and member <> v_user
      and exists (
        select 1 from public.memberships m
        where m.user_id = member and m.status = 'active'
      )
  ) into v_invitees;

  if coalesce(array_length(v_invitees, 1), 0) < 1
     or coalesce(array_length(v_invitees, 1), 0) > 7 then
    raise exception 'Birropoly richiede da 2 a 8 giocatori' using errcode = '22023';
  end if;

  insert into public.special_games (kind, creator_id, title)
  values ('birropoly', v_user, v_title)
  returning id into v_game_id;

  insert into public.birropoly_games (
    game_id, mode, host_id, conversion_rate, turn_seconds, vote_seconds,
    starting_capital, rules
  )
  values (
    v_game_id, p_mode, v_user, p_conversion_rate, p_turn_seconds,
    p_vote_seconds, p_starting_capital,
    jsonb_build_object(
      'doublesToJail', 3, 'passStart', 200, 'jailFee', 50,
      'maxTavoli', 4, 'birrificioRequires', 4, 'vanillaJailAttempts', 3
    )
  );

  if p_creator_plays then
    insert into public.game_participants (game_id, user_id)
    values (v_game_id, v_user);
  else
    -- The creator may opt out, but must still be able to manage the lobby.
    insert into public.birropoly_players (
      game_id, user_id, team, turn_order
    ) values (v_game_id, v_user, null, -1);
  end if;

  insert into public.game_invitations (game_id, user_id)
  select v_game_id, member from unnest(v_invitees) as member;

  perform private.birropoly_log(v_game_id, v_user, 'game_created', jsonb_build_object(
    'mode', p_mode, 'conversionRate', p_conversion_rate
  ));

  return v_game_id;
end;
$$;

revoke all on function public.birropoly_create(text, public.birropoly_mode, uuid[], boolean, integer, integer, integer, integer) from public;
grant execute on function public.birropoly_create(text, public.birropoly_mode, uuid[], boolean, integer, integer, integer, integer) to authenticated;

create or replace function public.birropoly_set_team(
  p_game_id uuid,
  p_user uuid,
  p_team public.team_name
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birropoly_games;
begin
  v_game := private.birropoly_lock(p_game_id);
  if v_game.host_id <> v_user or v_game.mode <> 'teams' then
    raise exception 'Solo l’organizzatore può assegnare le squadre' using errcode = '42501';
  end if;
  if (select status from public.special_games where id = p_game_id) <> 'inviting' then
    raise exception 'La partita è già iniziata' using errcode = '55000';
  end if;
  if p_team is null or not (
    exists (
      select 1 from public.game_participants participant
      where participant.game_id = p_game_id and participant.user_id = p_user
    )
    or exists (
      select 1 from public.game_invitations invite
      where invite.game_id = p_game_id and invite.user_id = p_user
    )
  ) then
    raise exception 'Giocatore non valido' using errcode = '22023';
  end if;

  insert into public.birropoly_lobby_teams (game_id, user_id, team)
  values (p_game_id, p_user, p_team)
  on conflict (game_id, user_id) do update set team = excluded.team;

  perform private.birropoly_log(p_game_id, v_user, 'team_assigned', jsonb_build_object(
    'player', p_user, 'team', p_team
  ));
end;
$$;

revoke all on function public.birropoly_set_team(uuid, uuid, public.team_name) from public;
grant execute on function public.birropoly_set_team(uuid, uuid, public.team_name) to authenticated;

create or replace function public.birropoly_start(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birropoly_games;
  v_player record;
  v_order integer := 0;
  v_count integer;
  v_birre integer;
  v_salsicce integer;
begin
  v_game := private.birropoly_lock(p_game_id);
  if v_game.host_id <> v_user then
    raise exception 'Solo l’organizzatore può avviare la partita' using errcode = '42501';
  end if;
  if (select status from public.special_games where id = p_game_id) <> 'inviting' then
    raise exception 'La partita è già iniziata' using errcode = '55000';
  end if;
  if exists (
    select 1 from public.game_invitations invite
    where invite.game_id = p_game_id and invite.status = 'pending'
      and invite.expires_at > now()
  ) then
    raise exception 'Ci sono ancora inviti in sospeso' using errcode = '55000';
  end if;

  select count(*) into v_count
  from public.game_participants participant
  where participant.game_id = p_game_id;

  if v_count < 2 or v_count > 8 then
    raise exception 'Birropoly richiede da 2 a 8 giocatori' using errcode = '22023';
  end if;

  delete from public.birropoly_players where game_id = p_game_id;

  insert into public.birropoly_players (game_id, user_id, team, turn_order, balance)
  select p_game_id,
         participant.user_id,
         case when v_game.mode = 'teams' then lobby.team else null end,
         0,
         case when v_game.mode = 'teams' then 0 else v_game.starting_capital end
  from public.game_participants participant
  left join public.birropoly_lobby_teams lobby
    on lobby.game_id = p_game_id and lobby.user_id = participant.user_id
  where participant.game_id = p_game_id
  on conflict (game_id, user_id) do nothing;

  if v_game.mode = 'teams' then
    select count(*) into v_birre
    from public.birropoly_players player
    where player.game_id = p_game_id and player.team = 'birre';
    select count(*) into v_salsicce
    from public.birropoly_players player
    where player.game_id = p_game_id and player.team = 'salsicce';
    if v_birre < 1 or v_salsicce < 1 or v_birre + v_salsicce <> v_count then
      raise exception 'Assegna ogni giocatore a Birre o Salsicce' using errcode = '22023';
    end if;

    insert into public.birropoly_teams (game_id, team, balance)
    values (p_game_id, 'birre', v_game.starting_capital::bigint * v_birre),
           (p_game_id, 'salsicce', v_game.starting_capital::bigint * v_salsicce)
    on conflict (game_id, team) do update set balance = excluded.balance;
  end if;

  -- Alternating turns: Birre 1, Salsicce 1, Birre 2, Salsicce 2 ...
  for v_player in
    select ranked.user_id
    from (
      select player.user_id,
             player.team,
             row_number() over (partition by player.team order by player.user_id) as seat
      from public.birropoly_players player
      where player.game_id = p_game_id
    ) ranked
    order by ranked.seat,
             case ranked.team when 'birre' then 0 else 1 end,
             ranked.user_id
  loop
    update public.birropoly_players
    set turn_order = v_order
    where game_id = p_game_id and user_id = v_player.user_id;
    v_order := v_order + 1;
  end loop;

  insert into public.birropoly_properties (game_id, space_index)
  select p_game_id, space.space_index
  from public.birropoly_spaces space
  where space.kind in ('property', 'birrificio', 'servizio')
  on conflict (game_id, space_index) do nothing;

  perform private.birropoly_shuffle_cards(p_game_id);

  select player.user_id into v_user
  from public.birropoly_players player
  where player.game_id = p_game_id and player.turn_order = 0;

  update public.birropoly_games
  set phase = 'active', started_at = now(), turn_user_id = v_user, turn_index = 0,
      consecutive_doubles = 0
  where game_id = p_game_id;

  update public.special_games
  set status = 'active'
  where id = p_game_id;

  perform private.birropoly_log(p_game_id, (select creator_id from public.special_games where id = p_game_id),
    'game_started', jsonb_build_object('players', v_count));
end;
$$;

revoke all on function public.birropoly_start(uuid) from public;
grant execute on function public.birropoly_start(uuid) to authenticated;

create or replace function public.birropoly_heartbeat(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.birropoly_players player
    where player.game_id = p_game_id and player.user_id = v_user
  ) then
    return;
  end if;

  insert into public.birropoly_presence (game_id, user_id, last_seen_at)
  values (p_game_id, v_user, now())
  on conflict (game_id, user_id) do update set last_seen_at = now();

  update public.birropoly_players
  set last_seen_at = now()
  where game_id = p_game_id and user_id = v_user;
end;
$$;

revoke all on function public.birropoly_heartbeat(uuid) from public;
grant execute on function public.birropoly_heartbeat(uuid) to authenticated;

-- Authoritative read model. Hidden deck order is never part of the payload.
create or replace function public.birropoly_get_state(p_game_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birropoly_games;
  v_special public.special_games%rowtype;
  v_viewer public.birropoly_players%rowtype;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select game.* into v_game from public.birropoly_games game where game.game_id = p_game_id;
  if v_game.game_id is null then
    raise exception 'Partita non trovata' using errcode = '22023';
  end if;

  select special.* into v_special from public.special_games special where special.id = p_game_id;

  select player.* into v_viewer
  from public.birropoly_players player
  where player.game_id = p_game_id and player.user_id = v_user;

  return jsonb_build_object(
    'id', p_game_id,
    'title', v_special.title,
    'gameStatus', v_special.status,
    'phase', v_game.phase,
    'mode', v_game.mode,
    'hostId', v_game.host_id,
    'isHost', v_game.host_id = v_user,
    'isCreator', v_special.creator_id = v_user,
    'turnUserId', v_game.turn_user_id,
    'isMyTurn', v_game.turn_user_id = v_user,
    'consecutiveDoubles', v_game.consecutive_doubles,
    'pendingSpace', v_game.pending_space,
    'pendingCardId', v_game.pending_card_id,
    'pendingVoteKind', v_game.pending_vote_kind,
    'pendingVoteRound', v_game.pending_vote_round,
    'pendingVotePayload', coalesce(v_game.pending_vote_payload, '{}'::jsonb),
    'pendingTradeId', v_game.pending_trade_id,
    'rules', jsonb_build_object(
      'conversionRate', v_game.conversion_rate,
      'turnSeconds', v_game.turn_seconds,
      'voteSeconds', v_game.vote_seconds,
      'startingCapital', v_game.starting_capital
    ),
    'startedAt', v_game.started_at,
    'finishedAt', v_game.finished_at,
    'winnerUserId', v_game.winner_user_id,
    'winnerTeam', v_game.winner_team,
    'result', coalesce(v_game.result, '{}'::jsonb),
    'viewer', case when v_viewer.user_id is null then null else jsonb_build_object(
      'userId', v_viewer.user_id,
      'team', v_viewer.team,
      'position', v_viewer.position,
      'balance', private.birropoly_balance(v_game, v_user),
      'jailRolls', v_viewer.jail_rolls,
      'jailCards', v_viewer.jail_cards,
      'bankrupt', v_viewer.bankrupt,
      'rentCollected', v_viewer.rent_collected,
      'rentPaid', v_viewer.rent_paid
    ) end,
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
        'userId', player.user_id,
        'displayName', coalesce(profile.display_name, 'Membro'),
        'team', player.team,
        'position', player.position,
        'balance', private.birropoly_balance(v_game, player.user_id),
        'turnOrder', player.turn_order,
        'jailRolls', player.jail_rolls,
        'jailCards', player.jail_cards,
        'bankrupt', player.bankrupt,
        'online', coalesce(presence.last_seen_at > now() - interval '2 minutes', false)
      ) order by player.turn_order)
      from public.birropoly_players player
      left join public.profiles profile on profile.id = player.user_id
      left join public.birropoly_presence presence
        on presence.game_id = player.game_id and presence.user_id = player.user_id
      where player.game_id = p_game_id
    ), '[]'::jsonb),
    'teams', coalesce((
      select jsonb_agg(jsonb_build_object('team', team.team, 'balance', team.balance)
                       order by team.team)
      from public.birropoly_teams team
      where team.game_id = p_game_id
    ), '[]'::jsonb),
    'lobbyTeams', coalesce((
      select jsonb_agg(jsonb_build_object('userId', lobby.user_id, 'team', lobby.team))
      from public.birropoly_lobby_teams lobby
      where lobby.game_id = p_game_id
    ), '[]'::jsonb),
    'participants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'userId', participant.user_id,
        'displayName', coalesce(profile.display_name, 'Membro')
      ) order by participant.user_id)
      from public.game_participants participant
      left join public.profiles profile on profile.id = participant.user_id
      where participant.game_id = p_game_id
    ), '[]'::jsonb),
    'invitations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'userId', invite.user_id,
        'displayName', coalesce(profile.display_name, 'Membro'),
        'status', invite.status
      ) order by invite.user_id)
      from public.game_invitations invite
      left join public.profiles profile on profile.id = invite.user_id
      where invite.game_id = p_game_id
    ), '[]'::jsonb),
    'properties', coalesce((
      select jsonb_agg(jsonb_build_object(
        'spaceIndex', property.space_index,
        'ownerUserId', property.owner_user_id,
        'ownerTeam', property.owner_team,
        'mortgaged', property.mortgaged,
        'tavoli', property.tavoli,
        'birrificio', property.birrificio
      ) order by property.space_index)
      from public.birropoly_properties property
      where property.game_id = p_game_id
    ), '[]'::jsonb),
    'spaces', coalesce((
      select jsonb_agg(jsonb_build_object(
        'spaceIndex', space.space_index,
        'kind', space.kind,
        'nameIt', space.name_it,
        'groupId', space.group_id,
        'price', space.price,
        'baseRent', space.base_rent,
        'rents', space.rents,
        'mortgageValue', space.mortgage_value,
        'taxAmount', space.tax_amount,
        'cardDeck', space.card_deck
      ) order by space.space_index)
      from public.birropoly_spaces space
    ), '[]'::jsonb),
    'groups', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', grp.id, 'labelIt', grp.label_it, 'color', grp.color,
        'buildingCost', grp.building_cost
      ) order by grp.id)
      from public.birropoly_groups grp
    ), '[]'::jsonb),
    'cards', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', card.id, 'deck', card.deck, 'textIt', card.text_it, 'effect', card.effect
      ) order by card.id)
      from public.birropoly_cards card
    ), '[]'::jsonb),
    'lastRoll', (
      select jsonb_build_object(
        'userId', roll.user_id,
        'die1', roll.die1,
        'die2', roll.die2,
        'doubles', roll.die1 = roll.die2,
        'inJail', roll.in_jail
      )
      from public.birropoly_dice_rolls roll
      where roll.game_id = p_game_id
      order by roll.created_at desc, roll.id desc
      limit 1
    ),
    'auction', (
      select jsonb_build_object(
        'id', auction.id, 'spaceIndex', auction.space_index,
        'status', auction.status, 'currentBid', auction.current_bid,
        'leaderUserId', auction.leader_user_id, 'leaderTeam', auction.leader_team,
        'endsAt', auction.ends_at
      )
      from public.birropoly_auctions auction
      where auction.game_id = p_game_id and auction.status = 'open'
      order by auction.created_at desc limit 1
    ),
    'bids', coalesce((
      select jsonb_agg(jsonb_build_object(
        'auctionId', bid.auction_id, 'userId', bid.bidder_user_id, 'amount', bid.amount
      ))
      from public.birropoly_bids bid
      join public.birropoly_auctions auction on auction.id = bid.auction_id
      where auction.game_id = p_game_id
    ), '[]'::jsonb),
    'trades', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', trade.id, 'fromUserId', trade.from_user_id, 'toUserId', trade.to_user_id,
        'offer', trade.offer, 'request', trade.request, 'status', trade.status
      ) order by trade.created_at desc)
      from public.birropoly_trades trade
      where trade.game_id = p_game_id and trade.status = 'pending'
    ), '[]'::jsonb),
    'votes', coalesce((
      select jsonb_agg(jsonb_build_object('userId', vote.user_id, 'approve', vote.approve))
      from public.birropoly_votes vote
      where vote.game_id = p_game_id and vote.vote_round = v_game.pending_vote_round
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', event.id, 'kind', event.kind, 'payload', event.payload,
        'createdAt', event.created_at
      ) order by event.created_at desc)
      from (
        select * from public.birropoly_events
        where game_id = p_game_id
        order by created_at desc limit 40
      ) event
    ), '[]'::jsonb),
    'myReward', (
      select jsonb_build_object(
        'eligibleSalsicce', reward.eligible_salsicce,
        'conversionRate', reward.conversion_rate,
        'birreAwarded', reward.birre_awarded,
        'salsicceRemainder', reward.salsicce_remainder
      )
      from public.birropoly_rewards reward
      where reward.game_id = p_game_id and reward.user_id = v_user
    ),
    'myInvite', (
      select invite.status from public.game_invitations invite
      where invite.game_id = p_game_id and invite.user_id = v_user
    )
  );
end;
$$;

revoke all on function public.birropoly_get_state(uuid) from public;
grant execute on function public.birropoly_get_state(uuid) to authenticated;

create or replace function public.birropoly_list_my_games()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', game.game_id,
      'title', special.title,
      'status', special.status,
      'phase', game.phase,
      'mode', game.mode,
      'createdAt', game.created_at,
      'players', (select count(*) from public.game_participants p where p.game_id = game.game_id),
      'isCreator', special.creator_id = v_user,
      'myInvite', (select invite.status from public.game_invitations invite
                   where invite.game_id = game.game_id and invite.user_id = v_user),
      'isParticipant', exists (select 1 from public.game_participants p
                               where p.game_id = game.game_id and p.user_id = v_user)
    ) order by game.created_at desc)
    from public.birropoly_games game
    join public.special_games special on special.id = game.game_id
    where special.creator_id = v_user
       or exists (select 1 from public.game_participants p
                  where p.game_id = game.game_id and p.user_id = v_user)
       or exists (select 1 from public.game_invitations i
                  where i.game_id = game.game_id and i.user_id = v_user)
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.birropoly_list_my_games() from public;
grant execute on function public.birropoly_list_my_games() to authenticated;
