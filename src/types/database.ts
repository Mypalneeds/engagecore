/**
 * Database types for the Phase 1 schema (supabase/migrations).
 * Regenerate after schema changes with:
 *   npx supabase gen types typescript --project-id <ref> --schema public > src/types/database.ts
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type OrgRole = "owner" | "admin" | "marketing_manager" | "reviewer" | "employee";
export type OrgStatus = "active" | "suspended";
export type MemberStatus = "active" | "inactive";
export type CompanySize = "1-10" | "11-50" | "51-200" | "201-500" | "501-1000" | "1000+";

type Timestamps = { created_at: string; updated_at: string };

export type Database = {
  public: {
    Tables: {
      organisations: {
        Row: {
          id: string;
          name: string;
          slug: string;
          business_email: string;
          contact_person: string;
          industry: string | null;
          company_size: CompanySize | null;
          status: OrgStatus;
          time_zone: string;
          reward_currency: string;
          created_by: string | null;
        } & Timestamps;
        Insert: never;
        Update: Partial<{
          name: string;
          business_email: string;
          contact_person: string;
          industry: string | null;
          company_size: CompanySize | null;
          time_zone: string;
          reward_currency: string;
        }>;
        Relationships: [];
      };
      profiles: {
        Row: { id: string; full_name: string; email: string; avatar_url: string | null } & Timestamps;
        Insert: never;
        Update: Partial<{ full_name: string; avatar_url: string | null }>;
        Relationships: [];
      };
      organisation_members: {
        Row: {
          id: string;
          organisation_id: string;
          user_id: string;
          role: OrgRole;
          status: MemberStatus;
        } & Timestamps;
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: "organisation_members_organisation_id_fkey";
            columns: ["organisation_id"];
            isOneToOne: false;
            referencedRelation: "organisations";
            referencedColumns: ["id"];
          },
        ];
      };
      platform_admins: {
        Row: { user_id: string; created_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: number;
          organisation_id: string | null;
          actor_id: string | null;
          action: string;
          entity_type: string | null;
          entity_id: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: {
      org_role: OrgRole;
      org_status: OrgStatus;
      member_status: MemberStatus;
      company_size: CompanySize;
    };
    CompositeTypes: Record<string, never>;
  };
};
