-- Expose the viewer's own Bet result (net Birre for the game) in the games
-- read model, so the results section can show stake and win/loss.

create or replace function public.get_my_games()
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
    select jsonb_agg(
      jsonb_build_object(
        'id', game.id,
        'kind', game.kind,
        'title', game.title,
        'status', game.status,
        'prize', game.prize,
        'options', game.options,
        'closesAt', game.closes_at,
        'closedAt', game.closed_at,
        'winningOption', game.winning_option,
        'refunded', game.refunded,
        'isCreator', game.creator_id = v_user,
        'participants', (
          select count(*) from public.game_participants participant
          where participant.game_id = game.id
        ),
        'participantIds', coalesce((
          select jsonb_agg(participant.user_id order by participant.user_id)
          from public.game_participants participant
          where participant.game_id = game.id
        ), '[]'::jsonb),
        'creatorPlays', exists (
          select 1 from public.game_participants participant
          where participant.game_id = game.id and participant.user_id = v_user
        ),
        'winnerId', (
          select event.user_id
          from public.game_ledger_events event
          where event.game_id = game.id and event.kind = 'wheel_payout'
          order by event.created_at
          limit 1
        ),
        'myInvite', (
          select invite.status from public.game_invitations invite
          where invite.game_id = game.id and invite.user_id = v_user
        ),
        'myRole', case
          when game.kind = 'impostor'
            and (select private.is_active_member()) then
            case when game.impostor_id = v_user then 'impostor' else 'member' end
        end,
        'myBet', (
          select jsonb_build_object(
            'option', bet.option_index,
            'stake', bet.stake
          )
          from public.game_bets bet
          where bet.game_id = game.id and bet.user_id = v_user
        ),
        'myNet', coalesce((
          select sum(transaction.amount)::integer
          from public.point_transactions transaction
          where transaction.user_id = v_user
            and transaction.source_id in (
              select event.id
              from public.game_ledger_events event
              where event.game_id = game.id and event.user_id = v_user
            )
        ), 0),
        'myVote', (
          select vote.target_id
          from public.game_votes vote
          where vote.game_id = game.id and vote.voter_id = v_user
        ),
        'impostorRevealed', game.status = 'finished'
      )
      order by game.created_at desc
    )
    from public.special_games game
    where game.creator_id = v_user
      or exists (
        select 1 from public.game_participants participant
        where participant.game_id = game.id and participant.user_id = v_user
      )
      or exists (
        select 1 from public.game_invitations invite
        where invite.game_id = game.id and invite.user_id = v_user
      )
  ), '[]'::jsonb);
end;
$$;
