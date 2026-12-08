export type MemberRole = "creator" | "admin" | "member";
export type MembershipStatus = "active" | "removed";
export type InvitationKind = "individual" | "shared";
export type RsvpStatus = "going" | "maybe" | "cant_go";
export type SeasonStatus = "active" | "closed";
export type TeamName = "birre" | "salsicce";
export type TeamWeekStatus = "open" | "finalized";
export type TeamPointReason = "head_to_head" | "within_team" | "correction";
export type DailyActivityKind = "photo" | "poll" | "custom" | "meme";
export type DailyActivityStatus = "open" | "closed";
export type PoolEntryStatus = "active" | "withdrawn";
export type ChallengeForm = "numeric" | "task";
export type ChallengeEvidence = "numeric_result" | "proof";
export type ChallengeReviewStatus = "pending" | "approved" | "rejected";
export type TeamChallengeType = "head_to_head" | "within_team";
export type GameKind =
  | "bet"
  | "wheel"
  | "impostor"
  | "secret_santa"
  | "intesa_vincente"
  | "confessionale";
export type GameStatus =
  | "inviting"
  | "active"
  | "closed"
  | "finished"
  | "cancelled"
  | "voided";
export type GameInviteStatus = "pending" | "accepted" | "declined" | "expired";
export type NotificationCategory = "games" | "events" | "season" | "week";
export type RecapKind = "week" | "season";
export type CronacheStatus = "draft" | "published";
export type CronacheGenerator = "stub" | "ai";
export type MemoryBoardPhotoSource = "upload" | "daily_photo";
export type FortuneOutcome =
  | "double"
  | "jackpot"
  | "plus50"
  | "plus25"
  | "plus10"
  | "minus10"
  | "minus25"
  | "minus50"
  | "half"
  | "bankrupt";
export type PointReason =
  | "daily_photo_correct"
  | "daily_poll_vote"
  | "daily_poll_bonus"
  | "daily_custom_reward"
  | "daily_meme_vote"
  | "streak_bonus"
  | "team_week_reward"
  | "bet_stake"
  | "bet_refund"
  | "bet_payout"
  | "wheel_prize"
  | "wheel_fortune"
  | "impostor_prize"
  | "wheel_reserve"
  | "wheel_refund"
  | "impostor_reserve"
  | "impostor_refund"
  | "secret_santa_prize"
  | "intesa_vincente_prize"
  | "confessionale_prize"
  | "event_checkin"
  | "event_checkin_organizer"
  | "admin_adjustment"
  | "correction";

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string;
          nickname: string | null;
          bio: string | null;
          avatar_path: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name: string;
          nickname?: string | null;
          bio?: string | null;
          avatar_path?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          display_name?: string;
          nickname?: string | null;
          bio?: string | null;
          avatar_path?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      group_settings: {
        Row: {
          id: boolean;
          group_name: string;
          timezone: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          group_name?: string;
          timezone?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          group_name?: string;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      memberships: {
        Row: {
          user_id: string;
          role: MemberRole;
          status: MembershipStatus;
          joined_at: string;
          removed_at: string | null;
          removed_by: string | null;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          role?: MemberRole;
          status?: MembershipStatus;
          joined_at?: string;
          removed_at?: string | null;
          removed_by?: string | null;
          updated_at?: string;
        };
        Update: {
          role?: MemberRole;
          status?: MembershipStatus;
          joined_at?: string;
          removed_at?: string | null;
          removed_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      invitations: {
        Row: {
          id: string;
          kind: InvitationKind;
          email: string | null;
          token_hash: string;
          created_by: string;
          created_at: string;
          redeemed_at: string | null;
          redeemed_by: string | null;
          revoked_at: string | null;
          revoked_by: string | null;
        };
        Insert: {
          id?: string;
          kind: InvitationKind;
          email?: string | null;
          token_hash: string;
          created_by: string;
          created_at?: string;
          redeemed_at?: string | null;
          redeemed_by?: string | null;
          revoked_at?: string | null;
          revoked_by?: string | null;
        };
        Update: {
          redeemed_at?: string | null;
          redeemed_by?: string | null;
          revoked_at?: string | null;
          revoked_by?: string | null;
        };
        Relationships: [];
      };
      invitation_redemptions: {
        Row: {
          id: string;
          invitation_id: string;
          user_id: string;
          redeemed_at: string;
        };
        Insert: {
          id?: string;
          invitation_id: string;
          user_id: string;
          redeemed_at?: string;
        };
        Update: {
          redeemed_at?: string;
        };
        Relationships: [];
      };
      events: {
        Row: {
          id: string;
          organizer_id: string;
          title: string;
          description: string | null;
          location: string | null;
          starts_at: string;
          ends_at: string | null;
          cancelled_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organizer_id?: string;
          title: string;
          description?: string | null;
          location?: string | null;
          starts_at: string;
          ends_at?: string | null;
          cancelled_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          organizer_id?: string;
          title?: string;
          description?: string | null;
          location?: string | null;
          starts_at?: string;
          ends_at?: string | null;
          cancelled_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      event_responses: {
        Row: {
          event_id: string;
          user_id: string;
          status: RsvpStatus;
          responded_at: string;
          updated_at: string;
        };
        Insert: {
          event_id: string;
          user_id?: string;
          status: RsvpStatus;
          responded_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: RsvpStatus;
          updated_at?: string;
        };
        Relationships: [];
      };
      event_checkin_codes: {
        Row: {
          event_id: string;
          code: string;
        };
        Insert: {
          event_id: string;
          code?: string;
        };
        Update: {
          code?: string;
        };
        Relationships: [];
      };
      event_checkins: {
        Row: {
          id: string;
          event_id: string;
          user_id: string;
          checked_in_at: string;
        };
        Insert: {
          id?: string;
          event_id: string;
          user_id?: string;
          checked_in_at?: string;
        };
        Update: {
          event_id?: string;
          user_id?: string;
          checked_in_at?: string;
        };
        Relationships: [];
      };
      seasons: {
        Row: {
          month_start: string;
          month_end: string;
          status: SeasonStatus;
          closed_at: string | null;
          created_at: string;
        };
        Insert: {
          month_start: string;
          month_end: string;
          status?: SeasonStatus;
          closed_at?: string | null;
          created_at?: string;
        };
        Update: {
          status?: SeasonStatus;
          closed_at?: string | null;
        };
        Relationships: [];
      };
      point_transactions: {
        Row: {
          id: string;
          user_id: string;
          amount: number;
          reason: PointReason;
          source_id: string | null;
          season_month: string;
          note: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          amount: number;
          reason: PointReason;
          source_id?: string | null;
          season_month?: string;
          note?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          amount?: number;
          reason?: PointReason;
          source_id?: string | null;
          season_month?: string;
          note?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      daily_wheel_spins: {
        Row: {
          id: string;
          user_id: string;
          spun_at: string;
          outcome: FortuneOutcome;
          probability: number;
          balance_before: number;
          balance_after: number;
          delta: number;
          roll: number;
          next_spin_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          spun_at?: string;
          outcome: FortuneOutcome;
          probability: number;
          balance_before: number;
          balance_after: number;
          delta: number;
          roll: number;
          next_spin_at: string;
        };
        Update: {
          spun_at?: string;
          outcome?: FortuneOutcome;
          probability?: number;
          balance_before?: number;
          balance_after?: number;
          delta?: number;
          roll?: number;
          next_spin_at?: string;
        };
        Relationships: [];
      };
      season_badges: {
        Row: {
          season_month: string;
          user_id: string;
          position: number;
          score: number;
          created_at: string;
        };
        Insert: {
          season_month: string;
          user_id: string;
          position: number;
          score: number;
          created_at?: string;
        };
        Update: {
          season_month?: string;
          user_id?: string;
          position?: number;
          score?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      team_weeks: {
        Row: {
          id: string;
          starts_at: string;
          ends_at: string;
          status: TeamWeekStatus;
          finalized_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          starts_at: string;
          ends_at: string;
          status?: TeamWeekStatus;
          finalized_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          starts_at?: string;
          ends_at?: string;
          status?: TeamWeekStatus;
          finalized_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      team_assignments: {
        Row: {
          team_week_id: string;
          user_id: string;
          team: TeamName;
          assigned_at: string;
        };
        Insert: {
          team_week_id: string;
          user_id: string;
          team: TeamName;
          assigned_at?: string;
        };
        Update: {
          team_week_id?: string;
          user_id?: string;
          team?: TeamName;
          assigned_at?: string;
        };
        Relationships: [];
      };
      team_score_transactions: {
        Row: {
          id: string;
          team_week_id: string;
          team: TeamName;
          points: number;
          reason: TeamPointReason;
          source_id: string | null;
          note: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          team_week_id: string;
          team: TeamName;
          points: number;
          reason: TeamPointReason;
          source_id?: string | null;
          note?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          team_week_id?: string;
          team?: TeamName;
          points?: number;
          reason?: TeamPointReason;
          source_id?: string | null;
          note?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      daily_pool_entries: {
        Row: {
          id: string;
          kind: DailyActivityKind;
          created_by: string;
          title: string;
          options: string[] | null;
          photo_path: string | null;
          meme_path: string | null;
          answer_month: number | null;
          answer_year: number | null;
          answer_day: number | null;
          challenge_form: ChallengeForm | null;
          challenge_evidence: ChallengeEvidence | null;
          challenge_objective: string | null;
          challenge_unit: string | null;
          challenge_target: number | null;
          challenge_reward: number | null;
          status: PoolEntryStatus;
          drawn_cycle: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          kind: DailyActivityKind;
          created_by?: string;
          title: string;
          options?: string[] | null;
          photo_path?: string | null;
          meme_path?: string | null;
          answer_month?: number | null;
          answer_year?: number | null;
          answer_day?: number | null;
          challenge_form?: ChallengeForm | null;
          challenge_evidence?: ChallengeEvidence | null;
          challenge_objective?: string | null;
          challenge_unit?: string | null;
          challenge_target?: number | null;
          challenge_reward?: number | null;
          status?: PoolEntryStatus;
          drawn_cycle?: number | null;
          created_at?: string;
        };
        Update: {
          title?: string;
          options?: string[] | null;
          photo_path?: string | null;
          meme_path?: string | null;
          status?: PoolEntryStatus;
          drawn_cycle?: number | null;
        };
        Relationships: [];
      };
      daily_pool_state: {
        Row: {
          kind: DailyActivityKind;
          cycle: number;
        };
        Insert: {
          kind: DailyActivityKind;
          cycle?: number;
        };
        Update: {
          cycle?: number;
        };
        Relationships: [];
      };
      daily_activities: {
        Row: {
          id: string;
          activity_date: string;
          kind: DailyActivityKind;
          pool_entry_id: string;
          title: string;
          options: string[] | null;
          photo_path: string | null;
          answer_month: number | null;
          answer_year: number | null;
          answer_day: number | null;
          challenge_form: ChallengeForm | null;
          challenge_evidence: ChallengeEvidence | null;
          challenge_objective: string | null;
          challenge_unit: string | null;
          challenge_target: number | null;
          challenge_reward: number | null;
          status: DailyActivityStatus;
          opens_at: string;
          closes_at: string;
          eligible_member_count: number;
          closed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          activity_date: string;
          kind: DailyActivityKind;
          pool_entry_id: string;
          title: string;
          options?: string[] | null;
          photo_path?: string | null;
          answer_month?: number | null;
          answer_year?: number | null;
          answer_day?: number | null;
          challenge_form?: ChallengeForm | null;
          challenge_evidence?: ChallengeEvidence | null;
          challenge_objective?: string | null;
          challenge_unit?: string | null;
          challenge_target?: number | null;
          challenge_reward?: number | null;
          status?: DailyActivityStatus;
          opens_at: string;
          closes_at: string;
          eligible_member_count?: number;
          closed_at?: string | null;
          created_at?: string;
        };
        Update: {
          status?: DailyActivityStatus;
          closed_at?: string | null;
          photo_path?: string | null;
        };
        Relationships: [];
      };
      daily_participations: {
        Row: {
          activity_id: string;
          user_id: string;
          option_index: number | null;
          guess_month: number | null;
          guess_year: number | null;
          submitted_value: number | null;
          submission_note: string | null;
          proof_path: string | null;
          review_status: ChallengeReviewStatus | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          review_note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          activity_id: string;
          user_id?: string;
          option_index?: number | null;
          guess_month?: number | null;
          guess_year?: number | null;
          submitted_value?: number | null;
          submission_note?: string | null;
          proof_path?: string | null;
          review_status?: ChallengeReviewStatus | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          option_index?: number | null;
          submitted_value?: number | null;
          submission_note?: string | null;
          proof_path?: string | null;
          review_status?: ChallengeReviewStatus | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_note?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      daily_memes: {
        Row: {
          id: string;
          activity_id: string;
          user_id: string;
          object_path: string | null;
          top_text: string | null;
          bottom_text: string | null;
          captions: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          activity_id: string;
          user_id?: string;
          object_path?: string | null;
          top_text?: string | null;
          bottom_text?: string | null;
          captions?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          object_path?: string | null;
          top_text?: string | null;
          bottom_text?: string | null;
          captions?: Json | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      daily_meme_votes: {
        Row: {
          activity_id: string;
          voter_id: string;
          meme_id: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          activity_id: string;
          voter_id?: string;
          meme_id: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          meme_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      team_challenge_entries: {
        Row: {
          id: string;
          kind: TeamChallengeType;
          created_by: string;
          objective: string;
          form: ChallengeForm;
          evidence: ChallengeEvidence;
          unit: string | null;
          target: number | null;
          require_all_members: boolean;
          status: PoolEntryStatus;
          drawn_cycle: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          kind: TeamChallengeType;
          created_by?: string;
          objective: string;
          form: ChallengeForm;
          evidence: ChallengeEvidence;
          unit?: string | null;
          target?: number | null;
          require_all_members?: boolean;
          status?: PoolEntryStatus;
          drawn_cycle?: number | null;
          created_at?: string;
        };
        Update: {
          objective?: string;
          status?: PoolEntryStatus;
          drawn_cycle?: number | null;
        };
        Relationships: [];
      };
      team_challenge_state: {
        Row: { kind: TeamChallengeType; cycle: number };
        Insert: { kind: TeamChallengeType; cycle?: number };
        Update: { cycle?: number };
        Relationships: [];
      };
      team_week_challenges: {
        Row: {
          team_week_id: string;
          kind: TeamChallengeType;
          pool_entry_id: string;
          objective: string;
          form: ChallengeForm;
          evidence: ChallengeEvidence;
          unit: string | null;
          target: number | null;
          require_all_members: boolean;
        };
        Insert: {
          team_week_id: string;
          kind: TeamChallengeType;
          pool_entry_id: string;
          objective: string;
          form: ChallengeForm;
          evidence: ChallengeEvidence;
          unit?: string | null;
          target?: number | null;
          require_all_members?: boolean;
        };
        Update: { objective?: string };
        Relationships: [];
      };
      team_challenge_submissions: {
        Row: {
          team_week_id: string;
          kind: TeamChallengeType;
          team: TeamName;
          submitted_by: string | null;
          result_value: number | null;
          note: string | null;
          proof_path: string | null;
          review_status: ChallengeReviewStatus;
          reviewed_by: string | null;
          reviewed_at: string | null;
          review_note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          team_week_id: string;
          kind: TeamChallengeType;
          team: TeamName;
          submitted_by?: string | null;
          result_value?: number | null;
          note?: string | null;
          proof_path?: string | null;
          review_status: ChallengeReviewStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          result_value?: number | null;
          note?: string | null;
          proof_path?: string | null;
          review_status?: ChallengeReviewStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_note?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      special_games: {
        Row: {
          id: string;
          kind: GameKind;
          creator_id: string;
          title: string;
          status: GameStatus;
          prize: number | null;
          options: string[] | null;
          closes_at: string | null;
          closed_at: string | null;
          resolved_at: string | null;
          winning_option: number | null;
          refunded: boolean;
          impostor_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          kind: GameKind;
          creator_id?: string;
          title: string;
          status?: GameStatus;
          prize?: number | null;
          options?: string[] | null;
          closes_at?: string | null;
          closed_at?: string | null;
          resolved_at?: string | null;
          winning_option?: number | null;
          refunded?: boolean;
          impostor_id?: string | null;
          created_at?: string;
        };
        Update: {
          status?: GameStatus;
          closed_at?: string | null;
          resolved_at?: string | null;
          winning_option?: number | null;
          refunded?: boolean;
          impostor_id?: string | null;
        };
        Relationships: [];
      };
      game_invitations: {
        Row: {
          game_id: string;
          user_id: string;
          status: GameInviteStatus;
          created_at: string;
          expires_at: string;
          responded_at: string | null;
        };
        Insert: {
          game_id: string;
          user_id: string;
          status?: GameInviteStatus;
          created_at?: string;
          expires_at?: string;
          responded_at?: string | null;
        };
        Update: { status?: GameInviteStatus; responded_at?: string | null };
        Relationships: [];
      };
      game_participants: {
        Row: { game_id: string; user_id: string; joined_at: string };
        Insert: { game_id: string; user_id: string; joined_at?: string };
        Update: Record<PropertyKey, never>;
        Relationships: [];
      };
      game_bets: {
        Row: {
          game_id: string;
          user_id: string;
          option_index: number;
          stake: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          game_id: string;
          user_id: string;
          option_index: number;
          stake: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: { option_index?: number; stake?: number; updated_at?: string };
        Relationships: [];
      };
      game_votes: {
        Row: {
          game_id: string;
          voter_id: string;
          target_id: string;
          created_at: string;
        };
        Insert: {
          game_id: string;
          voter_id: string;
          target_id: string;
          created_at?: string;
        };
        Update: { target_id?: string; created_at?: string };
        Relationships: [];
      };
      game_santa_assignments: {
        Row: {
          game_id: string;
          giver_id: string;
          recipient_id: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          game_id: string;
          giver_id: string;
          recipient_id: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: { recipient_id?: string; updated_at?: string };
        Relationships: [];
      };
      game_santa_guesses: {
        Row: {
          game_id: string;
          guesser_id: string;
          target_id: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          game_id: string;
          guesser_id: string;
          target_id: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: { target_id?: string; updated_at?: string };
        Relationships: [];
      };
      confession_games: {
        Row: {
          id: string;
          author_id: string;
          text: string;
          status: string;
          created_at: string;
          closes_at: string;
          closed_at: string | null;
        };
        Insert: {
          id?: string;
          author_id: string;
          text: string;
          status?: string;
          created_at?: string;
          closes_at: string;
          closed_at?: string | null;
        };
        Update: { text?: string; status?: string; closes_at?: string; closed_at?: string | null };
        Relationships: [];
      };
      confession_guesses: {
        Row: {
          id: string;
          game_id: string;
          guesser_id: string;
          target_id: string;
          is_correct: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          game_id: string;
          guesser_id: string;
          target_id: string;
          is_correct: boolean;
          created_at?: string;
        };
        Update: { target_id?: string; is_correct?: boolean };
        Relationships: [];
      };
      intesa_words: {
        Row: { id: number; word: string };
        Insert: { id?: number; word: string };
        Update: { word?: string };
        Relationships: [];
      };
      game_intesa_state: {
        Row: {
          game_id: string;
          current_round: number;
          state_version: number;
          finished: boolean;
          updated_at: string;
        };
        Insert: {
          game_id: string;
          current_round?: number;
          state_version?: number;
          finished?: boolean;
          updated_at?: string;
        };
        Update: {
          current_round?: number;
          state_version?: number;
          finished?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      game_intesa_rounds: {
        Row: {
          game_id: string;
          round_no: number;
          guesser_id: string;
          word: string;
          started_at: string | null;
          ends_at: string | null;
          outcome: "correct" | "wrong" | "pass" | "timeout" | null;
          points: number;
          resolved_at: string | null;
        };
        Insert: {
          game_id: string;
          round_no: number;
          guesser_id: string;
          word: string;
          started_at?: string | null;
          ends_at?: string | null;
          outcome?: "correct" | "wrong" | "pass" | "timeout" | null;
          points?: number;
          resolved_at?: string | null;
        };
        Update: {
          started_at?: string | null;
          ends_at?: string | null;
          outcome?: "correct" | "wrong" | "pass" | "timeout" | null;
          points?: number;
          resolved_at?: string | null;
        };
        Relationships: [];
      };
      game_ledger_events: {
        Row: {
          id: string;
          game_id: string;
          user_id: string;
          kind: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          game_id: string;
          user_id: string;
          kind: string;
          created_at?: string;
        };
        Update: Record<PropertyKey, never>;
        Relationships: [];
      };
      team_challenge_contributions: {
        Row: {
          id: string;
          team_week_id: string;
          team: TeamName;
          user_id: string;
          value: number;
          note: string | null;
          proof_path: string | null;
          review_status: ChallengeReviewStatus;
          reviewed_by: string | null;
          reviewed_at: string | null;
          review_note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          team_week_id: string;
          team: TeamName;
          user_id: string;
          value: number;
          note?: string | null;
          proof_path?: string | null;
          review_status?: ChallengeReviewStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          review_status?: ChallengeReviewStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_note?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      notification_preferences: {
        Row: {
          user_id: string;
          games: boolean;
          events: boolean;
          season: boolean;
          week: boolean;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          games?: boolean;
          events?: boolean;
          season?: boolean;
          week?: boolean;
          updated_at?: string;
        };
        Update: {
          games?: boolean;
          events?: boolean;
          season?: boolean;
          week?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          created_at?: string;
        };
        Update: {
          endpoint?: string;
          p256dh?: string;
          auth?: string;
        };
        Relationships: [];
      };
      notification_queue: {
        Row: {
          id: number;
          user_id: string;
          category: NotificationCategory;
          title: string;
          body: string;
          url: string;
          source_key: string;
          attempts: number;
          claimed_at: string | null;
          sent_at: string | null;
          last_error: string | null;
          created_at: string;
        };
        Insert: {
          id?: number;
          user_id: string;
          category: NotificationCategory;
          title: string;
          body: string;
          url: string;
          source_key: string;
          attempts?: number;
          claimed_at?: string | null;
          sent_at?: string | null;
          last_error?: string | null;
          created_at?: string;
        };
        Update: {
          attempts?: number;
          claimed_at?: string | null;
          sent_at?: string | null;
          last_error?: string | null;
        };
        Relationships: [];
      };
      push_delivery_config: {
        Row: {
          id: boolean;
          origin: string;
          secret: string;
          enabled: boolean;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          origin: string;
          secret: string;
          enabled?: boolean;
          updated_at?: string;
        };
        Update: {
          origin?: string;
          secret?: string;
          enabled?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      section_reads: {
        Row: {
          user_id: string;
          section: string;
          read_at: string;
        };
        Insert: {
          user_id: string;
          section: string;
          read_at?: string;
        };
        Update: {
          read_at?: string;
        };
        Relationships: [];
      };
      recap_views: {
        Row: {
          user_id: string;
          kind: string;
          period_key: string;
          viewed_at: string;
        };
        Insert: {
          user_id: string;
          kind: string;
          period_key: string;
          viewed_at?: string;
        };
        Update: {
          viewed_at?: string;
        };
        Relationships: [];
      };
      cronache: {
        Row: {
          week_start: string;
          status: CronacheStatus;
          generator: CronacheGenerator;
          content: string;
          model: string | null;
          prompt_version: string;
          generated_at: string;
          published_at: string | null;
          published_by: string | null;
        };
        Insert: {
          week_start: string;
          status?: CronacheStatus;
          generator?: CronacheGenerator;
          content: string;
          model?: string | null;
          prompt_version?: string;
          generated_at?: string;
          published_at?: string | null;
          published_by?: string | null;
        };
        Update: {
          status?: CronacheStatus;
          generator?: CronacheGenerator;
          content?: string;
          model?: string | null;
          prompt_version?: string;
          generated_at?: string;
          published_at?: string | null;
          published_by?: string | null;
        };
        Relationships: [];
      };
      cronache_delivery_config: {
        Row: {
          id: boolean;
          origin: string;
          secret: string;
          enabled: boolean;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          origin: string;
          secret: string;
          enabled?: boolean;
          updated_at?: string;
        };
        Update: {
          origin?: string;
          secret?: string;
          enabled?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      memory_board_photos: {
        Row: {
          id: string;
          object_path: string;
          source: MemoryBoardPhotoSource;
          source_activity_id: string | null;
          uploader_id: string | null;
          caption: string;
          taken_month: number;
          taken_year: number;
          taken_date: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          object_path: string;
          source: MemoryBoardPhotoSource;
          source_activity_id?: string | null;
          uploader_id?: string | null;
          caption?: string;
          taken_month: number;
          taken_year: number;
          taken_date?: string | null;
          created_at?: string;
        };
        Update: {
          object_path?: string;
          source?: MemoryBoardPhotoSource;
          source_activity_id?: string | null;
          uploader_id?: string | null;
          caption?: string;
          taken_month?: number;
          taken_year?: number;
        };
        Relationships: [];
      };
      admin_role_requests: {
        Row: {
          requester_id: string;
          note: string | null;
          status: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          requester_id: string;
          note?: string | null;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          note?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      complete_onboarding: {
        Args: {
          p_invitation_token: string;
          p_display_name: string;
          p_bio?: string | null;
        };
        Returns: string;
      };
      create_individual_invitation: {
        Args: { p_email: string };
        Returns: string;
      };
      create_shared_invitation: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      revoke_invitation: {
        Args: { p_invitation_id: string };
        Returns: undefined;
      };
      set_member_role: {
        Args: { p_user_id: string; p_role: MemberRole };
        Returns: undefined;
      };
      submit_admin_role_request: {
        Args: { p_note?: string | null };
        Returns: undefined;
      };
      dismiss_admin_role_request: {
        Args: { p_requester_id: string };
        Returns: undefined;
      };
      remove_member: {
        Args: { p_user_id: string };
        Returns: undefined;
      };
      bootstrap_creator: {
        Args: {
          p_user_id: string;
          p_display_name: string;
          p_bio?: string | null;
        };
        Returns: undefined;
      };
      cancel_event: {
        Args: { p_event_id: string };
        Returns: undefined;
      };
      set_creator_plays: {
        Args: { p_game_id: string; p_plays: boolean };
        Returns: undefined;
      };
      claim_push_notifications: {
        Args: { p_limit?: number };
        Returns: {
          id: number;
          endpoint: string;
          p256dh: string;
          auth: string;
          title: string;
          body: string;
          url: string;
        }[];
      };
      finish_push_notification: {
        Args: {
          p_id: number;
          p_delivered: boolean;
          p_invalid_subscription?: boolean;
          p_error?: string | null;
        };
        Returns: undefined;
      };
      ensure_current_team_week: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      process_due_team_weeks: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      close_due_seasons: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      get_monthly_leaderboard: {
        Args: { p_month?: string | null };
        Returns: {
          user_id: string;
          display_name: string;
          score: number;
          position: number;
          is_viewer: boolean;
        }[];
      };
      get_all_time_leaderboard: {
        Args: Record<PropertyKey, never>;
        Returns: {
          user_id: string;
          display_name: string;
          score: number;
          position: number;
          is_viewer: boolean;
        }[];
      };
      get_event_checkin_code: {
        Args: { p_event_id: string };
        Returns: Json;
      };
      check_in_to_event: {
        Args: { p_event_id: string; p_code: string };
        Returns: Json;
      };
      adjust_member_birre: {
        Args: { p_user_id: string; p_amount: number; p_note?: string | null };
        Returns: Json;
      };
      ensure_daily_activity: {
        Args: Record<PropertyKey, never>;
        Returns: string | null;
      };
      get_daily_activity: {
        Args: { p_date?: string | null };
        Returns: Json | null;
      };
      submit_meme_template: {
        Args: { p_title: string; p_object_path: string };
        Returns: string;
      };
      get_meme_template_path: {
        Args: { p_activity_id: string };
        Returns: string | null;
      };
      submit_daily_meme: {
        Args: {
          p_activity_id: string;
          p_object_path: string;
          p_top_text?: string | null;
          p_bottom_text?: string | null;
          p_captions?: Json | null;
        };
        Returns: undefined;
      };
      vote_daily_meme: {
        Args: { p_activity_id: string; p_meme_id: string };
        Returns: undefined;
      };
      list_expired_meme_submissions: {
        Args: Record<PropertyKey, never>;
        Returns: { object_path: string }[];
      };
      mark_meme_submissions_deleted: {
        Args: { p_paths: string[] };
        Returns: undefined;
      };
      vote_daily_poll: {
        Args: { p_activity_id: string; p_option_index: number };
        Returns: Json | null;
      };
      submit_poll: {
        Args: { p_question: string; p_options: string[] };
        Returns: string;
      };
      submit_photo: {
        Args: {
          p_path: string;
          p_month: number;
          p_year: number;
          p_day?: number | null;
        };
        Returns: string;
      };
      add_memory_board_photo: {
        Args: {
          p_object_path: string;
          p_caption: string;
          p_taken_month: number;
          p_taken_year: number;
          p_taken_day?: number | null;
        };
        Returns: string;
      };
      guess_daily_photo: {
        Args: { p_activity_id: string; p_month: number; p_year: number };
        Returns: Json | null;
      };
      list_expired_daily_photos: {
        Args: Record<PropertyKey, never>;
        Returns: { photo_path: string }[];
      };
      mark_daily_photos_deleted: {
        Args: { p_paths: string[] };
        Returns: undefined;
      };
      submit_custom_challenge: {
        Args: {
          p_form: ChallengeForm;
          p_evidence: ChallengeEvidence;
          p_objective: string;
          p_unit?: string | null;
          p_target?: number | null;
          p_reward: number;
        };
        Returns: string;
      };
      submit_daily_challenge: {
        Args: {
          p_activity_id: string;
          p_value?: number | null;
          p_note?: string | null;
          p_proof_path?: string | null;
        };
        Returns: Json | null;
      };
      review_daily_challenge: {
        Args: {
          p_activity_id: string;
          p_user_id: string;
          p_approved: boolean;
          p_note?: string | null;
        };
        Returns: undefined;
      };
      list_pending_challenge_reviews: {
        Args: Record<PropertyKey, never>;
        Returns: {
          activity_id: string;
          user_id: string;
          display_name: string;
          activity_date: string;
          objective: string;
          reward: number;
          form: ChallengeForm;
          evidence: ChallengeEvidence;
          unit: string | null;
          target: number | null;
          submitted_value: number | null;
          submission_note: string | null;
          proof_path: string | null;
          submitted_at: string;
        }[];
      };
      list_expired_challenge_proof: {
        Args: Record<PropertyKey, never>;
        Returns: { proof_path: string }[];
      };
      mark_challenge_proof_deleted: {
        Args: { p_paths: string[] };
        Returns: undefined;
      };
      submit_team_challenge: {
        Args: {
          p_kind: TeamChallengeType;
          p_objective: string;
          p_form: ChallengeForm;
          p_evidence: ChallengeEvidence;
          p_unit?: string | null;
          p_target?: number | null;
          p_require_all_members?: boolean | null;
        };
        Returns: string;
      };
      submit_team_result: {
        Args: {
          p_team_week_id: string;
          p_kind: TeamChallengeType;
          p_result_value?: number | null;
          p_note?: string | null;
          p_proof_path?: string | null;
        };
        Returns: undefined;
      };
      list_team_challenge_reviews: {
        Args: Record<PropertyKey, never>;
        Returns: {
          team_week_id: string;
          kind: TeamChallengeType;
          team: TeamName;
          display_name: string;
          objective: string;
          evidence: ChallengeEvidence;
          unit: string | null;
          target: number | null;
          require_all_members: boolean;
          result_value: number | null;
          note: string | null;
          proof_path: string | null;
          submitted_at: string;
          week_ends_at: string;
        }[];
      };
      review_team_challenge: {
        Args: {
          p_team_week_id: string;
          p_kind: TeamChallengeType;
          p_team: TeamName;
          p_approved: boolean;
          p_note?: string | null;
        };
        Returns: undefined;
      };
      list_expired_team_proof: {
        Args: Record<PropertyKey, never>;
        Returns: { proof_path: string }[];
      };
      mark_team_proof_deleted: {
        Args: { p_paths: string[] };
        Returns: undefined;
      };
      create_bet: {
        Args: {
          p_title: string;
          p_options: string[];
          p_closes_at: string;
          p_invitees?: string[];
          p_creator_plays?: boolean;
        };
        Returns: string;
      };
      create_wheel: {
        Args: {
          p_title: string;
          p_prize: number;
          p_invitees?: string[];
          p_creator_plays?: boolean;
        };
        Returns: string;
      };
      create_impostor: {
        Args: {
          p_title: string;
          p_prize: number;
          p_invitees?: string[];
          p_creator_plays?: boolean;
        };
        Returns: string;
      };
      create_secret_santa: {
        Args: {
          p_title: string;
          p_invitees?: string[];
          p_creator_plays?: boolean;
        };
        Returns: string;
      };
      create_intesa_vincente: {
        Args: {
          p_title: string;
          p_prize: number;
          p_invitees?: string[];
          p_creator_plays?: boolean;
        };
        Returns: string;
      };
      submit_intesa_result: {
        Args: { p_game_id: string; p_outcome: string };
        Returns: undefined;
      };
      get_my_intesa_state: { Args: { p_game_id: string }; Returns: Json };
      get_intesa_reveal: { Args: { p_game_id: string }; Returns: Json };
      register_santa_assignment: {
        Args: { p_game_id: string; p_recipient: string };
        Returns: undefined;
      };
      place_santa_guess: {
        Args: { p_game_id: string; p_target: string };
        Returns: undefined;
      };
      close_secret_santa: { Args: { p_game_id: string }; Returns: undefined };
      get_santa_reveal: { Args: { p_game_id: string }; Returns: Json };
      create_confession: { Args: { p_text: string }; Returns: string };
      submit_confession_guess: {
        Args: { p_game_id: string; p_target: string };
        Returns: Json;
      };
      close_confession: { Args: { p_game_id: string }; Returns: undefined };
      invite_to_game: { Args: { p_game_id: string; p_user: string }; Returns: undefined };
      respond_game_invite: {
        Args: { p_game_id: string; p_accept: boolean };
        Returns: undefined;
      };
      remove_game_invite: {
        Args: { p_game_id: string; p_user: string };
        Returns: undefined;
      };
      start_game: { Args: { p_game_id: string }; Returns: undefined };
      cancel_game: { Args: { p_game_id: string }; Returns: undefined };
      void_game: { Args: { p_game_id: string }; Returns: undefined };
      get_bet_odds: {
        Args: { p_game_id: string };
        Returns: {
          option_index: number;
          label: string;
          bettors: number;
          stake: number;
          share: number;
        }[];
      };
      place_bet: {
        Args: { p_game_id: string; p_option: number; p_stake: number };
        Returns: undefined;
      };
      close_bet: { Args: { p_game_id: string }; Returns: undefined };
      record_bet_outcome: {
        Args: { p_game_id: string; p_option: number | null; p_refund: boolean };
        Returns: undefined;
      };
      draw_wheel: { Args: { p_game_id: string }; Returns: string };
      cast_impostor_vote: {
        Args: { p_game_id: string; p_target: string };
        Returns: undefined;
      };
      close_impostor: { Args: { p_game_id: string }; Returns: undefined };
      get_my_games: { Args: Record<PropertyKey, never>; Returns: Json };
      get_impostor_reveal: { Args: { p_game_id: string }; Returns: Json };
      sweep_games: { Args: Record<PropertyKey, never>; Returns: undefined };
      run_due_maintenance: { Args: Record<PropertyKey, never>; Returns: undefined };
      list_started_games: {
        Args: Record<PropertyKey, never>;
        Returns: {
          game_id: string;
          title: string;
          kind: GameKind;
          status: GameStatus;
          creator_id: string;
          participants: number;
        }[];
      };
      submit_team_contribution: {
        Args: {
          p_team_week_id: string;
          p_value: number;
          p_note?: string | null;
          p_proof_path?: string | null;
        };
        Returns: undefined;
      };
      list_team_contribution_reviews: {
        Args: Record<PropertyKey, never>;
        Returns: {
          contribution_id: string;
          team_week_id: string;
          team: TeamName;
          display_name: string;
          value: number;
          note: string | null;
          proof_path: string | null;
          created_at: string;
          week_ends_at: string;
        }[];
      };
      review_team_contribution: {
        Args: { p_contribution_id: string; p_approved: boolean; p_note?: string | null };
        Returns: undefined;
      };
      get_team_progress: {
        Args: { p_team_week_id: string };
        Returns: Json;
      };
      edit_daily_pool_entry: {
        Args: {
          p_entry_id: string;
          p_title: string;
          p_options?: string[] | null;
          p_objective?: string | null;
          p_unit?: string | null;
          p_target?: number | null;
          p_reward?: number | null;
        };
        Returns: undefined;
      };
      withdraw_daily_pool_entry: { Args: { p_entry_id: string }; Returns: undefined };
      admin_withdraw_daily_pool_entry: { Args: { p_entry_id: string }; Returns: undefined };
      edit_team_pool_entry: {
        Args: {
          p_entry_id: string;
          p_objective: string;
          p_unit?: string | null;
          p_target?: number | null;
          p_require_all_members?: boolean | null;
        };
        Returns: undefined;
      };
      withdraw_team_pool_entry: { Args: { p_entry_id: string }; Returns: undefined };
      admin_withdraw_team_pool_entry: { Args: { p_entry_id: string }; Returns: undefined };
      list_admin_pool_entries: {
        Args: Record<PropertyKey, never>;
        Returns: {
          source: string;
          entry_id: string;
          kind: string;
          label: string;
          author: string;
          status: PoolEntryStatus;
          drawn_cycle: number | null;
          created_at: string;
        }[];
      };
      get_member_profile: {
        Args: { p_user_id: string };
        Returns: Json;
      };
      get_member_ledger: {
        Args: { p_user_id: string; p_limit?: number };
        Returns: Json;
      };
      spin_daily_wheel: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      generate_cronache_draft: {
        Args: { p_week_start: string };
        Returns: undefined;
      };
      save_cronache_draft: {
        Args: {
          p_week_start: string;
          p_content: string;
          p_generator: string;
          p_model: string;
          p_prompt_version: string;
        };
        Returns: undefined;
      };
      save_cronache_draft_trusted: {
        Args: {
          p_week_start: string;
          p_content: string;
          p_generator: string;
          p_model: string;
          p_prompt_version: string;
        };
        Returns: undefined;
      };
      update_cronache_draft_content: {
        Args: { p_week_start: string; p_content: string };
        Returns: undefined;
      };
      publish_cronache: {
        Args: { p_week_start: string };
        Returns: undefined;
      };
      discard_cronache: {
        Args: { p_week_start: string };
        Returns: undefined;
      };
      remove_demo_cronache: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
    };
    Enums: {
      member_role: MemberRole;
      membership_status: MembershipStatus;
      invitation_kind: InvitationKind;
      rsvp_status: RsvpStatus;
      season_status: SeasonStatus;
      team_name: TeamName;
      team_week_status: TeamWeekStatus;
      team_point_reason: TeamPointReason;
      point_reason: PointReason;
      daily_activity_kind: DailyActivityKind;
      daily_activity_status: DailyActivityStatus;
      memory_board_photo_source: MemoryBoardPhotoSource;
      pool_entry_status: PoolEntryStatus;
      challenge_form: ChallengeForm;
      challenge_evidence: ChallengeEvidence;
      challenge_review_status: ChallengeReviewStatus;
      team_challenge_type: TeamChallengeType;
      game_kind: GameKind;
      game_status: GameStatus;
      game_invite_status: GameInviteStatus;
      fortune_outcome: FortuneOutcome;
      notification_category: NotificationCategory;
    };
    CompositeTypes: { [_ in never]: never };
  };
};
