/**
 * Database types for the Sqr Supabase schema (migrations 0001–0004).
 * Replace with `supabase gen types typescript --local` once the local stack is running.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string;
          avatar_url: string | null;
          default_currency: string;
          dpdp_consent_version: string | null;
          dpdp_consent_at: string | null;
          is_deleted: boolean;
          created_at: string;
        };
        Insert: {
          id: string;
          display_name: string;
          avatar_url?: string | null;
          default_currency?: string;
          dpdp_consent_version?: string | null;
          dpdp_consent_at?: string | null;
          is_deleted?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string;
          avatar_url?: string | null;
          default_currency?: string;
          dpdp_consent_version?: string | null;
          dpdp_consent_at?: string | null;
          is_deleted?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      payment_handles: {
        Row: {
          id: string;
          profile_id: string;
          rail: Database['public']['Enums']['rail_code'];
          handle_value: string;
          display_label: string | null;
          country_code: string;
          is_default: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          profile_id: string;
          rail: Database['public']['Enums']['rail_code'];
          handle_value: string;
          display_label?: string | null;
          country_code?: string;
          is_default?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          profile_id?: string;
          rail?: Database['public']['Enums']['rail_code'];
          handle_value?: string;
          display_label?: string | null;
          country_code?: string;
          is_default?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      organizations: {
        Row: {
          id: string;
          name: string;
          slug: string;
          plan: Database['public']['Enums']['org_plan'];
          gstin: string | null;
          brand_color: string | null;
          logo_url: string | null;
          require_utr: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          plan?: Database['public']['Enums']['org_plan'];
          gstin?: string | null;
          brand_color?: string | null;
          logo_url?: string | null;
          require_utr?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          plan?: Database['public']['Enums']['org_plan'];
          gstin?: string | null;
          brand_color?: string | null;
          logo_url?: string | null;
          require_utr?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      organization_members: {
        Row: {
          org_id: string;
          profile_id: string;
          role: Database['public']['Enums']['org_role'];
        };
        Insert: {
          org_id: string;
          profile_id: string;
          role: Database['public']['Enums']['org_role'];
        };
        Update: {
          org_id?: string;
          profile_id?: string;
          role?: Database['public']['Enums']['org_role'];
        };
        Relationships: [];
      };
      groups: {
        Row: {
          id: string;
          org_id: string | null;
          name: string;
          type: Database['public']['Enums']['group_type'];
          invite_code: string;
          base_currency: string;
          default_settlement_mode: Database['public']['Enums']['settlement_mode'];
          is_archived: boolean;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          org_id?: string | null;
          name: string;
          type?: Database['public']['Enums']['group_type'];
          invite_code: string;
          base_currency?: string;
          default_settlement_mode?: Database['public']['Enums']['settlement_mode'];
          is_archived?: boolean;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          org_id?: string | null;
          name?: string;
          type?: Database['public']['Enums']['group_type'];
          invite_code?: string;
          base_currency?: string;
          default_settlement_mode?: Database['public']['Enums']['settlement_mode'];
          is_archived?: boolean;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      group_members: {
        Row: {
          id: string;
          group_id: string;
          profile_id: string | null;
          display_name: string;
          status: Database['public']['Enums']['member_status'];
          is_admin: boolean;
          joined_at: string;
          claimed_at: string | null;
        };
        Insert: {
          id?: string;
          group_id: string;
          profile_id?: string | null;
          display_name: string;
          status?: Database['public']['Enums']['member_status'];
          is_admin?: boolean;
          joined_at?: string;
          claimed_at?: string | null;
        };
        Update: {
          id?: string;
          group_id?: string;
          profile_id?: string | null;
          display_name?: string;
          status?: Database['public']['Enums']['member_status'];
          is_admin?: boolean;
          joined_at?: string;
          claimed_at?: string | null;
        };
        Relationships: [];
      };
      expenses: {
        Row: {
          id: string;
          group_id: string;
          title: string;
          notes: string | null;
          amount_minor: number;
          currency: string;
          base_currency: string;
          exchange_rate: number;
          base_amount_minor: number;
          paid_by_member_id: string;
          split_type: Database['public']['Enums']['split_type'];
          category: string | null;
          incurred_at: string;
          created_by: string | null;
          is_deleted: boolean;
          updated_at: string;
        };
        Insert: {
          id?: string;
          group_id: string;
          title: string;
          notes?: string | null;
          amount_minor: number;
          currency?: string;
          base_currency?: string;
          exchange_rate?: number;
          base_amount_minor: number;
          paid_by_member_id: string;
          split_type?: Database['public']['Enums']['split_type'];
          category?: string | null;
          incurred_at?: string;
          created_by?: string | null;
          is_deleted?: boolean;
          updated_at?: string;
        };
        Update: {
          id?: string;
          group_id?: string;
          title?: string;
          notes?: string | null;
          amount_minor?: number;
          currency?: string;
          base_currency?: string;
          exchange_rate?: number;
          base_amount_minor?: number;
          paid_by_member_id?: string;
          split_type?: Database['public']['Enums']['split_type'];
          category?: string | null;
          incurred_at?: string;
          created_by?: string | null;
          is_deleted?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      expense_splits: {
        Row: {
          id: string;
          expense_id: string;
          member_id: string;
          owed_amount_minor: number;
          owed_base_amount_minor: number;
          raw_share: number | null;
        };
        Insert: {
          id?: string;
          expense_id: string;
          member_id: string;
          owed_amount_minor: number;
          owed_base_amount_minor: number;
          raw_share?: number | null;
        };
        Update: {
          id?: string;
          expense_id?: string;
          member_id?: string;
          owed_amount_minor?: number;
          owed_base_amount_minor?: number;
          raw_share?: number | null;
        };
        Relationships: [];
      };
      settlements: {
        Row: {
          id: string;
          group_id: string;
          from_member_id: string;
          to_member_id: string;
          amount_minor: number;
          currency: string;
          exchange_rate: number;
          base_amount_minor: number;
          rail_used: Database['public']['Enums']['rail_code'] | null;
          status: Database['public']['Enums']['settlement_status'];
          utr_reference: string | null;
          note: string | null;
          paid_at: string;
          confirmed_at: string | null;
          dispute_reason: string | null;
        };
        Insert: {
          id?: string;
          group_id: string;
          from_member_id: string;
          to_member_id: string;
          amount_minor: number;
          currency?: string;
          exchange_rate?: number;
          base_amount_minor: number;
          rail_used?: Database['public']['Enums']['rail_code'] | null;
          status?: Database['public']['Enums']['settlement_status'];
          utr_reference?: string | null;
          note?: string | null;
          paid_at?: string;
          confirmed_at?: string | null;
          dispute_reason?: string | null;
        };
        Update: {
          id?: string;
          group_id?: string;
          from_member_id?: string;
          to_member_id?: string;
          amount_minor?: number;
          currency?: string;
          exchange_rate?: number;
          base_amount_minor?: number;
          rail_used?: Database['public']['Enums']['rail_code'] | null;
          status?: Database['public']['Enums']['settlement_status'];
          utr_reference?: string | null;
          note?: string | null;
          paid_at?: string;
          confirmed_at?: string | null;
          dispute_reason?: string | null;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          org_id: string;
          group_id: string | null;
          actor_profile_id: string | null;
          entity_type: string;
          entity_id: string | null;
          action: string;
          payload: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          org_id: string;
          group_id?: string | null;
          actor_profile_id?: string | null;
          entity_type: string;
          entity_id?: string | null;
          action: string;
          payload?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          org_id?: string;
          group_id?: string | null;
          actor_profile_id?: string | null;
          entity_type?: string;
          entity_id?: string | null;
          action?: string;
          payload?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
      consent_logs: {
        Row: {
          id: string;
          profile_id: string;
          policy_version: string;
          purpose: string;
          accepted_at: string;
        };
        Insert: {
          id?: string;
          profile_id: string;
          policy_version: string;
          purpose: string;
          accepted_at?: string;
        };
        Update: {
          id?: string;
          profile_id?: string;
          policy_version?: string;
          purpose?: string;
          accepted_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      join_group_by_code: {
        Args: { p_code: string };
        Returns: Json;
      };
      claim_placeholder_member: {
        Args: { p_member_id: string; p_code: string };
        Returns: Json;
      };
      mark_settlement_paid: {
        Args: {
          p_group_id: string;
          p_from_member_id: string;
          p_to_member_id: string;
          p_amount_minor: number;
          p_currency?: string;
          p_base_amount_minor?: number | null;
          p_rail?: Database['public']['Enums']['rail_code'];
          p_utr_reference?: string | null;
          p_note?: string | null;
        };
        Returns: Database['public']['Tables']['settlements']['Row'];
      };
      resolve_settlement: {
        Args: { p_id: string; p_action: string; p_reason?: string | null };
        Returns: Database['public']['Tables']['settlements']['Row'];
      };
      anonymize_and_delete_account: {
        Args: Record<string, never>;
        Returns: undefined;
      };
      preview_group_invite: {
        Args: { p_code: string };
        Returns: Json;
      };
      edit_expense_with_splits: {
        Args: {
          p_expense_id: string;
          p_title: string;
          p_amount_minor: number;
          p_split_type: Database['public']['Enums']['split_type'];
          p_paid_by_member_id: string;
          p_splits: Json;
        };
        Returns: Database['public']['Tables']['expenses']['Row'];
      };
      create_group: {
        Args: {
          p_name: string;
          p_type?: Database['public']['Enums']['group_type'];
          p_org_id?: string | null;
          p_base_currency?: string;
          p_default_settlement_mode?: Database['public']['Enums']['settlement_mode'];
        };
        Returns: Json;
      };
    };
    Enums: {
      rail_code: 'upi' | 'venmo' | 'cashapp' | 'paypal' | 'sepa_epc' | 'pix' | 'paynow';
      org_plan: 'free' | 'commercial';
      org_role: 'owner' | 'admin' | 'treasurer' | 'auditor' | 'member';
      group_type: 'group' | 'direct';
      member_status: 'active' | 'placeholder' | 'left' | 'deleted';
      split_type: 'equal' | 'exact' | 'percentage' | 'shares';
      settlement_mode: 'simplified' | 'pairwise';
      settlement_status: 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'DISPUTED' | 'CANCELLED';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type PublicTables = Database['public']['Tables'];

export type ProfileRow = PublicTables['profiles']['Row'];
export type PaymentHandleRow = PublicTables['payment_handles']['Row'];
export type OrganizationRow = PublicTables['organizations']['Row'];
export type OrganizationMemberRow = PublicTables['organization_members']['Row'];
export type GroupRow = PublicTables['groups']['Row'];
export type GroupMemberRow = PublicTables['group_members']['Row'];
export type ExpenseRow = PublicTables['expenses']['Row'];
export type ExpenseSplitRow = PublicTables['expense_splits']['Row'];
export type SettlementRow = PublicTables['settlements']['Row'];
export type AuditLogRow = PublicTables['audit_logs']['Row'];
export type ConsentLogRow = PublicTables['consent_logs']['Row'];
