export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          after: Json | null
          before: Json | null
          created_at: string
          id: number
          ip: unknown
          subject_id: string | null
          subject_type: string | null
          user_agent: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: number
          ip?: unknown
          subject_id?: string | null
          subject_type?: string | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: number
          ip?: unknown
          subject_id?: string | null
          subject_type?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      availability_exceptions: {
        Row: {
          ends_at: string | null
          id: string
          is_unavailable: boolean
          on_date: string
          reason: string | null
          scholar_id: string
          starts_at: string | null
        }
        Insert: {
          ends_at?: string | null
          id?: string
          is_unavailable?: boolean
          on_date: string
          reason?: string | null
          scholar_id: string
          starts_at?: string | null
        }
        Update: {
          ends_at?: string | null
          id?: string
          is_unavailable?: boolean
          on_date?: string
          reason?: string | null
          scholar_id?: string
          starts_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "availability_exceptions_scholar_id_fkey"
            columns: ["scholar_id"]
            isOneToOne: false
            referencedRelation: "scholars"
            referencedColumns: ["id"]
          },
        ]
      }
      availability_rules: {
        Row: {
          ends_at: string
          id: string
          is_active: boolean
          mode: Database["public"]["Enums"]["teaching_mode"]
          scholar_id: string
          starts_at: string
          timezone: string
          weekday: number
        }
        Insert: {
          ends_at: string
          id?: string
          is_active?: boolean
          mode?: Database["public"]["Enums"]["teaching_mode"]
          scholar_id: string
          starts_at: string
          timezone?: string
          weekday: number
        }
        Update: {
          ends_at?: string
          id?: string
          is_active?: boolean
          mode?: Database["public"]["Enums"]["teaching_mode"]
          scholar_id?: string
          starts_at?: string
          timezone?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "availability_rules_scholar_id_fkey"
            columns: ["scholar_id"]
            isOneToOne: false
            referencedRelation: "scholars"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_events: {
        Row: {
          actor_id: string | null
          booking_id: string
          created_at: string
          from_status: Database["public"]["Enums"]["booking_status"] | null
          id: number
          note: string | null
          to_status: Database["public"]["Enums"]["booking_status"]
        }
        Insert: {
          actor_id?: string | null
          booking_id: string
          created_at?: string
          from_status?: Database["public"]["Enums"]["booking_status"] | null
          id?: number
          note?: string | null
          to_status: Database["public"]["Enums"]["booking_status"]
        }
        Update: {
          actor_id?: string | null
          booking_id?: string
          created_at?: string
          from_status?: Database["public"]["Enums"]["booking_status"] | null
          id?: number
          note?: string | null
          to_status?: Database["public"]["Enums"]["booking_status"]
        }
        Relationships: [
          {
            foreignKeyName: "booking_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_events_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_meetings: {
        Row: {
          booking_id: string
          created_at: string
          provider: string
          url: string
        }
        Insert: {
          booking_id: string
          created_at?: string
          provider?: string
          url: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          provider?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_meetings_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_nudges: {
        Row: {
          booking_id: string
          kind: string
          sent_at: string
        }
        Insert: {
          booking_id: string
          kind: string
          sent_at?: string
        }
        Update: {
          booking_id?: string
          kind?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_nudges_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          agreed_amount_minor: number | null
          budget_max_minor: number | null
          budget_min_minor: number | null
          cancel_reason: string | null
          cancelled_by: string | null
          completed_at: string | null
          contact_unlocked_at: string | null
          created_at: string
          created_on: string | null
          currency: string
          decline_reason: string | null
          ends_on: string | null
          expires_at: string
          id: string
          message: string | null
          mode: Database["public"]["Enums"]["teaching_mode"]
          preferred_time: string | null
          rate_period: Database["public"]["Enums"]["rate_period"] | null
          recurs_until: string | null
          recurs_weekly_on: number[] | null
          reference: string
          responded_at: string | null
          scholar_id: string
          seeker_city_id: number | null
          seeker_id: string
          service_id: number
          starts_on: string | null
          status: Database["public"]["Enums"]["booking_status"]
          timezone: string
          updated_at: string
        }
        Insert: {
          agreed_amount_minor?: number | null
          budget_max_minor?: number | null
          budget_min_minor?: number | null
          cancel_reason?: string | null
          cancelled_by?: string | null
          completed_at?: string | null
          contact_unlocked_at?: string | null
          created_at?: string
          created_on?: string | null
          currency?: string
          decline_reason?: string | null
          ends_on?: string | null
          expires_at?: string
          id?: string
          message?: string | null
          mode?: Database["public"]["Enums"]["teaching_mode"]
          preferred_time?: string | null
          rate_period?: Database["public"]["Enums"]["rate_period"] | null
          recurs_until?: string | null
          recurs_weekly_on?: number[] | null
          reference?: string
          responded_at?: string | null
          scholar_id: string
          seeker_city_id?: number | null
          seeker_id: string
          service_id: number
          starts_on?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
          timezone?: string
          updated_at?: string
        }
        Update: {
          agreed_amount_minor?: number | null
          budget_max_minor?: number | null
          budget_min_minor?: number | null
          cancel_reason?: string | null
          cancelled_by?: string | null
          completed_at?: string | null
          contact_unlocked_at?: string | null
          created_at?: string
          created_on?: string | null
          currency?: string
          decline_reason?: string | null
          ends_on?: string | null
          expires_at?: string
          id?: string
          message?: string | null
          mode?: Database["public"]["Enums"]["teaching_mode"]
          preferred_time?: string | null
          rate_period?: Database["public"]["Enums"]["rate_period"] | null
          recurs_until?: string | null
          recurs_weekly_on?: number[] | null
          reference?: string
          responded_at?: string | null
          scholar_id?: string
          seeker_city_id?: number | null
          seeker_id?: string
          service_id?: number
          starts_on?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_scholar_id_fkey"
            columns: ["scholar_id"]
            isOneToOne: false
            referencedRelation: "scholars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_seeker_city_id_fkey"
            columns: ["seeker_city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_seeker_id_fkey"
            columns: ["seeker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      bookmarks: {
        Row: {
          created_at: string
          scholar_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          scholar_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          scholar_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookmarks_scholar_id_fkey"
            columns: ["scholar_id"]
            isOneToOne: false
            referencedRelation: "scholars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookmarks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cities: {
        Row: {
          country_id: number
          id: number
          is_active: boolean
          location: unknown
          name: string
          population: number | null
          scholar_count: number
          slug: string
          state_id: number
        }
        Insert: {
          country_id: number
          id?: number
          is_active?: boolean
          location?: unknown
          name: string
          population?: number | null
          scholar_count?: number
          slug: string
          state_id: number
        }
        Update: {
          country_id?: number
          id?: number
          is_active?: boolean
          location?: unknown
          name?: string
          population?: number | null
          scholar_count?: number
          slug?: string
          state_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "cities_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cities_state_id_fkey"
            columns: ["state_id"]
            isOneToOne: false
            referencedRelation: "states"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_messages: {
        Row: {
          created_at: string
          email: string
          handled_at: string | null
          handled_by: string | null
          id: string
          ip_hash: string | null
          message: string
          name: string
          resolution: string | null
          status: Database["public"]["Enums"]["report_status"]
          topic: string
          user_agent: string | null
        }
        Insert: {
          created_at?: string
          email: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          ip_hash?: string | null
          message: string
          name: string
          resolution?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          topic: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          ip_hash?: string | null
          message?: string
          name?: string
          resolution?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          topic?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contact_messages_handled_by_fkey"
            columns: ["handled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_participants: {
        Row: {
          conversation_id: string
          last_read_at: string | null
          user_id: string
        }
        Insert: {
          conversation_id: string
          last_read_at?: string | null
          user_id: string
        }
        Update: {
          conversation_id?: string
          last_read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          application_id: string | null
          booking_id: string | null
          created_at: string
          id: string
          last_message_at: string | null
        }
        Insert: {
          application_id?: string | null
          booking_id?: string | null
          created_at?: string
          id?: string
          last_message_at?: string | null
        }
        Update: {
          application_id?: string | null
          booking_id?: string | null
          created_at?: string
          id?: string
          last_message_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversations_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "request_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      countries: {
        Row: {
          currency: string
          id: number
          is_active: boolean
          iso2: string
          name: string
          phone_code: string | null
          slug: string
        }
        Insert: {
          currency?: string
          id?: number
          is_active?: boolean
          iso2: string
          name: string
          phone_code?: string | null
          slug: string
        }
        Update: {
          currency?: string
          id?: number
          is_active?: boolean
          iso2?: string
          name?: string
          phone_code?: string | null
          slug?: string
        }
        Relationships: []
      }
      documents: {
        Row: {
          created_at: string
          expires_on: string | null
          file_name: string | null
          id: string
          is_primary: boolean
          issued_by: string | null
          issued_on: string | null
          kind: Database["public"]["Enums"]["document_type"]
          mime_type: string | null
          owner_id: string
          size_bytes: number | null
          storage_path: string
        }
        Insert: {
          created_at?: string
          expires_on?: string | null
          file_name?: string | null
          id?: string
          is_primary?: boolean
          issued_by?: string | null
          issued_on?: string | null
          kind: Database["public"]["Enums"]["document_type"]
          mime_type?: string | null
          owner_id: string
          size_bytes?: number | null
          storage_path: string
        }
        Update: {
          created_at?: string
          expires_on?: string | null
          file_name?: string | null
          id?: string
          is_primary?: boolean
          issued_by?: string | null
          issued_on?: string | null
          kind?: Database["public"]["Enums"]["document_type"]
          mime_type?: string | null
          owner_id?: string
          size_bytes?: number | null
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      email_outbox: {
        Row: {
          attempts: number
          body: string | null
          created_at: string
          id: number
          kind: Database["public"]["Enums"]["notification_kind"]
          last_error: string | null
          notification_id: number | null
          send_after: string
          sent_at: string | null
          status: string
          subject: string
          url: string | null
          user_id: string
        }
        Insert: {
          attempts?: number
          body?: string | null
          created_at?: string
          id?: number
          kind: Database["public"]["Enums"]["notification_kind"]
          last_error?: string | null
          notification_id?: number | null
          send_after?: string
          sent_at?: string | null
          status?: string
          subject: string
          url?: string | null
          user_id: string
        }
        Update: {
          attempts?: number
          body?: string | null
          created_at?: string
          id?: number
          kind?: Database["public"]["Enums"]["notification_kind"]
          last_error?: string | null
          notification_id?: number | null
          send_after?: string
          sent_at?: string | null
          status?: string
          subject?: string
          url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_outbox_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_outbox_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      google_connections: {
        Row: {
          created_at: string
          refresh_token_enc: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          refresh_token_enc: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          refresh_token_enc?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_connections_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      institutions: {
        Row: {
          city_id: number | null
          id: number
          is_verified: boolean
          kind: string | null
          name: string
          slug: string
          website: string | null
        }
        Insert: {
          city_id?: number | null
          id?: number
          is_verified?: boolean
          kind?: string | null
          name: string
          slug: string
          website?: string | null
        }
        Update: {
          city_id?: number | null
          id?: number
          is_verified?: boolean
          kind?: string | null
          name?: string
          slug?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "institutions_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
        ]
      }
      languages: {
        Row: {
          code: string
          direction: string
          id: number
          name: string
          native_name: string | null
        }
        Insert: {
          code: string
          direction?: string
          id?: number
          name: string
          native_name?: string | null
        }
        Update: {
          code?: string
          direction?: string
          id?: number
          name?: string
          native_name?: string | null
        }
        Relationships: []
      }
      messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          id: number
          redacted: boolean
          sender_id: string
        }
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          id?: number
          redacted?: boolean
          sender_id: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          id?: number
          redacted?: boolean
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_subscribers: {
        Row: {
          confirmed_at: string | null
          created_at: string
          email: string
          id: string
          token: string
        }
        Insert: {
          confirmed_at?: string | null
          created_at?: string
          email: string
          id?: string
          token?: string
        }
        Update: {
          confirmed_at?: string | null
          created_at?: string
          email?: string
          id?: string
          token?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          data: Json
          id: number
          kind: Database["public"]["Enums"]["notification_kind"]
          read_at: string | null
          title: string
          url: string | null
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          data?: Json
          id?: number
          kind: Database["public"]["Enums"]["notification_kind"]
          read_at?: string | null
          title: string
          url?: string | null
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          data?: Json
          id?: number
          kind?: Database["public"]["Enums"]["notification_kind"]
          read_at?: string | null
          title?: string
          url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          address_line: string | null
          avatar_url: string | null
          city_id: number | null
          country_id: number | null
          created_at: string
          date_of_birth: string | null
          deleted_at: string | null
          display_name: string | null
          email_notifications: boolean
          full_name: string
          gender: Database["public"]["Enums"]["gender_t"] | null
          id: string
          locale: string
          marital_status: Database["public"]["Enums"]["marital_status_t"] | null
          onboarded_at: string | null
          phone: string | null
          phone_verified: boolean
          state_id: number | null
          suspended_at: string | null
          suspended_reason: string | null
          timezone: string
          updated_at: string
        }
        Insert: {
          address_line?: string | null
          avatar_url?: string | null
          city_id?: number | null
          country_id?: number | null
          created_at?: string
          date_of_birth?: string | null
          deleted_at?: string | null
          display_name?: string | null
          email_notifications?: boolean
          full_name: string
          gender?: Database["public"]["Enums"]["gender_t"] | null
          id: string
          locale?: string
          marital_status?:
            | Database["public"]["Enums"]["marital_status_t"]
            | null
          onboarded_at?: string | null
          phone?: string | null
          phone_verified?: boolean
          state_id?: number | null
          suspended_at?: string | null
          suspended_reason?: string | null
          timezone?: string
          updated_at?: string
        }
        Update: {
          address_line?: string | null
          avatar_url?: string | null
          city_id?: number | null
          country_id?: number | null
          created_at?: string
          date_of_birth?: string | null
          deleted_at?: string | null
          display_name?: string | null
          email_notifications?: boolean
          full_name?: string
          gender?: Database["public"]["Enums"]["gender_t"] | null
          id?: string
          locale?: string
          marital_status?:
            | Database["public"]["Enums"]["marital_status_t"]
            | null
          onboarded_at?: string | null
          phone?: string | null
          phone_verified?: boolean
          state_id?: number | null
          suspended_at?: string | null
          suspended_reason?: string | null
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_state_id_fkey"
            columns: ["state_id"]
            isOneToOne: false
            referencedRelation: "states"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          bucket: string
          count: number
          expires_at: string
          hit_at: string
          identifier: string
        }
        Insert: {
          bucket: string
          count?: number
          expires_at: string
          hit_at: string
          identifier: string
        }
        Update: {
          bucket?: string
          count?: number
          expires_at?: string
          hit_at?: string
          identifier?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          created_at: string
          details: string | null
          handled_at: string | null
          handled_by: string | null
          id: string
          is_safeguarding: boolean
          reason: string
          reporter_id: string | null
          resolution: string | null
          status: Database["public"]["Enums"]["report_status"]
          subject_id: string
          subject_type: string
        }
        Insert: {
          created_at?: string
          details?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          is_safeguarding?: boolean
          reason: string
          reporter_id?: string | null
          resolution?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          subject_id: string
          subject_type: string
        }
        Update: {
          created_at?: string
          details?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          is_safeguarding?: boolean
          reason?: string
          reporter_id?: string | null
          resolution?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          subject_id?: string
          subject_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_handled_by_fkey"
            columns: ["handled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      request_applications: {
        Row: {
          created_at: string
          id: string
          pitch: string
          pitch_redacted: boolean
          quoted_amount_minor: number | null
          quoted_currency: string
          quoted_period: Database["public"]["Enums"]["rate_period"] | null
          request_id: string
          scholar_id: string
          status: Database["public"]["Enums"]["application_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          pitch: string
          pitch_redacted?: boolean
          quoted_amount_minor?: number | null
          quoted_currency?: string
          quoted_period?: Database["public"]["Enums"]["rate_period"] | null
          request_id: string
          scholar_id: string
          status?: Database["public"]["Enums"]["application_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          pitch?: string
          pitch_redacted?: boolean
          quoted_amount_minor?: number | null
          quoted_currency?: string
          quoted_period?: Database["public"]["Enums"]["rate_period"] | null
          request_id?: string
          scholar_id?: string
          status?: Database["public"]["Enums"]["application_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_applications_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_applications_scholar_id_fkey"
            columns: ["scholar_id"]
            isOneToOne: false
            referencedRelation: "scholars"
            referencedColumns: ["id"]
          },
        ]
      }
      request_services: {
        Row: {
          request_id: string
          service_id: number
        }
        Insert: {
          request_id: string
          service_id: number
        }
        Update: {
          request_id?: string
          service_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "request_services_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_services_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      requests: {
        Row: {
          application_count: number
          audience: Database["public"]["Enums"]["request_audience"]
          budget_currency: string
          budget_max_minor: number | null
          budget_min_minor: number | null
          budget_period: Database["public"]["Enums"]["rate_period"]
          city_id: number | null
          country_id: number | null
          created_at: string
          desired_titles: Database["public"]["Enums"]["scholar_title"][]
          expires_at: string
          fulfilled_at: string | null
          id: string
          learner_count: number | null
          learner_gender: Database["public"]["Enums"]["teaches_gender_t"] | null
          mode: Database["public"]["Enums"]["teaching_mode"]
          notes: string | null
          notes_redacted: boolean
          reference: string
          removed_at: string | null
          seeker_id: string
          state_id: number | null
          status: Database["public"]["Enums"]["request_status"]
          times: Database["public"]["Enums"]["time_of_day"][]
          title: string
          updated_at: string
        }
        Insert: {
          application_count?: number
          audience?: Database["public"]["Enums"]["request_audience"]
          budget_currency?: string
          budget_max_minor?: number | null
          budget_min_minor?: number | null
          budget_period?: Database["public"]["Enums"]["rate_period"]
          city_id?: number | null
          country_id?: number | null
          created_at?: string
          desired_titles?: Database["public"]["Enums"]["scholar_title"][]
          expires_at?: string
          fulfilled_at?: string | null
          id?: string
          learner_count?: number | null
          learner_gender?:
            | Database["public"]["Enums"]["teaches_gender_t"]
            | null
          mode?: Database["public"]["Enums"]["teaching_mode"]
          notes?: string | null
          notes_redacted?: boolean
          reference?: string
          removed_at?: string | null
          seeker_id: string
          state_id?: number | null
          status?: Database["public"]["Enums"]["request_status"]
          times?: Database["public"]["Enums"]["time_of_day"][]
          title: string
          updated_at?: string
        }
        Update: {
          application_count?: number
          audience?: Database["public"]["Enums"]["request_audience"]
          budget_currency?: string
          budget_max_minor?: number | null
          budget_min_minor?: number | null
          budget_period?: Database["public"]["Enums"]["rate_period"]
          city_id?: number | null
          country_id?: number | null
          created_at?: string
          desired_titles?: Database["public"]["Enums"]["scholar_title"][]
          expires_at?: string
          fulfilled_at?: string | null
          id?: string
          learner_count?: number | null
          learner_gender?:
            | Database["public"]["Enums"]["teaches_gender_t"]
            | null
          mode?: Database["public"]["Enums"]["teaching_mode"]
          notes?: string | null
          notes_redacted?: boolean
          reference?: string
          removed_at?: string | null
          seeker_id?: string
          state_id?: number | null
          status?: Database["public"]["Enums"]["request_status"]
          times?: Database["public"]["Enums"]["time_of_day"][]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "requests_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_seeker_id_fkey"
            columns: ["seeker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_state_id_fkey"
            columns: ["state_id"]
            isOneToOne: false
            referencedRelation: "states"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          author_id: string
          body: string | null
          booking_id: string
          communication: number | null
          conduct: number | null
          created_at: string
          hidden_reason: string | null
          id: string
          is_hidden: boolean
          knowledge: number | null
          punctuality: number | null
          rating: number
          replied_at: string | null
          scholar_id: string
          scholar_reply: string | null
          title: string | null
        }
        Insert: {
          author_id: string
          body?: string | null
          booking_id: string
          communication?: number | null
          conduct?: number | null
          created_at?: string
          hidden_reason?: string | null
          id?: string
          is_hidden?: boolean
          knowledge?: number | null
          punctuality?: number | null
          rating: number
          replied_at?: string | null
          scholar_id: string
          scholar_reply?: string | null
          title?: string | null
        }
        Update: {
          author_id?: string
          body?: string | null
          booking_id?: string
          communication?: number | null
          conduct?: number | null
          created_at?: string
          hidden_reason?: string | null
          id?: string
          is_hidden?: boolean
          knowledge?: number | null
          punctuality?: number | null
          rating?: number
          replied_at?: string | null
          scholar_id?: string
          scholar_reply?: string | null
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reviews_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_scholar_id_fkey"
            columns: ["scholar_id"]
            isOneToOne: false
            referencedRelation: "scholars"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_searches: {
        Row: {
          created_at: string
          id: string
          label: string | null
          last_notified_at: string | null
          notify: boolean
          query: Json
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          label?: string | null
          last_notified_at?: string | null
          notify?: boolean
          query: Json
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string | null
          last_notified_at?: string | null
          notify?: boolean
          query?: Json
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_searches_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      scholar_institutions: {
        Row: {
          credential: string | null
          from_year: number | null
          id: string
          institution_id: number | null
          institution_name: string
          kind: string | null
          scholar_id: string
          to_year: number | null
        }
        Insert: {
          credential?: string | null
          from_year?: number | null
          id?: string
          institution_id?: number | null
          institution_name: string
          kind?: string | null
          scholar_id: string
          to_year?: number | null
        }
        Update: {
          credential?: string | null
          from_year?: number | null
          id?: string
          institution_id?: number | null
          institution_name?: string
          kind?: string | null
          scholar_id?: string
          to_year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "scholar_institutions_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scholar_institutions_scholar_id_fkey"
            columns: ["scholar_id"]
            isOneToOne: false
            referencedRelation: "scholars"
            referencedColumns: ["id"]
          },
        ]
      }
      scholar_languages: {
        Row: {
          language_id: number
          level: Database["public"]["Enums"]["proficiency"]
          scholar_id: string
        }
        Insert: {
          language_id: number
          level?: Database["public"]["Enums"]["proficiency"]
          scholar_id: string
        }
        Update: {
          language_id?: number
          level?: Database["public"]["Enums"]["proficiency"]
          scholar_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scholar_languages_language_id_fkey"
            columns: ["language_id"]
            isOneToOne: false
            referencedRelation: "languages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scholar_languages_scholar_id_fkey"
            columns: ["scholar_id"]
            isOneToOne: false
            referencedRelation: "scholars"
            referencedColumns: ["id"]
          },
        ]
      }
      scholar_services: {
        Row: {
          id: string
          is_active: boolean
          mode: Database["public"]["Enums"]["teaching_mode"]
          notes: string | null
          rate_currency: string
          rate_max_minor: number | null
          rate_min_minor: number | null
          rate_period: Database["public"]["Enums"]["rate_period"]
          scholar_id: string
          service_id: number
          teaches_gender: Database["public"]["Enums"]["teaches_gender_t"]
        }
        Insert: {
          id?: string
          is_active?: boolean
          mode?: Database["public"]["Enums"]["teaching_mode"]
          notes?: string | null
          rate_currency?: string
          rate_max_minor?: number | null
          rate_min_minor?: number | null
          rate_period?: Database["public"]["Enums"]["rate_period"]
          scholar_id: string
          service_id: number
          teaches_gender?: Database["public"]["Enums"]["teaches_gender_t"]
        }
        Update: {
          id?: string
          is_active?: boolean
          mode?: Database["public"]["Enums"]["teaching_mode"]
          notes?: string | null
          rate_currency?: string
          rate_max_minor?: number | null
          rate_min_minor?: number | null
          rate_period?: Database["public"]["Enums"]["rate_period"]
          scholar_id?: string
          service_id?: number
          teaches_gender?: Database["public"]["Enums"]["teaches_gender_t"]
        }
        Relationships: [
          {
            foreignKeyName: "scholar_services_scholar_id_fkey"
            columns: ["scholar_id"]
            isOneToOne: false
            referencedRelation: "scholars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scholar_services_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      scholar_specializations: {
        Row: {
          scholar_id: string
          tag: string
        }
        Insert: {
          scholar_id: string
          tag: string
        }
        Update: {
          scholar_id?: string
          tag?: string
        }
        Relationships: [
          {
            foreignKeyName: "scholar_specializations_scholar_id_fkey"
            columns: ["scholar_id"]
            isOneToOne: false
            referencedRelation: "scholars"
            referencedColumns: ["id"]
          },
        ]
      }
      scholar_titles: {
        Row: {
          scholar_id: string
          title: Database["public"]["Enums"]["scholar_title"]
        }
        Insert: {
          scholar_id: string
          title: Database["public"]["Enums"]["scholar_title"]
        }
        Update: {
          scholar_id?: string
          title?: Database["public"]["Enums"]["scholar_title"]
        }
        Relationships: [
          {
            foreignKeyName: "scholar_titles_scholar_id_fkey"
            columns: ["scholar_id"]
            isOneToOne: false
            referencedRelation: "scholars"
            referencedColumns: ["id"]
          },
        ]
      }
      scholars: {
        Row: {
          available_times: Database["public"]["Enums"]["time_of_day"][]
          bio: string | null
          can_relocate: boolean
          city_id: number | null
          completed_bookings: number
          completion_score: number
          country_id: number | null
          created_at: string
          does_imamat: boolean
          featured_until: string | null
          fiqh_madhhab: string | null
          headline: string | null
          highest_qualification: string | null
          id: string
          is_featured: boolean
          last_active_at: string | null
          location: unknown
          maslak: string | null
          published_at: string | null
          rating_avg: number
          rating_count: number
          response_rate: number | null
          salary_currency: string
          salary_max_minor: number | null
          salary_min_minor: number | null
          salary_period: Database["public"]["Enums"]["rate_period"]
          search_vector: unknown
          slug: string
          state_id: number | null
          status: Database["public"]["Enums"]["listing_status"]
          teaches_gender: Database["public"]["Enums"]["teaches_gender_t"]
          teaches_offline: boolean
          teaches_online: boolean
          travel_radius_km: number | null
          updated_at: string
          verification_level: Database["public"]["Enums"]["verification_level"]
          verified_at: string | null
          video_intro_url: string | null
          years_experience: number | null
        }
        Insert: {
          available_times?: Database["public"]["Enums"]["time_of_day"][]
          bio?: string | null
          can_relocate?: boolean
          city_id?: number | null
          completed_bookings?: number
          completion_score?: number
          country_id?: number | null
          created_at?: string
          does_imamat?: boolean
          featured_until?: string | null
          fiqh_madhhab?: string | null
          headline?: string | null
          highest_qualification?: string | null
          id: string
          is_featured?: boolean
          last_active_at?: string | null
          location?: unknown
          maslak?: string | null
          published_at?: string | null
          rating_avg?: number
          rating_count?: number
          response_rate?: number | null
          salary_currency?: string
          salary_max_minor?: number | null
          salary_min_minor?: number | null
          salary_period?: Database["public"]["Enums"]["rate_period"]
          search_vector?: unknown
          slug: string
          state_id?: number | null
          status?: Database["public"]["Enums"]["listing_status"]
          teaches_gender?: Database["public"]["Enums"]["teaches_gender_t"]
          teaches_offline?: boolean
          teaches_online?: boolean
          travel_radius_km?: number | null
          updated_at?: string
          verification_level?: Database["public"]["Enums"]["verification_level"]
          verified_at?: string | null
          video_intro_url?: string | null
          years_experience?: number | null
        }
        Update: {
          available_times?: Database["public"]["Enums"]["time_of_day"][]
          bio?: string | null
          can_relocate?: boolean
          city_id?: number | null
          completed_bookings?: number
          completion_score?: number
          country_id?: number | null
          created_at?: string
          does_imamat?: boolean
          featured_until?: string | null
          fiqh_madhhab?: string | null
          headline?: string | null
          highest_qualification?: string | null
          id?: string
          is_featured?: boolean
          last_active_at?: string | null
          location?: unknown
          maslak?: string | null
          published_at?: string | null
          rating_avg?: number
          rating_count?: number
          response_rate?: number | null
          salary_currency?: string
          salary_max_minor?: number | null
          salary_min_minor?: number | null
          salary_period?: Database["public"]["Enums"]["rate_period"]
          search_vector?: unknown
          slug?: string
          state_id?: number | null
          status?: Database["public"]["Enums"]["listing_status"]
          teaches_gender?: Database["public"]["Enums"]["teaches_gender_t"]
          teaches_offline?: boolean
          teaches_online?: boolean
          travel_radius_km?: number | null
          updated_at?: string
          verification_level?: Database["public"]["Enums"]["verification_level"]
          verified_at?: string | null
          video_intro_url?: string | null
          years_experience?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "scholars_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scholars_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scholars_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scholars_state_id_fkey"
            columns: ["state_id"]
            isOneToOne: false
            referencedRelation: "states"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          category: string
          default_mode: Database["public"]["Enums"]["teaching_mode"]
          description: string | null
          icon: string | null
          id: number
          involves_minors: boolean
          is_active: boolean
          name: string
          slug: string
          sort_order: number
        }
        Insert: {
          category: string
          default_mode?: Database["public"]["Enums"]["teaching_mode"]
          description?: string | null
          icon?: string | null
          id?: number
          involves_minors?: boolean
          is_active?: boolean
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          category?: string
          default_mode?: Database["public"]["Enums"]["teaching_mode"]
          description?: string | null
          icon?: string | null
          id?: number
          involves_minors?: boolean
          is_active?: boolean
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      states: {
        Row: {
          country_id: number
          id: number
          is_active: boolean
          name: string
          slug: string
        }
        Insert: {
          country_id: number
          id?: number
          is_active?: boolean
          name: string
          slug: string
        }
        Update: {
          country_id?: number
          id?: number
          is_active?: boolean
          name?: string
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "states_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
        ]
      }
      testimonials: {
        Row: {
          author_city: string | null
          author_name: string
          author_role: string | null
          avatar_url: string | null
          created_at: string
          id: string
          is_published: boolean
          quote: string
          rating: number | null
          sort_order: number
        }
        Insert: {
          author_city?: string | null
          author_name: string
          author_role?: string | null
          avatar_url?: string | null
          created_at?: string
          id?: string
          is_published?: boolean
          quote: string
          rating?: number | null
          sort_order?: number
        }
        Update: {
          author_city?: string | null
          author_name?: string
          author_role?: string | null
          avatar_url?: string | null
          created_at?: string
          id?: string
          is_published?: boolean
          quote?: string
          rating?: number | null
          sort_order?: number
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          granted_at: string
          granted_by: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          granted_at?: string
          granted_by?: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      verification_request_documents: {
        Row: {
          document_id: string
          request_id: string
        }
        Insert: {
          document_id: string
          request_id: string
        }
        Update: {
          document_id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "verification_request_documents_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verification_request_documents_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "verification_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      verification_requests: {
        Row: {
          decision_reason: string | null
          id: string
          reason_code: string | null
          requested_level: Database["public"]["Enums"]["verification_level"]
          reviewed_at: string | null
          reviewed_by: string | null
          reviewer_notes: string | null
          scholar_id: string
          status: Database["public"]["Enums"]["verification_status"]
          submitted_at: string
        }
        Insert: {
          decision_reason?: string | null
          id?: string
          reason_code?: string | null
          requested_level?: Database["public"]["Enums"]["verification_level"]
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_notes?: string | null
          scholar_id: string
          status?: Database["public"]["Enums"]["verification_status"]
          submitted_at?: string
        }
        Update: {
          decision_reason?: string | null
          id?: string
          reason_code?: string | null
          requested_level?: Database["public"]["Enums"]["verification_level"]
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_notes?: string | null
          scholar_id?: string
          status?: Database["public"]["Enums"]["verification_status"]
          submitted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "verification_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verification_requests_scholar_id_fkey"
            columns: ["scholar_id"]
            isOneToOne: false
            referencedRelation: "scholars"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_list_cities: {
        Args: { p_active?: boolean; p_limit?: number; p_search?: string }
        Returns: {
          country_slug: string
          id: number
          is_active: boolean
          lat: number
          lng: number
          name: string
          population: number
          scholar_count: number
          slug: string
          state_id: number
          state_name: string
          state_slug: string
        }[]
      }
      admin_upsert_city: {
        Args: {
          p_id?: number
          p_is_active?: boolean
          p_lat?: number
          p_lng?: number
          p_name?: string
          p_population?: number
          p_slug?: string
          p_state_id?: number
        }
        Returns: number
      }
      application_counterparty_names: {
        Args: never
        Returns: {
          display_name: string
          user_id: string
        }[]
      }
      audit_admin_only_actions: { Args: never; Returns: string[] }
      audit_payload_visible: { Args: { p_payload: Json }; Returns: Json }
      audit_redacted_keys: { Args: never; Returns: string[] }
      booking_contact: {
        Args: { p_booking_id: string }
        Returns: {
          email: string
          full_name: string
          party: string
          phone: string
        }[]
      }
      booking_counterparty_names: {
        Args: never
        Returns: {
          display_name: string
          user_id: string
        }[]
      }
      browse_requests: {
        Args: {
          p_audience?: Database["public"]["Enums"]["request_audience"]
          p_city?: string
          p_limit?: number
          p_mode?: Database["public"]["Enums"]["teaching_mode"]
          p_offset?: number
          p_q?: string
          p_services?: string[]
          p_state?: string
          p_times?: Database["public"]["Enums"]["time_of_day"][]
        }
        Returns: Database["public"]["CompositeTypes"]["request_card"][]
        SetofOptions: {
          from: "*"
          to: "request_card"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      check_rate_limit: {
        Args: {
          p_bucket: string
          p_identifier: string
          p_limit: number
          p_window_sec: number
        }
        Returns: {
          allowed: boolean
          remaining: number
          reset_at: string
        }[]
      }
      claim_email_batch: {
        Args: { p_limit?: number }
        Returns: {
          attempts: number
          body: string
          email: string
          id: number
          kind: Database["public"]["Enums"]["notification_kind"]
          subject: string
          url: string
        }[]
      }
      clear_rate_limits: { Args: { p_bucket?: string }; Returns: number }
      compute_completion_score: {
        Args: { p_scholar_id: string }
        Returns: number
      }
      conversation_counterparties: {
        Args: never
        Returns: {
          conversation_id: string
          display_name: string
        }[]
      }
      custom_access_token_hook: { Args: { event: Json }; Returns: Json }
      decide_verification: {
        Args: {
          p_decision: string
          p_notes?: string
          p_reason?: string
          p_reason_code?: string
          p_request_id: string
        }
        Returns: {
          decision_reason: string | null
          id: string
          reason_code: string | null
          requested_level: Database["public"]["Enums"]["verification_level"]
          reviewed_at: string | null
          reviewed_by: string | null
          reviewer_notes: string | null
          scholar_id: string
          status: Database["public"]["Enums"]["verification_status"]
          submitted_at: string
        }
        SetofOptions: {
          from: "*"
          to: "verification_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      erase_account: { Args: { p_user_id: string }; Returns: Json }
      erase_my_account: { Args: never; Returns: Json }
      expire_stale_bookings: { Args: never; Returns: number }
      expire_stale_requests: { Args: never; Returns: number }
      expire_stale_verifications: { Args: never; Returns: number }
      expiring_verifications: {
        Args: { p_within_days?: number }
        Returns: {
          current_level: Database["public"]["Enums"]["verification_level"]
          dated_document_count: number
          days_remaining: number
          earliest_expiry: string
          expired_count: number
          full_name: string
          scholar_id: string
          slug: string
          verified_at: string
        }[]
      }
      generate_scholar_slug: { Args: { p_full_name: string }; Returns: string }
      highest_user_role: {
        Args: { p_user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      is_admin: { Args: never; Returns: boolean }
      is_reserved_path_slug: { Args: { p_slug: string }; Returns: boolean }
      is_staff: { Args: never; Returns: boolean }
      jwt_role: {
        Args: never
        Returns: Database["public"]["Enums"]["app_role"]
      }
      mark_email_abandoned: {
        Args: { p_error: string; p_id: number }
        Returns: undefined
      }
      mark_email_failed: {
        Args: { p_error: string; p_id: number }
        Returns: undefined
      }
      mark_email_sent: { Args: { p_id: number }; Returns: undefined }
      moderate_request: {
        Args: {
          p_reason?: string
          p_remove: boolean
          p_report_id?: string
          p_request_id: string
        }
        Returns: string
      }
      moderate_review: {
        Args: {
          p_hidden: boolean
          p_reason?: string
          p_report_id?: string
          p_review_id: string
        }
        Returns: {
          scholar_id: string
          slug: string
        }[]
      }
      my_application_requests: {
        Args: never
        Returns: {
          application_id: string
          reference: string
          removed: boolean
          request_id: string
          status: Database["public"]["Enums"]["request_status"]
          title: string
        }[]
      }
      my_google_connection: { Args: never; Returns: boolean }
      nudge_pending_scholars: { Args: { p_after?: string }; Returns: number }
      opaque_scholar_slug: { Args: never; Returns: string }
      prayer_cities: {
        Args: { p_limit?: number }
        Returns: {
          id: number
          lat: number
          lng: number
          name: string
          state_name: string
        }[]
      }
      prune_rate_limits: { Args: { p_older_than?: string }; Returns: number }
      read_audit_log: {
        Args: {
          p_action?: string
          p_actor_id?: string
          p_before_id?: number
          p_limit?: number
          p_since?: string
          p_subject_id?: string
          p_subject_type?: string
        }
        Returns: {
          action: string
          actor_id: string
          actor_name: string
          after: Json
          before: Json
          created_at: string
          id: number
          subject_id: string
          subject_type: string
        }[]
      }
      reconcile_aggregates: {
        Args: never
        Returns: {
          field: string
          now_is: number
          scholar_id: string
          was: number
        }[]
      }
      record_seeker_nudge: {
        Args: {
          p_after?: string
          p_body: string
          p_booking_id: string
          p_data?: Json
          p_title: string
          p_url: string
        }
        Returns: boolean
      }
      redact_contact_details: { Args: { p_body: string }; Returns: string }
      rederive_draft_slug: { Args: { p_user_id: string }; Returns: string }
      refresh_draft_slug: { Args: never; Returns: string }
      request_detail: {
        Args: { p_id: string }
        Returns: Database["public"]["CompositeTypes"]["request_card"]
        SetofOptions: {
          from: "*"
          to: "request_card"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      resolve_report: {
        Args: {
          p_report_id: string
          p_resolution?: string
          p_status: Database["public"]["Enums"]["report_status"]
        }
        Returns: {
          created_at: string
          details: string | null
          handled_at: string | null
          handled_by: string | null
          id: string
          is_safeguarding: boolean
          reason: string
          reporter_id: string | null
          resolution: string | null
          status: Database["public"]["Enums"]["report_status"]
          subject_id: string
          subject_type: string
        }
        SetofOptions: {
          from: "*"
          to: "reports"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      scholar_public_profile: {
        Args: { p_slug: string }
        Returns: {
          available_times: Database["public"]["Enums"]["time_of_day"][]
          avatar_url: string
          bio: string
          can_relocate: boolean
          city_name: string
          completed_bookings: number
          country_name: string
          does_imamat: boolean
          fiqh_madhhab: string
          full_name: string
          gender: Database["public"]["Enums"]["gender_t"]
          headline: string
          highest_qualification: string
          id: string
          marital_status: Database["public"]["Enums"]["marital_status_t"]
          maslak: string
          published_at: string
          rating_avg: number
          rating_count: number
          response_rate: number
          salary_currency: string
          salary_max_minor: number
          salary_min_minor: number
          salary_period: Database["public"]["Enums"]["rate_period"]
          slug: string
          state_name: string
          teaches_gender: Database["public"]["Enums"]["teaches_gender_t"]
          teaches_offline: boolean
          teaches_online: boolean
          verification_level: Database["public"]["Enums"]["verification_level"]
          verified_at: string
          video_intro_url: string
          years_experience: number
        }[]
      }
      search_scholars: {
        Args: {
          p_city_id?: number
          p_country_id?: number
          p_imamat_only?: boolean
          p_language_ids?: number[]
          p_lat?: number
          p_limit?: number
          p_lng?: number
          p_madhhab?: string
          p_maslak?: string
          p_min_experience?: number
          p_min_rating?: number
          p_offline?: boolean
          p_offset?: number
          p_online?: boolean
          p_query?: string
          p_radius_km?: number
          p_salary_max_minor?: number
          p_salary_period?: Database["public"]["Enums"]["rate_period"]
          p_service_ids?: number[]
          p_sort?: string
          p_state_id?: number
          p_teaches_gender?: Database["public"]["Enums"]["teaches_gender_t"]
          p_times?: Database["public"]["Enums"]["time_of_day"][]
          p_titles?: Database["public"]["Enums"]["scholar_title"][]
          p_verified_only?: boolean
        }
        Returns: {
          available_times: Database["public"]["Enums"]["time_of_day"][]
          avatar_url: string
          city_name: string
          distance_km: number
          does_imamat: boolean
          full_name: string
          headline: string
          id: string
          is_featured: boolean
          languages: string[]
          rating_avg: number
          rating_count: number
          salary_currency: string
          salary_max_minor: number
          salary_min_minor: number
          salary_period: Database["public"]["Enums"]["rate_period"]
          slug: string
          state_name: string
          teaches_gender: Database["public"]["Enums"]["teaches_gender_t"]
          teaches_offline: boolean
          teaches_online: boolean
          titles: Database["public"]["Enums"]["scholar_title"][]
          total_count: number
          verification_level: Database["public"]["Enums"]["verification_level"]
          verified_at: string
          years_experience: number
        }[]
      }
      seeker_nudges_due: {
        Args: { p_after?: string; p_limit?: number }
        Returns: {
          booking_id: string
          reference: string
          scholar_id: string
          scholar_name: string
          seeker_id: string
        }[]
      }
      slug_exposes_contact: {
        Args: { p_slug: string; p_user_id: string }
        Returns: boolean
      }
      slugify_name: { Args: { p_text: string }; Returns: string }
      smallints_are_distinct: { Args: { a: number[] }; Returns: boolean }
      suspend_user: {
        Args: { p_reason: string; p_suspend?: boolean; p_user_id: string }
        Returns: undefined
      }
      sync_role_to_app_metadata: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      verification_queue: {
        Args: never
        Returns: {
          account_age_days: number
          current_level: Database["public"]["Enums"]["verification_level"]
          document_count: number
          full_name: string
          hours_waiting: number
          known_institution: boolean
          request_id: string
          requested_level: Database["public"]["Enums"]["verification_level"]
          scholar_id: string
          slug: string
          status: Database["public"]["Enums"]["verification_status"]
          submitted_at: string
        }[]
      }
      warn_expiring_documents: {
        Args: { p_within_days?: number }
        Returns: number
      }
    }
    Enums: {
      app_role: "seeker" | "scholar" | "moderator" | "admin"
      application_status: "sent" | "shortlisted" | "declined" | "withdrawn"
      booking_status:
        | "pending"
        | "accepted"
        | "declined"
        | "confirmed"
        | "in_progress"
        | "completed"
        | "cancelled"
        | "no_show"
        | "expired"
      document_type:
        | "hifz_certificate"
        | "alim_certificate"
        | "ifta_certificate"
        | "qirat_certificate"
        | "degree"
        | "govt_id"
        | "experience_letter"
        | "other"
      gender_t: "male" | "female"
      listing_status: "draft" | "listed" | "unlisted" | "suspended"
      marital_status_t: "single" | "married" | "divorced" | "widowed"
      notification_kind:
        | "booking_request"
        | "booking_update"
        | "message"
        | "review"
        | "verification"
        | "system"
      proficiency: "basic" | "conversational" | "fluent" | "native"
      rate_period: "hour" | "session" | "day" | "month" | "event"
      report_status: "open" | "actioned" | "dismissed" | "escalated"
      request_audience:
        | "myself"
        | "children"
        | "family"
        | "institute"
        | "masjid"
      request_status: "open" | "paused" | "fulfilled" | "expired" | "withdrawn"
      scholar_title:
        | "hafiz"
        | "qari"
        | "alim"
        | "maulana"
        | "mufti"
        | "imam"
        | "teacher"
      teaches_gender_t: "male" | "female" | "both"
      teaching_mode: "online" | "offline" | "both"
      time_of_day: "morning" | "afternoon" | "evening" | "night"
      verification_level:
        | "unverified"
        | "email_verified"
        | "id_verified"
        | "document_verified"
        | "institution_endorsed"
      verification_status:
        | "pending"
        | "info_requested"
        | "approved"
        | "rejected"
        | "withdrawn"
    }
    CompositeTypes: {
      request_card: {
        id: string | null
        reference: string | null
        title: string | null
        audience: Database["public"]["Enums"]["request_audience"] | null
        mode: Database["public"]["Enums"]["teaching_mode"] | null
        times: Database["public"]["Enums"]["time_of_day"][] | null
        desired_titles: Database["public"]["Enums"]["scholar_title"][] | null
        learner_count: number | null
        learner_gender: Database["public"]["Enums"]["teaches_gender_t"] | null
        city_name: string | null
        state_name: string | null
        country_name: string | null
        budget_min_minor: number | null
        budget_max_minor: number | null
        budget_currency: string | null
        budget_period: Database["public"]["Enums"]["rate_period"] | null
        notes: string | null
        service_slugs: string[] | null
        service_names: string[] | null
        application_count: number | null
        has_applied: boolean | null
        created_at: string | null
        expires_at: string | null
        total_count: number | null
      }
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      app_role: ["seeker", "scholar", "moderator", "admin"],
      application_status: ["sent", "shortlisted", "declined", "withdrawn"],
      booking_status: [
        "pending",
        "accepted",
        "declined",
        "confirmed",
        "in_progress",
        "completed",
        "cancelled",
        "no_show",
        "expired",
      ],
      document_type: [
        "hifz_certificate",
        "alim_certificate",
        "ifta_certificate",
        "qirat_certificate",
        "degree",
        "govt_id",
        "experience_letter",
        "other",
      ],
      gender_t: ["male", "female"],
      listing_status: ["draft", "listed", "unlisted", "suspended"],
      marital_status_t: ["single", "married", "divorced", "widowed"],
      notification_kind: [
        "booking_request",
        "booking_update",
        "message",
        "review",
        "verification",
        "system",
      ],
      proficiency: ["basic", "conversational", "fluent", "native"],
      rate_period: ["hour", "session", "day", "month", "event"],
      report_status: ["open", "actioned", "dismissed", "escalated"],
      request_audience: ["myself", "children", "family", "institute", "masjid"],
      request_status: ["open", "paused", "fulfilled", "expired", "withdrawn"],
      scholar_title: [
        "hafiz",
        "qari",
        "alim",
        "maulana",
        "mufti",
        "imam",
        "teacher",
      ],
      teaches_gender_t: ["male", "female", "both"],
      teaching_mode: ["online", "offline", "both"],
      time_of_day: ["morning", "afternoon", "evening", "night"],
      verification_level: [
        "unverified",
        "email_verified",
        "id_verified",
        "document_verified",
        "institution_endorsed",
      ],
      verification_status: [
        "pending",
        "info_requested",
        "approved",
        "rejected",
        "withdrawn",
      ],
    },
  },
} as const

