export type MemberRole = "creator" | "admin" | "member";
export type MembershipStatus = "active" | "removed";
export type InvitationKind = "individual" | "shared";
export type RsvpStatus = "going" | "maybe" | "cant_go";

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
    };
    Enums: {
      member_role: MemberRole;
      membership_status: MembershipStatus;
      invitation_kind: InvitationKind;
      rsvp_status: RsvpStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
};
