export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      account_onboarding: {
        Row: {
          created_at: string
          password_required: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          password_required?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          password_required?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_onboarding_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_email_allowlist: {
        Row: {
          created_at: string
          email: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
        }
        Update: {
          created_at?: string
          email?: string
        }
        Relationships: []
      }
      ai_features: {
        Row: {
          category: string | null
          created_at: string
          description: string | null
          id: string
          is_enabled: boolean | null
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_enabled?: boolean | null
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_enabled?: boolean | null
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_recommendations: {
        Row: {
          action_type: string | null
          category: string | null
          created_at: string
          description: string | null
          id: string
          metadata: Json | null
          pharmacy_id: string | null
          product_id: string | null
          severity: string | null
          status: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          action_type?: string | null
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          metadata?: Json | null
          pharmacy_id?: string | null
          product_id?: string | null
          severity?: string | null
          status?: string | null
          title: string
        }
        Update: {
          action_type?: string | null
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          metadata?: Json | null
          pharmacy_id?: string | null
          product_id?: string | null
          severity?: string | null
          status?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_recommendations_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_recommendations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_report_lock: {
        Row: {
          created_at: string
          id: number
          lease_until: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: number
          lease_until?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: number
          lease_until?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_report_preferences: {
        Row: {
          created_at: string
          delivery_hour: number
          enabled: boolean
          frequency: string
          id: string
          language: string
          pause_reason: string | null
          pharmacy_id: string
          recipient_ids: string[]
          topics: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delivery_hour?: number
          enabled?: boolean
          frequency: string
          id?: string
          language?: string
          pause_reason?: string | null
          pharmacy_id: string
          recipient_ids?: string[]
          topics?: string[]
          updated_at?: string
        }
        Update: {
          created_at?: string
          delivery_hour?: number
          enabled?: boolean
          frequency?: string
          id?: string
          language?: string
          pause_reason?: string | null
          pharmacy_id?: string
          recipient_ids?: string[]
          topics?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_report_preferences_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_report_runs: {
        Row: {
          created_at: string
          error: string | null
          id: string
          lease_until: string
          period_key: string
          preference_id: string
          recipient_id: string
          status: string
          summary: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          id?: string
          lease_until?: string
          period_key: string
          preference_id: string
          recipient_id: string
          status?: string
          summary?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          error?: string | null
          id?: string
          lease_until?: string
          period_key?: string
          preference_id?: string
          recipient_id?: string
          status?: string
          summary?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_report_runs_preference_id_fkey"
            columns: ["preference_id"]
            isOneToOne: false
            referencedRelation: "ai_report_preferences"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_request_logs: {
        Row: {
          created_at: string
          execution_time_ms: number | null
          feature_slug: string
          id: string
          pharmacy_id: string | null
          prompt_summary: string | null
          response_summary: string | null
          status: string | null
          tokens_used: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          execution_time_ms?: number | null
          feature_slug: string
          id?: string
          pharmacy_id?: string | null
          prompt_summary?: string | null
          response_summary?: string | null
          status?: string | null
          tokens_used?: number | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          execution_time_ms?: number | null
          feature_slug?: string
          id?: string
          pharmacy_id?: string | null
          prompt_summary?: string | null
          response_summary?: string | null
          status?: string | null
          tokens_used?: number | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_request_logs_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_request_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          entity: string
          entity_id: string | null
          id: string
          ip_address: string | null
          pharmacy_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          entity?: string
          entity_id?: string | null
          id?: string
          ip_address?: string | null
          pharmacy_id?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          entity?: string
          entity_id?: string | null
          id?: string
          ip_address?: string | null
          pharmacy_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      branches: {
        Row: {
          address: string | null
          code: string | null
          created_at: string
          id: string
          is_active: boolean | null
          is_main: boolean | null
          manager_id: string | null
          name: string
          pharmacy_id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          code?: string | null
          created_at?: string
          id?: string
          is_active?: boolean | null
          is_main?: boolean | null
          manager_id?: string | null
          name: string
          pharmacy_id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          code?: string | null
          created_at?: string
          id?: string
          is_active?: boolean | null
          is_main?: boolean | null
          manager_id?: string | null
          name?: string
          pharmacy_id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "branches_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "branches_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      business_document_events: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          document_id: string
          id: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          document_id: string
          id?: string
          note?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          document_id?: string
          id?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "business_document_events_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "business_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      business_documents: {
        Row: {
          created_at: string
          created_by: string | null
          customer: NonNullable<Json>
          delivery_info: string | null
          discount: number
          doc_number: string
          doc_type: string
          id: string
          items: NonNullable<Json>
          notes: string | null
          payment_info: string | null
          pharmacy_id: string
          source_sale_id: string | null
          status: string
          subtotal: number
          tax: number
          tax_rate: number
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          customer?: NonNullable<Json>
          delivery_info?: string | null
          discount?: number
          doc_number: string
          doc_type: string
          id?: string
          items?: NonNullable<Json>
          notes?: string | null
          payment_info?: string | null
          pharmacy_id: string
          source_sale_id?: string | null
          status?: string
          subtotal?: number
          tax?: number
          tax_rate?: number
          total?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          customer?: NonNullable<Json>
          delivery_info?: string | null
          discount?: number
          doc_number?: string
          doc_type?: string
          id?: string
          items?: NonNullable<Json>
          notes?: string | null
          payment_info?: string | null
          pharmacy_id?: string
          source_sale_id?: string | null
          status?: string
          subtotal?: number
          tax?: number
          tax_rate?: number
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_documents_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_documents_source_sale_id_fkey"
            columns: ["source_sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      business_report_preferences: {
        Row: {
          layout: NonNullable<Json>
          pharmacy_id: string
          revision: number
          theme: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          layout?: NonNullable<Json>
          pharmacy_id: string
          revision?: number
          theme?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          layout?: NonNullable<Json>
          pharmacy_id?: string
          revision?: number
          theme?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_report_preferences_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_report_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      business_stock_connections: {
        Row: {
          buyer_id: string
          enabled: boolean
          granted_by: string
          source_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          enabled?: boolean
          granted_by: string
          source_id: string
          updated_at?: string
        }
        Update: {
          buyer_id?: string
          enabled?: boolean
          granted_by?: string
          source_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_stock_connections_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_stock_connections_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean | null
          name: string
          pharmacy_id: string | null
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          pharmacy_id?: string | null
          slug: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          pharmacy_id?: string | null
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_submissions: {
        Row: {
          business_name: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          message: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          business_name?: string | null
          created_at?: string
          email: string
          full_name: string
          id?: string
          message: string
          phone?: string | null
        }
        Update: {
          business_name?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          message?: string
          phone?: string | null
        }
        Relationships: []
      }
      covlo_document_reviews: {
        Row: {
          branch_id: string
          business_payload: Json | null
          business_revision: number
          business_status: string | null
          capture_adjustments: Json | null
          capture_id: string
          capture_mode: string
          chunks: NonNullable<Json>
          classification: NonNullable<Json>
          created_at: string
          expected_chunks: number
          expires_at: string
          file_name: string
          fingerprint: string
          group_id: string | null
          id: string
          imported_at: string | null
          kind: string
          last_error: string | null
          mime_type: string | null
          original_path: string | null
          page_order: number
          parent_capture_id: string | null
          pharmacy_id: string
          processed_fingerprint: string | null
          processed_path: string | null
          processing_status: string
          raw_sources: NonNullable<Json>
          result: Json | null
          revision: number
          session_id: string | null
          source_count: number
          status: string
          target_row_id: string | null
          thread_id: string | null
          updated_at: string
          user_id: string
          validation: Json | null
          verification: Json | null
          work_revision: number
          working: Json | null
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          business_payload?: Json | null
          business_revision?: number
          business_status?: string | null
          capture_adjustments?: Json | null
          capture_id?: string
          capture_mode?: string
          chunks?: NonNullable<Json>
          classification?: NonNullable<Json>
          created_at?: string
          expected_chunks: number
          expires_at?: string
          file_name: string
          fingerprint: string
          group_id?: string | null
          id?: string
          imported_at?: string | null
          kind: string
          last_error?: string | null
          mime_type?: string | null
          original_path?: string | null
          page_order?: number
          parent_capture_id?: string | null
          pharmacy_id: string
          processed_fingerprint?: string | null
          processed_path?: string | null
          processing_status?: string
          raw_sources?: NonNullable<Json>
          result?: Json | null
          revision?: number
          session_id?: string | null
          source_count: number
          status?: string
          target_row_id?: string | null
          thread_id?: string | null
          updated_at?: string
          user_id: string
          validation?: Json | null
          verification?: Json | null
          work_revision?: number
          working?: Json | null
        }
        Update: {
          branch_id?: string
          business_payload?: Json | null
          business_revision?: number
          business_status?: string | null
          capture_adjustments?: Json | null
          capture_id?: string
          capture_mode?: string
          chunks?: NonNullable<Json>
          classification?: NonNullable<Json>
          created_at?: string
          expected_chunks?: number
          expires_at?: string
          file_name?: string
          fingerprint?: string
          group_id?: string | null
          id?: string
          imported_at?: string | null
          kind?: string
          last_error?: string | null
          mime_type?: string | null
          original_path?: string | null
          page_order?: number
          parent_capture_id?: string | null
          pharmacy_id?: string
          processed_fingerprint?: string | null
          processed_path?: string | null
          processing_status?: string
          raw_sources?: NonNullable<Json>
          result?: Json | null
          revision?: number
          session_id?: string | null
          source_count?: number
          status?: string
          target_row_id?: string | null
          thread_id?: string | null
          updated_at?: string
          user_id?: string
          validation?: Json | null
          verification?: Json | null
          work_revision?: number
          working?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "covlo_document_reviews_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "covlo_document_reviews_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "covlo_document_reviews_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "datamap_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "covlo_document_reviews_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "covlo_threads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "covlo_document_reviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "datamap_parent_capture_fk"
            columns: ["parent_capture_id"]
            isOneToOne: false
            referencedRelation: "covlo_document_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      covlo_messages: {
        Row: {
          branch_id: string | null
          content: string
          created_at: string
          id: string
          pharmacy_id: string
          role: string
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          content: string
          created_at?: string
          id?: string
          pharmacy_id: string
          role: string
          thread_id: string
          user_id?: string
        }
        Update: {
          branch_id?: string | null
          content?: string
          created_at?: string
          id?: string
          pharmacy_id?: string
          role?: string
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "covlo_messages_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "covlo_messages_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "covlo_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "covlo_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      covlo_threads: {
        Row: {
          branch_id: string | null
          created_at: string
          id: string
          pharmacy_id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          id?: string
          pharmacy_id: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          id?: string
          pharmacy_id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "covlo_threads_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "covlo_threads_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      covlo_usage_audits: {
        Row: {
          actor_user_id: string
          branch_id: string | null
          completion_tokens: number
          created_at: string
          feature_slug: string
          finalized_at: string | null
          id: string
          metering_basis: string
          model: string | null
          period_start: string
          pharmacy_id: string
          prompt_tokens: number
          reserved_tokens: number
          status: string
          thread_id: string | null
          tool_names: string[]
          total_tokens: number
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          branch_id?: string | null
          completion_tokens?: number
          created_at?: string
          feature_slug?: string
          finalized_at?: string | null
          id?: string
          metering_basis?: string
          model?: string | null
          period_start?: string
          pharmacy_id: string
          prompt_tokens?: number
          reserved_tokens?: number
          status?: string
          thread_id?: string | null
          tool_names?: string[]
          total_tokens?: number
        }
        Update: {
          actor_user_id?: string
          branch_id?: string | null
          completion_tokens?: number
          created_at?: string
          feature_slug?: string
          finalized_at?: string | null
          id?: string
          metering_basis?: string
          model?: string | null
          period_start?: string
          pharmacy_id?: string
          prompt_tokens?: number
          reserved_tokens?: number
          status?: string
          thread_id?: string | null
          tool_names?: string[]
          total_tokens?: number
        }
        Relationships: [
          {
            foreignKeyName: "covlo_usage_audits_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "covlo_usage_audits_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "covlo_usage_audits_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "covlo_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          address: string | null
          allergies: string | null
          chronic_conditions: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          pharmacy_id: string | null
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          allergies?: string | null
          chronic_conditions?: string | null
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          pharmacy_id?: string | null
          phone?: string | null
        }
        Update: {
          address?: string | null
          allergies?: string | null
          chronic_conditions?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          pharmacy_id?: string | null
          phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      datamap_business_reports: {
        Row: {
          branch_id: string
          created_at: string
          created_by: string
          destination: string
          document_type: string
          ends_on: string | null
          file_name: string
          fingerprint: string
          id: string
          original_path: string
          payload: NonNullable<Json>
          pharmacy_id: string
          review_id: string
          starts_on: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          created_by: string
          destination: string
          document_type: string
          ends_on?: string | null
          file_name: string
          fingerprint: string
          id?: string
          original_path: string
          payload: NonNullable<Json>
          pharmacy_id: string
          review_id: string
          starts_on?: string | null
        }
        Update: {
          branch_id?: string
          created_at?: string
          created_by?: string
          destination?: string
          document_type?: string
          ends_on?: string | null
          file_name?: string
          fingerprint?: string
          id?: string
          original_path?: string
          payload?: NonNullable<Json>
          pharmacy_id?: string
          review_id?: string
          starts_on?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "datamap_business_reports_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "datamap_business_reports_branch_id_pharmacy_id_fkey"
            columns: ["branch_id", "pharmacy_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id", "pharmacy_id"]
          },
          {
            foreignKeyName: "datamap_business_reports_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "datamap_business_reports_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: true
            referencedRelation: "covlo_document_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      datamap_business_versions: {
        Row: {
          actor_id: string
          after_value: NonNullable<Json>
          before_value: Json | null
          created_at: string
          id: string
          reason: string
          review_id: string
          revision: number
          stage: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          after_value: NonNullable<Json>
          before_value?: Json | null
          created_at?: string
          id?: string
          reason: string
          review_id: string
          revision: number
          stage: string
        }
        Update: {
          actor_id?: string
          after_value?: NonNullable<Json>
          before_value?: Json | null
          created_at?: string
          id?: string
          reason?: string
          review_id?: string
          revision?: number
          stage?: string
        }
        Relationships: [
          {
            foreignKeyName: "datamap_business_versions_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "covlo_document_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      datamap_document_links: {
        Row: {
          child_id: string
          child_revision: number
          created_at: string
          created_by: string
          parent_id: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          child_revision: number
          created_at?: string
          created_by: string
          parent_id: string
        }
        Update: {
          child_id?: string
          child_revision?: number
          created_at?: string
          created_by?: string
          parent_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "datamap_document_links_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: true
            referencedRelation: "covlo_document_reviews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "datamap_document_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "datamap_document_links_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "covlo_document_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      datamap_mapping_profiles: {
        Row: {
          created_at: string
          id: string
          mapping: NonNullable<Json>
          name: string
          pharmacy_id: string
          target: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          mapping: NonNullable<Json>
          name: string
          pharmacy_id: string
          target: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          mapping?: NonNullable<Json>
          name?: string
          pharmacy_id?: string
          target?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "datamap_mapping_profiles_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "datamap_mapping_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      datamap_product_aliases: {
        Row: {
          alias: string
          approved_by: string
          created_at: string
          id: string
          pharmacy_id: string
          product_id: string
          review_id: string
          supplier_id: string | null
        }
        ComputedFields: never
        Insert: {
          alias: string
          approved_by: string
          created_at?: string
          id?: string
          pharmacy_id: string
          product_id: string
          review_id: string
          supplier_id?: string | null
        }
        Update: {
          alias?: string
          approved_by?: string
          created_at?: string
          id?: string
          pharmacy_id?: string
          product_id?: string
          review_id?: string
          supplier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "datamap_product_aliases_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "datamap_product_aliases_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "datamap_product_aliases_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "datamap_product_aliases_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "covlo_document_reviews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "datamap_product_aliases_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      datamap_sessions: {
        Row: {
          branch_id: string
          created_at: string
          id: string
          name: string
          pharmacy_id: string
          revision: number
          settings: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          id?: string
          name: string
          pharmacy_id: string
          revision?: number
          settings?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          id?: string
          name?: string
          pharmacy_id?: string
          revision?: number
          settings?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "datamap_sessions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "datamap_sessions_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "datamap_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      datamap_versions: {
        Row: {
          actor_id: string
          changes: NonNullable<Json>
          created_at: string
          evidence: Json | null
          id: string
          reason: string
          review_id: string
          revision: number
          snapshot: NonNullable<Json>
          stage: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          changes?: NonNullable<Json>
          created_at?: string
          evidence?: Json | null
          id?: string
          reason: string
          review_id: string
          revision: number
          snapshot: NonNullable<Json>
          stage: string
        }
        Update: {
          actor_id?: string
          changes?: NonNullable<Json>
          created_at?: string
          evidence?: Json | null
          id?: string
          reason?: string
          review_id?: string
          revision?: number
          snapshot?: NonNullable<Json>
          stage?: string
        }
        Relationships: [
          {
            foreignKeyName: "datamap_versions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "datamap_versions_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "covlo_document_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      deliveries: {
        Row: {
          created_at: string
          destination_address: string
          id: string
          notes: string | null
          pharmacy_id: string
          rider_id: string | null
          sale_id: string | null
          status: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          destination_address: string
          id?: string
          notes?: string | null
          pharmacy_id: string
          rider_id?: string | null
          sale_id?: string | null
          status?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          destination_address?: string
          id?: string
          notes?: string | null
          pharmacy_id?: string
          rider_id?: string | null
          sale_id?: string | null
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deliveries_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_job_events: {
        Row: {
          action: string | null
          actor_id: string | null
          actor_role: string | null
          created_at: string
          id: string
          job_id: string
          lat: number | null
          lng: number | null
          new_status: string | null
          note: string | null
          previous_rider_id: string | null
          previous_status: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          action?: string | null
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          id?: string
          job_id: string
          lat?: number | null
          lng?: number | null
          new_status?: string | null
          note?: string | null
          previous_rider_id?: string | null
          previous_status?: string | null
          status: string
        }
        Update: {
          action?: string | null
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          id?: string
          job_id?: string
          lat?: number | null
          lng?: number | null
          new_status?: string | null
          note?: string | null
          previous_rider_id?: string | null
          previous_status?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_job_events_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "delivery_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_jobs: {
        Row: {
          accepted_at: string | null
          assignment_state: string
          buyer_pharmacy_id: string | null
          cancelled_at: string | null
          collected_at: string | null
          created_at: string
          created_by: string | null
          delivered_at: string | null
          destination_arrived_at: string | null
          dropoff_address: string
          dropoff_lat: number | null
          dropoff_lng: number | null
          exception_reason: string | null
          failed_at: string | null
          id: string
          note: string | null
          pharmacy_id: string
          pickup_address: string | null
          pickup_arrived_at: string | null
          pickup_branch_id: string | null
          pickup_lat: number | null
          pickup_lng: number | null
          pickup_started_at: string | null
          recipient_name: string | null
          recipient_phone: string | null
          returned_at: string | null
          rider_id: string | null
          rider_lat: number | null
          rider_lng: number | null
          rider_seen_at: string | null
          sale_id: string | null
          signature: string | null
          signed_name: string | null
          status: string
          tracking_number: string
          updated_at: string
          wholesale_order_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          assignment_state?: string
          buyer_pharmacy_id?: string | null
          cancelled_at?: string | null
          collected_at?: string | null
          created_at?: string
          created_by?: string | null
          delivered_at?: string | null
          destination_arrived_at?: string | null
          dropoff_address: string
          dropoff_lat?: number | null
          dropoff_lng?: number | null
          exception_reason?: string | null
          failed_at?: string | null
          id?: string
          note?: string | null
          pharmacy_id: string
          pickup_address?: string | null
          pickup_arrived_at?: string | null
          pickup_branch_id?: string | null
          pickup_lat?: number | null
          pickup_lng?: number | null
          pickup_started_at?: string | null
          recipient_name?: string | null
          recipient_phone?: string | null
          returned_at?: string | null
          rider_id?: string | null
          rider_lat?: number | null
          rider_lng?: number | null
          rider_seen_at?: string | null
          sale_id?: string | null
          signature?: string | null
          signed_name?: string | null
          status?: string
          tracking_number: string
          updated_at?: string
          wholesale_order_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          assignment_state?: string
          buyer_pharmacy_id?: string | null
          cancelled_at?: string | null
          collected_at?: string | null
          created_at?: string
          created_by?: string | null
          delivered_at?: string | null
          destination_arrived_at?: string | null
          dropoff_address?: string
          dropoff_lat?: number | null
          dropoff_lng?: number | null
          exception_reason?: string | null
          failed_at?: string | null
          id?: string
          note?: string | null
          pharmacy_id?: string
          pickup_address?: string | null
          pickup_arrived_at?: string | null
          pickup_branch_id?: string | null
          pickup_lat?: number | null
          pickup_lng?: number | null
          pickup_started_at?: string | null
          recipient_name?: string | null
          recipient_phone?: string | null
          returned_at?: string | null
          rider_id?: string | null
          rider_lat?: number | null
          rider_lng?: number | null
          rider_seen_at?: string | null
          sale_id?: string | null
          signature?: string | null
          signed_name?: string | null
          status?: string
          tracking_number?: string
          updated_at?: string
          wholesale_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "delivery_jobs_buyer_pharmacy_id_fkey"
            columns: ["buyer_pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_jobs_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_jobs_pickup_branch_id_fkey"
            columns: ["pickup_branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_jobs_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_jobs_wholesale_order_id_fkey"
            columns: ["wholesale_order_id"]
            isOneToOne: false
            referencedRelation: "wholesale_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_shifts: {
        Row: {
          accepted_at: string | null
          auto_started: boolean
          branch_id: string | null
          break_seconds: number
          break_started_at: string | null
          cash_difference: number | null
          close_note: string | null
          close_summary: Json | null
          counted_cash: number | null
          created_at: string
          drawer_label: string | null
          ended_at: string | null
          expected_cash: number | null
          extended_minutes: number
          handover_cash: number | null
          handover_from_shift: string | null
          handover_notes: Json | null
          handover_to: string | null
          id: string
          last_activity_at: string | null
          note: string | null
          opening_cash: number
          pharmacy_id: string
          received_cash: number | null
          received_note: string | null
          review_note: string | null
          review_status: string
          reviewed_at: string | null
          reviewed_by: string | null
          sales_summary: Json | null
          scheduled_minutes: number
          shift_number: string | null
          started_at: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          auto_started?: boolean
          branch_id?: string | null
          break_seconds?: number
          break_started_at?: string | null
          cash_difference?: number | null
          close_note?: string | null
          close_summary?: Json | null
          counted_cash?: number | null
          created_at?: string
          drawer_label?: string | null
          ended_at?: string | null
          expected_cash?: number | null
          extended_minutes?: number
          handover_cash?: number | null
          handover_from_shift?: string | null
          handover_notes?: Json | null
          handover_to?: string | null
          id?: string
          last_activity_at?: string | null
          note?: string | null
          opening_cash?: number
          pharmacy_id: string
          received_cash?: number | null
          received_note?: string | null
          review_note?: string | null
          review_status?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          sales_summary?: Json | null
          scheduled_minutes?: number
          shift_number?: string | null
          started_at?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          accepted_at?: string | null
          auto_started?: boolean
          branch_id?: string | null
          break_seconds?: number
          break_started_at?: string | null
          cash_difference?: number | null
          close_note?: string | null
          close_summary?: Json | null
          counted_cash?: number | null
          created_at?: string
          drawer_label?: string | null
          ended_at?: string | null
          expected_cash?: number | null
          extended_minutes?: number
          handover_cash?: number | null
          handover_from_shift?: string | null
          handover_notes?: Json | null
          handover_to?: string | null
          id?: string
          last_activity_at?: string | null
          note?: string | null
          opening_cash?: number
          pharmacy_id?: string
          received_cash?: number | null
          received_note?: string | null
          review_note?: string | null
          review_status?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          sales_summary?: Json | null
          scheduled_minutes?: number
          shift_number?: string | null
          started_at?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_shifts_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_shifts_handover_from_shift_fkey"
            columns: ["handover_from_shift"]
            isOneToOne: false
            referencedRelation: "employee_shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_shifts_handover_to_fkey"
            columns: ["handover_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_shifts_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_shifts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          description: string | null
          expense_date: string | null
          id: string
          pharmacy_id: string | null
          recorded_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          category: string
          created_at?: string
          description?: string | null
          expense_date?: string | null
          id?: string
          pharmacy_id?: string | null
          recorded_by?: string | null
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          description?: string | null
          expense_date?: string | null
          id?: string
          pharmacy_id?: string | null
          recorded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      generated_business_reports: {
        Row: {
          as_of: string
          branch_id: string | null
          created_at: string
          created_by: string
          filters: NonNullable<Json>
          id: string
          kind: string
          pharmacy_id: string
          theme: string
        }
        ComputedFields: never
        Insert: {
          as_of?: string
          branch_id?: string | null
          created_at?: string
          created_by: string
          filters: NonNullable<Json>
          id?: string
          kind: string
          pharmacy_id: string
          theme: string
        }
        Update: {
          as_of?: string
          branch_id?: string | null
          created_at?: string
          created_by?: string
          filters?: NonNullable<Json>
          id?: string
          kind?: string
          pharmacy_id?: string
          theme?: string
        }
        Relationships: [
          {
            foreignKeyName: "generated_business_reports_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_business_reports_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_business_reports_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      import_history: {
        Row: {
          created_at: string
          created_by: string
          error_message: string | null
          failed_count: number
          file_name: string
          fingerprint: string
          id: string
          module: string
          pharmacy_id: string
          status: string
          successful_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          error_message?: string | null
          failed_count?: number
          file_name: string
          fingerprint: string
          id?: string
          module: string
          pharmacy_id: string
          status: string
          successful_count?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          error_message?: string | null
          failed_count?: number
          file_name?: string
          fingerprint?: string
          id?: string
          module?: string
          pharmacy_id?: string
          status?: string
          successful_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "import_history_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_batches: {
        Row: {
          batch_number: string
          branch_id: string | null
          cost_per_unit: number | null
          created_at: string
          expiry_date: string
          id: string
          manufacturing_date: string | null
          pharmacy_id: string
          product_id: string
          quantity: number
          received_date: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_number: string
          branch_id?: string | null
          cost_per_unit?: number | null
          created_at?: string
          expiry_date: string
          id?: string
          manufacturing_date?: string | null
          pharmacy_id: string
          product_id: string
          quantity?: number
          received_date?: string | null
          updated_at?: string
        }
        Update: {
          batch_number?: string
          branch_id?: string | null
          cost_per_unit?: number | null
          created_at?: string
          expiry_date?: string
          id?: string
          manufacturing_date?: string | null
          pharmacy_id?: string
          product_id?: string
          quantity?: number
          received_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_batches_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_batches_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_batches_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          kind: string
          link: string | null
          pharmacy_id: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          link?: string | null
          pharmacy_id?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          link?: string | null
          pharmacy_id?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      offline_operations: {
        Row: {
          branch_id: string | null
          captured_at: string
          id: string
          kind: string
          pharmacy_id: string | null
          request_hash: string
          result: NonNullable<Json>
          synced_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          captured_at: string
          id: string
          kind: string
          pharmacy_id?: string | null
          request_hash: string
          result: NonNullable<Json>
          synced_at?: string
          user_id: string
        }
        Update: {
          branch_id?: string | null
          captured_at?: string
          id?: string
          kind?: string
          pharmacy_id?: string | null
          request_hash?: string
          result?: NonNullable<Json>
          synced_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "offline_operations_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offline_operations_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      order_receipt_discrepancies: {
        Row: {
          accepted_by: string | null
          item_issues: NonNullable<Json>
          note: string
          order_id: string
          proposal_note: string | null
          proposed_by: string | null
          reported_at: string
          reported_by: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          revision: number
          state: string
        }
        ComputedFields: never
        Insert: {
          accepted_by?: string | null
          item_issues?: NonNullable<Json>
          note: string
          order_id: string
          proposal_note?: string | null
          proposed_by?: string | null
          reported_at?: string
          reported_by: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          revision?: number
          state?: string
        }
        Update: {
          accepted_by?: string | null
          item_issues?: NonNullable<Json>
          note?: string
          order_id?: string
          proposal_note?: string | null
          proposed_by?: string | null
          reported_at?: string
          reported_by?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          revision?: number
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_receipt_discrepancies_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "wholesale_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_resolution_events: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          id: string
          items: NonNullable<Json>
          note: string
          order_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          id?: string
          items?: NonNullable<Json>
          note: string
          order_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          id?: string
          items?: NonNullable<Json>
          note?: string
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_resolution_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "wholesale_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      pharmacies: {
        Row: {
          address: string | null
          approved_at: string | null
          approved_by: string | null
          billing_choice: string
          business_type: string
          city: string | null
          country: string | null
          created_at: string
          email: string | null
          id: string
          name: string
          owner_id: string | null
          owner_name: string | null
          phone: string | null
          plan_id: string | null
          registration_number: string | null
          review_note: string | null
          settings: Json | null
          status: Database["public"]["Enums"]["pharmacy_status"] | null
          subscription_ends_at: string | null
          tax_number: string | null
          trial_ends_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          approved_at?: string | null
          approved_by?: string | null
          billing_choice?: string
          business_type?: string
          city?: string | null
          country?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name: string
          owner_id?: string | null
          owner_name?: string | null
          phone?: string | null
          plan_id?: string | null
          registration_number?: string | null
          review_note?: string | null
          settings?: Json | null
          status?: Database["public"]["Enums"]["pharmacy_status"] | null
          subscription_ends_at?: string | null
          tax_number?: string | null
          trial_ends_at?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          approved_at?: string | null
          approved_by?: string | null
          billing_choice?: string
          business_type?: string
          city?: string | null
          country?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          owner_id?: string | null
          owner_name?: string | null
          phone?: string | null
          plan_id?: string | null
          registration_number?: string | null
          review_note?: string | null
          settings?: Json | null
          status?: Database["public"]["Enums"]["pharmacy_status"] | null
          subscription_ends_at?: string | null
          tax_number?: string | null
          trial_ends_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pharmacies_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pharmacies_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      pharmacy_access_roles: {
        Row: {
          code: string
          id: string
          is_default: boolean
          legacy_role: Database["public"]["Enums"]["user_role"]
          name: string
          permissions: string[]
          pharmacy_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          id?: string
          is_default?: boolean
          legacy_role?: Database["public"]["Enums"]["user_role"]
          name: string
          permissions?: string[]
          pharmacy_id: string
          updated_at?: string
        }
        Update: {
          code?: string
          id?: string
          is_default?: boolean
          legacy_role?: Database["public"]["Enums"]["user_role"]
          name?: string
          permissions?: string[]
          pharmacy_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pharmacy_access_roles_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      pharmacy_invites: {
        Row: {
          accepted_at: string | null
          access_role_id: string | null
          branch_id: string | null
          branch_ids: string[] | null
          branch_permissions: NonNullable<Json>
          created_at: string
          email: string
          employment_status: string | null
          full_name: string | null
          id: string
          invited_by: string | null
          job_title: string | null
          organization_access: boolean
          pharmacy_id: string
          phone: string | null
          role: Database["public"]["Enums"]["user_role"]
          staff_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          access_role_id?: string | null
          branch_id?: string | null
          branch_ids?: string[] | null
          branch_permissions?: NonNullable<Json>
          created_at?: string
          email: string
          employment_status?: string | null
          full_name?: string | null
          id?: string
          invited_by?: string | null
          job_title?: string | null
          organization_access?: boolean
          pharmacy_id: string
          phone?: string | null
          role: Database["public"]["Enums"]["user_role"]
          staff_id?: string | null
          status?: string
        }
        Update: {
          accepted_at?: string | null
          access_role_id?: string | null
          branch_id?: string | null
          branch_ids?: string[] | null
          branch_permissions?: NonNullable<Json>
          created_at?: string
          email?: string
          employment_status?: string | null
          full_name?: string | null
          id?: string
          invited_by?: string | null
          job_title?: string | null
          organization_access?: boolean
          pharmacy_id?: string
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          staff_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "pharmacy_invites_access_role_id_fkey"
            columns: ["access_role_id"]
            isOneToOne: false
            referencedRelation: "pharmacy_access_roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pharmacy_invites_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pharmacy_invites_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      pharmacy_memberships: {
        Row: {
          access_revision: number
          access_role_id: string | null
          branch_id: string | null
          branch_ids: string[] | null
          branch_permissions: NonNullable<Json>
          created_at: string
          employment_status: string | null
          id: string
          is_active: boolean | null
          job_title: string | null
          organization_access: boolean
          pharmacy_id: string
          phone: string | null
          role: Database["public"]["Enums"]["user_role"]
          staff_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_revision?: number
          access_role_id?: string | null
          branch_id?: string | null
          branch_ids?: string[] | null
          branch_permissions?: NonNullable<Json>
          created_at?: string
          employment_status?: string | null
          id?: string
          is_active?: boolean | null
          job_title?: string | null
          organization_access?: boolean
          pharmacy_id: string
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          staff_id?: string | null
          user_id: string
        }
        Update: {
          access_revision?: number
          access_role_id?: string | null
          branch_id?: string | null
          branch_ids?: string[] | null
          branch_permissions?: NonNullable<Json>
          created_at?: string
          employment_status?: string | null
          id?: string
          is_active?: boolean | null
          job_title?: string | null
          organization_access?: boolean
          pharmacy_id?: string
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          staff_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pharmacy_memberships_access_role_id_fkey"
            columns: ["access_role_id"]
            isOneToOne: false
            referencedRelation: "pharmacy_access_roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pharmacy_memberships_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pharmacy_memberships_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pharmacy_memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      prescriptions: {
        Row: {
          branch_id: string | null
          created_at: string
          created_by: string | null
          dispensed_at: string | null
          dispensed_by: string | null
          id: string
          items: NonNullable<Json>
          notes: string | null
          patient_name: string
          patient_phone: string | null
          pharmacy_id: string
          prescriber: string | null
          review_note: string | null
          sale_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          dispensed_at?: string | null
          dispensed_by?: string | null
          id?: string
          items?: NonNullable<Json>
          notes?: string | null
          patient_name: string
          patient_phone?: string | null
          pharmacy_id: string
          prescriber?: string | null
          review_note?: string | null
          sale_id?: string | null
          status?: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          dispensed_at?: string | null
          dispensed_by?: string | null
          id?: string
          items?: NonNullable<Json>
          notes?: string | null
          patient_name?: string
          patient_phone?: string | null
          pharmacy_id?: string
          prescriber?: string | null
          review_note?: string | null
          sale_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "prescriptions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prescriptions_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prescriptions_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      procurement_idempotency: {
        Row: {
          created_at: string
          created_by: string
          operation: string
          pharmacy_id: string
          request_key: string
          result: NonNullable<Json>
          target_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          operation: string
          pharmacy_id: string
          request_key: string
          result: NonNullable<Json>
          target_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          operation?: string
          pharmacy_id?: string
          request_key?: string
          result?: NonNullable<Json>
          target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "procurement_idempotency_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      procurement_policies: {
        Row: {
          manager_approval_limit: number
          pharmacy_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          manager_approval_limit?: number
          pharmacy_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          manager_approval_limit?: number
          pharmacy_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "procurement_policies_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: true
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      procurement_request_events: {
        Row: {
          action: string
          actor_id: string
          at: string
          branch_id: string
          id: string
          note: string | null
          pharmacy_id: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          at?: string
          branch_id: string
          id?: string
          note?: string | null
          pharmacy_id: string
          request_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          at?: string
          branch_id?: string
          id?: string
          note?: string | null
          pharmacy_id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "procurement_request_events_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_request_events_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_request_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "procurement_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      procurement_request_items: {
        Row: {
          branch_id: string
          daily_rate: number
          id: string
          name: string
          pharmacy_id: string
          position: number
          product_id: string | null
          quantity: number
          request_id: string
          stock: number
          strength: string | null
          supplier_id: string
          supplier_product_id: string
          unit_cost: number
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          daily_rate?: number
          id?: string
          name: string
          pharmacy_id: string
          position?: number
          product_id?: string | null
          quantity: number
          request_id: string
          stock?: number
          strength?: string | null
          supplier_id: string
          supplier_product_id: string
          unit_cost: number
        }
        Update: {
          branch_id?: string
          daily_rate?: number
          id?: string
          name?: string
          pharmacy_id?: string
          position?: number
          product_id?: string | null
          quantity?: number
          request_id?: string
          stock?: number
          strength?: string | null
          supplier_id?: string
          supplier_product_id?: string
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "procurement_request_items_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_request_items_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_request_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_request_items_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "procurement_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_request_items_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_request_items_supplier_product_id_fkey"
            columns: ["supplier_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      procurement_request_orders: {
        Row: {
          branch_id: string
          created_at: string
          created_by: string
          id: string
          idempotency_key: string
          order_id: string
          pharmacy_id: string
          request_id: string
          supplier_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          created_by: string
          id?: string
          idempotency_key: string
          order_id: string
          pharmacy_id: string
          request_id: string
          supplier_id: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          created_by?: string
          id?: string
          idempotency_key?: string
          order_id?: string
          pharmacy_id?: string
          request_id?: string
          supplier_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "procurement_request_orders_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_request_orders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "wholesale_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_request_orders_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_request_orders_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "procurement_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_request_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      procurement_requests: {
        Row: {
          approver_id: string | null
          branch_id: string
          created_at: string
          created_by: string
          expected_delivery: string | null
          id: string
          note: string | null
          number: string
          payment_terms: string | null
          pharmacy_id: string
          revision: number
          status: string
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approver_id?: string | null
          branch_id: string
          created_at?: string
          created_by: string
          expected_delivery?: string | null
          id?: string
          note?: string | null
          number: string
          payment_terms?: string | null
          pharmacy_id: string
          revision?: number
          status?: string
          total?: number
          updated_at?: string
        }
        Update: {
          approver_id?: string | null
          branch_id?: string
          created_at?: string
          created_by?: string
          expected_delivery?: string | null
          id?: string
          note?: string | null
          number?: string
          payment_terms?: string | null
          pharmacy_id?: string
          revision?: number
          status?: string
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "procurement_requests_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_requests_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          barcode: string | null
          brand_name: string | null
          category_id: string | null
          cost_price: number | null
          created_at: string
          description: string | null
          dosage_form: string | null
          generic_name: string | null
          id: string
          image_url: string | null
          is_active: boolean | null
          is_prescription_required: boolean | null
          min_stock_level: number | null
          name: string
          packaging: string | null
          pharmacy_id: string | null
          report_base_unit: string | null
          report_classification: string
          report_unit_multiplier: number | null
          selling_price: number
          sku: string | null
          strength: string | null
          supplier_id: string | null
          unit_of_measurement: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          brand_name?: string | null
          category_id?: string | null
          cost_price?: number | null
          created_at?: string
          description?: string | null
          dosage_form?: string | null
          generic_name?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          is_prescription_required?: boolean | null
          min_stock_level?: number | null
          name: string
          packaging?: string | null
          pharmacy_id?: string | null
          report_base_unit?: string | null
          report_classification?: string
          report_unit_multiplier?: number | null
          selling_price?: number
          sku?: string | null
          strength?: string | null
          supplier_id?: string | null
          unit_of_measurement?: string | null
          updated_at?: string
        }
        Update: {
          barcode?: string | null
          brand_name?: string | null
          category_id?: string | null
          cost_price?: number | null
          created_at?: string
          description?: string | null
          dosage_form?: string | null
          generic_name?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          is_prescription_required?: boolean | null
          min_stock_level?: number | null
          name?: string
          packaging?: string | null
          pharmacy_id?: string | null
          report_base_unit?: string | null
          report_classification?: string
          report_unit_multiplier?: number | null
          selling_price?: number
          sku?: string | null
          strength?: string | null
          supplier_id?: string | null
          unit_of_measurement?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      purchase_order_items: {
        Row: {
          created_at: string
          id: string
          product_id: string
          purchase_order_id: string
          quantity: number
          total_cost: number
          unit_cost: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          purchase_order_id: string
          quantity: number
          total_cost: number
          unit_cost: number
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          purchase_order_id?: string
          quantity?: number
          total_cost?: number
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          created_at: string
          created_by: string | null
          expected_delivery_date: string | null
          id: string
          order_date: string | null
          order_number: string
          pharmacy_id: string
          received_date: string | null
          status: string | null
          supplier_id: string
          total_amount: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expected_delivery_date?: string | null
          id?: string
          order_date?: string | null
          order_number: string
          pharmacy_id: string
          received_date?: string | null
          status?: string | null
          supplier_id: string
          total_amount?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expected_delivery_date?: string | null
          id?: string
          order_date?: string | null
          order_number?: string
          pharmacy_id?: string
          received_date?: string | null
          status?: string | null
          supplier_id?: string
          total_amount?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      restock_order_requests: {
        Row: {
          order_id: string
          payload: NonNullable<Json>
          request_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          order_id: string
          payload: NonNullable<Json>
          request_key: string
          user_id: string
        }
        Update: {
          order_id?: string
          payload?: NonNullable<Json>
          request_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "restock_order_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "wholesale_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_items: {
        Row: {
          batch_id: string | null
          created_at: string
          id: string
          product_id: string
          quantity: number
          report_base_unit: string | null
          report_category_id: string | null
          report_category_name: string | null
          report_classification: string | null
          report_group_name: string | null
          report_product_name: string | null
          report_unit_cost: number | null
          report_unit_multiplier: number | null
          sale_id: string
          total_price: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          created_at?: string
          id?: string
          product_id: string
          quantity?: number
          report_base_unit?: string | null
          report_category_id?: string | null
          report_category_name?: string | null
          report_classification?: string | null
          report_group_name?: string | null
          report_product_name?: string | null
          report_unit_cost?: number | null
          report_unit_multiplier?: number | null
          sale_id: string
          total_price: number
          unit_price: number
        }
        Update: {
          batch_id?: string | null
          created_at?: string
          id?: string
          product_id?: string
          quantity?: number
          report_base_unit?: string | null
          report_category_id?: string | null
          report_category_name?: string | null
          report_classification?: string | null
          report_group_name?: string | null
          report_product_name?: string | null
          report_unit_cost?: number | null
          report_unit_multiplier?: number | null
          sale_id?: string
          total_price?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "sale_items_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "inventory_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_payments: {
        Row: {
          amount: number
          id: string
          paid_at: string
          payment_method: string
          reference_code: string | null
          sale_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          id?: string
          paid_at?: string
          payment_method: string
          reference_code?: string | null
          sale_id: string
        }
        Update: {
          amount?: number
          id?: string
          paid_at?: string
          payment_method?: string
          reference_code?: string | null
          sale_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_payments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          branch_id: string | null
          cashier_id: string | null
          created_at: string
          customer_id: string | null
          discount: number | null
          id: string
          invoice_number: string
          is_prescription_sale: boolean | null
          payment_method: string | null
          payment_status: string | null
          pharmacy_id: string
          prescription_notes: string | null
          report_branch_name: string | null
          report_channel: string | null
          report_employee_name: string | null
          shift_id: string | null
          subtotal: number
          tax: number | null
          total: number
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          cashier_id?: string | null
          created_at?: string
          customer_id?: string | null
          discount?: number | null
          id?: string
          invoice_number: string
          is_prescription_sale?: boolean | null
          payment_method?: string | null
          payment_status?: string | null
          pharmacy_id: string
          prescription_notes?: string | null
          report_branch_name?: string | null
          report_channel?: string | null
          report_employee_name?: string | null
          shift_id?: string | null
          subtotal?: number
          tax?: number | null
          total?: number
        }
        Update: {
          branch_id?: string | null
          cashier_id?: string | null
          created_at?: string
          customer_id?: string | null
          discount?: number | null
          id?: string
          invoice_number?: string
          is_prescription_sale?: boolean | null
          payment_method?: string | null
          payment_status?: string | null
          pharmacy_id?: string
          prescription_notes?: string | null
          report_branch_name?: string | null
          report_channel?: string | null
          report_employee_name?: string | null
          shift_id?: string | null
          subtotal?: number
          tax?: number | null
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_cashier_id_fkey"
            columns: ["cashier_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "employee_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_targets: {
        Row: {
          amount: number
          branch_id: string | null
          created_at: string
          created_by: string
          currency: string
          employee_id: string | null
          ends_on: string
          id: string
          name: string
          period: string
          pharmacy_id: string
          revision: number
          starts_on: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          branch_id?: string | null
          created_at?: string
          created_by: string
          currency?: string
          employee_id?: string | null
          ends_on: string
          id?: string
          name: string
          period: string
          pharmacy_id: string
          revision?: number
          starts_on: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          branch_id?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          employee_id?: string | null
          ends_on?: string
          id?: string
          name?: string
          period?: string
          pharmacy_id?: string
          revision?: number
          starts_on?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_targets_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_targets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_targets_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_targets_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_cash_movements: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          kind: string
          note: string | null
          pharmacy_id: string
          shift_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          note?: string | null
          pharmacy_id: string
          shift_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          note?: string | null
          pharmacy_id?: string
          shift_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_cash_movements_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_cash_movements_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "employee_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_declarations: {
        Row: {
          bank: number
          branch_id: string | null
          card: number
          cash: number
          id: string
          mobile: number
          notes: string
          pharmacy_id: string
          request: NonNullable<Json>
          request_id: string
          shift_id: string
          submitted_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bank: number
          branch_id?: string | null
          card: number
          cash: number
          id?: string
          mobile: number
          notes?: string
          pharmacy_id: string
          request: NonNullable<Json>
          request_id: string
          shift_id: string
          submitted_at?: string
          user_id: string
        }
        Update: {
          bank?: number
          branch_id?: string | null
          card?: number
          cash?: number
          id?: string
          mobile?: number
          notes?: string
          pharmacy_id?: string
          request?: NonNullable<Json>
          request_id?: string
          shift_id?: string
          submitted_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_declarations_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_declarations_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_declarations_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: true
            referencedRelation: "employee_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_events: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: Json | null
          id: string
          minutes: number | null
          note: string | null
          pharmacy_id: string
          shift_id: string
          target_user: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          minutes?: number | null
          note?: string | null
          pharmacy_id: string
          shift_id: string
          target_user?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          minutes?: number | null
          note?: string | null
          pharmacy_id?: string
          shift_id?: string
          target_user?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shift_events_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_events_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "employee_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_push_subscriptions: {
        Row: {
          active: boolean
          auth_secret: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          auth_secret: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          auth_secret?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      shift_reconciliation_audit: {
        Row: {
          action: string
          actor_id: string
          at: string
          branch_id: string | null
          details: NonNullable<Json>
          id: string
          pharmacy_id: string
          shift_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          at?: string
          branch_id?: string | null
          details: NonNullable<Json>
          id?: string
          pharmacy_id: string
          shift_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          at?: string
          branch_id?: string | null
          details?: NonNullable<Json>
          id?: string
          pharmacy_id?: string
          shift_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_reconciliation_audit_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_reconciliation_audit_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_reconciliation_audit_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "employee_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_reconciliations: {
        Row: {
          branch_id: string | null
          closed_at: string
          exceptions: NonNullable<Json>
          pharmacy_id: string
          recorded: NonNullable<Json>
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          revision: number
          shift_id: string
          status: string
          variances: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          closed_at: string
          exceptions?: NonNullable<Json>
          pharmacy_id: string
          recorded: NonNullable<Json>
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          shift_id: string
          status?: string
          variances?: NonNullable<Json>
        }
        Update: {
          branch_id?: string | null
          closed_at?: string
          exceptions?: NonNullable<Json>
          pharmacy_id?: string
          recorded?: NonNullable<Json>
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          shift_id?: string
          status?: string
          variances?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "shift_reconciliations_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_reconciliations_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_reconciliations_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: true
            referencedRelation: "shift_declarations"
            referencedColumns: ["shift_id"]
          },
        ]
      }
      shift_report_deliveries: {
        Row: {
          attempts: number
          created_at: string
          id: string
          last_error: string | null
          lease_until: string | null
          next_attempt_at: string
          payload: NonNullable<Json>
          pharmacy_id: string
          revision: number
          sent_at: string | null
          shift_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          lease_until?: string | null
          next_attempt_at?: string
          payload: NonNullable<Json>
          pharmacy_id: string
          revision: number
          sent_at?: string | null
          shift_id: string
          status?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          lease_until?: string | null
          next_attempt_at?: string
          payload?: NonNullable<Json>
          pharmacy_id?: string
          revision?: number
          sent_at?: string | null
          shift_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_report_deliveries_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_report_deliveries_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "employee_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_sales_reports: {
        Row: {
          branch_id: string | null
          created_at: string
          last_error: string | null
          payload: NonNullable<Json>
          pharmacy_id: string
          revision: number
          shift_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          pharmacy_id: string
          revision: number
          shift_id: string
          status: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          pharmacy_id?: string
          revision?: number
          shift_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_sales_reports_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_sales_reports_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_sales_reports_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "employee_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_schedule_events: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          id: string
          occurrence_id: string | null
          pharmacy_id: string
          revision: number
          schedule_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          occurrence_id?: string | null
          pharmacy_id: string
          revision: number
          schedule_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          occurrence_id?: string | null
          pharmacy_id?: string
          revision?: number
          schedule_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_schedule_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_schedule_events_occurrence_id_fkey"
            columns: ["occurrence_id"]
            isOneToOne: false
            referencedRelation: "shift_schedule_occurrences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_schedule_events_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_schedule_events_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "shift_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_schedule_occurrences: {
        Row: {
          branch_id: string
          cancelled_reason: string | null
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          ends_at: string
          id: string
          local_end_date: string
          occurrence_date: string
          pharmacy_id: string
          revision: number
          schedule_id: string
          shift_label: string | null
          starts_at: string
          status: string
          timezone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          cancelled_reason?: string | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          ends_at: string
          id?: string
          local_end_date: string
          occurrence_date: string
          pharmacy_id: string
          revision?: number
          schedule_id: string
          shift_label?: string | null
          starts_at: string
          status: string
          timezone: string
          updated_at?: string
          user_id: string
        }
        Update: {
          branch_id?: string
          cancelled_reason?: string | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          ends_at?: string
          id?: string
          local_end_date?: string
          occurrence_date?: string
          pharmacy_id?: string
          revision?: number
          schedule_id?: string
          shift_label?: string | null
          starts_at?: string
          status?: string
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_schedule_occurrences_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_schedule_occurrences_deleted_by_fkey"
            columns: ["deleted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_schedule_occurrences_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_schedule_occurrences_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "shift_schedules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_schedule_occurrences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_schedule_reminders: {
        Row: {
          cancelled_at: string | null
          created_at: string
          id: string
          notification_id: string | null
          occurrence_id: string
          pharmacy_id: string
          remind_at: string
          reminder_key: string
          sent_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          created_at?: string
          id?: string
          notification_id?: string | null
          occurrence_id: string
          pharmacy_id: string
          remind_at: string
          reminder_key: string
          sent_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          cancelled_at?: string | null
          created_at?: string
          id?: string
          notification_id?: string | null
          occurrence_id?: string
          pharmacy_id?: string
          remind_at?: string
          reminder_key?: string
          sent_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_schedule_reminders_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_schedule_reminders_occurrence_id_fkey"
            columns: ["occurrence_id"]
            isOneToOne: false
            referencedRelation: "shift_schedule_occurrences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_schedule_reminders_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_schedule_reminders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_schedule_requests: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          expected_revision: number | null
          id: string
          idempotency_key: string
          input: NonNullable<Json>
          result_occurrence_count: number | null
          result_occurrence_id: string | null
          result_revision: number | null
          result_schedule_id: string | null
        }
        ComputedFields: never
        Insert: {
          action?: string
          actor_id: string
          created_at?: string
          expected_revision?: number | null
          id?: string
          idempotency_key: string
          input: NonNullable<Json>
          result_occurrence_count?: number | null
          result_occurrence_id?: string | null
          result_revision?: number | null
          result_schedule_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          expected_revision?: number | null
          id?: string
          idempotency_key?: string
          input?: NonNullable<Json>
          result_occurrence_count?: number | null
          result_occurrence_id?: string | null
          result_revision?: number | null
          result_schedule_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shift_schedule_requests_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_schedule_requests_result_occurrence_id_fkey"
            columns: ["result_occurrence_id"]
            isOneToOne: false
            referencedRelation: "shift_schedule_occurrences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_schedule_requests_result_schedule_id_fkey"
            columns: ["result_schedule_id"]
            isOneToOne: false
            referencedRelation: "shift_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_schedules: {
        Row: {
          branch_id: string
          created_at: string
          created_by: string
          deleted_at: string | null
          deleted_by: string | null
          end_date: string
          end_time: string | null
          id: string
          idempotency_key: string | null
          notes: string | null
          occurrence_status: string
          pharmacy_id: string
          recurrence: string
          request_fingerprint: string | null
          revision: number
          rotation: NonNullable<Json>
          rotation_anchor_date: string | null
          shift_label: string | null
          start_date: string
          start_time: string | null
          status: string
          timezone: string
          updated_at: string
          user_id: string
          weekly_days: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          created_by: string
          deleted_at?: string | null
          deleted_by?: string | null
          end_date: string
          end_time?: string | null
          id?: string
          idempotency_key?: string | null
          notes?: string | null
          occurrence_status?: string
          pharmacy_id: string
          recurrence: string
          request_fingerprint?: string | null
          revision?: number
          rotation?: NonNullable<Json>
          rotation_anchor_date?: string | null
          shift_label?: string | null
          start_date: string
          start_time?: string | null
          status?: string
          timezone: string
          updated_at?: string
          user_id: string
          weekly_days?: NonNullable<Json>
        }
        Update: {
          branch_id?: string
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          deleted_by?: string | null
          end_date?: string
          end_time?: string | null
          id?: string
          idempotency_key?: string | null
          notes?: string | null
          occurrence_status?: string
          pharmacy_id?: string
          recurrence?: string
          request_fingerprint?: string | null
          revision?: number
          rotation?: NonNullable<Json>
          rotation_anchor_date?: string | null
          shift_label?: string | null
          start_date?: string
          start_time?: string | null
          status?: string
          timezone?: string
          updated_at?: string
          user_id?: string
          weekly_days?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "shift_schedules_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_schedules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_schedules_deleted_by_fkey"
            columns: ["deleted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_schedules_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_schedules_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_start_deliveries: {
        Row: {
          attempts: number
          channel: string
          created_at: string
          destination: string
          id: string
          last_error: string | null
          lease_token: string | null
          lease_until: string | null
          next_attempt_at: string
          reminder_id: string
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          channel: string
          created_at?: string
          destination: string
          id?: string
          last_error?: string | null
          lease_token?: string | null
          lease_until?: string | null
          next_attempt_at?: string
          reminder_id: string
          sent_at?: string | null
          status?: string
        }
        Update: {
          attempts?: number
          channel?: string
          created_at?: string
          destination?: string
          id?: string
          last_error?: string | null
          lease_token?: string | null
          lease_until?: string | null
          next_attempt_at?: string
          reminder_id?: string
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_start_deliveries_reminder_id_fkey"
            columns: ["reminder_id"]
            isOneToOne: false
            referencedRelation: "shift_schedule_reminders"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_alerts: {
        Row: {
          alert_type: string
          created_at: string
          id: string
          message: string
          pharmacy_id: string
          product_id: string | null
          severity: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          alert_type: string
          created_at?: string
          id?: string
          message: string
          pharmacy_id: string
          product_id?: string | null
          severity?: string | null
          status?: string | null
        }
        Update: {
          alert_type?: string
          created_at?: string
          id?: string
          message?: string
          pharmacy_id?: string
          product_id?: string | null
          severity?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_alerts_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_alerts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          batch_id: string | null
          created_at: string
          created_by: string | null
          id: string
          movement_type: string
          notes: string | null
          pharmacy_id: string
          product_id: string
          quantity: number
          reference_id: string | null
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          movement_type: string
          notes?: string | null
          pharmacy_id: string
          product_id: string
          quantity: number
          reference_id?: string | null
        }
        Update: {
          batch_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          movement_type?: string
          notes?: string | null
          pharmacy_id?: string
          product_id?: string
          quantity?: number
          reference_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "inventory_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_receipt_discrepancies: {
        Row: {
          comments: NonNullable<Json>
          note: string | null
          reported_at: string
          reported_by: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          transfer_id: string
        }
        ComputedFields: never
        Insert: {
          comments: NonNullable<Json>
          note?: string | null
          reported_at?: string
          reported_by: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          transfer_id: string
        }
        Update: {
          comments?: NonNullable<Json>
          note?: string | null
          reported_at?: string
          reported_by?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          transfer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_receipt_discrepancies_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: true
            referencedRelation: "stock_transfers"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_transfer_batches: {
        Row: {
          batch_number: string
          cost_per_unit: number | null
          created_at: string
          expiry_date: string
          id: string
          item_id: string
          quantity: number
          source_batch_id: string | null
        }
        ComputedFields: never
        Insert: {
          batch_number: string
          cost_per_unit?: number | null
          created_at?: string
          expiry_date: string
          id?: string
          item_id: string
          quantity: number
          source_batch_id?: string | null
        }
        Update: {
          batch_number?: string
          cost_per_unit?: number | null
          created_at?: string
          expiry_date?: string
          id?: string
          item_id?: string
          quantity?: number
          source_batch_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_transfer_batches_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "stock_transfer_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_transfer_batches_source_batch_id_fkey"
            columns: ["source_batch_id"]
            isOneToOne: false
            referencedRelation: "inventory_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_transfer_events: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          note: string | null
          transfer_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          transfer_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          transfer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_transfer_events_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "stock_transfers"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_transfer_items: {
        Row: {
          approved_qty: number | null
          created_at: string
          damaged_qty: number | null
          dispatched_qty: number | null
          id: string
          note: string | null
          product_id: string
          received_qty: number | null
          requested_qty: number
          transfer_id: string
        }
        ComputedFields: never
        Insert: {
          approved_qty?: number | null
          created_at?: string
          damaged_qty?: number | null
          dispatched_qty?: number | null
          id?: string
          note?: string | null
          product_id: string
          received_qty?: number | null
          requested_qty: number
          transfer_id: string
        }
        Update: {
          approved_qty?: number | null
          created_at?: string
          damaged_qty?: number | null
          dispatched_qty?: number | null
          id?: string
          note?: string | null
          product_id?: string
          received_qty?: number | null
          requested_qty?: number
          transfer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_transfer_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_transfer_items_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "stock_transfers"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_transfers: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          decision_note: string | null
          dispatched_at: string | null
          dispatched_by: string | null
          from_branch_id: string | null
          id: string
          notes: string | null
          pharmacy_id: string
          priority: string
          reason: string | null
          receive_note: string | null
          received_at: string | null
          received_by: string | null
          requested_by: string | null
          required_delivery_date: string | null
          status: string
          to_branch_id: string
          transfer_number: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          decision_note?: string | null
          dispatched_at?: string | null
          dispatched_by?: string | null
          from_branch_id?: string | null
          id?: string
          notes?: string | null
          pharmacy_id: string
          priority?: string
          reason?: string | null
          receive_note?: string | null
          received_at?: string | null
          received_by?: string | null
          requested_by?: string | null
          required_delivery_date?: string | null
          status?: string
          to_branch_id: string
          transfer_number: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          decision_note?: string | null
          dispatched_at?: string | null
          dispatched_by?: string | null
          from_branch_id?: string | null
          id?: string
          notes?: string | null
          pharmacy_id?: string
          priority?: string
          reason?: string | null
          receive_note?: string | null
          received_at?: string | null
          received_by?: string | null
          requested_by?: string | null
          required_delivery_date?: string | null
          status?: string
          to_branch_id?: string
          transfer_number?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_transfers_from_branch_id_fkey"
            columns: ["from_branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_transfers_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_transfers_to_branch_id_fkey"
            columns: ["to_branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_payments: {
        Row: {
          amount_tzs: number
          created_at: string
          id: string
          method: string
          period_months: number
          pharmacy_id: string
          plan_id: string | null
          receipt_path: string | null
          reference: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount_tzs?: number
          created_at?: string
          id?: string
          method?: string
          period_months?: number
          pharmacy_id: string
          plan_id?: string | null
          receipt_path?: string | null
          reference?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_by?: string | null
        }
        Update: {
          amount_tzs?: number
          created_at?: string
          id?: string
          method?: string
          period_months?: number
          pharmacy_id?: string
          plan_id?: string | null
          receipt_path?: string | null
          reference?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscription_payments_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_payments_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_plans: {
        Row: {
          covlo_monthly_token_limit: number | null
          created_at: string
          display_order: number | null
          features: Json | null
          has_advanced_ai_forecasting: boolean | null
          has_ai_insights: boolean | null
          has_bulk_import_ocr: boolean | null
          has_delivery_management: boolean | null
          has_prescription_stt_ttt: boolean | null
          id: string
          is_active: boolean | null
          max_branches: number
          max_employees: number
          name: string
          price_tzs_annual: number
          price_tzs_monthly: number
          report_features: NonNullable<Json>
          slug: string
          support_tier: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          covlo_monthly_token_limit?: number | null
          created_at?: string
          display_order?: number | null
          features?: Json | null
          has_advanced_ai_forecasting?: boolean | null
          has_ai_insights?: boolean | null
          has_bulk_import_ocr?: boolean | null
          has_delivery_management?: boolean | null
          has_prescription_stt_ttt?: boolean | null
          id?: string
          is_active?: boolean | null
          max_branches?: number
          max_employees?: number
          name: string
          price_tzs_annual?: number
          price_tzs_monthly?: number
          report_features?: NonNullable<Json>
          slug: string
          support_tier?: string | null
          updated_at?: string
        }
        Update: {
          covlo_monthly_token_limit?: number | null
          created_at?: string
          display_order?: number | null
          features?: Json | null
          has_advanced_ai_forecasting?: boolean | null
          has_ai_insights?: boolean | null
          has_bulk_import_ocr?: boolean | null
          has_delivery_management?: boolean | null
          has_prescription_stt_ttt?: boolean | null
          id?: string
          is_active?: boolean | null
          max_branches?: number
          max_employees?: number
          name?: string
          price_tzs_annual?: number
          price_tzs_monthly?: number
          report_features?: NonNullable<Json>
          slug?: string
          support_tier?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      suppliers: {
        Row: {
          address: string | null
          contact_name: string | null
          created_at: string
          email: string | null
          id: string
          is_active: boolean | null
          name: string
          pharmacy_id: string | null
          phone: string | null
          tax_id: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          pharmacy_id?: string | null
          phone?: string | null
          tax_id?: string | null
        }
        Update: {
          address?: string | null
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          pharmacy_id?: string | null
          phone?: string | null
          tax_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "suppliers_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          assigned_to: string | null
          category: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          pharmacy_id: string | null
          priority: string | null
          status: string | null
          subject: string
          ticket_number: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          category?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          pharmacy_id?: string | null
          priority?: string | null
          status?: string | null
          subject: string
          ticket_number?: string | null
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          category?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          pharmacy_id?: string | null
          priority?: string | null
          status?: string | null
          subject?: string
          ticket_number?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      system_health_checks: {
        Row: {
          details: string | null
          id: string
          last_checked_at: string
          response_time_ms: number | null
          service_name: string
          status: string
        }
        ComputedFields: never
        Insert: {
          details?: string | null
          id?: string
          last_checked_at?: string
          response_time_ms?: number | null
          service_name: string
          status?: string
        }
        Update: {
          details?: string | null
          id?: string
          last_checked_at?: string
          response_time_ms?: number | null
          service_name?: string
          status?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["user_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["user_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["user_role"]
          user_id?: string
        }
        Relationships: []
      }
      wholesale_messages: {
        Row: {
          body: string
          buyer_pharmacy_id: string
          client_request: string | null
          created_at: string
          id: string
          sender_id: string
          sender_name: string | null
          sender_side: string
          supplier_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          buyer_pharmacy_id: string
          client_request?: string | null
          created_at?: string
          id?: string
          sender_id?: string
          sender_name?: string | null
          sender_side: string
          supplier_id: string
        }
        Update: {
          body?: string
          buyer_pharmacy_id?: string
          client_request?: string | null
          created_at?: string
          id?: string
          sender_id?: string
          sender_name?: string | null
          sender_side?: string
          supplier_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_messages_buyer_pharmacy_id_fkey"
            columns: ["buyer_pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_messages_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_order_allocations: {
        Row: {
          batch_number: string
          created_at: string
          expiry_date: string
          id: string
          item_id: string
          order_id: string
          quantity: number
        }
        ComputedFields: never
        Insert: {
          batch_number: string
          created_at?: string
          expiry_date: string
          id?: string
          item_id: string
          order_id: string
          quantity: number
        }
        Update: {
          batch_number?: string
          created_at?: string
          expiry_date?: string
          id?: string
          item_id?: string
          order_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_order_allocations_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "wholesale_order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_order_allocations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "wholesale_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_order_events: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          note: string | null
          order_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          order_id: string
          status: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          order_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "wholesale_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_order_items: {
        Row: {
          created_at: string
          id: string
          order_id: string
          product_name: string
          quantity: number
          supplier_product_id: string | null
          total_price: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          order_id: string
          product_name: string
          quantity: number
          supplier_product_id?: string | null
          total_price: number
          unit_price: number
        }
        Update: {
          created_at?: string
          id?: string
          order_id?: string
          product_name?: string
          quantity?: number
          supplier_product_id?: string | null
          total_price?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "wholesale_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_order_items_supplier_product_id_fkey"
            columns: ["supplier_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_order_reads: {
        Row: {
          order_id: string
          revision: number
          seen_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          order_id: string
          revision: number
          seen_at?: string
          user_id: string
        }
        Update: {
          order_id?: string
          revision?: number
          seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_order_reads_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "wholesale_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_orders: {
        Row: {
          branch_id: string | null
          buyer_pharmacy_id: string
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          created_by: string | null
          delivery_address: string | null
          delivery_note: string | null
          id: string
          order_number: string
          payment_method: string
          payment_reference: string | null
          receipt_path: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          revision: number
          status: string
          supplier_id: string
          supplier_note: string | null
          total_amount: number
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          buyer_pharmacy_id: string
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          delivery_address?: string | null
          delivery_note?: string | null
          id?: string
          order_number: string
          payment_method: string
          payment_reference?: string | null
          receipt_path?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          status?: string
          supplier_id: string
          supplier_note?: string | null
          total_amount?: number
        }
        Update: {
          branch_id?: string | null
          buyer_pharmacy_id?: string
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          delivery_address?: string | null
          delivery_note?: string | null
          id?: string
          order_number?: string
          payment_method?: string
          payment_reference?: string | null
          receipt_path?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          status?: string
          supplier_id?: string
          supplier_note?: string | null
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_orders_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_orders_buyer_pharmacy_id_fkey"
            columns: ["buyer_pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _can_approve_procurement: {
        Args: { _branch: string; _pharmacy: string; _total?: number }
        Returns: boolean
      }
      _procurement_request_json: { Args: { _id: string }; Returns: Json }
      accept_delivery_offer: { Args: { _job: string }; Returns: undefined }
      accept_handover: {
        Args: {
          _minutes: number
          _note: string
          _received: number
          _shift: string
        }
        Returns: string
      }
      accept_invitation: { Args: { _invite_id: string }; Returns: string }
      ack_cloudhike_mirror: { Args: { _ids: string[] }; Returns: undefined }
      acquire_ai_report_lock: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      add_delivery_note: {
        Args: { _job: string; _lat: number; _lng: number; _note: string }
        Returns: undefined
      }
      add_employee_membership: {
        Args: {
          _branch_ids: string[]
          _employment_status: string
          _job_title: string
          _pharmacy: string
          _phone: string
          _role: Database["public"]["Enums"]["user_role"]
          _user: string
        }
        Returns: string
      }
      admin_assign_business_role: {
        Args: {
          _active?: boolean
          _branches?: string[]
          _organization?: boolean
          _pharmacy: string
          _remove_platform_admin?: boolean
          _replacement_owner?: string
          _role: Database["public"]["Enums"]["user_role"]
          _user: string
        }
        Returns: undefined
      }
      admin_business_role_context: { Args: { _user: string }; Returns: Json }
      admin_change_plan: {
        Args: { _pharmacy_id: string; _plan_id: string }
        Returns: undefined
      }
      admin_register_business: { Args: { _payload: Json }; Returns: string }
      admin_save_checkout_settings: {
        Args: { _accounts: Json; _instructions: string; _qr_path: string }
        Returns: undefined
      }
      admin_set_report_features: {
        Args: { _features: Json; _plan: string }
        Returns: undefined
      }
      admin_set_subscription: {
        Args: {
          _ends: string
          _expected: Json
          _pharmacy: string
          _plan: string
          _reason: string
          _status: string
        }
        Returns: undefined
      }
      admin_set_user_role: {
        Args: {
          _role: Database["public"]["Enums"]["user_role"]
          _user_id: string
        }
        Returns: undefined
      }
      administratively_close_shift: {
        Args: { _end: string; _reason: string; _shift: string }
        Returns: undefined
      }
      admit_covlo_request: {
        Args: {
          _actor_user_id: string
          _branch_id?: string
          _estimated_tokens?: number
          _feature_slug?: string
          _model?: string
          _pharmacy_id: string
          _thread_id?: string
        }
        Returns: {
          admitted: boolean
          audit_id: string
          period_start: string
          plan_limit: number
          reason: string
          tokens_remaining: number
          tokens_used: number
        }[]
      }
      advance_delivery_job: {
        Args: {
          _job: string
          _lat: number
          _lng: number
          _note: string
          _signature: string
          _signed_name: string
          _status: string
        }
        Returns: undefined
      }
      advance_wholesale_order: {
        Args: { _note: string; _order: string; _status: string }
        Returns: undefined
      }
      approve_shift_extension: {
        Args: { _minutes: number; _note: string; _shift: string }
        Returns: undefined
      }
      arrive_delivery_pickup: {
        Args: { _job: string; _lat?: number; _lng?: number }
        Returns: undefined
      }
      authorize_business_document_action: {
        Args: { _action: string; _id: string }
        Returns: Json
      }
      authorize_document_action: {
        Args: {
          _action: string
          _branch: string
          _pharmacy: string
          _review?: string
        }
        Returns: Json
      }
      blind_handover_candidates: { Args: { _shift: string }; Returns: Json }
      blind_shift_context: {
        Args: { _branch?: string; _pharmacy: string }
        Returns: Json
      }
      business_access_snapshot: { Args: { _pharmacy: string }; Returns: Json }
      business_chat_heartbeat: {
        Args: { _active?: boolean; _client: string; _pharmacy: string }
        Returns: undefined
      }
      business_chat_messages: {
        Args: { _buyer: string; _side: string; _supplier: string }
        Returns: {
          body: string
          buyer_pharmacy_id: string
          client_request: string | null
          created_at: string
          id: string
          sender_id: string
          sender_name: string | null
          sender_side: string
          supplier_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "wholesale_messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      business_conversations: { Args: { _pharmacy: string }; Returns: Json }
      business_day_summary: {
        Args: {
          _branch?: string
          _calendar?: boolean
          _day?: string
          _pharmacy: string
        }
        Returns: Json
      }
      business_hours_configuration: {
        Args: { _pharmacy: string }
        Returns: Json
      }
      business_hours_week: { Args: { _rules: Json }; Returns: Json }
      business_partner_online: {
        Args: { _buyer: string; _side: string; _supplier: string }
        Returns: boolean
      }
      business_permission_codes: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      can_access_branch: {
        Args: { _branch: string; _pharmacy: string }
        Returns: boolean
      }
      can_access_covlo_scope: {
        Args: { _branch: string; _pharmacy: string }
        Returns: boolean
      }
      can_manage_business_subscription: {
        Args: { _pharmacy: string }
        Returns: boolean
      }
      can_manage_delivery: { Args: { _job: string }; Returns: boolean }
      can_read_billing_asset: { Args: { _path: string }; Returns: boolean }
      can_read_shift_schedule: {
        Args: { _branch: string; _employee: string; _pharmacy: string }
        Returns: boolean
      }
      can_receive_business_report: {
        Args: { _pharmacy: string; _recipient: string }
        Returns: boolean
      }
      can_reconcile_shift: {
        Args: { _branch?: string; _pharmacy: string }
        Returns: boolean
      }
      can_see_delivery: { Args: { _job: string }; Returns: boolean }
      can_write_pharmacy: {
        Args: {
          _pharmacy_id: string
          _roles: Database["public"]["Enums"]["user_role"][]
        }
        Returns: boolean
      }
      cancel_shift_occurrence: {
        Args: {
          _expected_revision: number
          _idempotency_key: string
          _occurrence: string
          _reason: string
        }
        Returns: {
          occurrence_id: string
          revision: number
          server_time: string
        }[]
      }
      cancel_shift_occurrence_internal: {
        Args: {
          _expected_revision: number
          _occurrence: string
          _reason: string
        }
        Returns: {
          occurrence_id: string
          revision: number
          schedule_id: string
        }[]
      }
      cancel_shift_schedule: {
        Args: {
          _expected_revision: number
          _idempotency_key: string
          _reason: string
          _schedule: string
        }
        Returns: {
          revision: number
          schedule_id: string
          server_time: string
        }[]
      }
      cancel_shift_schedule_internal: {
        Args: { _expected_revision: number; _reason: string; _schedule: string }
        Returns: {
          revision: number
          schedule_id: string
        }[]
      }
      cancel_stock_transfer: {
        Args: { _note?: string; _transfer: string }
        Returns: undefined
      }
      claim_shift_reports: { Args: { _shift?: string }; Returns: Json[] }
      claim_shift_start_deliveries: {
        Args: Record<PropertyKey, never>
        Returns: Json[]
      }
      close_shift:
        | {
            Args: {
              _counted: number
              _handover: Json
              _handover_cash: number
              _note: string
              _to_user: string
            }
            Returns: string
          }
        | {
            Args: {
              _action: string
              _counted: number
              _note?: string
              _pharmacy: string
              _to_user?: string
            }
            Returns: Json
          }
      close_shift_checked: {
        Args: {
          _counted: number
          _handover?: Json
          _handover_cash?: number
          _note: string
          _shift: string
          _to_user?: string
        }
        Returns: string
      }
      cloudhike_continuity_identities: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      cloudhike_mirror_changes: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      cloudhike_mirror_snapshot: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      commit_covlo_document_review: {
        Args: {
          _confirmed: boolean
          _create_categories: boolean
          _excluded: number
          _expected: number
          _prescriptions: Json
          _receive_stock: boolean
          _review: string
          _rows: Json
        }
        Returns: Json
      }
      commit_covlo_document_review_legacy: {
        Args: {
          _confirmed: boolean
          _create_categories: boolean
          _excluded: number
          _expected: number
          _prescriptions: Json
          _receive_stock: boolean
          _review: string
          _rows: Json
        }
        Returns: Json
      }
      configure_cloudhike_mirror: {
        Args: { _secret: string }
        Returns: undefined
      }
      configure_shift_start_delivery: {
        Args: { _config: Json }
        Returns: undefined
      }
      confirm_order_receipt: {
        Args: { _note: string; _order: string; _review: Json }
        Returns: undefined
      }
      continuity_close_certificates: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      continuity_close_context: {
        Args: { _actor: string; _shift?: string }
        Returns: Json
      }
      continuity_configure: { Args: { _enabled: boolean }; Returns: undefined }
      continuity_health: { Args: Record<PropertyKey, never>; Returns: string }
      continuity_pause_user: {
        Args: { _branch: string; _paused: boolean; _user: string }
        Returns: undefined
      }
      continuity_prepare: { Args: Record<PropertyKey, never>; Returns: Json }
      continuity_prepare_delta: { Args: { _known: string[] }; Returns: Json }
      continuity_release: {
        Args: { _certificates: string[]; _id: string; _lines: Json }
        Returns: undefined
      }
      continuity_reserved_by_batch: {
        Args: { _branch: string; _pharmacy: string }
        Returns: Json
      }
      continuity_settle: {
        Args: {
          _allocations: Json
          _branch: string
          _captured_at: string
          _certificate: string
          _id: string
          _payload: Json
          _pharmacy: string
          _user: string
        }
        Returns: Json
      }
      continuity_source_catalogue: {
        Args: { _branch: string; _pharmacy: string; _user: string }
        Returns: Json
      }
      continuity_source_context: { Args: { _user: string }; Returns: Json }
      continuity_source_sale: {
        Args: {
          _branch: string
          _captured_at: string
          _id: string
          _payload: Json
          _pharmacy: string
          _user: string
        }
        Returns: Json
      }
      correct_batch_stock: {
        Args: {
          _batch: string
          _pharmacy: string
          _quantity: number
          _reason: string
        }
        Returns: undefined
      }
      create_business_document: {
        Args: { _payload: Json; _pharmacy: string; _type: string }
        Returns: string
      }
      create_covlo_document_review: {
        Args: {
          _branch: string
          _chunks: number
          _fingerprint: string
          _kind: string
          _name: string
          _pharmacy: string
          _sources: number
          _thread: string
        }
        Returns: Json
      }
      create_delivery_job: {
        Args: {
          _dropoff: string
          _lat: number
          _lng: number
          _note: string
          _order: string
          _pharmacy: string
          _phone: string
          _recipient: string
        }
        Returns: string
      }
      create_intelligence_report: {
        Args: {
          _filters: Json
          _kind: string
          _pharmacy: string
          _request: string
          _theme: string
        }
        Returns: Json
      }
      create_registration: {
        Args: { _payload: Json; _user_id: string }
        Returns: string
      }
      create_sale: {
        Args: {
          _branch: string
          _discount: number
          _items: Json
          _method: string
          _pharmacy: string
          _reference: string
        }
        Returns: string
      }
      create_sale_delivery:
        | {
            Args: {
              _dropoff: string
              _note: string
              _phone: string
              _recipient: string
              _sale: string
            }
            Returns: string
          }
        | {
            Args: {
              _dropoff: string
              _dropoff_lat: number
              _dropoff_lng: number
              _note: string
              _phone: string
              _pickup_address?: string
              _pickup_lat: number
              _pickup_lng: number
              _recipient: string
              _sale: string
            }
            Returns: string
          }
      datamap_allowed: {
        Args: {
          _branch: string
          _pharmacy: string
          _target: string
          _write?: boolean
        }
        Returns: boolean
      }
      datamap_archive_business_report: {
        Args: { _confirmed: boolean; _expected: number; _review: string }
        Returns: Json
      }
      datamap_begin_business_review: {
        Args: { _mime: string; _review: string }
        Returns: Json
      }
      datamap_business_schema: {
        Args: { _branch: string; _pharmacy: string }
        Returns: Json
      }
      datamap_business_status: {
        Args: {
          _expected: number
          _message: string
          _review: string
          _status: string
        }
        Returns: undefined
      }
      datamap_create_business_review: {
        Args: {
          _branch: string
          _chunks: number
          _fingerprint: string
          _mime: string
          _name: string
          _pharmacy: string
          _sources: number
        }
        Returns: Json
      }
      datamap_create_capture: {
        Args: {
          _fingerprint: string
          _mime: string
          _mode: string
          _name: string
          _session: string
          _working: Json
        }
        Returns: Json
      }
      datamap_create_session: {
        Args: {
          _branch: string
          _name: string
          _pharmacy: string
          _target: string
        }
        Returns: Json
      }
      datamap_document_allowed: {
        Args: { _review: string; _write?: boolean }
        Returns: boolean
      }
      datamap_link_capture: {
        Args: { _capture: string; _parent: string; _row: string }
        Returns: Json
      }
      datamap_merge_documents: {
        Args: {
          _children: string[]
          _confirmed: boolean
          _expected: number
          _parent: string
        }
        Returns: Json
      }
      datamap_post: {
        Args: {
          _confirmed?: boolean
          _dry_run?: boolean
          _expected: number
          _review: string
        }
        Returns: Json
      }
      datamap_post_guarded: {
        Args: {
          _confirmed?: boolean
          _dry_run?: boolean
          _expected: number
          _review: string
        }
        Returns: Json
      }
      datamap_post_transaction: {
        Args: {
          _confirmed?: boolean
          _dry_run?: boolean
          _expected: number
          _review: string
        }
        Returns: Json
      }
      datamap_reextract: {
        Args: { _confirmed: boolean; _expected: number; _review: string }
        Returns: Json
      }
      datamap_register_processed: {
        Args: {
          _adjustments: Json
          _expected: number
          _fingerprint: string
          _review: string
        }
        Returns: Json
      }
      datamap_save: {
        Args: {
          _expected: number
          _reason: string
          _review: string
          _working: Json
        }
        Returns: Json
      }
      datamap_save_business_review: {
        Args: {
          _expected: number
          _payload: Json
          _reason: string
          _review: string
          _stage: string
        }
        Returns: Json
      }
      datamap_separate_documents: {
        Args: { _expected: number; _parent: string }
        Returns: Json
      }
      datamap_set_status: {
        Args: {
          _error?: string
          _expected: number
          _review: string
          _status: string
        }
        Returns: Json
      }
      datamap_store_analysis: {
        Args: {
          _analysis: Json
          _expected: number
          _index: number
          _review: string
          _working: Json
        }
        Returns: Json
      }
      datamap_store_sources: {
        Args: {
          _count: number
          _expected: number
          _review: string
          _sources: Json
        }
        Returns: Json
      }
      datamap_verify_business_original: {
        Args: { _actor: string; _hash: string; _review: string }
        Returns: undefined
      }
      delete_document_draft: { Args: { _review: string }; Returns: Json }
      delete_expense_record: {
        Args: { _confirmation: string; _id: string }
        Returns: string
      }
      delete_shift_schedule_entry: {
        Args: {
          _expected_revision: number
          _occurrence: string
          _reason: string
          _schedule: string
        }
        Returns: Json
      }
      delivery_exception: {
        Args: { _action: string; _job: string; _reason: string }
        Returns: undefined
      }
      delivery_workflow_status: { Args: { _status: string }; Returns: string }
      dispatch_shift_start_tick: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      dispatch_stock_transfer: {
        Args: { _note?: string; _transfer: string }
        Returns: undefined
      }
      document_action_access: {
        Args: { _action: string; _branch: string; _pharmacy: string }
        Returns: Json
      }
      end_shift_sales_report: {
        Args: { _retry?: boolean; _shift: string }
        Returns: Json
      }
      evaluate_business_hours: {
        Args: { _at: string; _configuration: Json }
        Returns: Json
      }
      extend_trial: {
        Args: { _days: number; _pharmacy_id: string }
        Returns: undefined
      }
      finalize_covlo_audio_request: {
        Args: { _audit: string; _model: string; _operation: string }
        Returns: undefined
      }
      finalize_covlo_request: {
        Args: {
          _audit_id: string
          _completion_tokens?: number
          _model?: string
          _prompt_tokens?: number
          _status: string
          _tool_names?: string[]
          _total_tokens?: number
        }
        Returns: undefined
      }
      finish_shift_start_delivery: {
        Args: {
          _error?: string
          _expired?: boolean
          _id: string
          _sent: boolean
          _token: string
        }
        Returns: undefined
      }
      get_intelligence_report: { Args: { _id: string }; Returns: Json }
      get_intelligence_report_export: { Args: { _id: string }; Returns: Json }
      get_public_delivery_tracking: { Args: { _job: string }; Returns: Json }
      get_shift_reconciliation: { Args: { _shift: string }; Returns: Json }
      get_shift_start_delivery_config: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_subscription_checkout_settings: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      has_any_business_permission: {
        Args: { _permission: string; _pharmacy: string; _write?: boolean }
        Returns: boolean
      }
      has_business_permission: {
        Args: {
          _branch: string
          _permission: string
          _pharmacy: string
          _write?: boolean
        }
        Returns: boolean
      }
      has_pharmacy_role: {
        Args: {
          _pharmacy_id: string
          _roles: Database["public"]["Enums"]["user_role"][]
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["user_role"]
          _user_id: string
        }
        Returns: boolean
      }
      import_business_rows: {
        Args: {
          _file_name: string
          _fingerprint: string
          _module: string
          _pharmacy: string
          _rows: Json
        }
        Returns: Json
      }
      inventory_reservations: {
        Args: { _branches?: string[]; _pharmacy: string }
        Returns: {
          branch_id: string
          product_id: string
          quantity: number
        }[]
      }
      inventory_stock_value: {
        Args: { _branch?: string; _pharmacy: string; _search?: string }
        Returns: Json
      }
      is_active_delivery_rider: {
        Args: { _pharmacy: string; _user: string }
        Returns: boolean
      }
      is_pharmacy_owner: { Args: { _pharmacy_id: string }; Returns: boolean }
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      list_shift_schedule: {
        Args: {
          _branch?: string
          _employee?: string
          _from: string
          _pharmacy: string
          _to: string
        }
        Returns: {
          branch_id: string
          branch_name: string
          employee_name: string
          ends_at: string
          local_end_date: string
          occurrence_date: string
          occurrence_id: string
          occurrence_revision: number
          pharmacy_id: string
          schedule: Json
          schedule_id: string
          schedule_revision: number
          schedule_status: string
          shift_label: string
          starts_at: string
          status: string
          timezone: string
          user_id: string
        }[]
      }
      list_supplier_prescription_ledger: {
        Args: {
          _branch?: string
          _from?: number
          _pharmacy: string
          _to?: number
        }
        Returns: {
          branch_id: string | null
          created_at: string
          created_by: string | null
          dispensed_at: string | null
          dispensed_by: string | null
          id: string
          items: NonNullable<Json>
          notes: string | null
          patient_name: string
          patient_phone: string | null
          pharmacy_id: string
          prescriber: string | null
          review_note: string | null
          sale_id: string | null
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "prescriptions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      manual_start_shift: {
        Args: {
          _branch: string
          _drawer?: string
          _minutes: number
          _opening_cash?: number
          _pharmacy: string
        }
        Returns: string
      }
      mark_shift_auto_started: {
        Args: { _pharmacy: string }
        Returns: undefined
      }
      materialize_shift_schedule: {
        Args: { _schedule: string }
        Returns: number
      }
      my_dashboard_roles: { Args: Record<PropertyKey, never>; Returns: Json }
      my_invitations: {
        Args: Record<PropertyKey, never>
        Returns: {
          branch_name: string
          created_at: string
          id: string
          pharmacy_id: string
          pharmacy_name: string
          role: Database["public"]["Enums"]["user_role"]
        }[]
      }
      my_open_shift: { Args: Record<PropertyKey, never>; Returns: Json }
      my_operation_policy: {
        Args: { _branch?: string; _pharmacy: string }
        Returns: Json
      }
      my_shift_declaration: { Args: { _shift: string }; Returns: Json }
      next_tracking_number: { Args: { _pharmacy: string }; Returns: string }
      notify_user: {
        Args: {
          _body: string
          _kind: string
          _link: string
          _pharmacy: string
          _title: string
          _user: string
        }
        Returns: undefined
      }
      operational_settings: { Args: { _pharmacy: string }; Returns: Json }
      order_fulfillment: {
        Args: {
          _branch?: string
          _order?: string
          _pharmacy: string
          _side: string
        }
        Returns: Json
      }
      order_resolution_action: {
        Args: {
          _action: string
          _expected: number
          _note: string
          _order: string
        }
        Returns: undefined
      }
      order_resolution_cases: {
        Args: { _branch?: string; _pharmacy: string }
        Returns: Json
      }
      order_resolution_details: { Args: { _order: string }; Returns: Json }
      pharmacy_has_plan_feature: {
        Args: { _feature: string; _pharmacy_id: string }
        Returns: boolean
      }
      pharmacy_is_current: { Args: { _pharmacy_id: string }; Returns: boolean }
      pharmacy_plan_limits: {
        Args: { _pharmacy_id: string }
        Returns: Record<string, unknown>
      }
      pharmacy_staff: {
        Args: { _pharmacy_id: string }
        Returns: {
          branch_id: string
          created_at: string
          email: string
          full_name: string
          is_active: boolean
          membership_id: string
          role: Database["public"]["Enums"]["user_role"]
          user_id: string
        }[]
      }
      ping_delivery_location: {
        Args: { _job: string; _lat: number; _lng: number }
        Returns: undefined
      }
      place_wholesale_order: {
        Args: {
          _branch: string
          _buyer: string
          _items: Json
          _method: string
          _receipt_path: string
          _reference: string
          _supplier: string
        }
        Returns: string
      }
      plan_yearly_price: { Args: { _plan_id: string }; Returns: number }
      platform_demand_trends: {
        Args: { _supplier: string }
        Returns: {
          pharmacies: number
          product: string
          strength: string
          units_30d: number
          units_90d: number
          units_prev_30d: number
          your_stock: number
        }[]
      }
      platform_demand_trends_internal: {
        Args: { _supplier: string }
        Returns: {
          pharmacies: number
          product: string
          strength: string
          units_30d: number
          units_90d: number
          units_prev_30d: number
          your_stock: number
        }[]
      }
      prepare_cloudhike_mirror: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      preview_business_hours: {
        Args: { _configuration: Json; _pharmacy: string }
        Returns: Json
      }
      procurement_snapshot: {
        Args: { _branch?: string; _pharmacy: string }
        Returns: Json
      }
      receive_stock_transfer: {
        Args: { _items: Json; _note?: string; _transfer: string }
        Returns: string
      }
      receive_wholesale_order: {
        Args: { _note: string; _order: string }
        Returns: undefined
      }
      record_shift_cash: {
        Args: { _amount: number; _kind: string; _note: string }
        Returns: string
      }
      remove_shift_push_subscription: {
        Args: { _endpoint: string }
        Returns: undefined
      }
      report_feature_enabled: {
        Args: { _feature: string; _pharmacy: string }
        Returns: boolean
      }
      report_order_item_issues: {
        Args: { _items: Json; _note: string; _order: string }
        Returns: undefined
      }
      report_order_receipt_discrepancy: {
        Args: { _note: string; _order: string }
        Returns: undefined
      }
      report_stock_receipt_discrepancy: {
        Args: { _items: Json; _note?: string; _transfer: string }
        Returns: string
      }
      reporting_context: {
        Args: { _branch?: string; _pharmacy: string }
        Returns: Json
      }
      reporting_source: {
        Args: {
          _as_of?: string
          _filters: Json
          _kind?: string
          _pharmacy: string
        }
        Returns: Json
      }
      request_shift_extension: {
        Args: { _minutes: number; _note: string; _shift: string }
        Returns: undefined
      }
      request_stock_transfer: {
        Args: {
          _from_branch: string
          _items: Json
          _notes?: string
          _pharmacy: string
          _priority?: string
          _reason?: string
          _to_branch: string
        }
        Returns: string
      }
      request_wholesale_quote: {
        Args: {
          _branch: string
          _buyer: string
          _items: Json
          _note: string
          _supplier: string
        }
        Returns: string
      }
      require_business_permission: {
        Args: {
          _branch: string
          _permission: string
          _pharmacy: string
          _write?: boolean
        }
        Returns: undefined
      }
      require_covlo_document_permission: {
        Args: { _branch: string; _kind: string; _pharmacy: string }
        Returns: undefined
      }
      resolve_order_receipt_discrepancy: {
        Args: { _note: string; _order: string }
        Returns: undefined
      }
      resolve_stock_receipt_discrepancy: {
        Args: { _items: Json; _note: string; _transfer: string }
        Returns: string
      }
      respond_wholesale_quote: {
        Args: {
          _accept: boolean
          _method: string
          _order: string
          _receipt_path: string
          _reference: string
        }
        Returns: undefined
      }
      review_prescription: {
        Args: { _decision: string; _id: string; _method: string; _note: string }
        Returns: string
      }
      review_procurement_request: {
        Args: {
          _decision: string
          _expected_revision: number
          _id: string
          _note?: string
          _request: string
        }
        Returns: Json
      }
      review_registration: {
        Args: { _decision: string; _note?: string; _pharmacy_id: string }
        Returns: undefined
      }
      review_shift: {
        Args: { _decision: string; _note: string; _shift: string }
        Returns: undefined
      }
      review_shift_reconciliation: {
        Args: {
          _decision: string
          _note: string
          _revision: number
          _shift: string
        }
        Returns: undefined
      }
      review_stock_transfer: {
        Args: {
          _decision: string
          _from_branch: string
          _items: Json
          _note?: string
          _transfer: string
        }
        Returns: undefined
      }
      review_subscription_payment: {
        Args: { _decision: string; _note?: string; _payment_id: string }
        Returns: undefined
      }
      review_wholesale_order: {
        Args: { _decision: string; _note: string; _order: string }
        Returns: undefined
      }
      save_access_profile: {
        Args: {
          _id?: string
          _name: string
          _permissions: string[]
          _pharmacy: string
        }
        Returns: string
      }
      save_business_entry: {
        Args: { _id?: string; _module: string; _pharmacy: string; _row: Json }
        Returns: string
      }
      save_business_hours: {
        Args: { _configuration: Json; _pharmacy: string }
        Returns: undefined
      }
      save_business_shelf: {
        Args: { _id?: string; _pharmacy: string; _row: Json }
        Returns: string
      }
      save_covlo_document_chunk: {
        Args: {
          _analysis: Json
          _expected: number
          _hash: string
          _index: number
          _review: string
        }
        Returns: Json
      }
      save_operational_settings: {
        Args: { _configuration: Json; _pharmacy: string; _revision: number }
        Returns: undefined
      }
      save_procurement_draft: {
        Args: {
          _branch: string
          _expected_revision?: number
          _id?: string
          _payload?: Json
          _pharmacy: string
          _request?: string
        }
        Returns: Json
      }
      save_report_preferences: {
        Args: { _layout: Json; _pharmacy: string; _theme: string }
        Returns: undefined
      }
      save_sales_target: {
        Args: {
          _id?: string
          _pharmacy: string
          _revision?: number
          _row: Json
        }
        Returns: string
      }
      save_shift_push_subscription: {
        Args: { _auth: string; _endpoint: string; _p256dh: string }
        Returns: string
      }
      save_shift_rules: {
        Args: { _pharmacy: string; _rules: Json }
        Returns: undefined
      }
      save_shift_schedule: {
        Args: {
          _expected_revision?: number
          _idempotency_key?: string
          _input: Json
        }
        Returns: {
          occurrence_count: number
          revision: number
          schedule_id: string
          server_time: string
        }[]
      }
      save_shift_schedule_internal: {
        Args: {
          _expected_revision?: number
          _idempotency_key?: string
          _input: Json
        }
        Returns: {
          occurrence_count: number
          revision: number
          schedule_id: string
          server_time: string
        }[]
      }
      seed_business_access: { Args: { _pharmacy: string }; Returns: undefined }
      send_business_message: {
        Args: {
          _body: string
          _buyer: string
          _request: string
          _side: string
          _supplier: string
        }
        Returns: string
      }
      send_procurement_supplier: {
        Args: { _id: string; _request: string; _supplier: string }
        Returns: string
      }
      send_wholesale_quote: {
        Args: {
          _decline?: boolean
          _note: string
          _order: string
          _prices: Json
        }
        Returns: undefined
      }
      set_document_status: {
        Args: { _id: string; _note?: string; _status: string }
        Returns: undefined
      }
      set_product_reporting_attributes: {
        Args: {
          _classification: string
          _multiplier: number
          _product: string
          _unit: string
        }
        Returns: undefined
      }
      set_staff_access: {
        Args: {
          _active: boolean
          _branches: string[]
          _membership: string
          _organization: boolean
          _overrides: Json
          _pharmacy: string
          _profile: string
        }
        Returns: undefined
      }
      set_wholesale_order_delivery: {
        Args: {
          _address: string
          _contact_name: string
          _contact_phone: string
          _note: string
          _order: string
        }
        Returns: undefined
      }
      share_business_stock: {
        Args: { _buyer: string; _enabled: boolean; _source: string }
        Returns: undefined
      }
      shift_action: {
        Args: {
          _action: string
          _branch?: string
          _minutes?: number
          _note?: string
          _pharmacy: string
          _to_user?: string
        }
        Returns: string
      }
      shift_close_summary: { Args: { _shift: string }; Returns: Json }
      shift_heartbeat: { Args: { _pharmacy: string }; Returns: undefined }
      shift_push_public_key: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      shift_reminders: { Args: Record<PropertyKey, never>; Returns: undefined }
      shift_report_activity: { Args: { _shift: string }; Returns: Json }
      shift_rules: { Args: { _pharmacy: string }; Returns: Json }
      shift_schedule_bounds: {
        Args: {
          _day: string
          _end: string
          _start: string
          _status: string
          _timezone: string
        }
        Returns: {
          ends_at: string
          local_end_date: string
          starts_at: string
        }[]
      }
      shift_schedule_instant: {
        Args: { _day: string; _time: string; _timezone: string }
        Returns: string
      }
      shift_schedule_server_time: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      shift_schedule_team: {
        Args: { _branch?: string; _pharmacy: string }
        Returns: {
          branch_id: string
          current_occurrence_id: string
          current_status: string
          employee_name: string
          next_date: string
          next_end: string
          next_label: string
          next_occurrence_id: string
          next_start: string
          timezone: string
          user_id: string
        }[]
      }
      shift_snapshot: {
        Args: { _branch?: string; _pharmacy: string }
        Returns: Json
      }
      shift_start_delivery_is_current: {
        Args: { _id: string; _token: string }
        Returns: boolean
      }
      shift_summary: { Args: { _shift: string }; Returns: Json }
      shift_time_metrics: { Args: { _shift: string }; Returns: Json }
      staff_access_history: {
        Args: { _pharmacy: string }
        Returns: {
          action: string
          created_at: string
          details: Json | null
          entity: string
          entity_id: string | null
          id: string
          ip_address: string | null
          pharmacy_id: string | null
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "audit_logs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      start_shift: {
        Args: {
          _branch: string
          _drawer: string
          _minutes: number
          _opening_cash: number
          _pharmacy: string
        }
        Returns: string
      }
      stock_order_catalogue: {
        Args: { _branch: string; _buyer: string }
        Returns: {
          buyer_stock: Json
          dosage_form: string
          generic_name: string
          image_url: string
          is_prescription_required: boolean
          name: string
          packaging: string
          product_id: string
          stock: number
          strength: string
          supplier_city: string
          supplier_id: string
          supplier_name: string
          unit_of_measurement: string
          unit_price: number
        }[]
      }
      stock_request_catalogue: {
        Args: { _from_branch?: string; _pharmacy: string; _to_branch: string }
        Returns: Json
      }
      submit_blind_shift_close: {
        Args: {
          _bank: number
          _card: number
          _cash: number
          _handover_cash?: number
          _mobile: number
          _notes: string
          _request: string
          _shift: string
          _to?: string
        }
        Returns: Json
      }
      submit_marketplace_order: {
        Args: {
          _branch: string
          _buyer: string
          _contact: Json
          _items: Json
          _method: string
          _mode: string
          _receipt_path: string
          _reference: string
          _request: string
          _supplier: string
        }
        Returns: string
      }
      submit_procurement_request: {
        Args: { _expected_revision: number; _id: string; _request: string }
        Returns: Json
      }
      submit_registration: { Args: { _payload: Json }; Returns: string }
      submit_restock_order: {
        Args: {
          _branch: string
          _buyer: string
          _items: Json
          _key: string
          _note: string
          _revision: number
          _supplier: string
          _target: string
        }
        Returns: string
      }
      submit_stock_request: {
        Args: {
          _from_branch: string
          _items: Json
          _key: string
          _notes: string
          _pharmacy: string
          _priority: string
          _reason: string
          _required_by: string
          _to_branch: string
        }
        Returns: string
      }
      submit_subscription_checkout: {
        Args: {
          _expected_amount: number
          _method: string
          _months: number
          _pharmacy: string
          _plan_slug: string
          _receipt_path: string
          _reference: string
        }
        Returns: string
      }
      submit_subscription_payment: {
        Args: {
          _method: string
          _pharmacy_id: string
          _plan_slug: string
          _receipt_path: string
          _reference: string
        }
        Returns: string
      }
      subscription_checkout_quote: {
        Args: { _months: number; _pharmacy: string; _plan_slug: string }
        Returns: Json
      }
      supplier_catalog: {
        Args: Record<PropertyKey, never>
        Returns: {
          dosage_form: string
          generic_name: string
          image_url: string
          is_prescription_required: boolean
          name: string
          product_id: string
          stock: number
          strength: string
          supplier_city: string
          supplier_id: string
          supplier_name: string
          unit_price: number
        }[]
      }
      supplier_directory: {
        Args: Record<PropertyKey, never>
        Returns: {
          address: string
          city: string
          email: string
          id: string
          name: string
          phone: string
        }[]
      }
      suspend_staff_access: {
        Args: { _membership: string; _pharmacy: string; _suspended: boolean }
        Returns: undefined
      }
      sync_offline_operation: {
        Args: {
          _branch: string
          _captured_at: string
          _id: string
          _kind: string
          _payload: Json
          _pharmacy: string
        }
        Returns: Json
      }
      sync_offline_operation_v2: {
        Args: {
          _branch: string
          _captured_at: string
          _id: string
          _kind: string
          _payload: Json
          _pharmacy: string
        }
        Returns: Json
      }
      sync_owned_provider_roles: { Args: { _user: string }; Returns: undefined }
      sync_shift_occurrence_reminder: {
        Args: { _occurrence: string }
        Returns: undefined
      }
      transfer_available_qty: {
        Args: { _branch: string; _exclude?: string; _product: string }
        Returns: number
      }
      try_uuid: { Args: { _value: string }; Returns: string }
      update_staff_details: {
        Args: { _membership: string; _pharmacy: string; _row: Json }
        Returns: undefined
      }
      user_belongs_to_pharmacy: {
        Args: { pharmacy_uuid: string }
        Returns: boolean
      }
      valid_shift_push_endpoint: {
        Args: { _endpoint: string }
        Returns: boolean
      }
      validate_business_hours_draft: {
        Args: { _configuration: Json }
        Returns: undefined
      }
      validate_delivery_coordinates: {
        Args: { _lat: number; _lng: number }
        Returns: undefined
      }
      validate_weekly_hours: { Args: { _week: Json }; Returns: boolean }
      wholesale_order_export: { Args: { _order: string }; Returns: Json }
      wholesale_order_readers: {
        Args: { _mark?: boolean; _order: string }
        Returns: Json
      }
      wholesale_product_profit_costs: {
        Args: { _ends_at: string; _pharmacy: string; _starts_at: string }
        Returns: {
          item_id: string
          total_cost: number
        }[]
      }
      workspace_batches: {
        Args: {
          _branches?: string[]
          _from?: number
          _pharmacy: string
          _to?: number
        }
        Returns: Json[]
      }
      workspace_products: {
        Args: {
          _branches?: string[]
          _catalogue?: boolean
          _from?: number
          _pharmacy: string
          _to?: number
        }
        Returns: Json[]
      }
    }
    Enums: {
      pharmacy_status:
        | "active"
        | "pending"
        | "suspended"
        | "trial"
        | "expired"
        | "rejected"
      user_role:
        | "super_admin"
        | "pharmacy_owner"
        | "pharmacist"
        | "cashier"
        | "manager"
        | "accountant"
        | "supplier"
        | "delivery_rider"
        | "inventory_manager"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      pharmacy_status: [
        "active",
        "pending",
        "suspended",
        "trial",
        "expired",
        "rejected",
      ],
      user_role: [
        "super_admin",
        "pharmacy_owner",
        "pharmacist",
        "cashier",
        "manager",
        "accountant",
        "supplier",
        "delivery_rider",
        "inventory_manager",
      ],
    },
  },
} as const
