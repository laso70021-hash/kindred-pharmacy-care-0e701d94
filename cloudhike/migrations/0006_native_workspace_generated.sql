-- Generated from verified source 1486d92e656a73ee0edeada0522e3f4fe9b493db4298fae17ec98224af4deac1. No user records or secrets.
SET LOCAL check_function_bodies=off;
CREATE SEQUENCE IF NOT EXISTS "afyadawa_private"."cloudhike_change_queue_seq_seq" AS bigint START WITH 1 INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1; SELECT setval('afyadawa_private.cloudhike_change_queue_seq_seq',1939,true);
ALTER TABLE "afyadawa_private"."business_chat_presence" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."business_chat_presence" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."business_chat_presence" ALTER COLUMN "client_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."business_chat_presence" ALTER COLUMN "seen_at" SET DEFAULT now();
ALTER TABLE "afyadawa_private"."business_chat_presence" ALTER COLUMN "seen_at" SET NOT NULL;
ALTER TABLE "afyadawa_private"."cloudhike_change_queue" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "afyadawa_private"."cloudhike_change_queue" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."cloudhike_change_queue" ALTER COLUMN "seq" SET DEFAULT nextval('afyadawa_private.cloudhike_change_queue_seq_seq'::regclass);
ALTER TABLE "afyadawa_private"."cloudhike_change_queue" ALTER COLUMN "seq" SET NOT NULL;
ALTER TABLE "afyadawa_private"."cloudhike_change_queue" ALTER COLUMN "transaction_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."cloudhike_change_queue" ALTER COLUMN "table_name" SET NOT NULL;
ALTER TABLE "afyadawa_private"."cloudhike_change_queue" ALTER COLUMN "created_at" SET DEFAULT clock_timestamp();
ALTER TABLE "afyadawa_private"."cloudhike_change_queue" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "afyadawa_private"."cloudhike_mirror_schedule" ALTER COLUMN "singleton" SET DEFAULT true;
ALTER TABLE "afyadawa_private"."cloudhike_mirror_schedule" ALTER COLUMN "singleton" SET NOT NULL;
ALTER TABLE "afyadawa_private"."cloudhike_mirror_schedule" ALTER COLUMN "worker_url" SET NOT NULL;
ALTER TABLE "afyadawa_private"."cloudhike_mirror_schedule" ALTER COLUMN "secret" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_certificates" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "afyadawa_private"."continuity_certificates" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_certificates" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_certificates" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_certificates" ALTER COLUMN "branch_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_certificates" ALTER COLUMN "issued_at" SET DEFAULT now();
ALTER TABLE "afyadawa_private"."continuity_certificates" ALTER COLUMN "issued_at" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_certificates" ALTER COLUMN "valid_until" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_certificates" ALTER COLUMN "can_discount" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_certificates" ALTER COLUMN "closed" SET DEFAULT false;
ALTER TABLE "afyadawa_private"."continuity_certificates" ALTER COLUMN "closed" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_control" ALTER COLUMN "singleton" SET DEFAULT true;
ALTER TABLE "afyadawa_private"."continuity_control" ALTER COLUMN "singleton" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_control" ALTER COLUMN "enabled" SET DEFAULT false;
ALTER TABLE "afyadawa_private"."continuity_control" ALTER COLUMN "enabled" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_control" ALTER COLUMN "reserve_percent" SET DEFAULT 10;
ALTER TABLE "afyadawa_private"."continuity_control" ALTER COLUMN "reserve_percent" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_origins" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_origins" ALTER COLUMN "certificate_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_origins" ALTER COLUMN "request_hash" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_origins" ALTER COLUMN "captured_at" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_pauses" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_pauses" ALTER COLUMN "branch_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_releases" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_releases" ALTER COLUMN "request_hash" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_reservations" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "afyadawa_private"."continuity_reservations" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_reservations" ALTER COLUMN "batch_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_reservations" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_reservations" ALTER COLUMN "branch_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_reservations" ALTER COLUMN "product_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_reservations" ALTER COLUMN "quantity" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_reservations" ALTER COLUMN "unit_price" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_reservations" ALTER COLUMN "product_name" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_reservations" ALTER COLUMN "expiry_date" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_reservations" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "afyadawa_private"."continuity_reservations" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_source_rejections" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_source_rejections" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_source_rejections" ALTER COLUMN "request_hash" SET NOT NULL;
ALTER TABLE "afyadawa_private"."continuity_source_rejections" ALTER COLUMN "result" SET NOT NULL;
ALTER TABLE "afyadawa_private"."datamap_verified_originals" ALTER COLUMN "review_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."datamap_verified_originals" ALTER COLUMN "object_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."datamap_verified_originals" ALTER COLUMN "fingerprint" SET NOT NULL;
ALTER TABLE "afyadawa_private"."datamap_verified_originals" ALTER COLUMN "verified_at" SET DEFAULT now();
ALTER TABLE "afyadawa_private"."datamap_verified_originals" ALTER COLUMN "verified_at" SET NOT NULL;
ALTER TABLE "afyadawa_private"."marketplace_order_requests" ALTER COLUMN "buyer_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."marketplace_order_requests" ALTER COLUMN "actor_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."marketplace_order_requests" ALTER COLUMN "request_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."marketplace_order_requests" ALTER COLUMN "fingerprint" SET NOT NULL;
ALTER TABLE "afyadawa_private"."marketplace_order_requests" ALTER COLUMN "order_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."marketplace_order_requests" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "afyadawa_private"."marketplace_order_requests" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "afyadawa_private"."stock_request_keys" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."stock_request_keys" ALTER COLUMN "request_key" SET NOT NULL;
ALTER TABLE "afyadawa_private"."stock_request_keys" ALTER COLUMN "payload" SET NOT NULL;
ALTER TABLE "afyadawa_private"."stock_request_keys" ALTER COLUMN "transfer_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."wholesale_cost_snapshots" ALTER COLUMN "item_id" SET NOT NULL;
ALTER TABLE "afyadawa_private"."wholesale_cost_snapshots" ALTER COLUMN "total_cost" SET NOT NULL;
ALTER TABLE "afyadawa_private"."wholesale_cost_snapshots" ALTER COLUMN "recorded_at" SET DEFAULT now();
ALTER TABLE "afyadawa_private"."wholesale_cost_snapshots" ALTER COLUMN "recorded_at" SET NOT NULL;
ALTER TABLE "public"."account_onboarding" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."account_onboarding" ALTER COLUMN "password_required" SET DEFAULT true;
ALTER TABLE "public"."account_onboarding" ALTER COLUMN "password_required" SET NOT NULL;
ALTER TABLE "public"."account_onboarding" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."account_onboarding" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."account_onboarding" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."account_onboarding" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."admin_email_allowlist" ALTER COLUMN "email" SET NOT NULL;
ALTER TABLE "public"."admin_email_allowlist" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."admin_email_allowlist" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."ai_features" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."ai_features" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."ai_features" ALTER COLUMN "slug" SET NOT NULL;
ALTER TABLE "public"."ai_features" ALTER COLUMN "name" SET NOT NULL;
ALTER TABLE "public"."ai_features" ALTER COLUMN "is_enabled" SET DEFAULT true;
ALTER TABLE "public"."ai_features" ALTER COLUMN "category" SET DEFAULT 'general'::text;
ALTER TABLE "public"."ai_features" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."ai_features" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."ai_features" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."ai_features" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."ai_recommendations" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."ai_recommendations" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."ai_recommendations" ALTER COLUMN "title" SET NOT NULL;
ALTER TABLE "public"."ai_recommendations" ALTER COLUMN "category" SET DEFAULT 'inventory'::text;
ALTER TABLE "public"."ai_recommendations" ALTER COLUMN "severity" SET DEFAULT 'action'::text;
ALTER TABLE "public"."ai_recommendations" ALTER COLUMN "action_type" SET DEFAULT 'review'::text;
ALTER TABLE "public"."ai_recommendations" ALTER COLUMN "status" SET DEFAULT 'pending'::text;
ALTER TABLE "public"."ai_recommendations" ALTER COLUMN "metadata" SET DEFAULT '{}'::jsonb;
ALTER TABLE "public"."ai_recommendations" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."ai_recommendations" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."ai_report_lock" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."ai_report_lock" ALTER COLUMN "lease_until" SET DEFAULT now();
ALTER TABLE "public"."ai_report_lock" ALTER COLUMN "lease_until" SET NOT NULL;
ALTER TABLE "public"."ai_report_lock" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."ai_report_lock" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."ai_report_lock" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."ai_report_lock" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."ai_report_preferences" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."ai_report_preferences" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."ai_report_preferences" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."ai_report_preferences" ALTER COLUMN "frequency" SET NOT NULL;
ALTER TABLE "public"."ai_report_preferences" ALTER COLUMN "recipient_ids" SET DEFAULT '{}'::uuid[];
ALTER TABLE "public"."ai_report_preferences" ALTER COLUMN "recipient_ids" SET NOT NULL;
ALTER TABLE "public"."ai_report_preferences" ALTER COLUMN "topics" SET DEFAULT ARRAY['sales'::text, 'expenses'::text, 'stock'::text, 'orders'::text];
ALTER TABLE "public"."ai_report_preferences" ALTER COLUMN "topics" SET NOT NULL;
ALTER TABLE "public"."ai_report_preferences" ALTER COLUMN "language" SET DEFAULT 'English'::text;
ALTER TABLE "public"."ai_report_preferences" ALTER COLUMN "language" SET NOT NULL;
ALTER TABLE "public"."ai_report_preferences" ALTER COLUMN "delivery_hour" SET DEFAULT 8;
ALTER TABLE "public"."ai_report_preferences" ALTER COLUMN "delivery_hour" SET NOT NULL;
ALTER TABLE "public"."ai_report_preferences" ALTER COLUMN "enabled" SET DEFAULT false;
ALTER TABLE "public"."ai_report_preferences" ALTER COLUMN "enabled" SET NOT NULL;
ALTER TABLE "public"."ai_report_preferences" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."ai_report_preferences" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."ai_report_preferences" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."ai_report_preferences" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."ai_report_runs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."ai_report_runs" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."ai_report_runs" ALTER COLUMN "preference_id" SET NOT NULL;
ALTER TABLE "public"."ai_report_runs" ALTER COLUMN "recipient_id" SET NOT NULL;
ALTER TABLE "public"."ai_report_runs" ALTER COLUMN "period_key" SET NOT NULL;
ALTER TABLE "public"."ai_report_runs" ALTER COLUMN "status" SET DEFAULT 'processing'::text;
ALTER TABLE "public"."ai_report_runs" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."ai_report_runs" ALTER COLUMN "lease_until" SET DEFAULT (now() + '00:10:00'::interval);
ALTER TABLE "public"."ai_report_runs" ALTER COLUMN "lease_until" SET NOT NULL;
ALTER TABLE "public"."ai_report_runs" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."ai_report_runs" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."ai_report_runs" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."ai_report_runs" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."ai_request_logs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."ai_request_logs" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."ai_request_logs" ALTER COLUMN "feature_slug" SET NOT NULL;
ALTER TABLE "public"."ai_request_logs" ALTER COLUMN "tokens_used" SET DEFAULT 0;
ALTER TABLE "public"."ai_request_logs" ALTER COLUMN "status" SET DEFAULT 'success'::text;
ALTER TABLE "public"."ai_request_logs" ALTER COLUMN "execution_time_ms" SET DEFAULT 0;
ALTER TABLE "public"."ai_request_logs" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."ai_request_logs" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."audit_logs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."audit_logs" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."audit_logs" ALTER COLUMN "action" SET NOT NULL;
ALTER TABLE "public"."audit_logs" ALTER COLUMN "entity" SET DEFAULT 'system'::text;
ALTER TABLE "public"."audit_logs" ALTER COLUMN "entity" SET NOT NULL;
ALTER TABLE "public"."audit_logs" ALTER COLUMN "details" SET DEFAULT '{}'::jsonb;
ALTER TABLE "public"."audit_logs" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."audit_logs" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."branches" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."branches" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."branches" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."branches" ALTER COLUMN "name" SET NOT NULL;
ALTER TABLE "public"."branches" ALTER COLUMN "is_main" SET DEFAULT false;
ALTER TABLE "public"."branches" ALTER COLUMN "is_active" SET DEFAULT true;
ALTER TABLE "public"."branches" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."branches" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."branches" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."branches" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."business_document_events" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."business_document_events" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."business_document_events" ALTER COLUMN "document_id" SET NOT NULL;
ALTER TABLE "public"."business_document_events" ALTER COLUMN "action" SET NOT NULL;
ALTER TABLE "public"."business_document_events" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."business_document_events" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."business_documents" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."business_documents" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."business_documents" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."business_documents" ALTER COLUMN "doc_type" SET NOT NULL;
ALTER TABLE "public"."business_documents" ALTER COLUMN "doc_number" SET NOT NULL;
ALTER TABLE "public"."business_documents" ALTER COLUMN "status" SET DEFAULT 'issued'::text;
ALTER TABLE "public"."business_documents" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."business_documents" ALTER COLUMN "customer" SET DEFAULT '{}'::jsonb;
ALTER TABLE "public"."business_documents" ALTER COLUMN "customer" SET NOT NULL;
ALTER TABLE "public"."business_documents" ALTER COLUMN "items" SET DEFAULT '[]'::jsonb;
ALTER TABLE "public"."business_documents" ALTER COLUMN "items" SET NOT NULL;
ALTER TABLE "public"."business_documents" ALTER COLUMN "subtotal" SET DEFAULT 0;
ALTER TABLE "public"."business_documents" ALTER COLUMN "subtotal" SET NOT NULL;
ALTER TABLE "public"."business_documents" ALTER COLUMN "discount" SET DEFAULT 0;
ALTER TABLE "public"."business_documents" ALTER COLUMN "discount" SET NOT NULL;
ALTER TABLE "public"."business_documents" ALTER COLUMN "tax_rate" SET DEFAULT 0;
ALTER TABLE "public"."business_documents" ALTER COLUMN "tax_rate" SET NOT NULL;
ALTER TABLE "public"."business_documents" ALTER COLUMN "tax" SET DEFAULT 0;
ALTER TABLE "public"."business_documents" ALTER COLUMN "tax" SET NOT NULL;
ALTER TABLE "public"."business_documents" ALTER COLUMN "total" SET DEFAULT 0;
ALTER TABLE "public"."business_documents" ALTER COLUMN "total" SET NOT NULL;
ALTER TABLE "public"."business_documents" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."business_documents" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."business_documents" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."business_documents" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."business_report_preferences" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."business_report_preferences" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."business_report_preferences" ALTER COLUMN "layout" SET DEFAULT '[]'::jsonb;
ALTER TABLE "public"."business_report_preferences" ALTER COLUMN "layout" SET NOT NULL;
ALTER TABLE "public"."business_report_preferences" ALTER COLUMN "theme" SET DEFAULT 'light-navy'::text;
ALTER TABLE "public"."business_report_preferences" ALTER COLUMN "theme" SET NOT NULL;
ALTER TABLE "public"."business_report_preferences" ALTER COLUMN "revision" SET DEFAULT 1;
ALTER TABLE "public"."business_report_preferences" ALTER COLUMN "revision" SET NOT NULL;
ALTER TABLE "public"."business_report_preferences" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."business_report_preferences" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."business_stock_connections" ALTER COLUMN "source_id" SET NOT NULL;
ALTER TABLE "public"."business_stock_connections" ALTER COLUMN "buyer_id" SET NOT NULL;
ALTER TABLE "public"."business_stock_connections" ALTER COLUMN "granted_by" SET NOT NULL;
ALTER TABLE "public"."business_stock_connections" ALTER COLUMN "enabled" SET DEFAULT true;
ALTER TABLE "public"."business_stock_connections" ALTER COLUMN "enabled" SET NOT NULL;
ALTER TABLE "public"."business_stock_connections" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."business_stock_connections" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."categories" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."categories" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."categories" ALTER COLUMN "name" SET NOT NULL;
ALTER TABLE "public"."categories" ALTER COLUMN "slug" SET NOT NULL;
ALTER TABLE "public"."categories" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."categories" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."categories" ALTER COLUMN "is_active" SET DEFAULT true;
ALTER TABLE "public"."contact_submissions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."contact_submissions" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."contact_submissions" ALTER COLUMN "full_name" SET NOT NULL;
ALTER TABLE "public"."contact_submissions" ALTER COLUMN "email" SET NOT NULL;
ALTER TABLE "public"."contact_submissions" ALTER COLUMN "message" SET NOT NULL;
ALTER TABLE "public"."contact_submissions" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."contact_submissions" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "branch_id" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "kind" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "file_name" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "fingerprint" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "expected_chunks" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "source_count" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "chunks" SET DEFAULT '[]'::jsonb;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "chunks" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "revision" SET DEFAULT 1;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "revision" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "status" SET DEFAULT 'draft'::text;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "expires_at" SET DEFAULT (now() + '7 days'::interval);
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "expires_at" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "work_revision" SET DEFAULT 1;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "work_revision" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "raw_sources" SET DEFAULT '[]'::jsonb;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "raw_sources" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "classification" SET DEFAULT '{}'::jsonb;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "classification" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "capture_mode" SET DEFAULT 'upload'::text;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "capture_mode" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "capture_id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "capture_id" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "processing_status" SET DEFAULT 'awaiting_upload'::text;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "processing_status" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "page_order" SET DEFAULT 0;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "page_order" SET NOT NULL;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "business_revision" SET DEFAULT 0;
ALTER TABLE "public"."covlo_document_reviews" ALTER COLUMN "business_revision" SET NOT NULL;
ALTER TABLE "public"."covlo_messages" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."covlo_messages" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."covlo_messages" ALTER COLUMN "thread_id" SET NOT NULL;
ALTER TABLE "public"."covlo_messages" ALTER COLUMN "user_id" SET DEFAULT auth.uid();
ALTER TABLE "public"."covlo_messages" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."covlo_messages" ALTER COLUMN "role" SET NOT NULL;
ALTER TABLE "public"."covlo_messages" ALTER COLUMN "content" SET NOT NULL;
ALTER TABLE "public"."covlo_messages" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."covlo_messages" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."covlo_messages" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."covlo_threads" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."covlo_threads" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."covlo_threads" ALTER COLUMN "user_id" SET DEFAULT auth.uid();
ALTER TABLE "public"."covlo_threads" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."covlo_threads" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."covlo_threads" ALTER COLUMN "title" SET DEFAULT 'New conversation'::text;
ALTER TABLE "public"."covlo_threads" ALTER COLUMN "title" SET NOT NULL;
ALTER TABLE "public"."covlo_threads" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."covlo_threads" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."covlo_threads" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."covlo_threads" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "actor_user_id" SET NOT NULL;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "feature_slug" SET DEFAULT 'covlo'::text;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "feature_slug" SET NOT NULL;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "prompt_tokens" SET DEFAULT 0;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "prompt_tokens" SET NOT NULL;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "completion_tokens" SET DEFAULT 0;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "completion_tokens" SET NOT NULL;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "total_tokens" SET DEFAULT 0;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "total_tokens" SET NOT NULL;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "reserved_tokens" SET DEFAULT 0;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "reserved_tokens" SET NOT NULL;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "tool_names" SET DEFAULT '{}'::text[];
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "tool_names" SET NOT NULL;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "status" SET DEFAULT 'admitted'::text;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "period_start" SET DEFAULT date_trunc('month'::text, now());
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "period_start" SET NOT NULL;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "metering_basis" SET DEFAULT 'provider_tokens'::text;
ALTER TABLE "public"."covlo_usage_audits" ALTER COLUMN "metering_basis" SET NOT NULL;
ALTER TABLE "public"."customers" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."customers" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."customers" ALTER COLUMN "full_name" SET NOT NULL;
ALTER TABLE "public"."customers" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."customers" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."datamap_business_reports" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."datamap_business_reports" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."datamap_business_reports" ALTER COLUMN "review_id" SET NOT NULL;
ALTER TABLE "public"."datamap_business_reports" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."datamap_business_reports" ALTER COLUMN "branch_id" SET NOT NULL;
ALTER TABLE "public"."datamap_business_reports" ALTER COLUMN "created_by" SET NOT NULL;
ALTER TABLE "public"."datamap_business_reports" ALTER COLUMN "fingerprint" SET NOT NULL;
ALTER TABLE "public"."datamap_business_reports" ALTER COLUMN "document_type" SET NOT NULL;
ALTER TABLE "public"."datamap_business_reports" ALTER COLUMN "destination" SET NOT NULL;
ALTER TABLE "public"."datamap_business_reports" ALTER COLUMN "file_name" SET NOT NULL;
ALTER TABLE "public"."datamap_business_reports" ALTER COLUMN "original_path" SET NOT NULL;
ALTER TABLE "public"."datamap_business_reports" ALTER COLUMN "payload" SET NOT NULL;
ALTER TABLE "public"."datamap_business_reports" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."datamap_business_reports" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."datamap_business_versions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."datamap_business_versions" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."datamap_business_versions" ALTER COLUMN "review_id" SET NOT NULL;
ALTER TABLE "public"."datamap_business_versions" ALTER COLUMN "revision" SET NOT NULL;
ALTER TABLE "public"."datamap_business_versions" ALTER COLUMN "actor_id" SET NOT NULL;
ALTER TABLE "public"."datamap_business_versions" ALTER COLUMN "stage" SET NOT NULL;
ALTER TABLE "public"."datamap_business_versions" ALTER COLUMN "reason" SET NOT NULL;
ALTER TABLE "public"."datamap_business_versions" ALTER COLUMN "after_value" SET NOT NULL;
ALTER TABLE "public"."datamap_business_versions" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."datamap_business_versions" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."datamap_document_links" ALTER COLUMN "parent_id" SET NOT NULL;
ALTER TABLE "public"."datamap_document_links" ALTER COLUMN "child_id" SET NOT NULL;
ALTER TABLE "public"."datamap_document_links" ALTER COLUMN "child_revision" SET NOT NULL;
ALTER TABLE "public"."datamap_document_links" ALTER COLUMN "created_by" SET NOT NULL;
ALTER TABLE "public"."datamap_document_links" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."datamap_document_links" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."datamap_mapping_profiles" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."datamap_mapping_profiles" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."datamap_mapping_profiles" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."datamap_mapping_profiles" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."datamap_mapping_profiles" ALTER COLUMN "name" SET NOT NULL;
ALTER TABLE "public"."datamap_mapping_profiles" ALTER COLUMN "target" SET NOT NULL;
ALTER TABLE "public"."datamap_mapping_profiles" ALTER COLUMN "mapping" SET NOT NULL;
ALTER TABLE "public"."datamap_mapping_profiles" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."datamap_mapping_profiles" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."datamap_product_aliases" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."datamap_product_aliases" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."datamap_product_aliases" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."datamap_product_aliases" ALTER COLUMN "alias" SET NOT NULL;
ALTER TABLE "public"."datamap_product_aliases" ALTER COLUMN "product_id" SET NOT NULL;
ALTER TABLE "public"."datamap_product_aliases" ALTER COLUMN "approved_by" SET NOT NULL;
ALTER TABLE "public"."datamap_product_aliases" ALTER COLUMN "review_id" SET NOT NULL;
ALTER TABLE "public"."datamap_product_aliases" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."datamap_product_aliases" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."datamap_sessions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."datamap_sessions" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."datamap_sessions" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."datamap_sessions" ALTER COLUMN "branch_id" SET NOT NULL;
ALTER TABLE "public"."datamap_sessions" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."datamap_sessions" ALTER COLUMN "name" SET NOT NULL;
ALTER TABLE "public"."datamap_sessions" ALTER COLUMN "revision" SET DEFAULT 1;
ALTER TABLE "public"."datamap_sessions" ALTER COLUMN "revision" SET NOT NULL;
ALTER TABLE "public"."datamap_sessions" ALTER COLUMN "settings" SET DEFAULT '{}'::jsonb;
ALTER TABLE "public"."datamap_sessions" ALTER COLUMN "settings" SET NOT NULL;
ALTER TABLE "public"."datamap_sessions" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."datamap_sessions" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."datamap_sessions" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."datamap_sessions" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."datamap_versions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."datamap_versions" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."datamap_versions" ALTER COLUMN "review_id" SET NOT NULL;
ALTER TABLE "public"."datamap_versions" ALTER COLUMN "revision" SET NOT NULL;
ALTER TABLE "public"."datamap_versions" ALTER COLUMN "stage" SET NOT NULL;
ALTER TABLE "public"."datamap_versions" ALTER COLUMN "reason" SET NOT NULL;
ALTER TABLE "public"."datamap_versions" ALTER COLUMN "actor_id" SET NOT NULL;
ALTER TABLE "public"."datamap_versions" ALTER COLUMN "snapshot" SET NOT NULL;
ALTER TABLE "public"."datamap_versions" ALTER COLUMN "changes" SET DEFAULT '[]'::jsonb;
ALTER TABLE "public"."datamap_versions" ALTER COLUMN "changes" SET NOT NULL;
ALTER TABLE "public"."datamap_versions" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."datamap_versions" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."deliveries" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."deliveries" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."deliveries" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."deliveries" ALTER COLUMN "destination_address" SET NOT NULL;
ALTER TABLE "public"."deliveries" ALTER COLUMN "status" SET DEFAULT 'pending'::text;
ALTER TABLE "public"."deliveries" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."deliveries" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."deliveries" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."deliveries" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."delivery_job_events" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."delivery_job_events" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."delivery_job_events" ALTER COLUMN "job_id" SET NOT NULL;
ALTER TABLE "public"."delivery_job_events" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."delivery_job_events" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."delivery_job_events" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."delivery_jobs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."delivery_jobs" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."delivery_jobs" ALTER COLUMN "tracking_number" SET NOT NULL;
ALTER TABLE "public"."delivery_jobs" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."delivery_jobs" ALTER COLUMN "status" SET DEFAULT 'pending'::text;
ALTER TABLE "public"."delivery_jobs" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."delivery_jobs" ALTER COLUMN "dropoff_address" SET NOT NULL;
ALTER TABLE "public"."delivery_jobs" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."delivery_jobs" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."delivery_jobs" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."delivery_jobs" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."delivery_jobs" ALTER COLUMN "assignment_state" SET DEFAULT 'available'::text;
ALTER TABLE "public"."delivery_jobs" ALTER COLUMN "assignment_state" SET NOT NULL;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "status" SET DEFAULT 'active'::text;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "started_at" SET DEFAULT now();
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "started_at" SET NOT NULL;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "scheduled_minutes" SET DEFAULT 480;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "scheduled_minutes" SET NOT NULL;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "extended_minutes" SET DEFAULT 0;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "extended_minutes" SET NOT NULL;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "break_seconds" SET DEFAULT 0;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "break_seconds" SET NOT NULL;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "opening_cash" SET DEFAULT 0;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "opening_cash" SET NOT NULL;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "review_status" SET DEFAULT 'none'::text;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "review_status" SET NOT NULL;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "auto_started" SET DEFAULT false;
ALTER TABLE "public"."employee_shifts" ALTER COLUMN "auto_started" SET NOT NULL;
ALTER TABLE "public"."expenses" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."expenses" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."expenses" ALTER COLUMN "category" SET NOT NULL;
ALTER TABLE "public"."expenses" ALTER COLUMN "amount" SET NOT NULL;
ALTER TABLE "public"."expenses" ALTER COLUMN "expense_date" SET DEFAULT CURRENT_DATE;
ALTER TABLE "public"."expenses" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."expenses" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."generated_business_reports" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."generated_business_reports" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."generated_business_reports" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."generated_business_reports" ALTER COLUMN "created_by" SET NOT NULL;
ALTER TABLE "public"."generated_business_reports" ALTER COLUMN "kind" SET NOT NULL;
ALTER TABLE "public"."generated_business_reports" ALTER COLUMN "filters" SET NOT NULL;
ALTER TABLE "public"."generated_business_reports" ALTER COLUMN "theme" SET NOT NULL;
ALTER TABLE "public"."generated_business_reports" ALTER COLUMN "as_of" SET DEFAULT clock_timestamp();
ALTER TABLE "public"."generated_business_reports" ALTER COLUMN "as_of" SET NOT NULL;
ALTER TABLE "public"."generated_business_reports" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."generated_business_reports" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."import_history" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."import_history" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."import_history" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."import_history" ALTER COLUMN "created_by" SET NOT NULL;
ALTER TABLE "public"."import_history" ALTER COLUMN "module" SET NOT NULL;
ALTER TABLE "public"."import_history" ALTER COLUMN "fingerprint" SET NOT NULL;
ALTER TABLE "public"."import_history" ALTER COLUMN "file_name" SET NOT NULL;
ALTER TABLE "public"."import_history" ALTER COLUMN "successful_count" SET DEFAULT 0;
ALTER TABLE "public"."import_history" ALTER COLUMN "successful_count" SET NOT NULL;
ALTER TABLE "public"."import_history" ALTER COLUMN "failed_count" SET DEFAULT 0;
ALTER TABLE "public"."import_history" ALTER COLUMN "failed_count" SET NOT NULL;
ALTER TABLE "public"."import_history" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."import_history" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."import_history" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."inventory_batches" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."inventory_batches" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."inventory_batches" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."inventory_batches" ALTER COLUMN "product_id" SET NOT NULL;
ALTER TABLE "public"."inventory_batches" ALTER COLUMN "batch_number" SET NOT NULL;
ALTER TABLE "public"."inventory_batches" ALTER COLUMN "quantity" SET DEFAULT 0;
ALTER TABLE "public"."inventory_batches" ALTER COLUMN "quantity" SET NOT NULL;
ALTER TABLE "public"."inventory_batches" ALTER COLUMN "cost_per_unit" SET DEFAULT 0;
ALTER TABLE "public"."inventory_batches" ALTER COLUMN "expiry_date" SET NOT NULL;
ALTER TABLE "public"."inventory_batches" ALTER COLUMN "received_date" SET DEFAULT CURRENT_DATE;
ALTER TABLE "public"."inventory_batches" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."inventory_batches" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."inventory_batches" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."inventory_batches" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."notifications" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."notifications" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."notifications" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."notifications" ALTER COLUMN "kind" SET DEFAULT 'info'::text;
ALTER TABLE "public"."notifications" ALTER COLUMN "kind" SET NOT NULL;
ALTER TABLE "public"."notifications" ALTER COLUMN "title" SET NOT NULL;
ALTER TABLE "public"."notifications" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."notifications" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."offline_operations" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."offline_operations" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."offline_operations" ALTER COLUMN "kind" SET NOT NULL;
ALTER TABLE "public"."offline_operations" ALTER COLUMN "request_hash" SET NOT NULL;
ALTER TABLE "public"."offline_operations" ALTER COLUMN "captured_at" SET NOT NULL;
ALTER TABLE "public"."offline_operations" ALTER COLUMN "synced_at" SET DEFAULT now();
ALTER TABLE "public"."offline_operations" ALTER COLUMN "synced_at" SET NOT NULL;
ALTER TABLE "public"."offline_operations" ALTER COLUMN "result" SET NOT NULL;
ALTER TABLE "public"."order_receipt_discrepancies" ALTER COLUMN "order_id" SET NOT NULL;
ALTER TABLE "public"."order_receipt_discrepancies" ALTER COLUMN "reported_by" SET NOT NULL;
ALTER TABLE "public"."order_receipt_discrepancies" ALTER COLUMN "note" SET NOT NULL;
ALTER TABLE "public"."order_receipt_discrepancies" ALTER COLUMN "reported_at" SET DEFAULT now();
ALTER TABLE "public"."order_receipt_discrepancies" ALTER COLUMN "reported_at" SET NOT NULL;
ALTER TABLE "public"."order_receipt_discrepancies" ALTER COLUMN "item_issues" SET DEFAULT '[]'::jsonb;
ALTER TABLE "public"."order_receipt_discrepancies" ALTER COLUMN "item_issues" SET NOT NULL;
ALTER TABLE "public"."order_receipt_discrepancies" ALTER COLUMN "state" SET DEFAULT 'open'::text;
ALTER TABLE "public"."order_receipt_discrepancies" ALTER COLUMN "state" SET NOT NULL;
ALTER TABLE "public"."order_receipt_discrepancies" ALTER COLUMN "revision" SET DEFAULT 1;
ALTER TABLE "public"."order_receipt_discrepancies" ALTER COLUMN "revision" SET NOT NULL;
ALTER TABLE "public"."order_resolution_events" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."order_resolution_events" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."order_resolution_events" ALTER COLUMN "order_id" SET NOT NULL;
ALTER TABLE "public"."order_resolution_events" ALTER COLUMN "actor_id" SET NOT NULL;
ALTER TABLE "public"."order_resolution_events" ALTER COLUMN "action" SET NOT NULL;
ALTER TABLE "public"."order_resolution_events" ALTER COLUMN "note" SET NOT NULL;
ALTER TABLE "public"."order_resolution_events" ALTER COLUMN "items" SET DEFAULT '[]'::jsonb;
ALTER TABLE "public"."order_resolution_events" ALTER COLUMN "items" SET NOT NULL;
ALTER TABLE "public"."order_resolution_events" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."order_resolution_events" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."pharmacies" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."pharmacies" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."pharmacies" ALTER COLUMN "name" SET NOT NULL;
ALTER TABLE "public"."pharmacies" ALTER COLUMN "city" SET DEFAULT 'Dar es Salaam'::text;
ALTER TABLE "public"."pharmacies" ALTER COLUMN "country" SET DEFAULT 'Tanzania'::text;
ALTER TABLE "public"."pharmacies" ALTER COLUMN "status" SET DEFAULT 'pending'::pharmacy_status;
ALTER TABLE "public"."pharmacies" ALTER COLUMN "settings" SET DEFAULT '{}'::jsonb;
ALTER TABLE "public"."pharmacies" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."pharmacies" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."pharmacies" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."pharmacies" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."pharmacies" ALTER COLUMN "business_type" SET DEFAULT 'pharmacy'::text;
ALTER TABLE "public"."pharmacies" ALTER COLUMN "business_type" SET NOT NULL;
ALTER TABLE "public"."pharmacies" ALTER COLUMN "billing_choice" SET DEFAULT 'trial'::text;
ALTER TABLE "public"."pharmacies" ALTER COLUMN "billing_choice" SET NOT NULL;
ALTER TABLE "public"."pharmacy_access_roles" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."pharmacy_access_roles" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."pharmacy_access_roles" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."pharmacy_access_roles" ALTER COLUMN "code" SET NOT NULL;
ALTER TABLE "public"."pharmacy_access_roles" ALTER COLUMN "name" SET NOT NULL;
ALTER TABLE "public"."pharmacy_access_roles" ALTER COLUMN "legacy_role" SET DEFAULT 'manager'::user_role;
ALTER TABLE "public"."pharmacy_access_roles" ALTER COLUMN "legacy_role" SET NOT NULL;
ALTER TABLE "public"."pharmacy_access_roles" ALTER COLUMN "permissions" SET DEFAULT '{}'::text[];
ALTER TABLE "public"."pharmacy_access_roles" ALTER COLUMN "permissions" SET NOT NULL;
ALTER TABLE "public"."pharmacy_access_roles" ALTER COLUMN "is_default" SET DEFAULT false;
ALTER TABLE "public"."pharmacy_access_roles" ALTER COLUMN "is_default" SET NOT NULL;
ALTER TABLE "public"."pharmacy_access_roles" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."pharmacy_access_roles" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."pharmacy_invites" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."pharmacy_invites" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."pharmacy_invites" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."pharmacy_invites" ALTER COLUMN "email" SET NOT NULL;
ALTER TABLE "public"."pharmacy_invites" ALTER COLUMN "role" SET NOT NULL;
ALTER TABLE "public"."pharmacy_invites" ALTER COLUMN "status" SET DEFAULT 'pending'::text;
ALTER TABLE "public"."pharmacy_invites" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."pharmacy_invites" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."pharmacy_invites" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."pharmacy_invites" ALTER COLUMN "employment_status" SET DEFAULT 'active'::text;
ALTER TABLE "public"."pharmacy_invites" ALTER COLUMN "branch_ids" SET DEFAULT '{}'::uuid[];
ALTER TABLE "public"."pharmacy_invites" ALTER COLUMN "branch_permissions" SET DEFAULT '{}'::jsonb;
ALTER TABLE "public"."pharmacy_invites" ALTER COLUMN "branch_permissions" SET NOT NULL;
ALTER TABLE "public"."pharmacy_invites" ALTER COLUMN "organization_access" SET DEFAULT false;
ALTER TABLE "public"."pharmacy_invites" ALTER COLUMN "organization_access" SET NOT NULL;
ALTER TABLE "public"."pharmacy_memberships" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."pharmacy_memberships" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."pharmacy_memberships" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."pharmacy_memberships" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."pharmacy_memberships" ALTER COLUMN "role" SET DEFAULT 'pharmacist'::user_role;
ALTER TABLE "public"."pharmacy_memberships" ALTER COLUMN "role" SET NOT NULL;
ALTER TABLE "public"."pharmacy_memberships" ALTER COLUMN "is_active" SET DEFAULT true;
ALTER TABLE "public"."pharmacy_memberships" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."pharmacy_memberships" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."pharmacy_memberships" ALTER COLUMN "employment_status" SET DEFAULT 'active'::text;
ALTER TABLE "public"."pharmacy_memberships" ALTER COLUMN "branch_ids" SET DEFAULT '{}'::uuid[];
ALTER TABLE "public"."pharmacy_memberships" ALTER COLUMN "branch_permissions" SET DEFAULT '{}'::jsonb;
ALTER TABLE "public"."pharmacy_memberships" ALTER COLUMN "branch_permissions" SET NOT NULL;
ALTER TABLE "public"."pharmacy_memberships" ALTER COLUMN "organization_access" SET DEFAULT false;
ALTER TABLE "public"."pharmacy_memberships" ALTER COLUMN "organization_access" SET NOT NULL;
ALTER TABLE "public"."pharmacy_memberships" ALTER COLUMN "access_revision" SET DEFAULT 1;
ALTER TABLE "public"."pharmacy_memberships" ALTER COLUMN "access_revision" SET NOT NULL;
ALTER TABLE "public"."platform_settings" ALTER COLUMN "key" SET NOT NULL;
ALTER TABLE "public"."platform_settings" ALTER COLUMN "value" SET NOT NULL;
ALTER TABLE "public"."platform_settings" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."platform_settings" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."prescriptions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."prescriptions" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."prescriptions" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."prescriptions" ALTER COLUMN "patient_name" SET NOT NULL;
ALTER TABLE "public"."prescriptions" ALTER COLUMN "items" SET DEFAULT '[]'::jsonb;
ALTER TABLE "public"."prescriptions" ALTER COLUMN "items" SET NOT NULL;
ALTER TABLE "public"."prescriptions" ALTER COLUMN "status" SET DEFAULT 'pending'::text;
ALTER TABLE "public"."prescriptions" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."prescriptions" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."prescriptions" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."products" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."products" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."products" ALTER COLUMN "name" SET NOT NULL;
ALTER TABLE "public"."products" ALTER COLUMN "cost_price" SET DEFAULT 0;
ALTER TABLE "public"."products" ALTER COLUMN "selling_price" SET DEFAULT 0;
ALTER TABLE "public"."products" ALTER COLUMN "selling_price" SET NOT NULL;
ALTER TABLE "public"."products" ALTER COLUMN "min_stock_level" SET DEFAULT 10;
ALTER TABLE "public"."products" ALTER COLUMN "is_prescription_required" SET DEFAULT false;
ALTER TABLE "public"."products" ALTER COLUMN "is_active" SET DEFAULT true;
ALTER TABLE "public"."products" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."products" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."products" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."products" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."products" ALTER COLUMN "unit_of_measurement" SET DEFAULT 'unit'::text;
ALTER TABLE "public"."products" ALTER COLUMN "report_classification" SET DEFAULT 'unknown'::text;
ALTER TABLE "public"."products" ALTER COLUMN "report_classification" SET NOT NULL;
ALTER TABLE "public"."profiles" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."profiles" ALTER COLUMN "email" SET DEFAULT ''::text;
ALTER TABLE "public"."profiles" ALTER COLUMN "email" SET NOT NULL;
ALTER TABLE "public"."profiles" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."profiles" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."profiles" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."profiles" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."purchase_order_items" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."purchase_order_items" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."purchase_order_items" ALTER COLUMN "purchase_order_id" SET NOT NULL;
ALTER TABLE "public"."purchase_order_items" ALTER COLUMN "product_id" SET NOT NULL;
ALTER TABLE "public"."purchase_order_items" ALTER COLUMN "quantity" SET NOT NULL;
ALTER TABLE "public"."purchase_order_items" ALTER COLUMN "unit_cost" SET NOT NULL;
ALTER TABLE "public"."purchase_order_items" ALTER COLUMN "total_cost" SET NOT NULL;
ALTER TABLE "public"."purchase_order_items" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."purchase_order_items" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."purchase_orders" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."purchase_orders" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."purchase_orders" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."purchase_orders" ALTER COLUMN "supplier_id" SET NOT NULL;
ALTER TABLE "public"."purchase_orders" ALTER COLUMN "order_number" SET NOT NULL;
ALTER TABLE "public"."purchase_orders" ALTER COLUMN "status" SET DEFAULT 'ordered'::text;
ALTER TABLE "public"."purchase_orders" ALTER COLUMN "total_amount" SET DEFAULT 0;
ALTER TABLE "public"."purchase_orders" ALTER COLUMN "order_date" SET DEFAULT CURRENT_DATE;
ALTER TABLE "public"."purchase_orders" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."purchase_orders" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."restock_order_requests" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."restock_order_requests" ALTER COLUMN "request_key" SET NOT NULL;
ALTER TABLE "public"."restock_order_requests" ALTER COLUMN "payload" SET NOT NULL;
ALTER TABLE "public"."restock_order_requests" ALTER COLUMN "order_id" SET NOT NULL;
ALTER TABLE "public"."sale_items" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."sale_items" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."sale_items" ALTER COLUMN "sale_id" SET NOT NULL;
ALTER TABLE "public"."sale_items" ALTER COLUMN "product_id" SET NOT NULL;
ALTER TABLE "public"."sale_items" ALTER COLUMN "quantity" SET DEFAULT 1;
ALTER TABLE "public"."sale_items" ALTER COLUMN "quantity" SET NOT NULL;
ALTER TABLE "public"."sale_items" ALTER COLUMN "unit_price" SET NOT NULL;
ALTER TABLE "public"."sale_items" ALTER COLUMN "total_price" SET NOT NULL;
ALTER TABLE "public"."sale_items" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."sale_items" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."sale_payments" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."sale_payments" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."sale_payments" ALTER COLUMN "sale_id" SET NOT NULL;
ALTER TABLE "public"."sale_payments" ALTER COLUMN "amount" SET NOT NULL;
ALTER TABLE "public"."sale_payments" ALTER COLUMN "payment_method" SET NOT NULL;
ALTER TABLE "public"."sale_payments" ALTER COLUMN "paid_at" SET DEFAULT now();
ALTER TABLE "public"."sale_payments" ALTER COLUMN "paid_at" SET NOT NULL;
ALTER TABLE "public"."sales" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."sales" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."sales" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."sales" ALTER COLUMN "invoice_number" SET NOT NULL;
ALTER TABLE "public"."sales" ALTER COLUMN "subtotal" SET DEFAULT 0;
ALTER TABLE "public"."sales" ALTER COLUMN "subtotal" SET NOT NULL;
ALTER TABLE "public"."sales" ALTER COLUMN "discount" SET DEFAULT 0;
ALTER TABLE "public"."sales" ALTER COLUMN "tax" SET DEFAULT 0;
ALTER TABLE "public"."sales" ALTER COLUMN "total" SET DEFAULT 0;
ALTER TABLE "public"."sales" ALTER COLUMN "total" SET NOT NULL;
ALTER TABLE "public"."sales" ALTER COLUMN "payment_status" SET DEFAULT 'completed'::text;
ALTER TABLE "public"."sales" ALTER COLUMN "payment_method" SET DEFAULT 'cash'::text;
ALTER TABLE "public"."sales" ALTER COLUMN "is_prescription_sale" SET DEFAULT false;
ALTER TABLE "public"."sales" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."sales" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."sales_targets" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."sales_targets" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."sales_targets" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."sales_targets" ALTER COLUMN "name" SET NOT NULL;
ALTER TABLE "public"."sales_targets" ALTER COLUMN "amount" SET NOT NULL;
ALTER TABLE "public"."sales_targets" ALTER COLUMN "currency" SET DEFAULT 'TZS'::text;
ALTER TABLE "public"."sales_targets" ALTER COLUMN "currency" SET NOT NULL;
ALTER TABLE "public"."sales_targets" ALTER COLUMN "period" SET NOT NULL;
ALTER TABLE "public"."sales_targets" ALTER COLUMN "starts_on" SET NOT NULL;
ALTER TABLE "public"."sales_targets" ALTER COLUMN "ends_on" SET NOT NULL;
ALTER TABLE "public"."sales_targets" ALTER COLUMN "status" SET DEFAULT 'active'::text;
ALTER TABLE "public"."sales_targets" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."sales_targets" ALTER COLUMN "revision" SET DEFAULT 1;
ALTER TABLE "public"."sales_targets" ALTER COLUMN "revision" SET NOT NULL;
ALTER TABLE "public"."sales_targets" ALTER COLUMN "created_by" SET NOT NULL;
ALTER TABLE "public"."sales_targets" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."sales_targets" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."sales_targets" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."sales_targets" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."shift_cash_movements" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."shift_cash_movements" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."shift_cash_movements" ALTER COLUMN "shift_id" SET NOT NULL;
ALTER TABLE "public"."shift_cash_movements" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."shift_cash_movements" ALTER COLUMN "kind" SET NOT NULL;
ALTER TABLE "public"."shift_cash_movements" ALTER COLUMN "amount" SET NOT NULL;
ALTER TABLE "public"."shift_cash_movements" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."shift_cash_movements" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."shift_declarations" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."shift_declarations" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."shift_declarations" ALTER COLUMN "shift_id" SET NOT NULL;
ALTER TABLE "public"."shift_declarations" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."shift_declarations" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."shift_declarations" ALTER COLUMN "cash" SET NOT NULL;
ALTER TABLE "public"."shift_declarations" ALTER COLUMN "mobile" SET NOT NULL;
ALTER TABLE "public"."shift_declarations" ALTER COLUMN "card" SET NOT NULL;
ALTER TABLE "public"."shift_declarations" ALTER COLUMN "bank" SET NOT NULL;
ALTER TABLE "public"."shift_declarations" ALTER COLUMN "notes" SET DEFAULT ''::text;
ALTER TABLE "public"."shift_declarations" ALTER COLUMN "notes" SET NOT NULL;
ALTER TABLE "public"."shift_declarations" ALTER COLUMN "submitted_at" SET DEFAULT clock_timestamp();
ALTER TABLE "public"."shift_declarations" ALTER COLUMN "submitted_at" SET NOT NULL;
ALTER TABLE "public"."shift_declarations" ALTER COLUMN "request_id" SET NOT NULL;
ALTER TABLE "public"."shift_declarations" ALTER COLUMN "request" SET NOT NULL;
ALTER TABLE "public"."shift_events" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."shift_events" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."shift_events" ALTER COLUMN "shift_id" SET NOT NULL;
ALTER TABLE "public"."shift_events" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."shift_events" ALTER COLUMN "action" SET NOT NULL;
ALTER TABLE "public"."shift_events" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."shift_events" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."shift_push_subscriptions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."shift_push_subscriptions" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."shift_push_subscriptions" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."shift_push_subscriptions" ALTER COLUMN "endpoint" SET NOT NULL;
ALTER TABLE "public"."shift_push_subscriptions" ALTER COLUMN "p256dh" SET NOT NULL;
ALTER TABLE "public"."shift_push_subscriptions" ALTER COLUMN "auth_secret" SET NOT NULL;
ALTER TABLE "public"."shift_push_subscriptions" ALTER COLUMN "active" SET DEFAULT true;
ALTER TABLE "public"."shift_push_subscriptions" ALTER COLUMN "active" SET NOT NULL;
ALTER TABLE "public"."shift_push_subscriptions" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."shift_push_subscriptions" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."shift_push_subscriptions" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."shift_push_subscriptions" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."shift_reconciliation_audit" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."shift_reconciliation_audit" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."shift_reconciliation_audit" ALTER COLUMN "shift_id" SET NOT NULL;
ALTER TABLE "public"."shift_reconciliation_audit" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."shift_reconciliation_audit" ALTER COLUMN "actor_id" SET NOT NULL;
ALTER TABLE "public"."shift_reconciliation_audit" ALTER COLUMN "action" SET NOT NULL;
ALTER TABLE "public"."shift_reconciliation_audit" ALTER COLUMN "at" SET DEFAULT clock_timestamp();
ALTER TABLE "public"."shift_reconciliation_audit" ALTER COLUMN "at" SET NOT NULL;
ALTER TABLE "public"."shift_reconciliation_audit" ALTER COLUMN "details" SET NOT NULL;
ALTER TABLE "public"."shift_reconciliations" ALTER COLUMN "shift_id" SET NOT NULL;
ALTER TABLE "public"."shift_reconciliations" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."shift_reconciliations" ALTER COLUMN "recorded" SET NOT NULL;
ALTER TABLE "public"."shift_reconciliations" ALTER COLUMN "exceptions" SET DEFAULT '[]'::jsonb;
ALTER TABLE "public"."shift_reconciliations" ALTER COLUMN "exceptions" SET NOT NULL;
ALTER TABLE "public"."shift_reconciliations" ALTER COLUMN "status" SET DEFAULT 'pending'::text;
ALTER TABLE "public"."shift_reconciliations" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."shift_reconciliations" ALTER COLUMN "revision" SET DEFAULT 1;
ALTER TABLE "public"."shift_reconciliations" ALTER COLUMN "revision" SET NOT NULL;
ALTER TABLE "public"."shift_reconciliations" ALTER COLUMN "closed_at" SET NOT NULL;
ALTER TABLE "public"."shift_reconciliations" ALTER COLUMN "variances" SET DEFAULT '{}'::jsonb;
ALTER TABLE "public"."shift_reconciliations" ALTER COLUMN "variances" SET NOT NULL;
ALTER TABLE "public"."shift_report_deliveries" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."shift_report_deliveries" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."shift_report_deliveries" ALTER COLUMN "shift_id" SET NOT NULL;
ALTER TABLE "public"."shift_report_deliveries" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."shift_report_deliveries" ALTER COLUMN "revision" SET NOT NULL;
ALTER TABLE "public"."shift_report_deliveries" ALTER COLUMN "payload" SET NOT NULL;
ALTER TABLE "public"."shift_report_deliveries" ALTER COLUMN "status" SET DEFAULT 'pending'::text;
ALTER TABLE "public"."shift_report_deliveries" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."shift_report_deliveries" ALTER COLUMN "attempts" SET DEFAULT 0;
ALTER TABLE "public"."shift_report_deliveries" ALTER COLUMN "attempts" SET NOT NULL;
ALTER TABLE "public"."shift_report_deliveries" ALTER COLUMN "next_attempt_at" SET DEFAULT now();
ALTER TABLE "public"."shift_report_deliveries" ALTER COLUMN "next_attempt_at" SET NOT NULL;
ALTER TABLE "public"."shift_report_deliveries" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."shift_report_deliveries" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."shift_sales_reports" ALTER COLUMN "shift_id" SET NOT NULL;
ALTER TABLE "public"."shift_sales_reports" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."shift_sales_reports" ALTER COLUMN "revision" SET NOT NULL;
ALTER TABLE "public"."shift_sales_reports" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."shift_sales_reports" ALTER COLUMN "payload" SET DEFAULT '{}'::jsonb;
ALTER TABLE "public"."shift_sales_reports" ALTER COLUMN "payload" SET NOT NULL;
ALTER TABLE "public"."shift_sales_reports" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."shift_sales_reports" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_events" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."shift_schedule_events" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_events" ALTER COLUMN "schedule_id" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_events" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_events" ALTER COLUMN "action" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_events" ALTER COLUMN "revision" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_events" ALTER COLUMN "details" SET DEFAULT '{}'::jsonb;
ALTER TABLE "public"."shift_schedule_events" ALTER COLUMN "details" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_events" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."shift_schedule_events" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_occurrences" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."shift_schedule_occurrences" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_occurrences" ALTER COLUMN "schedule_id" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_occurrences" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_occurrences" ALTER COLUMN "branch_id" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_occurrences" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_occurrences" ALTER COLUMN "occurrence_date" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_occurrences" ALTER COLUMN "local_end_date" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_occurrences" ALTER COLUMN "timezone" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_occurrences" ALTER COLUMN "starts_at" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_occurrences" ALTER COLUMN "ends_at" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_occurrences" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_occurrences" ALTER COLUMN "revision" SET DEFAULT 1;
ALTER TABLE "public"."shift_schedule_occurrences" ALTER COLUMN "revision" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_occurrences" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."shift_schedule_occurrences" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_occurrences" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."shift_schedule_occurrences" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_reminders" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."shift_schedule_reminders" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_reminders" ALTER COLUMN "occurrence_id" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_reminders" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_reminders" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_reminders" ALTER COLUMN "reminder_key" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_reminders" ALTER COLUMN "remind_at" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_reminders" ALTER COLUMN "status" SET DEFAULT 'pending'::text;
ALTER TABLE "public"."shift_schedule_reminders" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_reminders" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."shift_schedule_reminders" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_requests" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."shift_schedule_requests" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_requests" ALTER COLUMN "actor_id" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_requests" ALTER COLUMN "input" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_requests" ALTER COLUMN "idempotency_key" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_requests" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."shift_schedule_requests" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."shift_schedule_requests" ALTER COLUMN "action" SET DEFAULT 'save'::text;
ALTER TABLE "public"."shift_schedule_requests" ALTER COLUMN "action" SET NOT NULL;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "branch_id" SET NOT NULL;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "timezone" SET NOT NULL;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "recurrence" SET NOT NULL;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "start_date" SET NOT NULL;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "end_date" SET NOT NULL;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "occurrence_status" SET DEFAULT 'working'::text;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "occurrence_status" SET NOT NULL;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "weekly_days" SET DEFAULT '[]'::jsonb;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "weekly_days" SET NOT NULL;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "rotation" SET DEFAULT '[]'::jsonb;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "rotation" SET NOT NULL;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "status" SET DEFAULT 'active'::text;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "revision" SET DEFAULT 1;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "revision" SET NOT NULL;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "created_by" SET NOT NULL;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."shift_schedules" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."shift_start_deliveries" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."shift_start_deliveries" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."shift_start_deliveries" ALTER COLUMN "reminder_id" SET NOT NULL;
ALTER TABLE "public"."shift_start_deliveries" ALTER COLUMN "channel" SET NOT NULL;
ALTER TABLE "public"."shift_start_deliveries" ALTER COLUMN "destination" SET NOT NULL;
ALTER TABLE "public"."shift_start_deliveries" ALTER COLUMN "status" SET DEFAULT 'pending'::text;
ALTER TABLE "public"."shift_start_deliveries" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."shift_start_deliveries" ALTER COLUMN "attempts" SET DEFAULT 0;
ALTER TABLE "public"."shift_start_deliveries" ALTER COLUMN "attempts" SET NOT NULL;
ALTER TABLE "public"."shift_start_deliveries" ALTER COLUMN "next_attempt_at" SET DEFAULT now();
ALTER TABLE "public"."shift_start_deliveries" ALTER COLUMN "next_attempt_at" SET NOT NULL;
ALTER TABLE "public"."shift_start_deliveries" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."shift_start_deliveries" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."stock_alerts" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."stock_alerts" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."stock_alerts" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."stock_alerts" ALTER COLUMN "alert_type" SET NOT NULL;
ALTER TABLE "public"."stock_alerts" ALTER COLUMN "message" SET NOT NULL;
ALTER TABLE "public"."stock_alerts" ALTER COLUMN "severity" SET DEFAULT 'warning'::text;
ALTER TABLE "public"."stock_alerts" ALTER COLUMN "status" SET DEFAULT 'active'::text;
ALTER TABLE "public"."stock_alerts" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."stock_alerts" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."stock_movements" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."stock_movements" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."stock_movements" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."stock_movements" ALTER COLUMN "product_id" SET NOT NULL;
ALTER TABLE "public"."stock_movements" ALTER COLUMN "movement_type" SET NOT NULL;
ALTER TABLE "public"."stock_movements" ALTER COLUMN "quantity" SET NOT NULL;
ALTER TABLE "public"."stock_movements" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."stock_movements" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."stock_receipt_discrepancies" ALTER COLUMN "transfer_id" SET NOT NULL;
ALTER TABLE "public"."stock_receipt_discrepancies" ALTER COLUMN "reported_by" SET NOT NULL;
ALTER TABLE "public"."stock_receipt_discrepancies" ALTER COLUMN "reported_at" SET DEFAULT now();
ALTER TABLE "public"."stock_receipt_discrepancies" ALTER COLUMN "reported_at" SET NOT NULL;
ALTER TABLE "public"."stock_receipt_discrepancies" ALTER COLUMN "comments" SET NOT NULL;
ALTER TABLE "public"."stock_transfer_batches" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."stock_transfer_batches" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."stock_transfer_batches" ALTER COLUMN "item_id" SET NOT NULL;
ALTER TABLE "public"."stock_transfer_batches" ALTER COLUMN "batch_number" SET NOT NULL;
ALTER TABLE "public"."stock_transfer_batches" ALTER COLUMN "expiry_date" SET NOT NULL;
ALTER TABLE "public"."stock_transfer_batches" ALTER COLUMN "quantity" SET NOT NULL;
ALTER TABLE "public"."stock_transfer_batches" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."stock_transfer_batches" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."stock_transfer_events" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."stock_transfer_events" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."stock_transfer_events" ALTER COLUMN "transfer_id" SET NOT NULL;
ALTER TABLE "public"."stock_transfer_events" ALTER COLUMN "action" SET NOT NULL;
ALTER TABLE "public"."stock_transfer_events" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."stock_transfer_events" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."stock_transfer_items" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."stock_transfer_items" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."stock_transfer_items" ALTER COLUMN "transfer_id" SET NOT NULL;
ALTER TABLE "public"."stock_transfer_items" ALTER COLUMN "product_id" SET NOT NULL;
ALTER TABLE "public"."stock_transfer_items" ALTER COLUMN "requested_qty" SET NOT NULL;
ALTER TABLE "public"."stock_transfer_items" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."stock_transfer_items" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."stock_transfers" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."stock_transfers" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."stock_transfers" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."stock_transfers" ALTER COLUMN "transfer_number" SET NOT NULL;
ALTER TABLE "public"."stock_transfers" ALTER COLUMN "to_branch_id" SET NOT NULL;
ALTER TABLE "public"."stock_transfers" ALTER COLUMN "status" SET DEFAULT 'pending'::text;
ALTER TABLE "public"."stock_transfers" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."stock_transfers" ALTER COLUMN "priority" SET DEFAULT 'normal'::text;
ALTER TABLE "public"."stock_transfers" ALTER COLUMN "priority" SET NOT NULL;
ALTER TABLE "public"."stock_transfers" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."stock_transfers" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."stock_transfers" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."stock_transfers" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."subscription_payments" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."subscription_payments" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."subscription_payments" ALTER COLUMN "pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."subscription_payments" ALTER COLUMN "amount_tzs" SET DEFAULT 0;
ALTER TABLE "public"."subscription_payments" ALTER COLUMN "amount_tzs" SET NOT NULL;
ALTER TABLE "public"."subscription_payments" ALTER COLUMN "period_months" SET DEFAULT 12;
ALTER TABLE "public"."subscription_payments" ALTER COLUMN "period_months" SET NOT NULL;
ALTER TABLE "public"."subscription_payments" ALTER COLUMN "method" SET DEFAULT 'mobile_money'::text;
ALTER TABLE "public"."subscription_payments" ALTER COLUMN "method" SET NOT NULL;
ALTER TABLE "public"."subscription_payments" ALTER COLUMN "status" SET DEFAULT 'pending'::text;
ALTER TABLE "public"."subscription_payments" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."subscription_payments" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."subscription_payments" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "slug" SET NOT NULL;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "name" SET NOT NULL;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "price_tzs_monthly" SET DEFAULT 0;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "price_tzs_monthly" SET NOT NULL;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "price_tzs_annual" SET DEFAULT 0;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "price_tzs_annual" SET NOT NULL;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "max_branches" SET DEFAULT 1;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "max_branches" SET NOT NULL;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "max_employees" SET DEFAULT 3;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "max_employees" SET NOT NULL;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "has_ai_insights" SET DEFAULT false;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "has_prescription_stt_ttt" SET DEFAULT false;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "has_advanced_ai_forecasting" SET DEFAULT false;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "has_bulk_import_ocr" SET DEFAULT false;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "has_delivery_management" SET DEFAULT false;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "support_tier" SET DEFAULT 'email'::text;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "features" SET DEFAULT '[]'::jsonb;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "display_order" SET DEFAULT 0;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "is_active" SET DEFAULT true;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "report_features" SET DEFAULT '{"email": true, "themes": true, "exports": true, "ranking": true, "targets": true, "analytics": true, "shift_manager": true, "employee_reports": true}'::jsonb;
ALTER TABLE "public"."subscription_plans" ALTER COLUMN "report_features" SET NOT NULL;
ALTER TABLE "public"."suppliers" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."suppliers" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."suppliers" ALTER COLUMN "name" SET NOT NULL;
ALTER TABLE "public"."suppliers" ALTER COLUMN "is_active" SET DEFAULT true;
ALTER TABLE "public"."suppliers" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."suppliers" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."support_tickets" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."support_tickets" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."support_tickets" ALTER COLUMN "subject" SET NOT NULL;
ALTER TABLE "public"."support_tickets" ALTER COLUMN "category" SET DEFAULT 'general'::text;
ALTER TABLE "public"."support_tickets" ALTER COLUMN "priority" SET DEFAULT 'medium'::text;
ALTER TABLE "public"."support_tickets" ALTER COLUMN "status" SET DEFAULT 'open'::text;
ALTER TABLE "public"."support_tickets" ALTER COLUMN "created_by" SET DEFAULT auth.uid();
ALTER TABLE "public"."support_tickets" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."support_tickets" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."support_tickets" ALTER COLUMN "updated_at" SET DEFAULT now();
ALTER TABLE "public"."support_tickets" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "public"."system_health_checks" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."system_health_checks" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."system_health_checks" ALTER COLUMN "service_name" SET NOT NULL;
ALTER TABLE "public"."system_health_checks" ALTER COLUMN "status" SET DEFAULT 'operational'::text;
ALTER TABLE "public"."system_health_checks" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."system_health_checks" ALTER COLUMN "response_time_ms" SET DEFAULT 12;
ALTER TABLE "public"."system_health_checks" ALTER COLUMN "last_checked_at" SET DEFAULT now();
ALTER TABLE "public"."system_health_checks" ALTER COLUMN "last_checked_at" SET NOT NULL;
ALTER TABLE "public"."user_roles" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."user_roles" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."user_roles" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."user_roles" ALTER COLUMN "role" SET NOT NULL;
ALTER TABLE "public"."user_roles" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."user_roles" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."wholesale_messages" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."wholesale_messages" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."wholesale_messages" ALTER COLUMN "buyer_pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."wholesale_messages" ALTER COLUMN "supplier_id" SET NOT NULL;
ALTER TABLE "public"."wholesale_messages" ALTER COLUMN "sender_id" SET DEFAULT auth.uid();
ALTER TABLE "public"."wholesale_messages" ALTER COLUMN "sender_id" SET NOT NULL;
ALTER TABLE "public"."wholesale_messages" ALTER COLUMN "sender_side" SET NOT NULL;
ALTER TABLE "public"."wholesale_messages" ALTER COLUMN "body" SET NOT NULL;
ALTER TABLE "public"."wholesale_messages" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."wholesale_messages" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_allocations" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."wholesale_order_allocations" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_allocations" ALTER COLUMN "order_id" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_allocations" ALTER COLUMN "item_id" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_allocations" ALTER COLUMN "batch_number" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_allocations" ALTER COLUMN "expiry_date" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_allocations" ALTER COLUMN "quantity" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_allocations" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."wholesale_order_allocations" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_events" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."wholesale_order_events" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_events" ALTER COLUMN "order_id" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_events" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_events" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."wholesale_order_events" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_items" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."wholesale_order_items" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_items" ALTER COLUMN "order_id" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_items" ALTER COLUMN "product_name" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_items" ALTER COLUMN "quantity" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_items" ALTER COLUMN "unit_price" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_items" ALTER COLUMN "total_price" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_items" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."wholesale_order_items" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_reads" ALTER COLUMN "order_id" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_reads" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_reads" ALTER COLUMN "revision" SET NOT NULL;
ALTER TABLE "public"."wholesale_order_reads" ALTER COLUMN "seen_at" SET DEFAULT now();
ALTER TABLE "public"."wholesale_order_reads" ALTER COLUMN "seen_at" SET NOT NULL;
ALTER TABLE "public"."wholesale_orders" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "public"."wholesale_orders" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "public"."wholesale_orders" ALTER COLUMN "order_number" SET NOT NULL;
ALTER TABLE "public"."wholesale_orders" ALTER COLUMN "buyer_pharmacy_id" SET NOT NULL;
ALTER TABLE "public"."wholesale_orders" ALTER COLUMN "supplier_id" SET NOT NULL;
ALTER TABLE "public"."wholesale_orders" ALTER COLUMN "status" SET DEFAULT 'payment_submitted'::text;
ALTER TABLE "public"."wholesale_orders" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."wholesale_orders" ALTER COLUMN "total_amount" SET DEFAULT 0;
ALTER TABLE "public"."wholesale_orders" ALTER COLUMN "total_amount" SET NOT NULL;
ALTER TABLE "public"."wholesale_orders" ALTER COLUMN "payment_method" SET NOT NULL;
ALTER TABLE "public"."wholesale_orders" ALTER COLUMN "created_at" SET DEFAULT now();
ALTER TABLE "public"."wholesale_orders" ALTER COLUMN "created_at" SET NOT NULL;
ALTER TABLE "public"."wholesale_orders" ALTER COLUMN "revision" SET DEFAULT 1;
ALTER TABLE "public"."wholesale_orders" ALTER COLUMN "revision" SET NOT NULL;
ALTER TABLE "public"."account_onboarding" ADD CONSTRAINT "account_onboarding_pkey" PRIMARY KEY (user_id);
ALTER TABLE "public"."admin_email_allowlist" ADD CONSTRAINT "admin_email_allowlist_pkey" PRIMARY KEY (email);
ALTER TABLE "public"."ai_features" ADD CONSTRAINT "ai_features_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."ai_recommendations" ADD CONSTRAINT "ai_recommendations_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."ai_report_lock" ADD CONSTRAINT "ai_report_lock_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."ai_report_preferences" ADD CONSTRAINT "ai_report_preferences_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."ai_report_runs" ADD CONSTRAINT "ai_report_runs_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."ai_request_logs" ADD CONSTRAINT "ai_request_logs_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."audit_logs" ADD CONSTRAINT "audit_logs_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."branches" ADD CONSTRAINT "branches_pkey" PRIMARY KEY (id);
ALTER TABLE "afyadawa_private"."business_chat_presence" ADD CONSTRAINT "business_chat_presence_pkey" PRIMARY KEY (user_id, pharmacy_id, client_id);
ALTER TABLE "public"."business_document_events" ADD CONSTRAINT "business_document_events_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."business_documents" ADD CONSTRAINT "business_documents_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."business_report_preferences" ADD CONSTRAINT "business_report_preferences_pkey" PRIMARY KEY (pharmacy_id, user_id);
ALTER TABLE "public"."business_stock_connections" ADD CONSTRAINT "business_stock_connections_pkey" PRIMARY KEY (source_id, buyer_id);
ALTER TABLE "public"."categories" ADD CONSTRAINT "categories_pkey" PRIMARY KEY (id);
ALTER TABLE "afyadawa_private"."cloudhike_change_queue" ADD CONSTRAINT "cloudhike_change_queue_pkey" PRIMARY KEY (id);
ALTER TABLE "afyadawa_private"."cloudhike_mirror_schedule" ADD CONSTRAINT "cloudhike_mirror_schedule_pkey" PRIMARY KEY (singleton);
ALTER TABLE "public"."contact_submissions" ADD CONSTRAINT "contact_submissions_pkey" PRIMARY KEY (id);
ALTER TABLE "afyadawa_private"."continuity_certificates" ADD CONSTRAINT "continuity_certificates_pkey" PRIMARY KEY (id);
ALTER TABLE "afyadawa_private"."continuity_control" ADD CONSTRAINT "continuity_control_pkey" PRIMARY KEY (singleton);
ALTER TABLE "afyadawa_private"."continuity_origins" ADD CONSTRAINT "continuity_origins_pkey" PRIMARY KEY (id);
ALTER TABLE "afyadawa_private"."continuity_pauses" ADD CONSTRAINT "continuity_pauses_pkey" PRIMARY KEY (user_id, branch_id);
ALTER TABLE "afyadawa_private"."continuity_releases" ADD CONSTRAINT "continuity_releases_pkey" PRIMARY KEY (id);
ALTER TABLE "afyadawa_private"."continuity_reservations" ADD CONSTRAINT "continuity_reservations_pkey" PRIMARY KEY (id);
ALTER TABLE "afyadawa_private"."continuity_source_rejections" ADD CONSTRAINT "continuity_source_rejections_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."covlo_document_reviews" ADD CONSTRAINT "covlo_document_reviews_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."covlo_messages" ADD CONSTRAINT "covlo_messages_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."covlo_threads" ADD CONSTRAINT "covlo_threads_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."covlo_usage_audits" ADD CONSTRAINT "covlo_usage_audits_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."customers" ADD CONSTRAINT "customers_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."datamap_business_reports" ADD CONSTRAINT "datamap_business_reports_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."datamap_business_versions" ADD CONSTRAINT "datamap_business_versions_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."datamap_document_links" ADD CONSTRAINT "datamap_document_links_pkey" PRIMARY KEY (child_id);
ALTER TABLE "public"."datamap_mapping_profiles" ADD CONSTRAINT "datamap_mapping_profiles_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."datamap_product_aliases" ADD CONSTRAINT "datamap_product_aliases_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."datamap_sessions" ADD CONSTRAINT "datamap_sessions_pkey" PRIMARY KEY (id);
ALTER TABLE "afyadawa_private"."datamap_verified_originals" ADD CONSTRAINT "datamap_verified_originals_pkey" PRIMARY KEY (review_id);
ALTER TABLE "public"."datamap_versions" ADD CONSTRAINT "datamap_versions_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."deliveries" ADD CONSTRAINT "deliveries_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."delivery_job_events" ADD CONSTRAINT "delivery_job_events_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."delivery_jobs" ADD CONSTRAINT "delivery_jobs_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."employee_shifts" ADD CONSTRAINT "employee_shifts_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."expenses" ADD CONSTRAINT "expenses_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."generated_business_reports" ADD CONSTRAINT "generated_business_reports_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."import_history" ADD CONSTRAINT "import_history_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."inventory_batches" ADD CONSTRAINT "inventory_batches_pkey" PRIMARY KEY (id);
ALTER TABLE "afyadawa_private"."marketplace_order_requests" ADD CONSTRAINT "marketplace_order_requests_pkey" PRIMARY KEY (buyer_id, actor_id, request_id);
ALTER TABLE "public"."notifications" ADD CONSTRAINT "notifications_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."offline_operations" ADD CONSTRAINT "offline_operations_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."order_receipt_discrepancies" ADD CONSTRAINT "order_receipt_discrepancies_pkey" PRIMARY KEY (order_id);
ALTER TABLE "public"."order_resolution_events" ADD CONSTRAINT "order_resolution_events_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."pharmacies" ADD CONSTRAINT "pharmacies_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."pharmacy_access_roles" ADD CONSTRAINT "pharmacy_access_roles_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."pharmacy_invites" ADD CONSTRAINT "pharmacy_invites_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."pharmacy_memberships" ADD CONSTRAINT "pharmacy_memberships_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."platform_settings" ADD CONSTRAINT "platform_settings_pkey" PRIMARY KEY (key);
ALTER TABLE "public"."prescriptions" ADD CONSTRAINT "prescriptions_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."products" ADD CONSTRAINT "products_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."profiles" ADD CONSTRAINT "profiles_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."purchase_order_items" ADD CONSTRAINT "purchase_order_items_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."purchase_orders" ADD CONSTRAINT "purchase_orders_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."restock_order_requests" ADD CONSTRAINT "restock_order_requests_pkey" PRIMARY KEY (user_id, request_key);
ALTER TABLE "public"."sale_items" ADD CONSTRAINT "sale_items_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."sale_payments" ADD CONSTRAINT "sale_payments_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."sales" ADD CONSTRAINT "sales_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."sales_targets" ADD CONSTRAINT "sales_targets_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."shift_cash_movements" ADD CONSTRAINT "shift_cash_movements_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."shift_declarations" ADD CONSTRAINT "shift_declarations_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."shift_events" ADD CONSTRAINT "shift_events_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."shift_push_subscriptions" ADD CONSTRAINT "shift_push_subscriptions_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."shift_reconciliation_audit" ADD CONSTRAINT "shift_reconciliation_audit_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."shift_reconciliations" ADD CONSTRAINT "shift_reconciliations_pkey" PRIMARY KEY (shift_id);
ALTER TABLE "public"."shift_report_deliveries" ADD CONSTRAINT "shift_report_deliveries_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."shift_sales_reports" ADD CONSTRAINT "shift_sales_reports_pkey" PRIMARY KEY (shift_id, revision);
ALTER TABLE "public"."shift_schedule_events" ADD CONSTRAINT "shift_schedule_events_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."shift_schedule_occurrences" ADD CONSTRAINT "shift_schedule_occurrences_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."shift_schedule_reminders" ADD CONSTRAINT "shift_schedule_reminders_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."shift_schedule_requests" ADD CONSTRAINT "shift_schedule_requests_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."shift_schedules" ADD CONSTRAINT "shift_schedules_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."shift_start_deliveries" ADD CONSTRAINT "shift_start_deliveries_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."stock_alerts" ADD CONSTRAINT "stock_alerts_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."stock_movements" ADD CONSTRAINT "stock_movements_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."stock_receipt_discrepancies" ADD CONSTRAINT "stock_receipt_discrepancies_pkey" PRIMARY KEY (transfer_id);
ALTER TABLE "afyadawa_private"."stock_request_keys" ADD CONSTRAINT "stock_request_keys_pkey" PRIMARY KEY (user_id, request_key);
ALTER TABLE "public"."stock_transfer_batches" ADD CONSTRAINT "stock_transfer_batches_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."stock_transfer_events" ADD CONSTRAINT "stock_transfer_events_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."stock_transfers" ADD CONSTRAINT "stock_transfers_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."subscription_payments" ADD CONSTRAINT "subscription_payments_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."subscription_plans" ADD CONSTRAINT "subscription_plans_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."suppliers" ADD CONSTRAINT "suppliers_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."support_tickets" ADD CONSTRAINT "support_tickets_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."system_health_checks" ADD CONSTRAINT "system_health_checks_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."user_roles" ADD CONSTRAINT "user_roles_pkey" PRIMARY KEY (id);
ALTER TABLE "afyadawa_private"."wholesale_cost_snapshots" ADD CONSTRAINT "wholesale_cost_snapshots_pkey" PRIMARY KEY (item_id);
ALTER TABLE "public"."wholesale_messages" ADD CONSTRAINT "wholesale_messages_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."wholesale_order_allocations" ADD CONSTRAINT "wholesale_order_allocations_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."wholesale_order_events" ADD CONSTRAINT "wholesale_order_events_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."wholesale_order_items" ADD CONSTRAINT "wholesale_order_items_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."wholesale_order_reads" ADD CONSTRAINT "wholesale_order_reads_pkey" PRIMARY KEY (order_id, user_id);
ALTER TABLE "public"."wholesale_orders" ADD CONSTRAINT "wholesale_orders_pkey" PRIMARY KEY (id);
ALTER TABLE "public"."ai_features" ADD CONSTRAINT "ai_features_slug_key" UNIQUE (slug);
ALTER TABLE "public"."ai_report_preferences" ADD CONSTRAINT "ai_report_preferences_pharmacy_id_frequency_key" UNIQUE (pharmacy_id, frequency);
ALTER TABLE "public"."ai_report_runs" ADD CONSTRAINT "ai_report_runs_preference_id_recipient_id_period_key_key" UNIQUE (preference_id, recipient_id, period_key);
ALTER TABLE "public"."business_documents" ADD CONSTRAINT "business_documents_pharmacy_id_doc_number_key" UNIQUE (pharmacy_id, doc_number);
ALTER TABLE "afyadawa_private"."cloudhike_change_queue" ADD CONSTRAINT "cloudhike_change_queue_seq_key" UNIQUE (seq);
ALTER TABLE "public"."datamap_business_reports" ADD CONSTRAINT "datamap_business_reports_pharmacy_id_branch_id_fingerprint_key" UNIQUE (pharmacy_id, branch_id, fingerprint);
ALTER TABLE "public"."datamap_business_reports" ADD CONSTRAINT "datamap_business_reports_review_id_key" UNIQUE (review_id);
ALTER TABLE "public"."datamap_business_versions" ADD CONSTRAINT "datamap_business_versions_review_id_revision_key" UNIQUE (review_id, revision);
ALTER TABLE "public"."datamap_versions" ADD CONSTRAINT "datamap_versions_review_id_revision_key" UNIQUE (review_id, revision);
ALTER TABLE "public"."delivery_jobs" ADD CONSTRAINT "delivery_jobs_tracking_number_key" UNIQUE (tracking_number);
ALTER TABLE "public"."import_history" ADD CONSTRAINT "import_history_pharmacy_id_module_fingerprint_key" UNIQUE (pharmacy_id, module, fingerprint);
ALTER TABLE "public"."pharmacy_access_roles" ADD CONSTRAINT "pharmacy_access_roles_pharmacy_id_code_key" UNIQUE (pharmacy_id, code);
ALTER TABLE "public"."pharmacy_memberships" ADD CONSTRAINT "pharmacy_memberships_pharmacy_id_user_id_key" UNIQUE (pharmacy_id, user_id);
ALTER TABLE "public"."shift_declarations" ADD CONSTRAINT "shift_declarations_request_id_key" UNIQUE (request_id);
ALTER TABLE "public"."shift_declarations" ADD CONSTRAINT "shift_declarations_shift_id_key" UNIQUE (shift_id);
ALTER TABLE "public"."shift_push_subscriptions" ADD CONSTRAINT "shift_push_subscriptions_endpoint_key" UNIQUE (endpoint);
ALTER TABLE "public"."shift_report_deliveries" ADD CONSTRAINT "shift_report_deliveries_shift_id_revision_key" UNIQUE (shift_id, revision);
ALTER TABLE "public"."shift_start_deliveries" ADD CONSTRAINT "shift_start_deliveries_reminder_id_channel_destination_key" UNIQUE (reminder_id, channel, destination);
ALTER TABLE "public"."stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_transfer_id_product_id_key" UNIQUE (transfer_id, product_id);
ALTER TABLE "public"."stock_transfers" ADD CONSTRAINT "stock_transfers_transfer_number_key" UNIQUE (transfer_number);
ALTER TABLE "public"."subscription_plans" ADD CONSTRAINT "subscription_plans_slug_key" UNIQUE (slug);
ALTER TABLE "public"."system_health_checks" ADD CONSTRAINT "system_health_checks_service_name_key" UNIQUE (service_name);
ALTER TABLE "public"."user_roles" ADD CONSTRAINT "user_roles_user_id_role_key" UNIQUE (user_id, role);
ALTER TABLE "public"."ai_report_lock" ADD CONSTRAINT "ai_report_lock_id_check" CHECK ((id = 1));
ALTER TABLE "public"."ai_report_preferences" ADD CONSTRAINT "ai_report_preferences_delivery_hour_check" CHECK (((delivery_hour >= 0) AND (delivery_hour <= 23)));
ALTER TABLE "public"."ai_report_preferences" ADD CONSTRAINT "ai_report_preferences_frequency_check" CHECK ((frequency = ANY (ARRAY['daily'::text, 'weekly'::text, 'monthly'::text])));
ALTER TABLE "public"."ai_report_preferences" ADD CONSTRAINT "ai_report_preferences_language_check" CHECK ((language = ANY (ARRAY['English'::text, 'Swahili'::text])));
ALTER TABLE "public"."business_stock_connections" ADD CONSTRAINT "business_stock_connections_check" CHECK ((source_id <> buyer_id));
ALTER TABLE "afyadawa_private"."cloudhike_mirror_schedule" ADD CONSTRAINT "cloudhike_mirror_schedule_secret_check" CHECK ((length(secret) >= 40));
ALTER TABLE "afyadawa_private"."cloudhike_mirror_schedule" ADD CONSTRAINT "cloudhike_mirror_schedule_singleton_check" CHECK (singleton);
ALTER TABLE "afyadawa_private"."cloudhike_mirror_schedule" ADD CONSTRAINT "cloudhike_mirror_schedule_worker_url_check" CHECK ((worker_url = 'https://www.afyadawa.co.tz/api/internal/cloudhike-mirror'::text));
ALTER TABLE "public"."contact_submissions" ADD CONSTRAINT "contact_submissions_business_name_check" CHECK (((business_name IS NULL) OR (char_length(business_name) <= 160)));
ALTER TABLE "public"."contact_submissions" ADD CONSTRAINT "contact_submissions_email_check" CHECK (((char_length(email) >= 3) AND (char_length(email) <= 200)));
ALTER TABLE "public"."contact_submissions" ADD CONSTRAINT "contact_submissions_full_name_check" CHECK (((char_length(full_name) >= 1) AND (char_length(full_name) <= 120)));
ALTER TABLE "public"."contact_submissions" ADD CONSTRAINT "contact_submissions_message_check" CHECK (((char_length(message) >= 1) AND (char_length(message) <= 2000)));
ALTER TABLE "public"."contact_submissions" ADD CONSTRAINT "contact_submissions_phone_check" CHECK (((phone IS NULL) OR (char_length(phone) <= 40)));
ALTER TABLE "afyadawa_private"."continuity_control" ADD CONSTRAINT "continuity_control_reserve_percent_check" CHECK (((reserve_percent >= 1) AND (reserve_percent <= 25)));
ALTER TABLE "afyadawa_private"."continuity_control" ADD CONSTRAINT "continuity_control_singleton_check" CHECK (singleton);
ALTER TABLE "afyadawa_private"."continuity_reservations" ADD CONSTRAINT "continuity_reservations_quantity_check" CHECK ((quantity >= 0));
ALTER TABLE "afyadawa_private"."continuity_reservations" ADD CONSTRAINT "continuity_reservations_unit_price_check" CHECK ((unit_price >= (0)::numeric));
ALTER TABLE "public"."covlo_document_reviews" ADD CONSTRAINT "covlo_document_reviews_business_status_check" CHECK ((business_status = ANY (ARRAY['uploaded'::text, 'analyzing'::text, 'classified'::text, 'review'::text, 'missing_information'::text, 'duplicate'::text, 'destination_recommended'::text, 'permission_restricted'::text, 'saved'::text, 'unsupported'::text, 'failed'::text])));
ALTER TABLE "public"."covlo_document_reviews" ADD CONSTRAINT "covlo_document_reviews_capture_mode_check" CHECK ((capture_mode = ANY (ARRAY['upload'::text, 'document'::text, 'packaging'::text, 'barcode'::text])));
ALTER TABLE "public"."covlo_document_reviews" ADD CONSTRAINT "covlo_document_reviews_check" CHECK ((((session_id IS NULL) AND ((expected_chunks >= 1) AND (expected_chunks <= 200)) AND ((source_count >= 1) AND (source_count <= 20000))) OR ((session_id IS NOT NULL) AND ((expected_chunks >= 0) AND (expected_chunks <= 200)) AND ((source_count >= 0) AND (source_count <= 20000)))));
ALTER TABLE "public"."covlo_document_reviews" ADD CONSTRAINT "covlo_document_reviews_chunks_check" CHECK ((jsonb_typeof(chunks) = 'array'::text));
ALTER TABLE "public"."covlo_document_reviews" ADD CONSTRAINT "covlo_document_reviews_file_name_check" CHECK (((length(file_name) >= 1) AND (length(file_name) <= 120)));
ALTER TABLE "public"."covlo_document_reviews" ADD CONSTRAINT "covlo_document_reviews_fingerprint_check" CHECK ((fingerprint ~ '^[a-f0-9]{64}$'::text));
ALTER TABLE "public"."covlo_document_reviews" ADD CONSTRAINT "covlo_document_reviews_kind_check" CHECK ((kind = ANY (ARRAY['inventory'::text, 'prescription'::text, 'general'::text])));
ALTER TABLE "public"."covlo_document_reviews" ADD CONSTRAINT "covlo_document_reviews_processed_fingerprint_check" CHECK (((processed_fingerprint IS NULL) OR (processed_fingerprint ~ '^[a-f0-9]{64}$'::text)));
ALTER TABLE "public"."covlo_document_reviews" ADD CONSTRAINT "covlo_document_reviews_processing_status_check" CHECK ((processing_status = ANY (ARRAY['awaiting_upload'::text, 'captured'::text, 'extracting'::text, 'review'::text, 'failed'::text, 'validated'::text, 'imported'::text, 'archived'::text])));
ALTER TABLE "public"."covlo_document_reviews" ADD CONSTRAINT "covlo_document_reviews_status_check" CHECK ((status = ANY (ARRAY['draft'::text, 'committed'::text])));
ALTER TABLE "public"."covlo_messages" ADD CONSTRAINT "covlo_messages_content_check" CHECK (((length(content) >= 1) AND (length(content) <= 20000)));
ALTER TABLE "public"."covlo_messages" ADD CONSTRAINT "covlo_messages_role_check" CHECK ((role = ANY (ARRAY['user'::text, 'assistant'::text])));
ALTER TABLE "public"."covlo_usage_audits" ADD CONSTRAINT "covlo_usage_audits_completion_tokens_check" CHECK ((completion_tokens >= 0));
ALTER TABLE "public"."covlo_usage_audits" ADD CONSTRAINT "covlo_usage_audits_metering_basis_check" CHECK ((metering_basis = ANY (ARRAY['provider_tokens'::text, 'reserved_audio_estimate'::text])));
ALTER TABLE "public"."covlo_usage_audits" ADD CONSTRAINT "covlo_usage_audits_prompt_tokens_check" CHECK ((prompt_tokens >= 0));
ALTER TABLE "public"."covlo_usage_audits" ADD CONSTRAINT "covlo_usage_audits_reserved_tokens_check" CHECK ((reserved_tokens >= 0));
ALTER TABLE "public"."covlo_usage_audits" ADD CONSTRAINT "covlo_usage_audits_status_check" CHECK ((status = ANY (ARRAY['admitted'::text, 'completed'::text, 'failed'::text, 'cancelled'::text])));
ALTER TABLE "public"."covlo_usage_audits" ADD CONSTRAINT "covlo_usage_audits_total_tokens_check" CHECK ((total_tokens >= 0));
ALTER TABLE "public"."datamap_business_reports" ADD CONSTRAINT "datamap_business_reports_check" CHECK (((ends_on IS NULL) OR (starts_on IS NULL) OR (ends_on >= starts_on)));
ALTER TABLE "public"."datamap_business_reports" ADD CONSTRAINT "datamap_business_reports_document_type_check" CHECK ((document_type = ANY (ARRAY['sales_report'::text, 'stock_valuation'::text, 'financial_report'::text, 'inventory'::text, 'purchase_order'::text, 'invoice'::text, 'expense'::text, 'prescription'::text, 'employee_document'::text, 'other'::text])));
ALTER TABLE "public"."datamap_business_reports" ADD CONSTRAINT "datamap_business_reports_fingerprint_check" CHECK ((fingerprint ~ '^[a-f0-9]{64}$'::text));
ALTER TABLE "public"."datamap_document_links" ADD CONSTRAINT "datamap_document_links_check" CHECK ((parent_id <> child_id));
ALTER TABLE "public"."datamap_mapping_profiles" ADD CONSTRAINT "datamap_mapping_profiles_name_check" CHECK (((length(name) >= 1) AND (length(name) <= 120)));
ALTER TABLE "public"."datamap_product_aliases" ADD CONSTRAINT "datamap_product_aliases_alias_check" CHECK (((length(alias) >= 1) AND (length(alias) <= 500)));
ALTER TABLE "public"."datamap_sessions" ADD CONSTRAINT "datamap_sessions_name_check" CHECK (((length(name) >= 1) AND (length(name) <= 120)));
ALTER TABLE "public"."generated_business_reports" ADD CONSTRAINT "generated_business_reports_kind_check" CHECK ((kind = ANY (ARRAY['sales-ranking'::text, 'employee'::text, 'shift'::text, 'targets'::text])));
ALTER TABLE "public"."offline_operations" ADD CONSTRAINT "offline_operations_kind_check" CHECK ((kind = ANY (ARRAY['sale'::text, 'receive'::text, 'expense'::text])));
ALTER TABLE "public"."order_receipt_discrepancies" ADD CONSTRAINT "order_receipt_discrepancies_check" CHECK ((resolved_by IS DISTINCT FROM reported_by));
ALTER TABLE "public"."order_receipt_discrepancies" ADD CONSTRAINT "order_receipt_discrepancies_check1" CHECK (((resolved_by IS NULL) = (resolved_at IS NULL)));
ALTER TABLE "public"."order_receipt_discrepancies" ADD CONSTRAINT "order_receipt_discrepancies_note_check" CHECK (((length(TRIM(BOTH FROM note)) >= 1) AND (length(TRIM(BOTH FROM note)) <= 4000)));
ALTER TABLE "public"."order_receipt_discrepancies" ADD CONSTRAINT "order_receipt_discrepancies_state_check" CHECK ((state = ANY (ARRAY['open'::text, 'proposed'::text, 'agreed'::text, 'escalated'::text])));
ALTER TABLE "public"."pharmacies" ADD CONSTRAINT "pharmacies_billing_choice_check" CHECK ((billing_choice = ANY (ARRAY['trial'::text, 'annual'::text])));
ALTER TABLE "public"."pharmacies" ADD CONSTRAINT "pharmacies_business_type_check" CHECK ((business_type = ANY (ARRAY['pharmacy'::text, 'supplier'::text])));
ALTER TABLE "public"."pharmacy_access_roles" ADD CONSTRAINT "pharmacy_access_roles_legacy_role_check" CHECK ((legacy_role = ANY (ARRAY['manager'::user_role, 'pharmacist'::user_role, 'cashier'::user_role, 'accountant'::user_role, 'inventory_manager'::user_role, 'delivery_rider'::user_role])));
ALTER TABLE "public"."pharmacy_access_roles" ADD CONSTRAINT "pharmacy_access_roles_name_check" CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 80)));
ALTER TABLE "public"."pharmacy_access_roles" ADD CONSTRAINT "pharmacy_access_roles_permissions_check" CHECK ((permissions <@ business_permission_codes()));
ALTER TABLE "public"."pharmacy_invites" ADD CONSTRAINT "pharmacy_invites_role_check" CHECK ((role = ANY (ARRAY['pharmacist'::user_role, 'cashier'::user_role, 'manager'::user_role, 'accountant'::user_role, 'delivery_rider'::user_role, 'inventory_manager'::user_role])));
ALTER TABLE "public"."pharmacy_invites" ADD CONSTRAINT "pharmacy_invites_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'accepted'::text, 'revoked'::text])));
ALTER TABLE "public"."prescriptions" ADD CONSTRAINT "prescriptions_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'dispensed'::text, 'rejected'::text])));
ALTER TABLE "public"."products" ADD CONSTRAINT "products_report_base_unit_check" CHECK (((length(report_base_unit) >= 1) AND (length(report_base_unit) <= 40)));
ALTER TABLE "public"."products" ADD CONSTRAINT "products_report_classification_check" CHECK ((report_classification = ANY (ARRAY['unknown'::text, 'medicine'::text, 'other'::text])));
ALTER TABLE "public"."products" ADD CONSTRAINT "products_report_unit_multiplier_check" CHECK ((report_unit_multiplier > (0)::numeric));
ALTER TABLE "public"."sales" ADD CONSTRAINT "sales_report_channel_check" CHECK ((report_channel = ANY (ARRAY['pos'::text, 'online'::text, 'wholesale'::text, 'delivery'::text, 'unclassified'::text])));
ALTER TABLE "public"."sales_targets" ADD CONSTRAINT "sales_targets_amount_check" CHECK ((amount > (0)::numeric));
ALTER TABLE "public"."sales_targets" ADD CONSTRAINT "sales_targets_check" CHECK ((ends_on >= starts_on));
ALTER TABLE "public"."sales_targets" ADD CONSTRAINT "sales_targets_currency_check" CHECK ((currency = 'TZS'::text));
ALTER TABLE "public"."sales_targets" ADD CONSTRAINT "sales_targets_name_check" CHECK (((length(name) >= 1) AND (length(name) <= 150)));
ALTER TABLE "public"."sales_targets" ADD CONSTRAINT "sales_targets_period_check" CHECK ((period = ANY (ARRAY['day'::text, 'week'::text, 'month'::text, 'quarter'::text, 'year'::text, 'custom'::text])));
ALTER TABLE "public"."sales_targets" ADD CONSTRAINT "sales_targets_status_check" CHECK ((status = ANY (ARRAY['active'::text, 'archived'::text])));
ALTER TABLE "public"."shift_declarations" ADD CONSTRAINT "shift_declarations_bank_check" CHECK (((bank >= (0)::numeric) AND ((bank)::text <> ALL (ARRAY['NaN'::text, 'Infinity'::text, '-Infinity'::text]))));
ALTER TABLE "public"."shift_declarations" ADD CONSTRAINT "shift_declarations_card_check" CHECK (((card >= (0)::numeric) AND ((card)::text <> ALL (ARRAY['NaN'::text, 'Infinity'::text, '-Infinity'::text]))));
ALTER TABLE "public"."shift_declarations" ADD CONSTRAINT "shift_declarations_cash_check" CHECK (((cash >= (0)::numeric) AND ((cash)::text <> ALL (ARRAY['NaN'::text, 'Infinity'::text, '-Infinity'::text]))));
ALTER TABLE "public"."shift_declarations" ADD CONSTRAINT "shift_declarations_mobile_check" CHECK (((mobile >= (0)::numeric) AND ((mobile)::text <> ALL (ARRAY['NaN'::text, 'Infinity'::text, '-Infinity'::text]))));
ALTER TABLE "public"."shift_push_subscriptions" ADD CONSTRAINT "shift_push_subscriptions_check" CHECK (((p256dh ~ '^[A-Za-z0-9_-]{87}$'::text) AND (auth_secret ~ '^[A-Za-z0-9_-]{22}$'::text)));
ALTER TABLE "public"."shift_push_subscriptions" ADD CONSTRAINT "shift_push_subscriptions_endpoint_check" CHECK (valid_shift_push_endpoint(endpoint));
ALTER TABLE "public"."shift_reconciliations" ADD CONSTRAINT "shift_reconciliations_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'flagged'::text])));
ALTER TABLE "public"."shift_report_deliveries" ADD CONSTRAINT "shift_report_deliveries_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'sending'::text, 'sent'::text, 'failed'::text, 'uncertain'::text])));
ALTER TABLE "public"."shift_sales_reports" ADD CONSTRAINT "shift_sales_reports_revision_check" CHECK ((revision > 0));
ALTER TABLE "public"."shift_sales_reports" ADD CONSTRAINT "shift_sales_reports_status_check" CHECK ((status = ANY (ARRAY['ready'::text, 'failed'::text])));
ALTER TABLE "public"."shift_schedule_occurrences" ADD CONSTRAINT "shift_schedule_occurrences_dates_valid" CHECK ((local_end_date >= occurrence_date));
ALTER TABLE "public"."shift_schedule_occurrences" ADD CONSTRAINT "shift_schedule_occurrences_instants_valid" CHECK ((ends_at > starts_at));
ALTER TABLE "public"."shift_schedule_occurrences" ADD CONSTRAINT "shift_schedule_occurrences_label_valid" CHECK (((shift_label IS NULL) OR (shift_label = ANY (ARRAY['morning'::text, 'afternoon'::text, 'evening'::text, 'night'::text]))));
ALTER TABLE "public"."shift_schedule_occurrences" ADD CONSTRAINT "shift_schedule_occurrences_revision_valid" CHECK ((revision > 0));
ALTER TABLE "public"."shift_schedule_occurrences" ADD CONSTRAINT "shift_schedule_occurrences_status_valid" CHECK ((status = ANY (ARRAY['working'::text, 'off'::text, 'leave'::text, 'cancelled'::text])));
ALTER TABLE "public"."shift_schedule_reminders" ADD CONSTRAINT "shift_schedule_reminders_status_valid" CHECK ((status = ANY (ARRAY['pending'::text, 'sent'::text, 'cancelled'::text])));
ALTER TABLE "public"."shift_schedule_requests" ADD CONSTRAINT "shift_schedule_requests_action_valid" CHECK ((action = ANY (ARRAY['save'::text, 'cancel_occurrence'::text, 'cancel_schedule'::text])));
ALTER TABLE "public"."shift_schedules" ADD CONSTRAINT "shift_schedules_dates_valid" CHECK ((end_date >= start_date));
ALTER TABLE "public"."shift_schedules" ADD CONSTRAINT "shift_schedules_label_valid" CHECK (((shift_label IS NULL) OR (shift_label = ANY (ARRAY['morning'::text, 'afternoon'::text, 'evening'::text, 'night'::text]))));
ALTER TABLE "public"."shift_schedules" ADD CONSTRAINT "shift_schedules_occurrence_status_valid" CHECK ((occurrence_status = ANY (ARRAY['working'::text, 'off'::text, 'leave'::text])));
ALTER TABLE "public"."shift_schedules" ADD CONSTRAINT "shift_schedules_recurrence_valid" CHECK ((recurrence = ANY (ARRAY['once'::text, 'weekly'::text, 'rotation'::text])));
ALTER TABLE "public"."shift_schedules" ADD CONSTRAINT "shift_schedules_revision_valid" CHECK ((revision > 0));
ALTER TABLE "public"."shift_schedules" ADD CONSTRAINT "shift_schedules_status_valid" CHECK ((status = ANY (ARRAY['active'::text, 'cancelled'::text])));
ALTER TABLE "public"."shift_start_deliveries" ADD CONSTRAINT "shift_start_deliveries_channel_check" CHECK ((channel = ANY (ARRAY['email'::text, 'push'::text])));
ALTER TABLE "public"."shift_start_deliveries" ADD CONSTRAINT "shift_start_deliveries_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'sending'::text, 'sent'::text, 'failed'::text, 'cancelled'::text, 'skipped'::text])));
ALTER TABLE "public"."stock_receipt_discrepancies" ADD CONSTRAINT "stock_receipt_discrepancies_check" CHECK (((resolved_by IS NULL) = (resolved_at IS NULL)));
ALTER TABLE "public"."stock_receipt_discrepancies" ADD CONSTRAINT "stock_receipt_discrepancies_check1" CHECK ((resolved_by IS DISTINCT FROM reported_by));
ALTER TABLE "public"."stock_transfer_batches" ADD CONSTRAINT "stock_transfer_batches_quantity_check" CHECK ((quantity > 0));
ALTER TABLE "public"."stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_requested_qty_check" CHECK ((requested_qty > 0));
ALTER TABLE "public"."stock_transfers" ADD CONSTRAINT "stock_transfers_priority_check" CHECK ((priority = ANY (ARRAY['low'::text, 'normal'::text, 'high'::text, 'urgent'::text])));
ALTER TABLE "public"."stock_transfers" ADD CONSTRAINT "stock_transfers_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'in_transit'::text, 'received'::text, 'partially_received'::text, 'rejected'::text, 'cancelled'::text])));
ALTER TABLE "public"."subscription_payments" ADD CONSTRAINT "subscription_payments_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'confirmed'::text, 'rejected'::text])));
ALTER TABLE "public"."subscription_plans" ADD CONSTRAINT "subscription_plans_covlo_monthly_token_limit_check" CHECK (((covlo_monthly_token_limit IS NULL) OR (covlo_monthly_token_limit >= 0)));
ALTER TABLE "afyadawa_private"."wholesale_cost_snapshots" ADD CONSTRAINT "wholesale_cost_snapshots_total_cost_check" CHECK (((total_cost >= (0)::numeric) AND ((total_cost)::text <> ALL (ARRAY['NaN'::text, 'Infinity'::text, '-Infinity'::text]))));
ALTER TABLE "public"."wholesale_messages" ADD CONSTRAINT "wholesale_messages_body_check" CHECK (((char_length(body) >= 1) AND (char_length(body) <= 2000)));
ALTER TABLE "public"."wholesale_messages" ADD CONSTRAINT "wholesale_messages_sender_side_check" CHECK ((sender_side = ANY (ARRAY['buyer'::text, 'supplier'::text])));
ALTER TABLE "public"."wholesale_order_allocations" ADD CONSTRAINT "wholesale_order_allocations_quantity_check" CHECK ((quantity > 0));
ALTER TABLE "public"."wholesale_order_items" ADD CONSTRAINT "wholesale_order_items_quantity_check" CHECK ((quantity > 0));
CREATE INDEX offline_operations_user_business ON public.offline_operations USING btree (user_id, pharmacy_id, synced_at DESC);
CREATE INDEX idx_covlo_usage_audits_quota ON public.covlo_usage_audits USING btree (pharmacy_id, period_start, status);
CREATE INDEX idx_covlo_usage_audits_actor ON public.covlo_usage_audits USING btree (actor_user_id, created_at DESC);
CREATE INDEX shift_start_deliveries_due_idx ON public.shift_start_deliveries USING btree (next_attempt_at) WHERE (status = ANY (ARRAY['pending'::text, 'sending'::text]));
CREATE UNIQUE INDEX datamap_branch_scope_key ON public.branches USING btree (id, pharmacy_id);
CREATE UNIQUE INDEX datamap_alias_identity ON public.datamap_product_aliases USING btree (pharmacy_id, COALESCE(supplier_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(regexp_replace(alias, '[^[:alnum:]]'::text, ''::text, 'g'::text)));
CREATE INDEX datamap_links_parent ON public.datamap_document_links USING btree (parent_id);
CREATE INDEX sales_branch_date_idx ON public.sales USING btree (pharmacy_id, branch_id, created_at);
CREATE INDEX sales_shift_idx ON public.sales USING btree (shift_id);
CREATE INDEX reporting_sales_scope ON public.sales USING btree (pharmacy_id, created_at, branch_id);
CREATE INDEX datamap_business_reports_period ON public.datamap_business_reports USING btree (pharmacy_id, branch_id, starts_on, ends_on);
CREATE INDEX shift_push_subscriptions_user_idx ON public.shift_push_subscriptions USING btree (user_id) WHERE active;
CREATE INDEX subscription_payments_pharmacy_idx ON public.subscription_payments USING btree (pharmacy_id, created_at DESC);
CREATE INDEX notifications_user_idx ON public.notifications USING btree (user_id, created_at DESC);
CREATE INDEX inventory_batches_scope_idx ON public.inventory_batches USING btree (pharmacy_id, branch_id, product_id);
CREATE INDEX covlo_document_actor_scope ON public.covlo_document_reviews USING btree (user_id, pharmacy_id, branch_id, created_at DESC);
CREATE UNIQUE INDEX covlo_document_committed_source ON public.covlo_document_reviews USING btree (pharmacy_id, branch_id, kind, fingerprint) WHERE (status = 'committed'::text);
CREATE INDEX datamap_review_session ON public.covlo_document_reviews USING btree (session_id, created_at);
CREATE INDEX memberships_user_active_idx ON public.pharmacy_memberships USING btree (user_id, pharmacy_id) WHERE (is_active = true);
CREATE UNIQUE INDEX pharmacy_invites_pending_email ON public.pharmacy_invites USING btree (pharmacy_id, lower(email)) WHERE (status = 'pending'::text);
CREATE INDEX sales_targets_scope ON public.sales_targets USING btree (pharmacy_id, branch_id, starts_on, ends_on);
CREATE INDEX business_documents_pharmacy ON public.business_documents USING btree (pharmacy_id, created_at DESC);
CREATE INDEX shift_events_shift ON public.shift_events USING btree (shift_id, created_at);
CREATE INDEX covlo_threads_user_idx ON public.covlo_threads USING btree (user_id, pharmacy_id, updated_at DESC);
CREATE INDEX idx_covlo_threads_scope ON public.covlo_threads USING btree (pharmacy_id, branch_id, user_id);
CREATE INDEX wholesale_messages_thread_idx ON public.wholesale_messages USING btree (buyer_pharmacy_id, supplier_id, created_at);
CREATE UNIQUE INDEX wholesale_message_request ON public.wholesale_messages USING btree (sender_id, client_request) WHERE (client_request IS NOT NULL);
CREATE INDEX wholesale_messages_pair_time ON public.wholesale_messages USING btree (buyer_pharmacy_id, supplier_id, created_at DESC);
CREATE INDEX wholesale_order_events_order_id_created_at_idx ON public.wholesale_order_events USING btree (order_id, created_at);
CREATE INDEX covlo_messages_thread_idx ON public.covlo_messages USING btree (thread_id, created_at);
CREATE INDEX idx_covlo_messages_scope ON public.covlo_messages USING btree (thread_id, pharmacy_id, branch_id);
CREATE INDEX generated_reports_scope ON public.generated_business_reports USING btree (pharmacy_id, created_by, created_at DESC);
CREATE INDEX order_resolution_events_order_time ON public.order_resolution_events USING btree (order_id, created_at);
CREATE UNIQUE INDEX employee_shifts_one_open ON public.employee_shifts USING btree (user_id) WHERE (ended_at IS NULL);
CREATE INDEX employee_shifts_pharmacy ON public.employee_shifts USING btree (pharmacy_id, started_at DESC);
CREATE INDEX reporting_shift_scope ON public.employee_shifts USING btree (pharmacy_id, started_at, branch_id);
CREATE INDEX business_chat_presence_lookup ON afyadawa_private.business_chat_presence USING btree (pharmacy_id, seen_at);
CREATE UNIQUE INDEX shift_schedules_idempotency_key_idx ON public.shift_schedules USING btree (pharmacy_id, idempotency_key) WHERE (idempotency_key IS NOT NULL);
CREATE INDEX shift_schedules_employee_dates_idx ON public.shift_schedules USING btree (pharmacy_id, user_id, start_date, end_date);
CREATE INDEX shift_schedules_branch_dates_idx ON public.shift_schedules USING btree (pharmacy_id, branch_id, start_date, end_date);
CREATE INDEX shift_schedules_branch_fk_idx ON public.shift_schedules USING btree (branch_id);
CREATE INDEX shift_schedules_created_by_idx ON public.shift_schedules USING btree (created_by);
CREATE INDEX shift_schedules_user_fk_idx ON public.shift_schedules USING btree (user_id);
CREATE UNIQUE INDEX delivery_jobs_active_sale_unique ON public.delivery_jobs USING btree (sale_id) WHERE ((sale_id IS NOT NULL) AND (status <> ALL (ARRAY['delivered'::text, 'cancelled'::text, 'returned'::text])));
CREATE INDEX delivery_jobs_open_pickup_branch_idx ON public.delivery_jobs USING btree (pickup_branch_id) WHERE (status <> ALL (ARRAY['delivered'::text, 'cancelled'::text, 'returned'::text]));
CREATE UNIQUE INDEX shift_schedule_occurrences_schedule_date_idx ON public.shift_schedule_occurrences USING btree (schedule_id, occurrence_date);
CREATE INDEX shift_schedule_occurrences_employee_time_idx ON public.shift_schedule_occurrences USING btree (pharmacy_id, user_id, starts_at, ends_at) WHERE (status <> 'cancelled'::text);
CREATE INDEX shift_schedule_occurrences_branch_time_idx ON public.shift_schedule_occurrences USING btree (pharmacy_id, branch_id, starts_at) WHERE (status <> 'cancelled'::text);
CREATE INDEX shift_schedule_occurrences_branch_fk_idx ON public.shift_schedule_occurrences USING btree (branch_id);
CREATE INDEX shift_schedule_occurrences_user_fk_idx ON public.shift_schedule_occurrences USING btree (user_id);
CREATE INDEX delivery_job_events_job_created_idx ON public.delivery_job_events USING btree (job_id, created_at);
CREATE INDEX shift_schedule_events_schedule_idx ON public.shift_schedule_events USING btree (schedule_id, created_at, id);
CREATE INDEX shift_schedule_events_actor_idx ON public.shift_schedule_events USING btree (actor_id);
CREATE INDEX shift_schedule_events_occurrence_idx ON public.shift_schedule_events USING btree (occurrence_id);
CREATE INDEX shift_schedule_events_pharmacy_idx ON public.shift_schedule_events USING btree (pharmacy_id);
CREATE UNIQUE INDEX shift_schedule_reminders_unique_idx ON public.shift_schedule_reminders USING btree (occurrence_id, user_id, reminder_key);
CREATE INDEX shift_schedule_reminders_due_idx ON public.shift_schedule_reminders USING btree (status, remind_at) WHERE (status = 'pending'::text);
CREATE INDEX shift_schedule_reminders_notification_idx ON public.shift_schedule_reminders USING btree (notification_id);
CREATE INDEX shift_schedule_reminders_pharmacy_idx ON public.shift_schedule_reminders USING btree (pharmacy_id);
CREATE INDEX shift_schedule_reminders_user_idx ON public.shift_schedule_reminders USING btree (user_id);
CREATE INDEX shift_schedule_requests_actor_idx ON public.shift_schedule_requests USING btree (actor_id, created_at);
CREATE INDEX shift_schedule_requests_result_idx ON public.shift_schedule_requests USING btree (result_schedule_id);
CREATE INDEX shift_schedule_requests_occurrence_idx ON public.shift_schedule_requests USING btree (result_occurrence_id);
CREATE INDEX sti_transfer_idx ON public.stock_transfer_items USING btree (transfer_id);
CREATE INDEX sti_product_idx ON public.stock_transfer_items USING btree (product_id);
CREATE INDEX stb_item_idx ON public.stock_transfer_batches USING btree (item_id);
CREATE INDEX stb_src_idx ON public.stock_transfer_batches USING btree (source_batch_id);
CREATE INDEX ste_transfer_idx ON public.stock_transfer_events USING btree (transfer_id);
CREATE INDEX st_from_idx ON public.stock_transfers USING btree (from_branch_id);
CREATE INDEX st_to_idx ON public.stock_transfers USING btree (to_branch_id);
CREATE INDEX stock_transfers_pharmacy_id_created_at_idx ON public.stock_transfers USING btree (pharmacy_id, created_at DESC);
CREATE INDEX continuity_reserved_batch ON afyadawa_private.continuity_reservations USING btree (batch_id) WHERE (quantity > 0);
CREATE INDEX continuity_active_cert ON afyadawa_private.continuity_certificates USING btree (user_id, branch_id) WHERE (NOT closed);
CREATE INDEX continuity_origin_certificate ON afyadawa_private.continuity_origins USING btree (certificate_id);
CREATE INDEX reconciliation_audit_shift_idx ON public.shift_reconciliation_audit USING btree (shift_id, at);
CREATE INDEX datamap_sessions_scope ON public.datamap_sessions USING btree (user_id, pharmacy_id, branch_id, created_at DESC);
ALTER TABLE "public"."account_onboarding" ADD CONSTRAINT "account_onboarding_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE "public"."ai_recommendations" ADD CONSTRAINT "ai_recommendations_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."ai_recommendations" ADD CONSTRAINT "ai_recommendations_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL;
ALTER TABLE "public"."ai_report_preferences" ADD CONSTRAINT "ai_report_preferences_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."ai_report_runs" ADD CONSTRAINT "ai_report_runs_preference_id_fkey" FOREIGN KEY (preference_id) REFERENCES ai_report_preferences(id) ON DELETE CASCADE;
ALTER TABLE "public"."ai_request_logs" ADD CONSTRAINT "ai_request_logs_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE SET NULL;
ALTER TABLE "public"."ai_request_logs" ADD CONSTRAINT "ai_request_logs_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE "public"."audit_logs" ADD CONSTRAINT "audit_logs_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE SET NULL;
ALTER TABLE "public"."audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE "public"."branches" ADD CONSTRAINT "branches_manager_id_fkey" FOREIGN KEY (manager_id) REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE "public"."branches" ADD CONSTRAINT "branches_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "afyadawa_private"."business_chat_presence" ADD CONSTRAINT "business_chat_presence_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id);
ALTER TABLE "afyadawa_private"."business_chat_presence" ADD CONSTRAINT "business_chat_presence_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE "public"."business_document_events" ADD CONSTRAINT "business_document_events_document_id_fkey" FOREIGN KEY (document_id) REFERENCES business_documents(id) ON DELETE CASCADE;
ALTER TABLE "public"."business_documents" ADD CONSTRAINT "business_documents_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."business_documents" ADD CONSTRAINT "business_documents_source_sale_id_fkey" FOREIGN KEY (source_sale_id) REFERENCES sales(id) ON DELETE SET NULL;
ALTER TABLE "public"."business_report_preferences" ADD CONSTRAINT "business_report_preferences_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id);
ALTER TABLE "public"."business_report_preferences" ADD CONSTRAINT "business_report_preferences_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id);
ALTER TABLE "public"."business_stock_connections" ADD CONSTRAINT "business_stock_connections_buyer_id_fkey" FOREIGN KEY (buyer_id) REFERENCES pharmacies(id);
ALTER TABLE "public"."business_stock_connections" ADD CONSTRAINT "business_stock_connections_granted_by_fkey" FOREIGN KEY (granted_by) REFERENCES auth.users(id);
ALTER TABLE "public"."business_stock_connections" ADD CONSTRAINT "business_stock_connections_source_id_fkey" FOREIGN KEY (source_id) REFERENCES pharmacies(id);
ALTER TABLE "public"."categories" ADD CONSTRAINT "categories_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "afyadawa_private"."continuity_certificates" ADD CONSTRAINT "continuity_certificate_auth_identity" FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE "afyadawa_private"."continuity_certificates" ADD CONSTRAINT "continuity_certificate_profile_identity" FOREIGN KEY (user_id) REFERENCES profiles(id);
ALTER TABLE "afyadawa_private"."continuity_certificates" ADD CONSTRAINT "continuity_certificates_shift_id_fkey" FOREIGN KEY (shift_id) REFERENCES employee_shifts(id);
ALTER TABLE "afyadawa_private"."continuity_origins" ADD CONSTRAINT "continuity_origins_certificate_id_fkey" FOREIGN KEY (certificate_id) REFERENCES afyadawa_private.continuity_certificates(id);
ALTER TABLE "afyadawa_private"."continuity_reservations" ADD CONSTRAINT "continuity_reservations_batch_id_fkey" FOREIGN KEY (batch_id) REFERENCES inventory_batches(id);
ALTER TABLE "public"."covlo_document_reviews" ADD CONSTRAINT "covlo_document_reviews_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id);
ALTER TABLE "public"."covlo_document_reviews" ADD CONSTRAINT "covlo_document_reviews_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id);
ALTER TABLE "public"."covlo_document_reviews" ADD CONSTRAINT "covlo_document_reviews_session_id_fkey" FOREIGN KEY (session_id) REFERENCES datamap_sessions(id);
ALTER TABLE "public"."covlo_document_reviews" ADD CONSTRAINT "covlo_document_reviews_thread_id_fkey" FOREIGN KEY (thread_id) REFERENCES covlo_threads(id) ON DELETE SET NULL;
ALTER TABLE "public"."covlo_document_reviews" ADD CONSTRAINT "covlo_document_reviews_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id);
ALTER TABLE "public"."covlo_messages" ADD CONSTRAINT "covlo_messages_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE RESTRICT;
ALTER TABLE "public"."covlo_messages" ADD CONSTRAINT "covlo_messages_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."covlo_messages" ADD CONSTRAINT "covlo_messages_thread_id_fkey" FOREIGN KEY (thread_id) REFERENCES covlo_threads(id) ON DELETE CASCADE;
ALTER TABLE "public"."covlo_threads" ADD CONSTRAINT "covlo_threads_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE RESTRICT;
ALTER TABLE "public"."covlo_threads" ADD CONSTRAINT "covlo_threads_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."covlo_usage_audits" ADD CONSTRAINT "covlo_usage_audits_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE RESTRICT;
ALTER TABLE "public"."covlo_usage_audits" ADD CONSTRAINT "covlo_usage_audits_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."covlo_usage_audits" ADD CONSTRAINT "covlo_usage_audits_thread_id_fkey" FOREIGN KEY (thread_id) REFERENCES covlo_threads(id) ON DELETE SET NULL;
ALTER TABLE "public"."customers" ADD CONSTRAINT "customers_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."datamap_business_reports" ADD CONSTRAINT "datamap_business_reports_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id);
ALTER TABLE "public"."datamap_business_reports" ADD CONSTRAINT "datamap_business_reports_branch_id_pharmacy_id_fkey" FOREIGN KEY (branch_id, pharmacy_id) REFERENCES branches(id, pharmacy_id);
ALTER TABLE "public"."datamap_business_reports" ADD CONSTRAINT "datamap_business_reports_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
ALTER TABLE "public"."datamap_business_reports" ADD CONSTRAINT "datamap_business_reports_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id);
ALTER TABLE "public"."datamap_business_reports" ADD CONSTRAINT "datamap_business_reports_review_id_fkey" FOREIGN KEY (review_id) REFERENCES covlo_document_reviews(id);
ALTER TABLE "public"."datamap_business_versions" ADD CONSTRAINT "datamap_business_versions_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
ALTER TABLE "public"."datamap_business_versions" ADD CONSTRAINT "datamap_business_versions_review_id_fkey" FOREIGN KEY (review_id) REFERENCES covlo_document_reviews(id);
ALTER TABLE "public"."datamap_document_links" ADD CONSTRAINT "datamap_document_links_child_id_fkey" FOREIGN KEY (child_id) REFERENCES covlo_document_reviews(id);
ALTER TABLE "public"."datamap_document_links" ADD CONSTRAINT "datamap_document_links_created_by_fkey" FOREIGN KEY (created_by) REFERENCES profiles(id);
ALTER TABLE "public"."datamap_document_links" ADD CONSTRAINT "datamap_document_links_parent_id_fkey" FOREIGN KEY (parent_id) REFERENCES covlo_document_reviews(id);
ALTER TABLE "public"."datamap_mapping_profiles" ADD CONSTRAINT "datamap_mapping_profiles_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id);
ALTER TABLE "public"."datamap_mapping_profiles" ADD CONSTRAINT "datamap_mapping_profiles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id);
ALTER TABLE "public"."covlo_document_reviews" ADD CONSTRAINT "datamap_parent_capture_fk" FOREIGN KEY (parent_capture_id) REFERENCES covlo_document_reviews(id);
ALTER TABLE "public"."datamap_product_aliases" ADD CONSTRAINT "datamap_product_aliases_approved_by_fkey" FOREIGN KEY (approved_by) REFERENCES profiles(id);
ALTER TABLE "public"."datamap_product_aliases" ADD CONSTRAINT "datamap_product_aliases_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id);
ALTER TABLE "public"."datamap_product_aliases" ADD CONSTRAINT "datamap_product_aliases_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id);
ALTER TABLE "public"."datamap_product_aliases" ADD CONSTRAINT "datamap_product_aliases_review_id_fkey" FOREIGN KEY (review_id) REFERENCES covlo_document_reviews(id);
ALTER TABLE "public"."datamap_product_aliases" ADD CONSTRAINT "datamap_product_aliases_supplier_id_fkey" FOREIGN KEY (supplier_id) REFERENCES suppliers(id);
ALTER TABLE "public"."datamap_sessions" ADD CONSTRAINT "datamap_sessions_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id);
ALTER TABLE "public"."datamap_sessions" ADD CONSTRAINT "datamap_sessions_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id);
ALTER TABLE "public"."datamap_sessions" ADD CONSTRAINT "datamap_sessions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id);
ALTER TABLE "afyadawa_private"."datamap_verified_originals" ADD CONSTRAINT "datamap_verified_originals_review_id_fkey" FOREIGN KEY (review_id) REFERENCES covlo_document_reviews(id);
ALTER TABLE "public"."datamap_versions" ADD CONSTRAINT "datamap_versions_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES profiles(id);
ALTER TABLE "public"."datamap_versions" ADD CONSTRAINT "datamap_versions_review_id_fkey" FOREIGN KEY (review_id) REFERENCES covlo_document_reviews(id);
ALTER TABLE "public"."deliveries" ADD CONSTRAINT "deliveries_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."deliveries" ADD CONSTRAINT "deliveries_rider_id_fkey" FOREIGN KEY (rider_id) REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE "public"."deliveries" ADD CONSTRAINT "deliveries_sale_id_fkey" FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE;
ALTER TABLE "public"."delivery_job_events" ADD CONSTRAINT "delivery_job_events_job_id_fkey" FOREIGN KEY (job_id) REFERENCES delivery_jobs(id) ON DELETE CASCADE;
ALTER TABLE "public"."delivery_jobs" ADD CONSTRAINT "delivery_jobs_buyer_pharmacy_id_fkey" FOREIGN KEY (buyer_pharmacy_id) REFERENCES pharmacies(id) ON DELETE SET NULL;
ALTER TABLE "public"."delivery_jobs" ADD CONSTRAINT "delivery_jobs_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."delivery_jobs" ADD CONSTRAINT "delivery_jobs_pickup_branch_id_fkey" FOREIGN KEY (pickup_branch_id) REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE "public"."delivery_jobs" ADD CONSTRAINT "delivery_jobs_sale_id_fkey" FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE SET NULL;
ALTER TABLE "public"."delivery_jobs" ADD CONSTRAINT "delivery_jobs_wholesale_order_id_fkey" FOREIGN KEY (wholesale_order_id) REFERENCES wholesale_orders(id) ON DELETE SET NULL;
ALTER TABLE "public"."employee_shifts" ADD CONSTRAINT "employee_shifts_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE "public"."employee_shifts" ADD CONSTRAINT "employee_shifts_handover_from_shift_fkey" FOREIGN KEY (handover_from_shift) REFERENCES employee_shifts(id);
ALTER TABLE "public"."employee_shifts" ADD CONSTRAINT "employee_shifts_handover_to_fkey" FOREIGN KEY (handover_to) REFERENCES profiles(id);
ALTER TABLE "public"."employee_shifts" ADD CONSTRAINT "employee_shifts_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."employee_shifts" ADD CONSTRAINT "employee_shifts_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE "public"."expenses" ADD CONSTRAINT "expenses_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."expenses" ADD CONSTRAINT "expenses_recorded_by_fkey" FOREIGN KEY (recorded_by) REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE "public"."generated_business_reports" ADD CONSTRAINT "generated_business_reports_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id);
ALTER TABLE "public"."generated_business_reports" ADD CONSTRAINT "generated_business_reports_created_by_fkey" FOREIGN KEY (created_by) REFERENCES profiles(id);
ALTER TABLE "public"."generated_business_reports" ADD CONSTRAINT "generated_business_reports_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id);
ALTER TABLE "public"."import_history" ADD CONSTRAINT "import_history_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id);
ALTER TABLE "public"."inventory_batches" ADD CONSTRAINT "inventory_batches_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE;
ALTER TABLE "public"."inventory_batches" ADD CONSTRAINT "inventory_batches_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."inventory_batches" ADD CONSTRAINT "inventory_batches_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
ALTER TABLE "afyadawa_private"."marketplace_order_requests" ADD CONSTRAINT "marketplace_order_requests_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
ALTER TABLE "afyadawa_private"."marketplace_order_requests" ADD CONSTRAINT "marketplace_order_requests_buyer_id_fkey" FOREIGN KEY (buyer_id) REFERENCES pharmacies(id);
ALTER TABLE "afyadawa_private"."marketplace_order_requests" ADD CONSTRAINT "marketplace_order_requests_order_id_fkey" FOREIGN KEY (order_id) REFERENCES wholesale_orders(id);
ALTER TABLE "public"."notifications" ADD CONSTRAINT "notifications_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."offline_operations" ADD CONSTRAINT "offline_operations_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id);
ALTER TABLE "public"."offline_operations" ADD CONSTRAINT "offline_operations_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id);
ALTER TABLE "public"."offline_operations" ADD CONSTRAINT "offline_operations_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE "public"."order_receipt_discrepancies" ADD CONSTRAINT "order_receipt_discrepancies_accepted_by_fkey" FOREIGN KEY (accepted_by) REFERENCES auth.users(id);
ALTER TABLE "public"."order_receipt_discrepancies" ADD CONSTRAINT "order_receipt_discrepancies_order_id_fkey" FOREIGN KEY (order_id) REFERENCES wholesale_orders(id);
ALTER TABLE "public"."order_receipt_discrepancies" ADD CONSTRAINT "order_receipt_discrepancies_proposed_by_fkey" FOREIGN KEY (proposed_by) REFERENCES auth.users(id);
ALTER TABLE "public"."order_receipt_discrepancies" ADD CONSTRAINT "order_receipt_discrepancies_reported_by_fkey" FOREIGN KEY (reported_by) REFERENCES auth.users(id);
ALTER TABLE "public"."order_receipt_discrepancies" ADD CONSTRAINT "order_receipt_discrepancies_resolved_by_fkey" FOREIGN KEY (resolved_by) REFERENCES auth.users(id);
ALTER TABLE "public"."order_resolution_events" ADD CONSTRAINT "order_resolution_events_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
ALTER TABLE "public"."order_resolution_events" ADD CONSTRAINT "order_resolution_events_order_id_fkey" FOREIGN KEY (order_id) REFERENCES wholesale_orders(id);
ALTER TABLE "public"."pharmacies" ADD CONSTRAINT "pharmacies_owner_id_fkey" FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE "public"."pharmacies" ADD CONSTRAINT "pharmacies_plan_id_fkey" FOREIGN KEY (plan_id) REFERENCES subscription_plans(id) ON DELETE SET NULL;
ALTER TABLE "public"."pharmacy_access_roles" ADD CONSTRAINT "pharmacy_access_roles_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."pharmacy_invites" ADD CONSTRAINT "pharmacy_invites_access_role_id_fkey" FOREIGN KEY (access_role_id) REFERENCES pharmacy_access_roles(id);
ALTER TABLE "public"."pharmacy_invites" ADD CONSTRAINT "pharmacy_invites_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE "public"."pharmacy_invites" ADD CONSTRAINT "pharmacy_invites_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."pharmacy_memberships" ADD CONSTRAINT "pharmacy_memberships_access_role_id_fkey" FOREIGN KEY (access_role_id) REFERENCES pharmacy_access_roles(id);
ALTER TABLE "public"."pharmacy_memberships" ADD CONSTRAINT "pharmacy_memberships_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE "public"."pharmacy_memberships" ADD CONSTRAINT "pharmacy_memberships_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."pharmacy_memberships" ADD CONSTRAINT "pharmacy_memberships_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE "public"."prescriptions" ADD CONSTRAINT "prescriptions_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE "public"."prescriptions" ADD CONSTRAINT "prescriptions_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."prescriptions" ADD CONSTRAINT "prescriptions_sale_id_fkey" FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE SET NULL;
ALTER TABLE "public"."products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL;
ALTER TABLE "public"."products" ADD CONSTRAINT "products_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."products" ADD CONSTRAINT "products_supplier_id_fkey" FOREIGN KEY (supplier_id) REFERENCES suppliers(id);
ALTER TABLE "public"."profiles" ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE "public"."purchase_order_items" ADD CONSTRAINT "purchase_order_items_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT;
ALTER TABLE "public"."purchase_order_items" ADD CONSTRAINT "purchase_order_items_purchase_order_id_fkey" FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id) ON DELETE CASCADE;
ALTER TABLE "public"."purchase_orders" ADD CONSTRAINT "purchase_orders_created_by_fkey" FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE "public"."purchase_orders" ADD CONSTRAINT "purchase_orders_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."purchase_orders" ADD CONSTRAINT "purchase_orders_supplier_id_fkey" FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE RESTRICT;
ALTER TABLE "public"."restock_order_requests" ADD CONSTRAINT "restock_order_requests_order_id_fkey" FOREIGN KEY (order_id) REFERENCES wholesale_orders(id);
ALTER TABLE "public"."restock_order_requests" ADD CONSTRAINT "restock_order_requests_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE "public"."sale_items" ADD CONSTRAINT "sale_items_batch_id_fkey" FOREIGN KEY (batch_id) REFERENCES inventory_batches(id) ON DELETE SET NULL;
ALTER TABLE "public"."sale_items" ADD CONSTRAINT "sale_items_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT;
ALTER TABLE "public"."sale_items" ADD CONSTRAINT "sale_items_sale_id_fkey" FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE;
ALTER TABLE "public"."sale_payments" ADD CONSTRAINT "sale_payments_sale_id_fkey" FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE;
ALTER TABLE "public"."sales" ADD CONSTRAINT "sales_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE "public"."sales" ADD CONSTRAINT "sales_cashier_id_fkey" FOREIGN KEY (cashier_id) REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE "public"."sales" ADD CONSTRAINT "sales_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL;
ALTER TABLE "public"."sales" ADD CONSTRAINT "sales_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."sales" ADD CONSTRAINT "sales_shift_id_fkey" FOREIGN KEY (shift_id) REFERENCES employee_shifts(id) ON DELETE SET NULL;
ALTER TABLE "public"."sales_targets" ADD CONSTRAINT "sales_targets_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id);
ALTER TABLE "public"."sales_targets" ADD CONSTRAINT "sales_targets_created_by_fkey" FOREIGN KEY (created_by) REFERENCES profiles(id);
ALTER TABLE "public"."sales_targets" ADD CONSTRAINT "sales_targets_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES profiles(id);
ALTER TABLE "public"."sales_targets" ADD CONSTRAINT "sales_targets_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id);
ALTER TABLE "public"."shift_cash_movements" ADD CONSTRAINT "shift_cash_movements_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_cash_movements" ADD CONSTRAINT "shift_cash_movements_shift_id_fkey" FOREIGN KEY (shift_id) REFERENCES employee_shifts(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_declarations" ADD CONSTRAINT "shift_declarations_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id);
ALTER TABLE "public"."shift_declarations" ADD CONSTRAINT "shift_declarations_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id);
ALTER TABLE "public"."shift_declarations" ADD CONSTRAINT "shift_declarations_shift_id_fkey" FOREIGN KEY (shift_id) REFERENCES employee_shifts(id);
ALTER TABLE "public"."shift_declarations" ADD CONSTRAINT "shift_declarations_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE "public"."shift_events" ADD CONSTRAINT "shift_events_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_events" ADD CONSTRAINT "shift_events_shift_id_fkey" FOREIGN KEY (shift_id) REFERENCES employee_shifts(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_push_subscriptions" ADD CONSTRAINT "shift_push_subscriptions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_reconciliation_audit" ADD CONSTRAINT "shift_reconciliation_audit_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
ALTER TABLE "public"."shift_reconciliation_audit" ADD CONSTRAINT "shift_reconciliation_audit_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id);
ALTER TABLE "public"."shift_reconciliation_audit" ADD CONSTRAINT "shift_reconciliation_audit_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id);
ALTER TABLE "public"."shift_reconciliation_audit" ADD CONSTRAINT "shift_reconciliation_audit_shift_id_fkey" FOREIGN KEY (shift_id) REFERENCES employee_shifts(id);
ALTER TABLE "public"."shift_reconciliations" ADD CONSTRAINT "shift_reconciliations_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id);
ALTER TABLE "public"."shift_reconciliations" ADD CONSTRAINT "shift_reconciliations_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id);
ALTER TABLE "public"."shift_reconciliations" ADD CONSTRAINT "shift_reconciliations_reviewed_by_fkey" FOREIGN KEY (reviewed_by) REFERENCES auth.users(id);
ALTER TABLE "public"."shift_reconciliations" ADD CONSTRAINT "shift_reconciliations_shift_id_fkey" FOREIGN KEY (shift_id) REFERENCES shift_declarations(shift_id);
ALTER TABLE "public"."shift_report_deliveries" ADD CONSTRAINT "shift_report_deliveries_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id);
ALTER TABLE "public"."shift_report_deliveries" ADD CONSTRAINT "shift_report_deliveries_shift_id_fkey" FOREIGN KEY (shift_id) REFERENCES employee_shifts(id);
ALTER TABLE "public"."shift_sales_reports" ADD CONSTRAINT "shift_sales_reports_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id);
ALTER TABLE "public"."shift_sales_reports" ADD CONSTRAINT "shift_sales_reports_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id);
ALTER TABLE "public"."shift_sales_reports" ADD CONSTRAINT "shift_sales_reports_shift_id_fkey" FOREIGN KEY (shift_id) REFERENCES employee_shifts(id);
ALTER TABLE "public"."shift_schedule_events" ADD CONSTRAINT "shift_schedule_events_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES profiles(id);
ALTER TABLE "public"."shift_schedule_events" ADD CONSTRAINT "shift_schedule_events_occurrence_id_fkey" FOREIGN KEY (occurrence_id) REFERENCES shift_schedule_occurrences(id) ON DELETE SET NULL;
ALTER TABLE "public"."shift_schedule_events" ADD CONSTRAINT "shift_schedule_events_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_schedule_events" ADD CONSTRAINT "shift_schedule_events_schedule_id_fkey" FOREIGN KEY (schedule_id) REFERENCES shift_schedules(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_schedule_occurrences" ADD CONSTRAINT "shift_schedule_occurrences_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_schedule_occurrences" ADD CONSTRAINT "shift_schedule_occurrences_deleted_by_fkey" FOREIGN KEY (deleted_by) REFERENCES profiles(id);
ALTER TABLE "public"."shift_schedule_occurrences" ADD CONSTRAINT "shift_schedule_occurrences_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_schedule_occurrences" ADD CONSTRAINT "shift_schedule_occurrences_schedule_id_fkey" FOREIGN KEY (schedule_id) REFERENCES shift_schedules(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_schedule_occurrences" ADD CONSTRAINT "shift_schedule_occurrences_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_schedule_reminders" ADD CONSTRAINT "shift_schedule_reminders_notification_id_fkey" FOREIGN KEY (notification_id) REFERENCES notifications(id) ON DELETE SET NULL;
ALTER TABLE "public"."shift_schedule_reminders" ADD CONSTRAINT "shift_schedule_reminders_occurrence_id_fkey" FOREIGN KEY (occurrence_id) REFERENCES shift_schedule_occurrences(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_schedule_reminders" ADD CONSTRAINT "shift_schedule_reminders_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_schedule_reminders" ADD CONSTRAINT "shift_schedule_reminders_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_schedule_requests" ADD CONSTRAINT "shift_schedule_requests_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_schedule_requests" ADD CONSTRAINT "shift_schedule_requests_result_occurrence_id_fkey" FOREIGN KEY (result_occurrence_id) REFERENCES shift_schedule_occurrences(id) ON DELETE SET NULL;
ALTER TABLE "public"."shift_schedule_requests" ADD CONSTRAINT "shift_schedule_requests_result_schedule_id_fkey" FOREIGN KEY (result_schedule_id) REFERENCES shift_schedules(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_schedules" ADD CONSTRAINT "shift_schedules_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_schedules" ADD CONSTRAINT "shift_schedules_created_by_fkey" FOREIGN KEY (created_by) REFERENCES profiles(id);
ALTER TABLE "public"."shift_schedules" ADD CONSTRAINT "shift_schedules_deleted_by_fkey" FOREIGN KEY (deleted_by) REFERENCES profiles(id);
ALTER TABLE "public"."shift_schedules" ADD CONSTRAINT "shift_schedules_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_schedules" ADD CONSTRAINT "shift_schedules_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE "public"."shift_start_deliveries" ADD CONSTRAINT "shift_start_deliveries_reminder_id_fkey" FOREIGN KEY (reminder_id) REFERENCES shift_schedule_reminders(id) ON DELETE CASCADE;
ALTER TABLE "public"."stock_alerts" ADD CONSTRAINT "stock_alerts_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."stock_alerts" ADD CONSTRAINT "stock_alerts_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
ALTER TABLE "public"."stock_movements" ADD CONSTRAINT "stock_movements_batch_id_fkey" FOREIGN KEY (batch_id) REFERENCES inventory_batches(id) ON DELETE SET NULL;
ALTER TABLE "public"."stock_movements" ADD CONSTRAINT "stock_movements_created_by_fkey" FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE "public"."stock_movements" ADD CONSTRAINT "stock_movements_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."stock_movements" ADD CONSTRAINT "stock_movements_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
ALTER TABLE "public"."stock_receipt_discrepancies" ADD CONSTRAINT "stock_receipt_discrepancies_reported_by_fkey" FOREIGN KEY (reported_by) REFERENCES auth.users(id);
ALTER TABLE "public"."stock_receipt_discrepancies" ADD CONSTRAINT "stock_receipt_discrepancies_resolved_by_fkey" FOREIGN KEY (resolved_by) REFERENCES auth.users(id);
ALTER TABLE "public"."stock_receipt_discrepancies" ADD CONSTRAINT "stock_receipt_discrepancies_transfer_id_fkey" FOREIGN KEY (transfer_id) REFERENCES stock_transfers(id);
ALTER TABLE "afyadawa_private"."stock_request_keys" ADD CONSTRAINT "stock_request_keys_transfer_id_fkey" FOREIGN KEY (transfer_id) REFERENCES stock_transfers(id);
ALTER TABLE "afyadawa_private"."stock_request_keys" ADD CONSTRAINT "stock_request_keys_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE "public"."stock_transfer_batches" ADD CONSTRAINT "stock_transfer_batches_item_id_fkey" FOREIGN KEY (item_id) REFERENCES stock_transfer_items(id) ON DELETE CASCADE;
ALTER TABLE "public"."stock_transfer_batches" ADD CONSTRAINT "stock_transfer_batches_source_batch_id_fkey" FOREIGN KEY (source_batch_id) REFERENCES inventory_batches(id) ON DELETE SET NULL;
ALTER TABLE "public"."stock_transfer_events" ADD CONSTRAINT "stock_transfer_events_transfer_id_fkey" FOREIGN KEY (transfer_id) REFERENCES stock_transfers(id) ON DELETE CASCADE;
ALTER TABLE "public"."stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT;
ALTER TABLE "public"."stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_transfer_id_fkey" FOREIGN KEY (transfer_id) REFERENCES stock_transfers(id) ON DELETE CASCADE;
ALTER TABLE "public"."stock_transfers" ADD CONSTRAINT "stock_transfers_from_branch_id_fkey" FOREIGN KEY (from_branch_id) REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE "public"."stock_transfers" ADD CONSTRAINT "stock_transfers_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."stock_transfers" ADD CONSTRAINT "stock_transfers_to_branch_id_fkey" FOREIGN KEY (to_branch_id) REFERENCES branches(id) ON DELETE RESTRICT;
ALTER TABLE "public"."subscription_payments" ADD CONSTRAINT "subscription_payments_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."subscription_payments" ADD CONSTRAINT "subscription_payments_plan_id_fkey" FOREIGN KEY (plan_id) REFERENCES subscription_plans(id) ON DELETE SET NULL;
ALTER TABLE "public"."suppliers" ADD CONSTRAINT "suppliers_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."support_tickets" ADD CONSTRAINT "support_tickets_assigned_to_fkey" FOREIGN KEY (assigned_to) REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE "public"."support_tickets" ADD CONSTRAINT "support_tickets_created_by_fkey" FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE "public"."support_tickets" ADD CONSTRAINT "support_tickets_pharmacy_id_fkey" FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE "afyadawa_private"."wholesale_cost_snapshots" ADD CONSTRAINT "wholesale_cost_snapshots_item_id_fkey" FOREIGN KEY (item_id) REFERENCES wholesale_order_items(id) ON DELETE CASCADE;
ALTER TABLE "public"."wholesale_messages" ADD CONSTRAINT "wholesale_messages_buyer_pharmacy_id_fkey" FOREIGN KEY (buyer_pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."wholesale_messages" ADD CONSTRAINT "wholesale_messages_supplier_id_fkey" FOREIGN KEY (supplier_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."wholesale_order_allocations" ADD CONSTRAINT "wholesale_order_allocations_item_id_fkey" FOREIGN KEY (item_id) REFERENCES wholesale_order_items(id) ON DELETE CASCADE;
ALTER TABLE "public"."wholesale_order_allocations" ADD CONSTRAINT "wholesale_order_allocations_order_id_fkey" FOREIGN KEY (order_id) REFERENCES wholesale_orders(id) ON DELETE CASCADE;
ALTER TABLE "public"."wholesale_order_events" ADD CONSTRAINT "wholesale_order_events_order_id_fkey" FOREIGN KEY (order_id) REFERENCES wholesale_orders(id) ON DELETE CASCADE;
ALTER TABLE "public"."wholesale_order_items" ADD CONSTRAINT "wholesale_order_items_order_id_fkey" FOREIGN KEY (order_id) REFERENCES wholesale_orders(id) ON DELETE CASCADE;
ALTER TABLE "public"."wholesale_order_items" ADD CONSTRAINT "wholesale_order_items_supplier_product_id_fkey" FOREIGN KEY (supplier_product_id) REFERENCES products(id) ON DELETE SET NULL;
ALTER TABLE "public"."wholesale_order_reads" ADD CONSTRAINT "wholesale_order_reads_order_id_fkey" FOREIGN KEY (order_id) REFERENCES wholesale_orders(id) ON DELETE CASCADE;
ALTER TABLE "public"."wholesale_order_reads" ADD CONSTRAINT "wholesale_order_reads_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE "public"."wholesale_orders" ADD CONSTRAINT "wholesale_orders_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE "public"."wholesale_orders" ADD CONSTRAINT "wholesale_orders_buyer_pharmacy_id_fkey" FOREIGN KEY (buyer_pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
ALTER TABLE "public"."wholesale_orders" ADD CONSTRAINT "wholesale_orders_supplier_id_fkey" FOREIGN KEY (supplier_id) REFERENCES pharmacies(id) ON DELETE CASCADE;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_7f0fbbbefde74be2ae5d(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE uid uuid:=auth.uid(); r jsonb; mine jsonb; rules jsonb;
BEGIN
 IF uid IS NULL OR NOT (user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()) THEN RAISE EXCEPTION 'Business access denied'; END IF;
 IF _branch IS NOT NULL AND (NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy) OR NOT can_access_branch(_pharmacy,_branch)) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
 rules:=shift_rules(_pharmacy);
 SELECT jsonb_build_object('id',s.id,'pharmacy_id',s.pharmacy_id,'branch_id',s.branch_id,'user_id',s.user_id,'status',s.status,'started_at',s.started_at,'ended_at',s.ended_at,'scheduled_minutes',s.scheduled_minutes,'extended_minutes',s.extended_minutes,'break_seconds',s.break_seconds,'break_started_at',s.break_started_at,'handover_to',s.handover_to,'handover_from_shift',s.handover_from_shift,'accepted_at',s.accepted_at,'note',null) INTO mine FROM employee_shifts s WHERE s.user_id=uid AND s.pharmacy_id=_pharmacy AND s.ended_at IS NULL
 ;
 WITH visible AS (
  SELECT s.* FROM employee_shifts s WHERE s.pharmacy_id=_pharmacy AND (_branch IS NULL OR s.branch_id=_branch)
  AND (has_business_permission(_pharmacy,s.branch_id,'shifts.view') OR (s.user_id=uid AND s.branch_id IS NULL))
  AND (s.user_id=uid OR s.handover_to=uid OR is_pharmacy_owner(_pharmacy) OR is_platform_admin() OR has_business_permission(_pharmacy,s.branch_id,'shifts.manage'))
  ORDER BY (s.ended_at IS NULL) DESC,s.started_at DESC LIMIT 500
 ) SELECT coalesce(jsonb_agg(to_jsonb(s)||jsonb_build_object(
   'employee_name',pr.full_name,'avatar_url',pr.avatar_url,'employee_role',coalesce(m.job_title,m.role::text,CASE WHEN p.owner_id=s.user_id THEN 'Business owner' END),
   'branch_name',b.name,'handover_name',hp.full_name,
   'first_transaction',a.first_at,'last_transaction',a.last_at,'sales_count',coalesce(a.n,0),'net_sales',coalesce(a.net,0),
   'daily_sales',coalesce(a.daily,'[]'::jsonb),
   'last_activity_at',greatest(s.last_activity_at,a.last_at,e.last_at),
   'requires_review',nullif(trim(pr.full_name),'') IS NULL OR coalesce(s.review_status,'none') IN ('pending','flagged','explanation_requested') OR
     (coalesce(s.review_status,'none')<>'approved' AND (coalesce(s.ended_at,now())-s.started_at>make_interval(hours=>(rules->>'forgotten_hours')::int)
       OR extract(epoch from(coalesce(s.ended_at,now())-s.started_at))-s.break_seconds-
        CASE WHEN s.break_started_at IS NULL THEN 0 ELSE extract(epoch from(coalesce(s.ended_at,now())-s.break_started_at)) END >=
        (s.scheduled_minutes+s.extended_minutes+(rules->>'manager_review_minutes')::int)*60)),
   'events',(SELECT coalesce(jsonb_agg(jsonb_build_object('action',x.action,'at',x.created_at,'note',x.note,'details',x.details) ORDER BY x.created_at),'[]'::jsonb) FROM shift_events x WHERE x.shift_id=s.id)
  ) ORDER BY (s.ended_at IS NULL) DESC,s.started_at DESC),'[]'::jsonb) INTO r
 FROM visible s JOIN pharmacies p ON p.id=s.pharmacy_id LEFT JOIN profiles pr ON pr.id=s.user_id
 LEFT JOIN profiles hp ON hp.id=s.handover_to LEFT JOIN branches b ON b.id=s.branch_id
 LEFT JOIN pharmacy_memberships m ON m.pharmacy_id=s.pharmacy_id AND m.user_id=s.user_id
 LEFT JOIN LATERAL (SELECT min(z.first_at) first_at,max(z.last_at) last_at,sum(z.n) n,sum(z.net) net,
  jsonb_agg(jsonb_build_object('day',z.sale_day,'transactions',z.n,'net',z.net) ORDER BY z.sale_day) daily FROM
   (SELECT (created_at AT TIME ZONE (rules->>'timezone'))::date AS sale_day,min(created_at) first_at,max(created_at) last_at,count(*) n,sum(total) net
    FROM sales WHERE shift_id=s.id AND pharmacy_id=_pharmacy GROUP BY 1) z) a ON true
 LEFT JOIN LATERAL (SELECT max(created_at) last_at FROM shift_events WHERE shift_id=s.id AND action NOT IN ('reminder','activity')) e ON true;
 RETURN jsonb_build_object('server_time',clock_timestamp(),'mine',mine,'shifts',r,'rules',rules,
 'scope_warning',CASE WHEN mine->>'branch_id' IS NOT NULL AND NOT can_access_branch(_pharmacy,(mine->>'branch_id')::uuid) THEN 'Your active shift belongs to a branch outside your current assignment. Ask the owner to review it.' END,'owner',is_pharmacy_owner(_pharmacy),'can_manage',is_pharmacy_owner(_pharmacy) OR has_business_permission(_pharmacy,_branch,'shifts.manage'),
 'branches',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'is_active',b.is_active)),'[]'::jsonb) FROM branches b WHERE pharmacy_id=_pharmacy AND (_branch IS NULL OR b.id=_branch) AND can_access_branch(_pharmacy,b.id)),
 'email_history',(SELECT '[]'::jsonb));
END $function$
;
CREATE OR REPLACE FUNCTION afyadawa_private.attendance_snapshot_base(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_7f0fbbbefde74be2ae5d($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_51aff7453eb7401f8c56(_shift uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT jsonb_build_object('shift_id',s.id,'started_at',s.started_at,'ended_at',s.ended_at,
 'summary',(SELECT jsonb_build_object('transactions',count(*),'net',coalesce(sum(t.total-t.tax),0),'tax',coalesce(sum(t.tax),0),'discounts',coalesce(sum(t.discount),0)) FROM sales t WHERE t.shift_id=s.id AND t.pharmacy_id=s.pharmacy_id AND t.payment_status IN ('paid','completed')),
 'products',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.name) FROM (
  SELECT i.product_id,coalesce(i.report_product_name,p.name,'Historical product') name,
   sum(i.quantity) quantity,sum(i.total_price) sales_before_invoice_discount
  FROM sale_items i JOIN sales t ON t.id=i.sale_id LEFT JOIN products p ON p.id=i.product_id AND p.pharmacy_id=s.pharmacy_id
  WHERE t.shift_id=s.id AND t.pharmacy_id=s.pharmacy_id AND t.payment_status IN ('paid','completed')
  GROUP BY i.product_id,coalesce(i.report_product_name,p.name,'Historical product')
 ) r),'[]'),
 'payments',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.method) FROM (
  SELECT p.payment_method method,count(DISTINCT t.id) transactions,sum(p.amount) amount
  FROM sale_payments p JOIN sales t ON t.id=p.sale_id WHERE t.shift_id=s.id AND t.pharmacy_id=s.pharmacy_id AND t.payment_status IN ('paid','completed') GROUP BY p.payment_method
 ) r),'[]')) FROM employee_shifts s WHERE s.id=_shift AND s.ended_at IS NOT NULL
$function$
;
CREATE OR REPLACE FUNCTION afyadawa_private.build_shift_sales_report(_shift uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_51aff7453eb7401f8c56($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_dfe10b6b339311549aab(_buyer uuid, _supplier uuid, _side text, _write boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 select coalesce(auth.uid() is not null and _buyer<>_supplier and _side in ('buyer','supplier')
 and exists(select 1 from public.pharmacies where id=_buyer) and exists(select 1 from public.pharmacies where id=_supplier)
 and public.has_business_permission(case when _side='buyer' then _buyer else _supplier end,null,case when _write then 'procurement.manage' else 'procurement.view' end,_write)
 and (exists(select 1 from public.wholesale_orders where buyer_pharmacy_id=_buyer and supplier_id=_supplier)
 or exists(select 1 from public.wholesale_messages where buyer_pharmacy_id=_buyer and supplier_id=_supplier)
 or _side='buyer' and exists(select 1 from public.pharmacies where id=_supplier and business_type='supplier')),false);
$function$
;
CREATE OR REPLACE FUNCTION afyadawa_private.business_chat_access(_buyer uuid, _supplier uuid, _side text, _write boolean DEFAULT false) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_dfe10b6b339311549aab($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_412b27bf5407f652e9bc(_pharmacy uuid, _branch uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT auth.uid() IS NOT NULL AND (is_pharmacy_owner(_pharmacy) OR is_platform_admin() OR has_business_permission(_pharmacy,_branch,'shifts.manage') OR has_business_permission(_pharmacy,_branch,'shifts.branch') OR (has_business_permission(_pharmacy,_branch,'shifts.view') AND coalesce((afyadawa_private.operation_policy(_pharmacy,auth.uid(),_branch)->>'manager_access')::boolean,false)));
$function$
;
CREATE OR REPLACE FUNCTION afyadawa_private.can_monitor_shifts(_pharmacy uuid, _branch uuid) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_412b27bf5407f652e9bc($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_861a3c6bc76c6b36ab38()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET statement_timeout TO '30s'
 SET "TimeZone" TO 'UTC'
AS $function$
DECLARE t record; columns_json jsonb; rows_text text; tables_json jsonb := '[]';
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Service role required' USING ERRCODE='42501';
  END IF;
  FOR t IN
    SELECT n.nspname, c.relname, c.oid FROM pg_class c
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE c.relkind IN ('r','p') AND NOT c.relispartition
      AND (n.nspname='public' OR n.nspname='storage' AND c.relname IN ('buckets','objects'))
    ORDER BY n.nspname,c.relname
  LOOP
    SELECT jsonb_agg(jsonb_build_object(
      'name',a.attname,
      'type',CASE
        WHEN ty.typnamespace='pg_catalog'::regnamespace THEN format_type(a.atttypid,a.atttypmod)
        WHEN ty.typelem<>0 AND element.typnamespace='pg_catalog'::regnamespace THEN format_type(a.atttypid,a.atttypmod)
        WHEN ty.typelem<>0 THEN 'text[]'
        ELSE 'text' END
    ) ORDER BY a.attnum) INTO columns_json
    FROM pg_attribute a JOIN pg_type ty ON ty.oid=a.atttypid
    LEFT JOIN pg_type element ON element.oid=ty.typelem
    WHERE a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped;
    -- Keep row JSON as text across JavaScript, preserving large integers and numeric precision.
    EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(r)), ''[]''::jsonb)::text FROM %I.%I r',t.nspname,t.relname) INTO rows_text;
    tables_json := tables_json || jsonb_build_array(jsonb_build_object(
      'schema',t.nspname,'name',t.relname,'columns',columns_json,'rows',rows_text,
      'count',jsonb_array_length(rows_text::jsonb),'checksum',md5(rows_text)));
  END LOOP;
  RETURN jsonb_build_object(
    'version',1,'capturedAt',statement_timestamp(),'tables',tables_json,
    'users',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'email',email,
      'created_at',created_at,'updated_at',updated_at,'email_confirmed_at',email_confirmed_at)) FROM auth.users),'[]'),
    'files',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'bucket',bucket_id,'name',name,
      'updatedAt',updated_at,'size',metadata->>'size','contentType',metadata->>'mimetype')) FROM storage.objects),'[]'),
    'definitions',jsonb_build_object(
      'functions',coalesce((SELECT jsonb_agg(jsonb_build_object('name',p.oid::regprocedure::text,'definition',pg_get_functiondef(p.oid)))
        FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','afyadawa_private') AND p.prokind='f'),'[]'),
      'policies',coalesce((SELECT jsonb_agg(to_jsonb(p)) FROM pg_policies p WHERE schemaname IN ('public','storage')),'[]'),
      'constraints',coalesce((SELECT jsonb_agg(jsonb_build_object('table',c.conrelid::regclass::text,'name',c.conname,'definition',pg_get_constraintdef(c.oid)))
        FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname='public'),'[]'),
      'indexes',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM pg_indexes i WHERE schemaname='public'),'[]'),
      'views',coalesce((SELECT jsonb_agg(to_jsonb(v)) FROM pg_views v WHERE schemaname='public'),'[]')));
END;
$function$
;
CREATE OR REPLACE FUNCTION afyadawa_private.cloudhike_mirror_snapshot_core() RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_861a3c6bc76c6b36ab38();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_390a9ff609cea3f0063b(_batch uuid, _physical integer)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 SELECT greatest(0,_physical-coalesce((SELECT sum(quantity)::int FROM afyadawa_private.continuity_reservations WHERE batch_id=_batch),0))
$function$
;
CREATE OR REPLACE FUNCTION afyadawa_private.continuity_batch_available(_batch uuid, _physical integer) RETURNS integer
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer integer;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_390a9ff609cea3f0063b($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_2642263f950537e95f2c(_pharmacy uuid, _user uuid, _branch uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT jsonb_build_object('show_modal',NOT (is_pharmacy_owner(_pharmacy) AND _user=auth.uid()),'require_active',NOT can_reconcile_shift(_pharmacy,_branch),'manager_access',false,'require_opening_cash',true,'require_closing_cash',true,'require_closing_note',false,'allow_overnight',true,'maximum_hours',24,'variance_threshold',0)
 || coalesce(p.settings->'operations'->'shift_defaults','{}')
 || coalesce(p.settings->'operations'->'branch_policies'->_branch::text,'{}')
 || coalesce(p.settings->'operations'->'employee_policies'->_user::text,'{}')
 || coalesce(p.settings->'operations'->'employee_branch_policies'->_user::text->_branch::text,'{}')
 FROM pharmacies p WHERE p.id=_pharmacy;
$function$
;
CREATE OR REPLACE FUNCTION afyadawa_private.operation_policy(_pharmacy uuid, _user uuid, _branch uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_2642263f950537e95f2c($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_09d5cb094f42ff1d4bcd(_order uuid, _side text DEFAULT NULL::text, _write boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 select auth.uid() is not null and exists(select 1 from public.wholesale_orders o where o.id=_order and
 ((_side is null or _side='buyer') and public.can_access_branch(o.buyer_pharmacy_id,o.branch_id) and
 case when _write then public.has_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.receive',true) and public.can_write_pharmacy(o.buyer_pharmacy_id,array['manager','inventory_manager']::public.user_role[])
 else public.has_business_permission(o.buyer_pharmacy_id,o.branch_id,'inventory.view') or public.has_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.view') end
 or (_side is null or _side='supplier') and public.can_access_branch(o.supplier_id,null) and
 public.has_business_permission(o.supplier_id,null,case when _write then 'procurement.manage' else 'procurement.view' end,_write)
 and (not _write or public.can_write_pharmacy(o.supplier_id,array['manager','inventory_manager']::public.user_role[]))));
$function$
;
CREATE OR REPLACE FUNCTION afyadawa_private.order_case_access(_order uuid, _side text DEFAULT NULL::text, _write boolean DEFAULT false) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_09d5cb094f42ff1d4bcd($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_324f731b01a8a066c571(_user uuid, _pharmacy uuid, _branch uuid, _price text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND owner_id=_user)
 OR EXISTS(SELECT 1 FROM pharmacy_memberships m JOIN pharmacy_access_roles r ON r.id=m.access_role_id AND r.pharmacy_id=m.pharmacy_id
 WHERE m.user_id=_user AND m.pharmacy_id=_pharmacy AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive'
 AND CASE WHEN _branch IS NULL THEN m.organization_access AND coalesce(cardinality(m.branch_ids),0)=0 AND m.branch_id IS NULL
 WHEN coalesce(cardinality(m.branch_ids),0)>0 THEN _branch=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN _branch=m.branch_id ELSE true END
 AND CASE WHEN _branch IS NOT NULL AND m.branch_permissions ? _branch::text THEN (m.branch_permissions->(_branch::text)) ?& ARRAY['procurement.view',_price]
 ELSE r.permissions @> ARRAY['procurement.view',_price] END);
$function$
;
CREATE OR REPLACE FUNCTION afyadawa_private.order_recipient(_user uuid, _pharmacy uuid, _branch uuid, _price text) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_324f731b01a8a066c571($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_e1207b36d0c9f842eb10(_pharmacy uuid, _branch uuid, _permission text, _write boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT auth.uid() IS NOT NULL
 AND _permission=ANY(public.business_permission_codes())
 AND NOT ((_permission LIKE 'prescriptions.%') AND EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type='supplier'))
 AND EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy)
 AND (_branch IS NULL OR EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy))
 AND (NOT _write OR public.is_platform_admin() OR public.pharmacy_is_current(_pharmacy))
 AND (public.is_platform_admin() OR public.is_pharmacy_owner(_pharmacy) OR EXISTS(
  SELECT 1 FROM pharmacy_memberships m JOIN pharmacy_access_roles r ON r.id=m.access_role_id AND r.pharmacy_id=m.pharmacy_id
  WHERE m.pharmacy_id=_pharmacy AND m.user_id=auth.uid() AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive'
  AND CASE WHEN _branch IS NULL THEN m.organization_access AND coalesce(cardinality(m.branch_ids),0)=0 AND m.branch_id IS NULL
    WHEN coalesce(cardinality(m.branch_ids),0)>0 THEN _branch=ANY(m.branch_ids)
    WHEN m.branch_id IS NOT NULL THEN _branch=m.branch_id ELSE true END
  AND CASE WHEN _branch IS NOT NULL AND m.branch_permissions ? _branch::text
    THEN (m.branch_permissions->(_branch::text)) ? _permission
    ELSE _permission=ANY(r.permissions) END
 ));
$function$
;
CREATE OR REPLACE FUNCTION afyadawa_private.permission_base(_pharmacy uuid, _branch uuid, _permission text, _write boolean DEFAULT false) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_e1207b36d0c9f842eb10($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_bf1d0fb958c6967618f5(_transfer uuid, _items jsonb, _note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _t stock_transfers; _i record; _b record; _r int; _d int; _left int; _take int; _nb uuid; _short boolean := false; _e jsonb;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM public.stock_transfers WHERE id=_transfer),(SELECT to_branch_id FROM public.stock_transfers WHERE id=_transfer),'inventory.receive',true);
  SELECT * INTO _t FROM stock_transfers WHERE id=_transfer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer not found'; END IF;
  IF NOT public.can_write_pharmacy(_t.pharmacy_id, ARRAY['manager','inventory_manager','pharmacist','cashier','accountant']::user_role[]) OR NOT public.can_access_branch(_t.pharmacy_id, _t.to_branch_id) THEN RAISE EXCEPTION 'Not allowed to receive at this branch'; END IF;
  IF _t.status <> 'in_transit' THEN RAISE EXCEPTION 'This transfer was already received or is not in transit'; END IF;
  FOR _i IN SELECT * FROM stock_transfer_items WHERE transfer_id=_transfer AND coalesce(dispatched_qty,0)>0 LOOP
    SELECT e INTO _e FROM jsonb_array_elements(coalesce(_items,'[]')) e WHERE (e->>'item_id')::uuid=_i.id;
    _r := coalesce((_e->>'received')::int, _i.dispatched_qty);
    _d := coalesce((_e->>'damaged')::int, 0);
    IF _r < 0 OR _d < 0 OR _r + _d > _i.dispatched_qty THEN RAISE EXCEPTION 'Received plus damaged cannot exceed the dispatched quantity'; END IF;
    IF _r + _d < _i.dispatched_qty OR _d > 0 THEN _short := true; END IF;
    UPDATE stock_transfer_items SET received_qty=_r, damaged_qty=_d, note=nullif(trim(_e->>'note'),'') WHERE id=_i.id;
    _left := _r;
    FOR _b IN SELECT * FROM stock_transfer_batches WHERE item_id=_i.id ORDER BY expiry_date, created_at LOOP
      EXIT WHEN _left = 0;
      _take := least(_left, _b.quantity);
      INSERT INTO inventory_batches(pharmacy_id, branch_id, product_id, batch_number, quantity, cost_per_unit, expiry_date, received_date)
      VALUES (_t.pharmacy_id, _t.to_branch_id, _i.product_id, _b.batch_number, _take, _b.cost_per_unit, _b.expiry_date, current_date) RETURNING id INTO _nb;
      INSERT INTO stock_movements(pharmacy_id, product_id, batch_id, movement_type, quantity, reference_id, notes, created_by)
      VALUES (_t.pharmacy_id, _i.product_id, _nb, 'transfer_in', _take, _transfer, 'Transfer '||_t.transfer_number, auth.uid());
      _left := _left - _take;
    END LOOP;
  END LOOP;
  UPDATE stock_transfers SET status=CASE WHEN _short THEN 'partially_received' ELSE 'received' END, received_by=auth.uid(), received_at=now(), receive_note=_note, updated_at=now() WHERE id=_transfer;
  INSERT INTO stock_transfer_events(transfer_id, action, actor_id, note) VALUES (_transfer, CASE WHEN _short THEN 'received_with_discrepancy' ELSE 'received' END, auth.uid(), _note);
  RETURN CASE WHEN _short THEN 'partially_received' ELSE 'received' END;
END $function$
;
CREATE OR REPLACE FUNCTION afyadawa_private.receive_stock_transfer_manifest(_transfer uuid, _items jsonb, _note text DEFAULT NULL::text) RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer text;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_bf1d0fb958c6967618f5($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_c7b33a6a52a76d642077(_order uuid, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Africa/Dar_es_Salaam'
AS $function$
declare o public.wholesale_orders; item record; sp public.products; allocation record; buyer_product uuid; matches uuid[]; batch_id uuid;
begin
  select * into o from public.wholesale_orders where id=_order for update;
  if not found then raise exception 'Order not found'; end if;
  perform public.require_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.receive',true);
  if not public.can_access_branch(o.buyer_pharmacy_id,o.branch_id) or not public.can_write_pharmacy(o.buyer_pharmacy_id,array['manager','inventory_manager']::public.user_role[]) then raise exception 'Authorized receiving-branch procurement access required'; end if;
  if exists(select 1 from public.order_receipt_discrepancies where order_id=_order and resolved_at is null) then raise exception 'Receipt on hold: the source manager must resolve the delivery discrepancy'; end if;
  if o.status='completed' then return; end if;
  if o.status not in ('dispatched','in_transit','delivered') then raise exception 'This order has not been dispatched'; end if;
  perform set_config('app.wholesale_transfer','on',true);
  perform pg_advisory_xact_lock(hashtextextended(o.buyer_pharmacy_id::text||':stock-receipt',0));
  for item in select * from public.wholesale_order_items where order_id=_order order by supplier_product_id loop
    if item.quantity<>(select coalesce(sum(quantity),0) from public.wholesale_order_allocations where item_id=item.id)
      then raise exception 'Dispatched batch quantities do not match the order; contact the source manager'; end if;
    if exists(select 1 from public.wholesale_order_allocations where item_id=item.id and expiry_date<current_date) then raise exception 'Delivery contains expired stock; report a discrepancy before receiving'; end if;
    select * into sp from public.products where id=item.supplier_product_id and pharmacy_id=o.supplier_id;
    if not found then raise exception 'Source product identity is missing'; end if;
    select array_agg(id) into matches from public.products where pharmacy_id=o.buyer_pharmacy_id and lower(name)=lower(sp.name)
      and lower(coalesce(strength,''))=lower(coalesce(sp.strength,'')) and lower(coalesce(dosage_form,''))=lower(coalesce(sp.dosage_form,''))
      and lower(coalesce(unit_of_measurement,''))=lower(coalesce(sp.unit_of_measurement,'')) and lower(coalesce(packaging,''))=lower(coalesce(sp.packaging,''));
    if cardinality(matches)>1 then raise exception 'Multiple receiving products match this medicine and pack; resolve the catalogue identity first'; end if;
    buyer_product:=matches[1];
    if buyer_product is null then
      insert into public.products(pharmacy_id,name,generic_name,dosage_form,strength,cost_price,selling_price,is_prescription_required,image_url,is_active,unit_of_measurement,packaging)
        values(o.buyer_pharmacy_id,sp.name,sp.generic_name,sp.dosage_form,sp.strength,item.unit_price,item.unit_price,coalesce(sp.is_prescription_required,false),sp.image_url,true,sp.unit_of_measurement,sp.packaging) returning id into buyer_product;
    else
      update public.products set cost_price=item.unit_price,image_url=coalesce(image_url,sp.image_url) where id=buyer_product;
    end if;
    for allocation in select * from public.wholesale_order_allocations where item_id=item.id loop
      insert into public.inventory_batches(pharmacy_id,branch_id,product_id,batch_number,quantity,cost_per_unit,expiry_date,received_date)
        values(o.buyer_pharmacy_id,o.branch_id,buyer_product,allocation.batch_number,allocation.quantity,item.unit_price,allocation.expiry_date,current_date) returning id into batch_id;
      insert into public.stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,reference_id,notes,created_by)
        values(o.buyer_pharmacy_id,buyer_product,batch_id,'stock_in',allocation.quantity,_order,'Supplier order '||o.order_number,auth.uid());
    end loop;
  end loop;
  perform set_config('app.order_note',coalesce(_note,''),true);
  update public.wholesale_orders set status='completed' where id=_order;
end $function$
;
CREATE OR REPLACE FUNCTION afyadawa_private.receive_wholesale_manifest(_order uuid, _note text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_c7b33a6a52a76d642077($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_55ecff02f9c73e49ef74(_shift uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s public.employee_shifts; r jsonb; uid uuid := auth.uid();
BEGIN
 SELECT * INTO s FROM public.employee_shifts WHERE id=_shift;
 IF s.id IS NULL THEN RAISE EXCEPTION 'Shift not found'; END IF;
  WITH sl AS (SELECT * FROM public.sales WHERE shift_id = s.id),
  pm AS (SELECT lower(p.payment_method) m, sum(p.amount) a FROM public.sale_payments p JOIN sl ON sl.id = p.sale_id GROUP BY 1),
  cm AS (SELECT kind, sum(amount) a FROM public.shift_cash_movements WHERE shift_id = s.id GROUP BY 1)
  SELECT jsonb_build_object(
    'sales_count', (SELECT count(*) FROM sl),
    'gross', COALESCE((SELECT sum(subtotal) FROM sl), 0),
    'discounts', COALESCE((SELECT sum(COALESCE(discount,0)) FROM sl), 0),
    'net', COALESCE((SELECT sum(total) FROM sl), 0),
    'cash', COALESCE((SELECT sum(a) FROM pm WHERE m = 'cash'), 0),
    'mobile', COALESCE((SELECT sum(a) FROM pm WHERE m IN ('mobile','mobile_money','mpesa','m-pesa','tigopesa','airtel')), 0),
    'card', COALESCE((SELECT sum(a) FROM pm WHERE m = 'card'), 0),
    'bank', COALESCE((SELECT sum(a) FROM pm WHERE m IN ('bank','bank_transfer')), 0),
    'other', COALESCE((SELECT sum(a) FROM pm WHERE m NOT IN ('cash','mobile','mobile_money','mpesa','m-pesa','tigopesa','airtel','card','bank','bank_transfer')), 0),
    'refunds', COALESCE((SELECT a FROM cm WHERE kind = 'refund'), 0),
    'paid_outs', COALESCE((SELECT a FROM cm WHERE kind = 'paid_out'), 0),
    'drops', COALESCE((SELECT a FROM cm WHERE kind = 'drop'), 0),
    'opening_cash', s.opening_cash
  ) INTO r;
  r := r || jsonb_build_object('expected_cash',
     (r->>'opening_cash')::numeric + (r->>'cash')::numeric - (r->>'refunds')::numeric - (r->>'paid_outs')::numeric - (r->>'drops')::numeric);
  RETURN r;
END $function$
;
CREATE OR REPLACE FUNCTION afyadawa_private.recorded_shift_summary(_shift uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_55ecff02f9c73e49ef74($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_6bc9095174ede1e9942a(_pharmacy uuid, _branch uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT can_reconcile_shift(_pharmacy,_branch) AND has_business_permission(_pharmacy,_branch,'reports.view',false);
$function$
;
CREATE OR REPLACE FUNCTION afyadawa_private.report_branch_allowed(_pharmacy uuid, _branch uuid) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_6bc9095174ede1e9942a($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_c191dfd18667d54a29f7(_pharmacy uuid, _configuration jsonb, _revision integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE p pharmacies; key text; v jsonb; pol jsonb;
BEGIN
 PERFORM require_business_permission(_pharmacy,NULL,'settings.manage',true);
 IF NOT (is_pharmacy_owner(_pharmacy) OR is_platform_admin() OR afyadawa_private.permission_base(_pharmacy,NULL,'shifts.settings',true)) THEN RAISE EXCEPTION 'Authorized operational settings manager required'; END IF;
 SELECT * INTO p FROM pharmacies WHERE id=_pharmacy FOR UPDATE;
 IF coalesce((p.settings->'operations'->>'revision')::int,0) IS DISTINCT FROM _revision THEN RAISE EXCEPTION 'Settings changed. Reload before saving'; END IF;
 IF jsonb_typeof(_configuration)<>'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(_configuration) k WHERE k<>ALL(ARRAY['shift_defaults','branch_policies','employee_policies','employee_branch_policies','expiry','batch','proforma','branch_timezones','email_reports','report_recipients','default_theme'])) THEN RAISE EXCEPTION 'Unknown operational setting'; END IF;
 IF _configuration ? 'employee_policies' OR _configuration ? 'employee_branch_policies' THEN PERFORM require_business_permission(_pharmacy,NULL,'staff.permissions',true); END IF;
 FOR pol IN SELECT coalesce(_configuration->'shift_defaults','{}') UNION ALL SELECT value FROM jsonb_each(coalesce(_configuration->'branch_policies','{}')) UNION ALL SELECT value FROM jsonb_each(coalesce(_configuration->'employee_policies','{}')) UNION ALL SELECT b.value FROM jsonb_each(coalesce(_configuration->'employee_branch_policies','{}')) e CROSS JOIN LATERAL jsonb_each(e.value) b LOOP
  IF jsonb_typeof(pol)<>'object' OR EXISTS(SELECT 1 FROM jsonb_each(pol) x WHERE CASE WHEN x.key IN ('show_modal','require_active','manager_access','require_opening_cash','require_closing_cash','require_closing_note','allow_overnight','reconciliation','notify_owner','require_review') THEN jsonb_typeof(x.value)<>'boolean' WHEN x.key='maximum_hours' THEN x.value::text !~ '^[0-9]+$' OR x.value::text::int NOT BETWEEN 1 AND 168 WHEN x.key='variance_threshold' THEN jsonb_typeof(x.value)<>'number' OR x.value::text::numeric<0 ELSE true END) THEN RAISE EXCEPTION 'Invalid shift policy'; END IF;
 END LOOP;
 FOR key IN SELECT jsonb_object_keys(coalesce(_configuration->'branch_policies','{}')) UNION SELECT jsonb_object_keys(coalesce(_configuration->'branch_timezones','{}')) LOOP
  IF NOT EXISTS(SELECT 1 FROM branches WHERE id::text=key AND pharmacy_id=_pharmacy) THEN RAISE EXCEPTION 'Branch belongs to another business'; END IF;
 END LOOP;
 FOR key,v IN SELECT * FROM jsonb_each(coalesce(_configuration->'branch_timezones','{}')) LOOP IF NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=v#>>'{}') THEN RAISE EXCEPTION 'Invalid timezone'; END IF; END LOOP;
 FOR key IN SELECT jsonb_object_keys(coalesce(_configuration->'employee_policies','{}')) UNION SELECT jsonb_object_keys(coalesce(_configuration->'employee_branch_policies','{}')) LOOP
  IF key IS DISTINCT FROM p.owner_id::text AND NOT EXISTS(SELECT 1 FROM pharmacy_memberships WHERE pharmacy_id=_pharmacy AND user_id::text=key AND is_active) THEN RAISE EXCEPTION 'Employee belongs to another business'; END IF;
 END LOOP;
 FOR key IN SELECT b.key FROM jsonb_each(coalesce(_configuration->'employee_branch_policies','{}')) e CROSS JOIN LATERAL jsonb_each(e.value) b LOOP IF NOT EXISTS(SELECT 1 FROM branches WHERE id::text=key AND pharmacy_id=_pharmacy) THEN RAISE EXCEPTION 'Invalid employee branch'; END IF; END LOOP;
 v:=coalesce(_configuration->'expiry','{}');
 IF v<>'{}' AND (jsonb_typeof(v->'enabled')<>'boolean' OR coalesce(v->>'unit','') NOT IN ('days','months','years') OR coalesce(v->>'duration','') !~ '^[0-9]+$' OR (v->>'duration')::int NOT BETWEEN 1 AND 3650) THEN RAISE EXCEPTION 'Invalid expiry suggestion settings'; END IF;
 v:=coalesce(_configuration->'batch','{}');
 IF v<>'{}' AND (jsonb_typeof(v->'enabled')<>'boolean' OR coalesce(v->>'prefix','') !~ '^[A-Z0-9-]{1,20}$' OR coalesce(v->>'format','') NOT IN ('year-sequence','date-sequence') OR coalesce(v->>'start','') !~ '^[0-9]+$' OR (v->>'start')::bigint NOT BETWEEN 1 AND 999999999) THEN RAISE EXCEPTION 'Invalid internal batch settings'; END IF;
 v:=coalesce(_configuration->'proforma','{}');
 IF v<>'{}' AND (coalesce(v->>'validity_days','') !~ '^[0-9]+$' OR (v->>'validity_days')::int NOT BETWEEN 1 AND 365 OR coalesce(v->>'prefix','PRO') !~ '^[A-Z0-9-]{1,20}$' OR length(v::text)>10000) THEN RAISE EXCEPTION 'Invalid proforma settings'; END IF;
 IF jsonb_typeof(coalesce(_configuration->'email_reports','true'))<>'boolean' OR jsonb_typeof(coalesce(_configuration->'report_recipients','[]'))<>'array' THEN RAISE EXCEPTION 'Invalid email preferences'; END IF;
 FOR v IN SELECT * FROM jsonb_array_elements(coalesce(_configuration->'report_recipients','[]')) LOOP IF NOT public.can_receive_business_report(_pharmacy,(v#>>'{}')::uuid) THEN RAISE EXCEPTION 'Unauthorized report recipient'; END IF; END LOOP;
 UPDATE pharmacies SET settings=jsonb_set(coalesce(settings,'{}'),'{operations}',_configuration||jsonb_build_object('revision',_revision+1)),updated_at=now() WHERE id=_pharmacy;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'operational_settings_updated','pharmacies',_pharmacy::text,jsonb_build_object('revision',_revision+1,'before',p.settings->'operations','after',_configuration));
END $function$
;
CREATE OR REPLACE FUNCTION afyadawa_private.save_operational_settings(_pharmacy uuid, _configuration jsonb, _revision integer) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_c191dfd18667d54a29f7($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_20bc95a8829925a8381f(_pharmacy uuid, _branch uuid, _minutes integer, _opening_cash numeric, _drawer text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE uid uuid := auth.uid(); new_id uuid; t timestamptz := now();
BEGIN
 PERFORM public.require_business_permission(_pharmacy,_branch,'shifts.view',true);
  IF _minutes IS NULL OR _minutes NOT BETWEEN 60 AND 960 THEN RAISE EXCEPTION 'Planned shift must be 1 to 16 hours'; END IF;
  IF _branch IS NOT NULL AND NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy AND is_active) THEN RAISE EXCEPTION 'Choose an active branch in this business'; END IF;
  IF _branch IS NULL AND NOT (is_pharmacy_owner(_pharmacy) OR is_platform_admin() OR EXISTS(SELECT 1 FROM pharmacy_memberships WHERE pharmacy_id=_pharmacy AND user_id=uid AND is_active AND employment_status<>'inactive' AND organization_access AND branch_id IS NULL AND coalesce(cardinality(branch_ids),0)=0)) THEN RAISE EXCEPTION 'Select an assigned branch'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(uid::text,0));
  SELECT id INTO new_id FROM employee_shifts WHERE user_id=uid AND ended_at IS NULL AND pharmacy_id=_pharmacy AND branch_id IS NOT DISTINCT FROM _branch;
  IF new_id IS NOT NULL THEN RETURN new_id; END IF;
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT public.user_belongs_to_pharmacy(_pharmacy) THEN RAISE EXCEPTION 'Not a member of this business'; END IF;
  IF NOT public.pharmacy_is_current(_pharmacy) THEN RAISE EXCEPTION 'Account is read-only until payment is confirmed'; END IF;
  IF _branch IS NOT NULL AND NOT public.can_access_branch(_pharmacy, _branch) THEN RAISE EXCEPTION 'No access to this branch'; END IF;
  IF COALESCE(_opening_cash, 0) < 0 THEN RAISE EXCEPTION 'Opening cash cannot be negative'; END IF;
  IF EXISTS (SELECT 1 FROM public.employee_shifts WHERE pharmacy_id = _pharmacy AND handover_to = uid AND accepted_at IS NULL AND status = 'transferred') THEN
    RAISE EXCEPTION 'You have a pending handover — accept it first'; END IF;
  IF _drawer IS NOT NULL AND trim(_drawer) <> '' AND EXISTS (SELECT 1 FROM public.employee_shifts WHERE pharmacy_id = _pharmacy AND ended_at IS NULL AND lower(drawer_label) = lower(trim(_drawer)) AND COALESCE(branch_id::text,'') = COALESCE(_branch::text,'')) THEN
    RAISE EXCEPTION 'That cash drawer is already in use'; END IF;
  BEGIN
    INSERT INTO public.employee_shifts(pharmacy_id, branch_id, user_id, started_at, scheduled_minutes, opening_cash, drawer_label)
    VALUES (_pharmacy, _branch, uid, t, GREATEST(COALESCE(_minutes, 480), 30), COALESCE(_opening_cash, 0), NULLIF(trim(_drawer), ''))
    RETURNING id INTO new_id;
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'You already have an open shift'; END;
  UPDATE public.employee_shifts SET shift_number = 'SH-' || to_char(t, 'YYMMDD') || '-' || upper(substr(new_id::text, 1, 6)) WHERE id = new_id;
  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, minutes, note) VALUES (new_id, _pharmacy, uid, 'start', (SELECT scheduled_minutes FROM employee_shifts WHERE id=new_id), 'Opening cash ' || COALESCE(_opening_cash,0));
  RETURN new_id;
END $function$
;
CREATE OR REPLACE FUNCTION afyadawa_private.start_shift(_pharmacy uuid, _branch uuid, _minutes integer, _opening_cash numeric, _drawer text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_20bc95a8829925a8381f($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_af74c180c0810788d055(_product uuid, _branch uuid, _exclude uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT (coalesce((SELECT sum(quantity) FROM inventory_batches WHERE product_id=_product AND branch_id=_branch AND quantity>0 AND expiry_date>=current_date),0)
   - coalesce((SELECT sum(i.approved_qty) FROM stock_transfer_items i JOIN stock_transfers t ON t.id=i.transfer_id
       WHERE t.status='approved' AND t.from_branch_id=_branch AND i.product_id=_product AND t.id IS DISTINCT FROM _exclude),0))::int
$function$
;
CREATE OR REPLACE FUNCTION afyadawa_private.transfer_available_without_continuity(_product uuid, _branch uuid, _exclude uuid DEFAULT NULL::uuid) RETURNS integer
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer integer;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_af74c180c0810788d055($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_ae8db3d8ac1a790efc93(_job uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ DECLARE j public.delivery_jobs; BEGIN
 IF NOT public.can_manage_delivery(_job) THEN RAISE EXCEPTION 'Delivery access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO j FROM public.delivery_jobs WHERE id=_job FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Delivery not found'; END IF; IF NOT public.is_active_delivery_rider(j.pharmacy_id,auth.uid()) THEN RAISE EXCEPTION 'Only an active delivery rider of this business may accept'; END IF; IF NOT public.pharmacy_has_plan_feature(j.pharmacy_id,'delivery') THEN RAISE EXCEPTION 'Delivery management requires an eligible current plan'; END IF; IF j.assignment_state<>'available' OR j.rider_id IS NOT NULL THEN RAISE EXCEPTION 'Delivery offer already accepted'; END IF; IF public.delivery_workflow_status(j.status)<>'in_process' THEN RAISE EXCEPTION 'Delivery is not available for acceptance'; END IF; UPDATE public.delivery_jobs SET rider_id=auth.uid(),assignment_state='assigned',accepted_at=now(),updated_at=now() WHERE id=_job; INSERT INTO public.delivery_job_events(job_id,status,actor_id,action,previous_status,new_status) VALUES(_job,j.status,auth.uid(),'offer_accepted',j.status,j.status); END $function$
;
CREATE OR REPLACE FUNCTION public.accept_delivery_offer(_job uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_ae8db3d8ac1a790efc93($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_a32331c58910434a9566(_shift uuid, _received numeric, _note text, _minutes integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE uid uuid := auth.uid(); s public.employee_shifts; t timestamptz := now(); new_id uuid;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM employee_shifts WHERE id=_shift),(SELECT branch_id FROM employee_shifts WHERE id=_shift),'shifts.view',true);

  SELECT * INTO s FROM public.employee_shifts WHERE id = _shift FOR UPDATE;
  IF s.id IS NULL OR s.handover_to IS DISTINCT FROM uid THEN RAISE EXCEPTION 'This handover is not addressed to you'; END IF;
  IF s.accepted_at IS NOT NULL THEN SELECT id INTO new_id FROM employee_shifts WHERE handover_from_shift=s.id AND user_id=uid; RETURN new_id; END IF;
  IF s.branch_id IS NULL OR NOT EXISTS(SELECT 1 FROM branches WHERE id=s.branch_id AND pharmacy_id=s.pharmacy_id AND is_active) OR NOT can_access_branch(s.pharmacy_id,s.branch_id) THEN RAISE EXCEPTION 'Handover requires an assigned active branch'; END IF;
  IF _minutes IS NULL OR _minutes NOT BETWEEN 60 AND 960 THEN RAISE EXCEPTION 'Planned shift must be 1 to 16 hours'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(uid::text,0));
  IF NOT public.user_belongs_to_pharmacy(s.pharmacy_id) THEN RAISE EXCEPTION 'Not a member of this business'; END IF;
  IF _received IS NULL OR _received::text IN ('NaN','Infinity','-Infinity') OR _received < 0 OR _received<>round(_received,2) THEN RAISE EXCEPTION 'Enter the cash you received'; END IF;

  BEGIN
    INSERT INTO public.employee_shifts(pharmacy_id, branch_id, user_id, started_at, scheduled_minutes, handover_from_shift, opening_cash, drawer_label)
    VALUES (s.pharmacy_id, s.branch_id, uid, t, GREATEST(COALESCE(_minutes, 480), 30), s.id, _received, s.drawer_label)
    RETURNING id INTO new_id;
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'End your open shift before accepting a handover'; END;
  UPDATE public.employee_shifts SET shift_number = 'SH-' || to_char(t, 'YYMMDD') || '-' || upper(substr(new_id::text, 1, 6)) WHERE id = new_id;
  UPDATE public.employee_shifts SET accepted_at = t, received_cash = _received, received_note = NULLIF(trim(_note), ''),
    review_status = CASE WHEN _received <> COALESCE(handover_cash,0) THEN 'pending' ELSE review_status END, updated_at = t WHERE id = s.id;
  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, note) VALUES (s.id, s.pharmacy_id, uid, 'handover_accepted', 'Received ' || _received || ' of ' || COALESCE(s.handover_cash,0));
  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, minutes, note) VALUES (new_id, s.pharmacy_id, uid, 'start', (SELECT scheduled_minutes FROM employee_shifts WHERE id=new_id), 'From handover, opening cash ' || _received);
  PERFORM public.notify_user(s.user_id, s.pharmacy_id, 'info', 'Handover accepted', 'Your shift handover was accepted.', NULL);
  RETURN new_id;
END $function$
;
CREATE OR REPLACE FUNCTION public.accept_handover(_shift uuid, _received numeric, _note text, _minutes integer) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_a32331c58910434a9566($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_19bcdf9f5f66ed0445a0(_invite_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_inv public.pharmacy_invites%ROWTYPE; v_email text;
BEGIN
 SELECT email INTO v_email FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL;
 IF v_email IS NULL THEN RAISE EXCEPTION 'Please confirm your email address first'; END IF;
 SELECT * INTO v_inv FROM pharmacy_invites WHERE id=_invite_id AND status='pending' AND lower(email)=lower(v_email) FOR UPDATE;
 IF v_inv.id IS NULL THEN RAISE EXCEPTION 'Invitation not found'; END IF;
 IF NOT pharmacy_is_current(v_inv.pharmacy_id) THEN RAISE EXCEPTION 'This pharmacy account is not active'; END IF;
 UPDATE pharmacy_invites SET status='accepted',accepted_at=now() WHERE id=v_inv.id;
 INSERT INTO pharmacy_memberships(pharmacy_id,user_id,branch_id,branch_ids,role,is_active,phone,staff_id,job_title,employment_status,access_role_id,branch_permissions,organization_access)
 VALUES(v_inv.pharmacy_id,auth.uid(),v_inv.branch_id,v_inv.branch_ids,v_inv.role,true,v_inv.phone,v_inv.staff_id,v_inv.job_title,v_inv.employment_status,v_inv.access_role_id,v_inv.branch_permissions,v_inv.organization_access)
 ON CONFLICT(pharmacy_id,user_id) DO UPDATE SET role=excluded.role,branch_id=excluded.branch_id,branch_ids=excluded.branch_ids,is_active=true,phone=excluded.phone,staff_id=excluded.staff_id,job_title=excluded.job_title,employment_status=excluded.employment_status,access_role_id=excluded.access_role_id,branch_permissions=excluded.branch_permissions,organization_access=excluded.organization_access;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id) VALUES(v_inv.pharmacy_id,auth.uid(),'invite_accepted','pharmacy_membership',v_inv.id::text);
 RETURN v_inv.pharmacy_id;
END $function$
;
CREATE OR REPLACE FUNCTION public.accept_invitation(_invite_id uuid) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_19bcdf9f5f66ed0445a0($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_e0d3a838d0a2f296b750(_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Service role required' USING ERRCODE='42501'; END IF;
  DELETE FROM afyadawa_private.cloudhike_change_queue WHERE id=ANY(_ids);
END $function$
;
CREATE OR REPLACE FUNCTION public.ack_cloudhike_mirror(_ids uuid[]) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_e0d3a838d0a2f296b750($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_10408db8a9a588411022()
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ BEGIN UPDATE public.ai_report_lock SET lease_until=now()+interval '10 minutes',updated_at=now() WHERE id=1 AND lease_until<now(); RETURN FOUND; END $function$
;
CREATE OR REPLACE FUNCTION public.acquire_ai_report_lock() RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_10408db8a9a588411022();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_d43c4c18c83745d4c30d(_job uuid, _note text, _lat double precision, _lng double precision)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ DECLARE j public.delivery_jobs; BEGIN
 IF NOT public.can_manage_delivery(_job) THEN RAISE EXCEPTION 'Delivery access denied' USING ERRCODE='42501'; END IF;
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF; SELECT * INTO j FROM public.delivery_jobs WHERE id=_job FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Delivery not found'; END IF; IF NOT coalesce(public.can_write_pharmacy(j.pharmacy_id,ARRAY['manager','pharmacist','cashier','inventory_manager']::public.user_role[]) OR (j.rider_id=auth.uid() AND public.is_active_delivery_rider(j.pharmacy_id,auth.uid()) AND public.pharmacy_has_plan_feature(j.pharmacy_id,'delivery')),false) THEN RAISE EXCEPTION 'You cannot add delivery notes'; END IF; IF coalesce(trim(_note),'')='' OR length(_note)>500 THEN RAISE EXCEPTION 'Write a short update (max 500 characters)'; END IF; PERFORM public.validate_delivery_coordinates(_lat,_lng); INSERT INTO public.delivery_job_events(job_id,status,actor_id,action,previous_status,new_status,lat,lng,note) VALUES(_job,'update',auth.uid(),'note',j.status,j.status,_lat,_lng,trim(_note)); END $function$
;
CREATE OR REPLACE FUNCTION public.add_delivery_note(_job uuid, _note text, _lat double precision, _lng double precision) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_d43c4c18c83745d4c30d($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_b93306f1e1a520ab54e8(_pharmacy uuid, _user uuid, _role user_role, _branch_ids uuid[], _phone text, _job_title text, _employment_status text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE uid uuid := auth.uid(); owner boolean; new_id uuid; b uuid;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,NULL,'staff.invite',true);
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  owner := public.is_pharmacy_owner(_pharmacy) OR public.is_platform_admin() OR public.has_business_permission(_pharmacy,NULL,'staff.roles',true);
  IF NOT owner THEN RAISE EXCEPTION 'Only the owner or a manager can add employees'; END IF;
  IF NOT public.pharmacy_is_current(_pharmacy) AND NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Account is read-only until payment is confirmed'; END IF;
  IF NOT (public.is_pharmacy_owner(_pharmacy) OR public.is_platform_admin()) AND EXISTS(SELECT 1 FROM pharmacy_access_roles r CROSS JOIN LATERAL unnest(r.permissions) p WHERE r.pharmacy_id=_pharmacy AND r.code=_role::text AND NOT public.has_business_permission(_pharmacy,NULL,p)) THEN RAISE EXCEPTION 'Cannot delegate broader permissions'; END IF;
 IF _role NOT IN ('manager','pharmacist','cashier','accountant','inventory_manager','delivery_rider') THEN RAISE EXCEPTION 'That role cannot be given to staff'; END IF;
  IF _role = 'manager' AND NOT owner THEN RAISE EXCEPTION 'Only the owner can add managers'; END IF;
  IF _user = uid THEN RAISE EXCEPTION 'You cannot add yourself'; END IF;
  IF EXISTS (SELECT 1 FROM public.pharmacy_memberships WHERE pharmacy_id = _pharmacy AND user_id = _user) THEN RAISE EXCEPTION 'This person is already on your team'; END IF;
  FOREACH b IN ARRAY COALESCE(_branch_ids, '{}') LOOP
    IF NOT EXISTS (SELECT 1 FROM public.branches WHERE id = b AND pharmacy_id = _pharmacy) THEN RAISE EXCEPTION 'Branch does not belong to this business'; END IF;
  END LOOP;
  INSERT INTO public.pharmacy_memberships(pharmacy_id, user_id, role, branch_id, branch_ids, is_active, phone, job_title, employment_status)
  VALUES (_pharmacy, _user, _role, (_branch_ids)[1], COALESCE(_branch_ids, '{}'), true, NULLIF(trim(_phone),''), NULLIF(trim(_job_title),''), COALESCE(NULLIF(_employment_status,''),'active'))
  RETURNING id INTO new_id;
  INSERT INTO public.audit_logs(pharmacy_id, user_id, action, entity, entity_id, details)
  VALUES (_pharmacy, uid, 'employee_created', 'pharmacy_memberships', new_id::text, jsonb_build_object('role', _role, 'employee', _user));
  RETURN new_id;
END $function$
;
CREATE OR REPLACE FUNCTION public.add_employee_membership(_pharmacy uuid, _user uuid, _role user_role, _branch_ids uuid[], _phone text, _job_title text, _employment_status text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_b93306f1e1a520ab54e8($1,$2,$3,$4,$5,$6,$7);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_805cb6ea74f9af8896c4(_user uuid, _pharmacy uuid, _role user_role, _branches uuid[] DEFAULT '{}'::uuid[], _organization boolean DEFAULT false, _active boolean DEFAULT true, _replacement_owner uuid DEFAULT NULL::uuid, _remove_platform_admin boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE p pharmacies; previous_member jsonb; role_id uuid; old_owner uuid; new_owner uuid; target_name text; retired_invites uuid[];
BEGIN
 IF NOT is_platform_admin() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Platform administrator required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('admin-role-assignment',0));
 IF NOT EXISTS(SELECT 1 FROM auth.users u JOIN profiles pr ON pr.id=u.id WHERE u.id=_user AND u.email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Target account must have a confirmed email'; END IF;
 SELECT * INTO p FROM pharmacies WHERE id=_pharmacy FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Choose an existing business'; END IF;
 IF _role NOT IN ('pharmacy_owner','supplier','manager','pharmacist','cashier','accountant','inventory_manager','delivery_rider') THEN RAISE EXCEPTION 'Choose a business dashboard role'; END IF;
 IF _branches IS NULL OR _organization IS NULL OR _active IS NULL THEN RAISE EXCEPTION 'Explicit branch scope and active status required'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(_branches) b WHERE b IS NULL OR NOT EXISTS(SELECT 1 FROM branches WHERE id=b AND pharmacy_id=p.id AND is_active)) THEN RAISE EXCEPTION 'Every branch must be active and belong to this business'; END IF;
 IF _remove_platform_admin THEN
  IF _user=auth.uid() THEN RAISE EXCEPTION 'You cannot remove your own platform admin access'; END IF;
  IF EXISTS(SELECT 1 FROM user_roles WHERE user_id=_user AND role='super_admin') AND (SELECT count(*) FROM user_roles WHERE role='super_admin')<=1 THEN RAISE EXCEPTION 'The last platform administrator cannot be removed'; END IF;
  DELETE FROM admin_email_allowlist WHERE email IN (SELECT lower(email) FROM auth.users WHERE id=_user);
  DELETE FROM user_roles WHERE user_id=_user AND role='super_admin';
 END IF;
 WITH retired AS (UPDATE pharmacy_invites SET status='revoked' WHERE pharmacy_id=p.id AND status='pending' AND lower(email)=(SELECT lower(email) FROM auth.users WHERE id=_user) RETURNING id) SELECT coalesce(array_agg(id),'{}'::uuid[]) INTO retired_invites FROM retired; old_owner:=p.owner_id;
 SELECT to_jsonb(m) INTO previous_member FROM pharmacy_memberships m WHERE pharmacy_id=p.id AND user_id=_user;
 IF _role IN ('pharmacy_owner','supplier') THEN
  IF (_role='supplier') IS DISTINCT FROM (p.business_type='supplier') THEN RAISE EXCEPTION 'The owner role must match the selected business type'; END IF;
  IF NOT _active THEN RAISE EXCEPTION 'Business ownership cannot be assigned as inactive'; END IF;
  new_owner:=_user;
 ELSE
  IF p.business_type='supplier' AND _role IN ('cashier','pharmacist') THEN RAISE EXCEPTION 'Cashier and pharmacist dashboards require a pharmacy business'; END IF;
  IF p.owner_id=_user THEN
   IF _replacement_owner IS NULL OR _replacement_owner=_user OR NOT EXISTS(SELECT 1 FROM auth.users u JOIN profiles pr ON pr.id=u.id WHERE u.id=_replacement_owner AND u.email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Choose a different confirmed account as replacement business owner'; END IF;
   new_owner:=_replacement_owner;
  END IF;
  IF NOT _organization AND cardinality(_branches)=0 THEN RAISE EXCEPTION 'Select assigned branches or explicitly allow organization-wide access'; END IF;
  SELECT id INTO role_id FROM pharmacy_access_roles WHERE pharmacy_id=p.id AND code=_role::text AND is_default;
  IF role_id IS NULL THEN RAISE EXCEPTION 'Default access profile is missing. Repair business access profiles first'; END IF;
  INSERT INTO pharmacy_memberships(pharmacy_id,user_id,role,access_role_id,branch_ids,branch_id,organization_access,is_active,employment_status,branch_permissions)
  VALUES(p.id,_user,_role,role_id,CASE WHEN _organization THEN '{}'::uuid[] ELSE _branches END,CASE WHEN NOT _organization AND cardinality(_branches)=1 THEN _branches[1] END,_organization,_active,CASE WHEN _active THEN 'active' ELSE 'inactive' END,'{}')
  ON CONFLICT(pharmacy_id,user_id) DO UPDATE SET role=excluded.role,access_role_id=excluded.access_role_id,branch_ids=excluded.branch_ids,branch_id=excluded.branch_id,
   organization_access=excluded.organization_access,is_active=excluded.is_active,employment_status=excluded.employment_status,branch_permissions='{}',access_revision=pharmacy_memberships.access_revision+1;
 END IF;
 IF new_owner IS NOT NULL THEN
  SELECT full_name INTO target_name FROM profiles WHERE id=new_owner;
  UPDATE pharmacies SET owner_id=new_owner,owner_name=coalesce(nullif(trim(target_name),''),'Owner name not provided'),updated_at=now() WHERE id=p.id;
  PERFORM sync_owned_provider_roles(new_owner);
  IF old_owner IS NOT NULL THEN PERFORM sync_owned_provider_roles(old_owner); END IF;
 END IF;
 -- Remove invalid legacy global staff labels without changing other businesses' memberships.
 DELETE FROM user_roles WHERE user_id=_user AND role IN ('manager','pharmacist','cashier','accountant','inventory_manager','delivery_rider');
 PERFORM sync_owned_provider_roles(_user);
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(p.id,auth.uid(),'business_role_assigned','pharmacy_memberships',_user::text,
  jsonb_build_object('role',_role,'previous_owner',old_owner,'new_owner',new_owner,'previous_membership',previous_member,'branches',_branches,'organization_access',_organization,'active',_active,'removed_platform_admin',_remove_platform_admin,'retired_invitations',retired_invites));
END $function$
;
CREATE OR REPLACE FUNCTION public.admin_assign_business_role(_user uuid, _pharmacy uuid, _role user_role, _branches uuid[] DEFAULT '{}'::uuid[], _organization boolean DEFAULT false, _active boolean DEFAULT true, _replacement_owner uuid DEFAULT NULL::uuid, _remove_platform_admin boolean DEFAULT false) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_805cb6ea74f9af8896c4($1,$2,$3,$4,$5,$6,$7,$8);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_8a71866232e76ddb351b(_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF NOT is_platform_admin() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Platform administrator required'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'business_type',p.business_type,
 'owner_id',p.owner_id,'owner_name',pr.full_name,'current_role',CASE WHEN p.owner_id=_user THEN 'owner' ELSE m.role::text END,
 'profile_name',r.name,'branch_ids',coalesce(m.branch_ids,'{}'::uuid[]),'organization_access',coalesce(m.organization_access,false),'active',coalesce(m.is_active,false),
 'branches',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name) ORDER BY b.name),'[]'::jsonb) FROM branches b WHERE b.pharmacy_id=p.id AND b.is_active)) ORDER BY p.name),'[]'::jsonb)
 FROM pharmacies p LEFT JOIN profiles pr ON pr.id=p.owner_id LEFT JOIN pharmacy_memberships m ON m.pharmacy_id=p.id AND m.user_id=_user LEFT JOIN pharmacy_access_roles r ON r.id=m.access_role_id);
END $function$
;
CREATE OR REPLACE FUNCTION public.admin_business_role_context(_user uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_8a71866232e76ddb351b($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_f6a41495290e7507144b(_pharmacy_id uuid, _plan_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_old uuid;
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Administrator access required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.subscription_plans WHERE id = _plan_id AND COALESCE(is_active, true)) THEN RAISE EXCEPTION 'Plan not found'; END IF;
  SELECT plan_id INTO v_old FROM public.pharmacies WHERE id = _pharmacy_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Business not found'; END IF;
  UPDATE public.pharmacies SET plan_id = _plan_id, updated_at = now() WHERE id = _pharmacy_id;
  INSERT INTO public.audit_logs(pharmacy_id, user_id, action, entity, entity_id, details)
  VALUES (_pharmacy_id, auth.uid(), 'plan_changed', 'pharmacies', _pharmacy_id::text, jsonb_build_object('from', v_old, 'to', _plan_id));
END $function$
;
CREATE OR REPLACE FUNCTION public.admin_change_plan(_pharmacy_id uuid, _plan_id uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_f6a41495290e7507144b($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_53123dbd402a8c799f37(_payload jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ DECLARE p uuid; v uuid; t text := CASE WHEN _payload->>'business_type'='supplier' THEN 'supplier' ELSE 'pharmacy' END;
BEGIN IF NOT is_platform_admin() THEN RAISE EXCEPTION 'Administrator access required'; END IF;
SELECT id INTO p FROM subscription_plans WHERE slug=_payload->>'plan_slug' AND is_active IS NOT FALSE;
IF p IS NULL OR trim(coalesce(_payload->>'business_name',''))='' THEN RAISE EXCEPTION 'Business name and plan are required'; END IF;
INSERT INTO pharmacies(name,business_type,owner_name,email,phone,city,address,registration_number,tax_number,plan_id,billing_choice,status)
VALUES(_payload->>'business_name',t,_payload->>'owner_name',_payload->>'email',_payload->>'phone',_payload->>'city',_payload->>'address',_payload->>'registration_number',_payload->>'tax_number',p,'trial','pending') RETURNING id INTO v;
INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id) VALUES(v,auth.uid(),'registration_submitted','pharmacy',v::text);
RETURN v; END $function$
;
CREATE OR REPLACE FUNCTION public.admin_register_business(_payload jsonb) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_53123dbd402a8c799f37($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_459b293eafa45467fbcb(_accounts jsonb, _qr_path text, _instructions text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE a jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT is_platform_admin() THEN RAISE EXCEPTION 'Administrator required'; END IF;
 IF _accounts IS NULL OR jsonb_typeof(_accounts)<>'array' OR jsonb_array_length(_accounts)>10 OR length(coalesce(_instructions,''))>2000 THEN RAISE EXCEPTION 'Invalid payment settings'; END IF;
 FOR a IN SELECT * FROM jsonb_array_elements(_accounts) LOOP
  IF coalesce(a->>'method','') NOT IN ('mpesa','tigopesa','airtel_money','halopesa','bank_transfer') OR length(coalesce(a->>'number','')) NOT BETWEEN 1 AND 150 OR length(coalesce(a->>'name','')) NOT BETWEEN 1 AND 150 OR a - ARRAY['method','number','name'] <> '{}'::jsonb THEN RAISE EXCEPTION 'Invalid payment account'; END IF;
 END LOOP;
 IF (SELECT count(*) FROM jsonb_array_elements(_accounts))<>(SELECT count(distinct entry.value->>'method') FROM jsonb_array_elements(_accounts) AS entry(value)) THEN RAISE EXCEPTION 'Duplicate payment method'; END IF;
 IF coalesce(_qr_path,'')<>'' AND NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='billing-assets' AND name=_qr_path) THEN RAISE EXCEPTION 'Upload a QR image first'; END IF;
 INSERT INTO platform_settings(key,value,description) VALUES('subscription_checkout',jsonb_build_object('accounts',_accounts,'qr_path',coalesce(_qr_path,''),'instructions',coalesce(_instructions,'')),'Owner subscription payment instructions') ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=now();
 INSERT INTO audit_logs(user_id,action,entity,details) VALUES(auth.uid(),'checkout_settings_updated','platform_settings',jsonb_build_object('methods',(SELECT jsonb_agg(entry.value->>'method') FROM jsonb_array_elements(_accounts) AS entry(value))));
END $function$
;
CREATE OR REPLACE FUNCTION public.admin_save_checkout_settings(_accounts jsonb, _qr_path text, _instructions text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_459b293eafa45467fbcb($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_4331b8dd8a275ba4fcc2(_plan uuid, _features jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF auth.uid() IS NULL OR NOT is_platform_admin() THEN RAISE EXCEPTION 'Administrator required'; END IF;
 IF jsonb_typeof(_features)<>'object' OR EXISTS(SELECT 1 FROM jsonb_each(_features) e WHERE e.key<>ALL(ARRAY['shift_manager','employee_reports','analytics','ranking','themes','email','targets','exports']) OR jsonb_typeof(e.value)<>'boolean') THEN RAISE EXCEPTION 'Invalid reporting entitlements'; END IF;
 UPDATE subscription_plans SET report_features=report_features||_features,updated_at=now() WHERE id=_plan;
 IF NOT FOUND THEN RAISE EXCEPTION 'Plan not found'; END IF;
 INSERT INTO audit_logs(user_id,action,entity,entity_id,details) VALUES(auth.uid(),'report_entitlements_updated','subscription_plans',_plan::text,_features);
END $function$
;
CREATE OR REPLACE FUNCTION public.admin_set_report_features(_plan uuid, _features jsonb) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_4331b8dd8a275ba4fcc2($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_88b7fd678b11d091310e(_pharmacy uuid, _plan uuid, _status text, _ends timestamp with time zone, _reason text, _expected jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE p pharmacies; stored_status text; choice text; trial_end timestamptz; paid_end timestamptz; desired jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT is_platform_admin() THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 IF _status IS NULL OR _status NOT IN ('pending','trial','active','expired','suspended','rejected') OR _reason IS NULL OR length(trim(_reason)) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Valid status and administrative reason required'; END IF;
 SELECT * INTO p FROM pharmacies WHERE id=_pharmacy FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Business not found'; END IF;
 IF _plan IS NOT NULL AND NOT EXISTS(SELECT 1 FROM subscription_plans WHERE id=_plan AND is_active IS NOT FALSE) THEN RAISE EXCEPTION 'Choose an active plan'; END IF;
 IF _status IN ('active','trial') AND (_plan IS NULL OR _ends IS NULL OR NOT isfinite(_ends) OR _ends<=clock_timestamp()) THEN RAISE EXCEPTION 'Activation requires a plan and a future end date'; END IF;
 IF _status='expired' AND (_ends IS NULL OR NOT isfinite(_ends) OR _ends>clock_timestamp()) THEN RAISE EXCEPTION 'Expiry requires an end date in the past'; END IF;
 IF _ends IS NOT NULL AND NOT isfinite(_ends) THEN RAISE EXCEPTION 'Choose a finite end date'; END IF;
 stored_status:=CASE WHEN _status='expired' THEN CASE WHEN p.billing_choice='trial' THEN 'trial' ELSE 'active' END ELSE _status END;
 choice:=CASE WHEN _status='active' THEN 'annual' WHEN _status='trial' THEN 'trial' ELSE p.billing_choice END;
 trial_end:=CASE WHEN choice='trial' AND _ends IS NOT NULL THEN _ends ELSE p.trial_ends_at END;
 paid_end:=CASE WHEN choice='annual' AND _ends IS NOT NULL THEN _ends ELSE p.subscription_ends_at END;
 desired:=jsonb_build_object('plan_id',_plan,'status',stored_status,'billing_choice',choice,'trial_ends_at',trial_end,'subscription_ends_at',paid_end);
 IF p.plan_id IS NOT DISTINCT FROM _plan AND p.status::text=stored_status AND p.billing_choice=choice AND p.trial_ends_at IS NOT DISTINCT FROM trial_end AND p.subscription_ends_at IS NOT DISTINCT FROM paid_end THEN RETURN; END IF;
 IF _expected IS NULL OR jsonb_typeof(_expected)<>'object' OR p.plan_id IS DISTINCT FROM (_expected->>'plan_id')::uuid OR p.status::text IS DISTINCT FROM _expected->>'status' OR p.billing_choice IS DISTINCT FROM _expected->>'billing_choice'
 OR p.trial_ends_at IS DISTINCT FROM (_expected->>'trial_ends_at')::timestamptz OR p.subscription_ends_at IS DISTINCT FROM (_expected->>'subscription_ends_at')::timestamptz THEN RAISE EXCEPTION 'Subscription changed. Refresh before saving your changes'; END IF;
 UPDATE pharmacies SET plan_id=_plan,status=stored_status::pharmacy_status,billing_choice=choice,trial_ends_at=trial_end,subscription_ends_at=paid_end,
 approved_at=CASE WHEN _status IN ('active','trial') THEN coalesce(approved_at,clock_timestamp()) ELSE approved_at END,
 approved_by=CASE WHEN _status IN ('active','trial') THEN coalesce(approved_by,auth.uid()) ELSE approved_by END,updated_at=clock_timestamp() WHERE id=p.id;
 IF _status IN ('active','trial') AND p.owner_id IS NOT NULL THEN INSERT INTO user_roles(user_id,role) VALUES(p.owner_id,CASE WHEN p.business_type='supplier' THEN 'supplier'::user_role ELSE 'pharmacy_owner'::user_role END) ON CONFLICT DO NOTHING; END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(p.id,auth.uid(),'admin_subscription_changed','pharmacies',p.id::text,
 jsonb_build_object('reason',trim(_reason),'before',jsonb_build_object('plan_id',p.plan_id,'status',p.status,'billing_choice',p.billing_choice,'trial_ends_at',p.trial_ends_at,'subscription_ends_at',p.subscription_ends_at),'after',desired,'payment_recorded',false));
END $function$
;
CREATE OR REPLACE FUNCTION public.admin_set_subscription(_pharmacy uuid, _plan uuid, _status text, _ends timestamp with time zone, _reason text, _expected jsonb) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_88b7fd678b11d091310e($1,$2,$3,$4,$5,$6);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_e2b2600d1958d8a3035e(_user_id uuid, _role user_role)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE confirmed_email text;
BEGIN
 IF NOT is_platform_admin() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Platform administrator required'; END IF;
 IF _role<>'super_admin' THEN RAISE EXCEPTION 'Choose a business and branches using Assign dashboard role. Global staff labels do not grant business access'; END IF;
 SELECT lower(email) INTO confirmed_email FROM auth.users WHERE id=_user_id AND email_confirmed_at IS NOT NULL;
 IF confirmed_email IS NULL THEN RAISE EXCEPTION 'A confirmed account email is required for platform administrator access'; END IF;
 INSERT INTO admin_email_allowlist(email) VALUES(confirmed_email) ON CONFLICT DO NOTHING;
 INSERT INTO user_roles(user_id,role) VALUES(_user_id,'super_admin') ON CONFLICT DO NOTHING;
 INSERT INTO audit_logs(user_id,action,entity,entity_id,details) VALUES(auth.uid(),'platform_admin_granted','user_roles',_user_id::text,'{}');
END $function$
;
CREATE OR REPLACE FUNCTION public.admin_set_user_role(_user_id uuid, _role user_role) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_e2b2600d1958d8a3035e($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_072d0894bc40522b9882(_shift uuid, _end timestamp with time zone, _reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s employee_shifts; latest timestamptz; after_row jsonb;
BEGIN
 SELECT * INTO s FROM employee_shifts WHERE id=_shift FOR UPDATE;
 IF s.id IS NULL OR NOT is_pharmacy_owner(s.pharmacy_id) THEN RAISE EXCEPTION 'Business owner review required'; END IF;
 PERFORM require_business_permission(s.pharmacy_id,s.branch_id,'shifts.manage',true); IF coalesce(trim(_reason),'')='' THEN RAISE EXCEPTION 'Verified end time and correction reason required'; END IF;
 IF _end IS NULL OR _end<s.started_at OR _end>now() THEN RAISE EXCEPTION 'End time must be between shift start and server time'; END IF;
 IF s.ended_at IS NOT NULL THEN IF s.ended_at=_end AND s.reviewed_by=auth.uid() AND s.review_note=_reason THEN RETURN; END IF; RAISE EXCEPTION 'This shift is already closed. Use the existing review workflow.'; END IF;
 SELECT max(t) INTO latest FROM (
  SELECT max(created_at) t FROM sales WHERE shift_id=s.id
  UNION ALL SELECT max(created_at) FROM shift_events WHERE shift_id=s.id AND action IN ('start','break','resume','extend','extension_approved')
  UNION ALL SELECT s.break_started_at
  UNION ALL SELECT max(created_at) FROM shift_cash_movements WHERE shift_id=s.id
  UNION ALL SELECT max(created_at) FROM stock_movements WHERE pharmacy_id=s.pharmacy_id AND created_by=s.user_id AND created_at>=s.started_at AND (s.branch_id IS NULL OR batch_id IN (SELECT id FROM inventory_batches WHERE branch_id=s.branch_id))
  UNION ALL SELECT max(dispensed_at) FROM prescriptions WHERE pharmacy_id=s.pharmacy_id AND dispensed_by=s.user_id AND dispensed_at>=s.started_at
 ) v;
 IF _end<latest THEN RAISE EXCEPTION 'End time precedes a recorded transaction, break, or shift event'; END IF;
 UPDATE employee_shifts SET ended_at=_end,status='ended',break_seconds=break_seconds+CASE WHEN break_started_at IS NULL THEN 0 ELSE greatest(0,extract(epoch from(_end-break_started_at)))::int END,
 break_started_at=NULL,review_status='approved',review_note=_reason,reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now()
 WHERE id=s.id RETURNING to_jsonb(employee_shifts.*) INTO after_row;
 INSERT INTO shift_events(shift_id,pharmacy_id,actor_id,action,note,details) VALUES(s.id,s.pharmacy_id,auth.uid(),'administrative_close',_reason,jsonb_build_object('original',to_jsonb(s),'corrected',after_row,'reviewer',auth.uid(),'corrected_at',now()));
END $function$
;
CREATE OR REPLACE FUNCTION public.administratively_close_shift(_shift uuid, _end timestamp with time zone, _reason text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_072d0894bc40522b9882($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_e51de8bb7faa60b26e82(_actor_user_id uuid, _pharmacy_id uuid, _branch_id uuid DEFAULT NULL::uuid, _thread_id uuid DEFAULT NULL::uuid, _model text DEFAULT NULL::text, _estimated_tokens integer DEFAULT 0, _feature_slug text DEFAULT 'covlo'::text)
 RETURNS TABLE(audit_id uuid, admitted boolean, reason text, plan_limit integer, tokens_used bigint, tokens_remaining bigint, period_start timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ph public.pharmacies%ROWTYPE;
  v_plan public.subscription_plans%ROWTYPE;
  v_is_admin boolean;
  v_has_plan_feature boolean;
  v_has_permission boolean;
  v_period_start timestamptz := date_trunc('month', now());
  v_used bigint := 0;
  v_limit integer := NULL;
  v_audit_id uuid := NULL;
  v_feature text := COALESCE(NULLIF(trim(_feature_slug), ''), 'covlo');
BEGIN
  IF _actor_user_id IS NULL OR _pharmacy_id IS NULL THEN
    RAISE EXCEPTION 'actor_user_id and pharmacy_id are required';
  END IF;

  IF _estimated_tokens IS NULL OR _estimated_tokens < 0 THEN
    RAISE EXCEPTION 'estimated_tokens must be >= 0';
  END IF;

  -- Serialize concurrent admissions per business
  SELECT * INTO v_ph
  FROM public.pharmacies
  WHERE id = _pharmacy_id
  FOR UPDATE;

  IF v_ph.id IS NULL THEN
    RAISE EXCEPTION 'Business not found';
  END IF;

  IF _branch_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.branches b
    WHERE b.id = _branch_id AND b.pharmacy_id = _pharmacy_id
  ) THEN
    RAISE EXCEPTION 'Branch does not belong to business';
  END IF;

  IF _thread_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.covlo_threads t
    WHERE t.id = _thread_id
      AND t.user_id = _actor_user_id
      AND t.pharmacy_id = _pharmacy_id
      AND t.branch_id IS NOT DISTINCT FROM _branch_id
  ) THEN
    RAISE EXCEPTION 'Conversation thread does not match actor or scope';
  END IF;

  v_is_admin := public.has_role(_actor_user_id, 'super_admin');

  SELECT * INTO v_plan
  FROM public.subscription_plans
  WHERE id = v_ph.plan_id;

  IF NOT v_is_admin THEN
    IF NOT public.pharmacy_is_current(_pharmacy_id) THEN
      RAISE EXCEPTION 'Subscription is not active or trial has expired';
    END IF;

    v_has_plan_feature := CASE v_feature
      WHEN 'covlo' THEN true
      WHEN 'prescription' THEN COALESCE(v_plan.has_prescription_stt_ttt, false)
      WHEN 'forecasting' THEN COALESCE(v_plan.has_advanced_ai_forecasting, false)
      WHEN 'import_ai' THEN COALESCE(v_plan.has_bulk_import_ocr, false)
      ELSE COALESCE(v_plan.has_ai_insights, false)
    END;

    IF NOT v_has_plan_feature THEN
      RAISE EXCEPTION 'Current plan does not include this AI feature';
    END IF;

    v_has_permission := COALESCE(v_ph.owner_id = _actor_user_id,false) OR EXISTS (
      SELECT 1
      FROM public.pharmacy_memberships m
      LEFT JOIN public.pharmacy_access_roles r
        ON r.id = m.access_role_id AND r.pharmacy_id = m.pharmacy_id
      WHERE m.pharmacy_id = _pharmacy_id
        AND m.user_id = _actor_user_id
        AND m.is_active = true
        AND COALESCE(m.employment_status, 'active') <> 'inactive'
        AND CASE
          WHEN _branch_id IS NULL THEN
            m.organization_access AND COALESCE(cardinality(m.branch_ids), 0) = 0 AND m.branch_id IS NULL
          WHEN COALESCE(cardinality(m.branch_ids), 0) > 0 THEN
            _branch_id = ANY(m.branch_ids)
          WHEN m.branch_id IS NOT NULL THEN
            _branch_id = m.branch_id
          ELSE true
        END
        AND (v_feature='covlo' OR CASE
          WHEN _branch_id IS NOT NULL AND m.branch_permissions ? _branch_id::text THEN
            (m.branch_permissions -> (_branch_id::text)) ? 'ai.use'
          ELSE
            'ai.use' = ANY(r.permissions)
        END)
    );

    IF NOT v_has_permission THEN
      RAISE EXCEPTION 'Not authorized for AI access in this business or branch';
    END IF;
  END IF;

  v_limit := v_plan.covlo_monthly_token_limit;

  SELECT COALESCE(SUM(
    CASE WHEN a.status = 'admitted' THEN a.reserved_tokens ELSE a.total_tokens END
  ), 0)
  INTO v_used
  FROM public.covlo_usage_audits a
  WHERE a.pharmacy_id = _pharmacy_id
    AND a.period_start = v_period_start
    AND a.status IN ('admitted', 'completed');

  IF v_limit IS NOT NULL AND (v_used + _estimated_tokens) > v_limit THEN
    RETURN QUERY SELECT
      NULL::uuid,
      false,
      'monthly_quota_exceeded'::text,
      v_limit,
      v_used,
      GREATEST(v_limit - v_used, 0)::bigint,
      v_period_start;
    RETURN;
  END IF;

  INSERT INTO public.covlo_usage_audits (
    actor_user_id,
    pharmacy_id,
    branch_id,
    thread_id,
    feature_slug,
    model,
    reserved_tokens,
    status,
    period_start
  )
  VALUES (
    _actor_user_id,
    _pharmacy_id,
    _branch_id,
    _thread_id,
    v_feature,
    _model,
    _estimated_tokens,
    'admitted',
    v_period_start
  )
  RETURNING id INTO v_audit_id;

  RETURN QUERY SELECT
    v_audit_id,
    true,
    'ok'::text,
    v_limit,
    (v_used + _estimated_tokens)::bigint,
    CASE WHEN v_limit IS NULL THEN NULL::bigint ELSE GREATEST(v_limit - (v_used + _estimated_tokens), 0)::bigint END,
    v_period_start;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.admit_covlo_request(_actor_user_id uuid, _pharmacy_id uuid, _branch_id uuid DEFAULT NULL::uuid, _thread_id uuid DEFAULT NULL::uuid, _model text DEFAULT NULL::text, _estimated_tokens integer DEFAULT 0, _feature_slug text DEFAULT 'covlo'::text) RETURNS TABLE(audit_id uuid, admitted boolean, reason text, plan_limit integer, tokens_used bigint, tokens_remaining bigint, period_start timestamp with time zone)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_e51de8bb7faa60b26e82($1,$2,$3,$4,$5,$6,$7);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_586b3736bea7bb5b91c2(_job uuid, _status text, _lat double precision, _lng double precision, _note text, _signature text, _signed_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ DECLARE j public.delivery_jobs; cur text; nxt text; BEGIN
 IF NOT public.can_manage_delivery(_job) THEN RAISE EXCEPTION 'Delivery access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO j FROM public.delivery_jobs WHERE id=_job FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Delivery not found'; END IF; IF j.rider_id IS DISTINCT FROM auth.uid() OR j.assignment_state<>'assigned' OR NOT public.is_active_delivery_rider(j.pharmacy_id,auth.uid()) THEN RAISE EXCEPTION 'Only the assigned active rider may progress this delivery'; END IF; IF NOT public.pharmacy_has_plan_feature(j.pharmacy_id,'delivery') THEN RAISE EXCEPTION 'Delivery management requires an eligible current plan'; END IF; PERFORM public.validate_delivery_coordinates(_lat,_lng); cur:=public.delivery_workflow_status(j.status); nxt:=CASE cur WHEN 'in_process' THEN 'pickup' WHEN 'pickup' THEN 'in_transit' WHEN 'in_transit' THEN 'arrived' WHEN 'arrived' THEN 'delivered' END; IF nxt IS NULL OR _status IS DISTINCT FROM nxt THEN RAISE EXCEPTION 'Delivery is %; exact next stage is %',j.status,coalesce(nxt,'none'); END IF; IF _status='in_transit' AND j.pickup_arrived_at IS NULL THEN RAISE EXCEPTION 'Record arrival at pickup before confirming collection'; END IF; IF _status='delivered' AND (coalesce(trim(_signed_name),'')='' OR length(_signed_name)>200 OR coalesce(_signature,'') !~ '^data:image/png;base64,[A-Za-z0-9+/]+={0,2}$' OR length(_signature)>400000 OR substring(coalesce(_signature,'') from 23 for 11)<>'iVBORw0KGgo') THEN RAISE EXCEPTION 'The receiver must give a name and valid PNG signature'; END IF; UPDATE public.delivery_jobs SET status=_status,updated_at=now(),pickup_started_at=CASE WHEN _status='pickup' THEN now() ELSE pickup_started_at END,collected_at=CASE WHEN _status='in_transit' THEN now() ELSE collected_at END,destination_arrived_at=CASE WHEN _status='arrived' THEN now() ELSE destination_arrived_at END,delivered_at=CASE WHEN _status='delivered' THEN now() ELSE delivered_at END,signature=CASE WHEN _status='delivered' THEN _signature ELSE signature END,signed_name=CASE WHEN _status='delivered' THEN trim(_signed_name) ELSE signed_name END,rider_lat=coalesce(_lat,rider_lat),rider_lng=coalesce(_lng,rider_lng),rider_seen_at=CASE WHEN _lat IS NOT NULL THEN now() ELSE rider_seen_at END WHERE id=_job; INSERT INTO public.delivery_job_events(job_id,status,actor_id,action,previous_status,new_status,lat,lng,note) VALUES(_job,_status,auth.uid(),CASE _status WHEN 'pickup' THEN 'pickup_started' WHEN 'in_transit' THEN 'collected' WHEN 'arrived' THEN 'destination_arrived' ELSE 'completed' END,j.status,_status,_lat,_lng,nullif(trim(_note),'')); END $function$
;
CREATE OR REPLACE FUNCTION public.advance_delivery_job(_job uuid, _status text, _lat double precision, _lng double precision, _note text, _signature text, _signed_name text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_586b3736bea7bb5b91c2($1,$2,$3,$4,$5,$6,$7);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_f17223536e1275834613(_order uuid, _status text, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare o public.wholesale_orders; next_status text;
begin
 select * into o from public.wholesale_orders where id=_order for update;
 if not found then raise exception 'Order not found or inaccessible' using errcode='42501'; end if;
 perform public.require_business_permission(o.supplier_id,null,'deliveries.manage',true);
 if not public.can_access_branch(o.supplier_id,null) or not public.can_write_pharmacy(o.supplier_id,array['manager','inventory_manager','delivery_rider']::public.user_role[]) then raise exception 'Authorized source delivery access required' using errcode='42501'; end if;
 if _status in ('preparing','dispatched','in_transit','delivered') and o.status=_status then return; end if;
 next_status:=case o.status when 'confirmed' then 'preparing' when 'preparing' then 'dispatched' when 'dispatched' then 'in_transit' when 'in_transit' then 'delivered' end;
 if next_status is null or _status is distinct from next_status then raise exception 'Order is %; next step is %',o.status,coalesce(next_status,'none'); end if;
 perform set_config('app.order_note',left(coalesce(_note,''),1000),true);
 update public.wholesale_orders set status=next_status where id=_order;
end $function$
;
CREATE OR REPLACE FUNCTION public.advance_wholesale_order(_order uuid, _status text, _note text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_f17223536e1275834613($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_ef82c93063bf7695e5c9(_shift uuid, _minutes integer, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s employee_shifts;
BEGIN
 SELECT * INTO s FROM employee_shifts WHERE id=_shift AND ended_at IS NULL FOR UPDATE;
 IF s.id IS NULL OR _minutes NOT BETWEEN 1 AND 720 OR coalesce(trim(_note),'')='' THEN RAISE EXCEPTION 'Active shift, minutes and approval reason required'; END IF;
 PERFORM require_business_permission(s.pharmacy_id,s.branch_id,'shifts.manage',true);
 UPDATE employee_shifts SET extended_minutes=extended_minutes+_minutes,updated_at=now() WHERE id=s.id;
 INSERT INTO shift_events(shift_id,pharmacy_id,actor_id,action,minutes,note) VALUES(s.id,s.pharmacy_id,auth.uid(),'extension_approved',_minutes,_note);
END $function$
;
CREATE OR REPLACE FUNCTION public.approve_shift_extension(_shift uuid, _minutes integer, _note text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_ef82c93063bf7695e5c9($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_831f0cc7c9af8f851b34(_job uuid, _lat double precision DEFAULT NULL::double precision, _lng double precision DEFAULT NULL::double precision)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ DECLARE j public.delivery_jobs; BEGIN
 IF NOT public.can_manage_delivery(_job) THEN RAISE EXCEPTION 'Delivery access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO j FROM public.delivery_jobs WHERE id=_job FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Delivery not found'; END IF; IF j.rider_id IS DISTINCT FROM auth.uid() OR NOT public.is_active_delivery_rider(j.pharmacy_id,auth.uid()) THEN RAISE EXCEPTION 'Only the assigned active rider may arrive at pickup'; END IF; IF NOT public.pharmacy_has_plan_feature(j.pharmacy_id,'delivery') THEN RAISE EXCEPTION 'Delivery management requires an eligible current plan'; END IF; IF j.status<>'pickup' OR j.pickup_arrived_at IS NOT NULL THEN RAISE EXCEPTION 'Start pickup first; pickup arrival may only be recorded once'; END IF; PERFORM public.validate_delivery_coordinates(_lat,_lng); UPDATE public.delivery_jobs SET pickup_arrived_at=now(),updated_at=now() WHERE id=_job; INSERT INTO public.delivery_job_events(job_id,status,actor_id,action,previous_status,new_status,lat,lng) VALUES(_job,j.status,auth.uid(),'pickup_arrived',j.status,j.status,_lat,_lng); END $function$
;
CREATE OR REPLACE FUNCTION public.arrive_delivery_pickup(_job uuid, _lat double precision DEFAULT NULL::double precision, _lng double precision DEFAULT NULL::double precision) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_831f0cc7c9af8f851b34($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_d4f42358088327ef6a72(_id uuid, _action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE d public.business_documents; b uuid; decision jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501'; END IF;
 SELECT * INTO d FROM public.business_documents WHERE id=_id;
 IF d.id IS NULL THEN RETURN jsonb_build_object('allowed',false,'reason','Document unavailable in your assigned business.'); END IF;
 IF d.source_sale_id IS NOT NULL THEN SELECT branch_id INTO b FROM public.sales WHERE id=d.source_sale_id AND pharmacy_id=d.pharmacy_id; END IF;
 IF _action NOT IN('view','edit','export') THEN RAISE EXCEPTION 'Unsupported business document action'; END IF;
 decision:=public.authorize_document_action(d.pharmacy_id,b,_action);
 IF NOT public.has_business_permission(d.pharmacy_id,b,'documents.view') OR NOT public.has_business_permission(d.pharmacy_id,b,'prices.selling') THEN
 RETURN jsonb_build_object('allowed',false,'reason','Document view and selling-price access are required for this business and branch.'); END IF;
 RETURN decision;
END $function$
;
CREATE OR REPLACE FUNCTION public.authorize_business_document_action(_id uuid, _action text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_d4f42358088327ef6a72($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_897a6e4096f971b6881d(_pharmacy uuid, _branch uuid, _action text, _review uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE decision jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501'; END IF;
 decision:=public.document_action_access(_pharmacy,_branch,_action);
 IF _review IS NOT NULL AND NOT EXISTS(SELECT 1 FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() AND pharmacy_id=_pharmacy AND branch_id IS NOT DISTINCT FROM _branch) THEN
 decision:=decision||jsonb_build_object('allowed',false,'reason','Document review does not belong to this account, business and branch.'); END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details)
 VALUES(CASE WHEN public.user_belongs_to_pharmacy(_pharmacy) THEN _pharmacy ELSE NULL END,auth.uid(),'documents.'||left(_action,40),'covlo_document_reviews',_review::text,
 jsonb_build_object('branch_id',_branch,'requested_pharmacy_id',_pharmacy,'authorization_result',CASE WHEN (decision->>'allowed')::boolean THEN 'allowed' ELSE 'denied' END,'failure_reason',decision->>'reason','permission',decision->>'permission'));
 RETURN decision;
END $function$
;
CREATE OR REPLACE FUNCTION public.authorize_document_action(_pharmacy uuid, _branch uuid, _action text, _review uuid DEFAULT NULL::uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_897a6e4096f971b6881d($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_5e594ec731c3f5876fb3(_shift uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s employee_shifts;
BEGIN SELECT * INTO s FROM employee_shifts WHERE id=_shift AND user_id=auth.uid() AND ended_at IS NULL;
 IF s.id IS NULL OR NOT user_belongs_to_pharmacy(s.pharmacy_id) OR (s.branch_id IS NOT NULL AND NOT can_access_branch(s.pharmacy_id,s.branch_id)) THEN RAISE EXCEPTION 'Own assigned open shift required'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',c.id,'full_name',c.name)),'[]'::jsonb) FROM (
 SELECT m.user_id id,coalesce(p.full_name,'Team member') name FROM pharmacy_memberships m JOIN profiles p ON p.id=m.user_id WHERE m.pharmacy_id=s.pharmacy_id AND m.user_id<>auth.uid() AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive'
 AND CASE WHEN cardinality(m.branch_ids)>0 THEN s.branch_id=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN m.branch_id=s.branch_id ELSE true END
 UNION SELECT p.owner_id,coalesce(pr.full_name,'Business owner') FROM pharmacies p JOIN profiles pr ON pr.id=p.owner_id WHERE p.id=s.pharmacy_id AND p.owner_id<>auth.uid()) c);
END $function$
;
CREATE OR REPLACE FUNCTION public.blind_handover_candidates(_shift uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_5e594ec731c3f5876fb3($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_99890b22a9ef19446711(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE result jsonb; pending jsonb;
BEGIN
 result:=shift_snapshot(_pharmacy,_branch);
 SELECT jsonb_build_object('id',s.id,'pharmacy_id',s.pharmacy_id,'branch_id',s.branch_id,'handover_to',s.handover_to,'status',s.status,'accepted_at',s.accepted_at,'ended_at',s.ended_at)
 INTO pending FROM employee_shifts s WHERE s.pharmacy_id=_pharmacy AND s.handover_to=auth.uid() AND s.status='transferred' AND s.accepted_at IS NULL AND can_access_branch(_pharmacy,s.branch_id) ORDER BY s.ended_at DESC LIMIT 1;
 RETURN result||jsonb_build_object('pending_handover',pending);
END $function$
;
CREATE OR REPLACE FUNCTION public.blind_shift_context(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_99890b22a9ef19446711($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_d23b6d03c302f35418a7(_pharmacy uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE m pharmacy_memberships; r pharmacy_access_roles; all_access boolean;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy) THEN RAISE EXCEPTION 'Access denied'; END IF;
 all_access:=public.is_platform_admin() OR public.is_pharmacy_owner(_pharmacy);
 IF all_access THEN RETURN jsonb_build_object('permissions',business_permission_codes(),'branch_permissions','{}'::jsonb,'organization_access',true,'profile_name',CASE WHEN public.is_platform_admin() THEN 'Platform Admin' ELSE 'Owner' END,'revision','owner'); END IF;
 SELECT * INTO m FROM pharmacy_memberships WHERE pharmacy_id=_pharmacy AND user_id=auth.uid() AND is_active AND coalesce(employment_status,'active')<>'inactive';
 IF NOT FOUND THEN RAISE EXCEPTION 'Access denied'; END IF;
 SELECT * INTO r FROM pharmacy_access_roles WHERE id=m.access_role_id AND pharmacy_id=_pharmacy;
 IF NOT FOUND THEN RAISE EXCEPTION 'Access profile unavailable'; END IF;
 RETURN jsonb_build_object('permissions',r.permissions,'branch_permissions',m.branch_permissions,'organization_access',m.organization_access,'profile_id',r.id,'profile_name',r.name,'membership_id',m.id,'revision',m.access_revision::text||':'||r.updated_at::text);
END $function$
;
CREATE OR REPLACE FUNCTION public.business_access_snapshot(_pharmacy uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_d23b6d03c302f35418a7($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_7c71c2dde15a1fec5650(_pharmacy uuid, _client uuid, _active boolean DEFAULT true)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
 perform public.require_business_permission(_pharmacy,null,'procurement.view',false);
 if _client is null then raise exception 'Device session required'; end if;
 delete from afyadawa_private.business_chat_presence where user_id=auth.uid() and seen_at<now()-interval '5 minutes';
 if _active then insert into afyadawa_private.business_chat_presence(user_id,pharmacy_id,client_id) values(auth.uid(),_pharmacy,_client) on conflict(user_id,pharmacy_id,client_id) do update set seen_at=now();
 else delete from afyadawa_private.business_chat_presence where user_id=auth.uid() and pharmacy_id=_pharmacy and client_id=_client; end if;
end $function$
;
CREATE OR REPLACE FUNCTION public.business_chat_heartbeat(_pharmacy uuid, _client uuid, _active boolean DEFAULT true) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_7c71c2dde15a1fec5650($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_1c0a757930f54b8e36a9(_buyer uuid, _supplier uuid, _side text)
 RETURNS SETOF wholesale_messages
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
 if not afyadawa_private.business_chat_access(_buyer,_supplier,_side) then raise exception 'Business-wide procurement viewing permission is required for this conversation' using errcode='42501'; end if;
 return query select m.* from (select * from public.wholesale_messages where buyer_pharmacy_id=_buyer and supplier_id=_supplier order by created_at desc,id desc limit 300) m order by m.created_at,m.id;
end $function$
;
CREATE OR REPLACE FUNCTION public.business_chat_messages(_buyer uuid, _supplier uuid, _side text) RETURNS SETOF wholesale_messages
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_1c0a757930f54b8e36a9($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_16c02369ed009e97a9f1(_pharmacy uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
 perform public.require_business_permission(_pharmacy,null,'procurement.view',false);
 return coalesce((select jsonb_agg(jsonb_build_object('buyerId',p.buyer,'supplierId',p.supplier,'side',case when p.buyer=_pharmacy then 'buyer' else 'supplier' end,'name',ph.name,'last',coalesce(m.body,'Start a conversation about your order'),'at',m.created_at) order by m.created_at desc nulls last)
 from (select buyer_pharmacy_id buyer,supplier_id supplier from public.wholesale_orders where buyer_pharmacy_id=_pharmacy or supplier_id=_pharmacy union select buyer_pharmacy_id,supplier_id from public.wholesale_messages where buyer_pharmacy_id=_pharmacy or supplier_id=_pharmacy) p
 join public.pharmacies ph on ph.id=case when p.buyer=_pharmacy then p.supplier else p.buyer end
 left join lateral(select body,created_at from public.wholesale_messages where buyer_pharmacy_id=p.buyer and supplier_id=p.supplier order by created_at desc,id desc limit 1)m on true
 where afyadawa_private.business_chat_access(p.buyer,p.supplier,case when p.buyer=_pharmacy then 'buyer' else 'supplier' end)),'[]'::jsonb);
end $function$
;
CREATE OR REPLACE FUNCTION public.business_conversations(_pharmacy uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_16c02369ed009e97a9f1($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_b196b96a9f8933b29352(_pharmacy uuid, _day date DEFAULT NULL::date, _branch uuid DEFAULT NULL::uuid, _calendar boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE settings jsonb; history jsonb; config jsonb; next_config jsonb; active_config jsonb; start_at timestamptz; end_at timestamptz; totals jsonb; automatic boolean:=_day IS NULL; steps integer:=0;
BEGIN
 IF auth.uid() IS NULL OR NOT has_business_permission(_pharmacy,_branch,'reports.finance',false) THEN RAISE EXCEPTION 'Business finance access required'; END IF;
 SELECT p.settings INTO settings FROM pharmacies p WHERE p.id=_pharmacy;
 history:=coalesce(settings->'operating_time_history','[]'::jsonb);
 IF jsonb_array_length(history)=0 THEN history:=jsonb_build_array(jsonb_build_object('effective_day','0001-01-01','timezone',coalesce(settings->'shifts'->>'timezone','Africa/Dar_es_Salaam'),'turnover_time',coalesce(settings->'shifts'->>'turnover_time','00:00'))); END IF;
 SELECT value INTO active_config FROM jsonb_array_elements(history) WITH ORDINALITY v(value,n)
 WHERE (((value->>'effective_day')::date+(value->>'turnover_time')::time) AT TIME ZONE (value->>'timezone'))<=now()
 ORDER BY (value->>'effective_day')::date DESC,n DESC LIMIT 1;
 IF _day IS NULL THEN _day:=((now() AT TIME ZONE (active_config->>'timezone'))-CASE WHEN _calendar THEN interval '0' ELSE ((active_config->>'turnover_time')::time-time '00:00') END)::date; END IF;
 LOOP SELECT value INTO config FROM jsonb_array_elements(history) WITH ORDINALITY v(value,n) WHERE (value->>'effective_day')::date<=_day ORDER BY (value->>'effective_day')::date DESC,n DESC LIMIT 1;
 SELECT value INTO next_config FROM jsonb_array_elements(history) WITH ORDINALITY v(value,n) WHERE (value->>'effective_day')::date<=_day+1 ORDER BY (value->>'effective_day')::date DESC,n DESC LIMIT 1;
 start_at:=(_day+CASE WHEN _calendar THEN time '00:00' ELSE (config->>'turnover_time')::time END) AT TIME ZONE (config->>'timezone');
 end_at:=((_day+1)+CASE WHEN _calendar THEN time '00:00' ELSE (next_config->>'turnover_time')::time END) AT TIME ZONE (next_config->>'timezone');
 IF end_at<=start_at THEN RAISE EXCEPTION 'Invalid reporting period configuration'; END IF;
 IF NOT automatic OR (start_at<=now() AND end_at>now()) THEN EXIT; END IF;
 IF start_at>now() THEN _day:=_day-1; ELSE _day:=_day+1; END IF;
 steps:=steps+1; IF steps>5 THEN RAISE EXCEPTION 'Could not resolve current reporting period'; END IF;
 END LOOP;
 SELECT jsonb_build_object('transactions',count(*),'sales',coalesce(sum(total),0),'discounts',coalesce(sum(discount),0),'tax',coalesce(sum(tax),0)) INTO totals
 FROM sales WHERE pharmacy_id=_pharmacy AND (_branch IS NULL OR branch_id=_branch) AND created_at>=start_at AND created_at<end_at;
 RETURN totals||jsonb_build_object('day',_day,'start_at',start_at,'end_at',end_at,'timezone',config->>'timezone','end_timezone',next_config->>'timezone','turnover_time',CASE WHEN _calendar THEN '00:00' ELSE config->>'turnover_time' END,
 'server_time',clock_timestamp(),'configuration_history',history,'provisional',end_at>now());
END $function$
;
CREATE OR REPLACE FUNCTION public.business_day_summary(_pharmacy uuid, _day date DEFAULT NULL::date, _branch uuid DEFAULT NULL::uuid, _calendar boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_b196b96a9f8933b29352($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_cb1ac0fb72d8e08b9e61(_pharmacy uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE rules jsonb; draft jsonb; moment timestamptz:=clock_timestamp();
BEGIN
 IF auth.uid() IS NULL OR NOT (user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Business access denied'; END IF;
 rules:=shift_rules(_pharmacy);
 draft:=jsonb_build_object('enabled',coalesce((rules->>'hours_enabled')::boolean,(rules->>'operating_configured')::boolean,false),'timezone',rules->>'timezone','report_mode',CASE WHEN coalesce(rules->>'turnover_time','00:00')<>'00:00' THEN 'custom' ELSE coalesce(rules->>'report_mode','calendar') END,'turnover_time',coalesce(rules->>'turnover_time','00:00'),'weekly',business_hours_week(rules));
 RETURN jsonb_build_object('configuration',draft,'status',evaluate_business_hours(draft,moment),'server_time',moment,'can_edit',is_pharmacy_owner(_pharmacy) AND pharmacy_is_current(_pharmacy),'centralized',coalesce((rules->>'centralized_hours')::boolean,false),'updated_at',rules->>'hours_updated_at','updated_by',rules->>'hours_updated_by','reporting_history',(SELECT coalesce(settings->'operating_time_history','[]'::jsonb) FROM pharmacies WHERE id=_pharmacy));
END $function$
;
CREATE OR REPLACE FUNCTION public.business_hours_configuration(_pharmacy uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_cb1ac0fb72d8e08b9e61($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_60fbeeba83741ad933c5(_buyer uuid, _supplier uuid, _side text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
 if not afyadawa_private.business_chat_access(_buyer,_supplier,_side) then raise exception 'Conversation access required' using errcode='42501'; end if;
 return exists(select 1 from afyadawa_private.business_chat_presence where pharmacy_id=case when _side='buyer' then _supplier else _buyer end and seen_at>now()-interval '90 seconds');
end $function$
;
CREATE OR REPLACE FUNCTION public.business_partner_online(_buyer uuid, _supplier uuid, _side text) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_60fbeeba83741ad933c5($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_ec544c7ff72855c99ad3(_pharmacy uuid, _branch uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy)
 AND (_branch IS NULL OR EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy))
 AND (is_platform_admin() OR is_pharmacy_owner(_pharmacy) OR EXISTS(
 SELECT 1 FROM pharmacy_memberships m WHERE m.pharmacy_id=_pharmacy AND m.user_id=auth.uid() AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive'
 AND CASE WHEN _branch IS NULL THEN m.organization_access AND coalesce(cardinality(m.branch_ids),0)=0 AND m.branch_id IS NULL
 WHEN coalesce(cardinality(m.branch_ids),0)>0 THEN _branch=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN _branch=m.branch_id ELSE true END));
$function$
;
CREATE OR REPLACE FUNCTION public.can_access_branch(_pharmacy uuid, _branch uuid) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_ec544c7ff72855c99ad3($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_0bc7f27543c3b0368030(_pharmacy uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT auth.uid() IS NOT NULL AND (is_platform_admin() OR EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND owner_id=auth.uid()));
$function$
;
CREATE OR REPLACE FUNCTION public.can_manage_business_subscription(_pharmacy uuid) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_0bc7f27543c3b0368030($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_fa24c2972d1b5109f629(_job uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM delivery_jobs j LEFT JOIN sales s ON s.id=j.sale_id LEFT JOIN wholesale_orders o ON o.id=j.wholesale_order_id WHERE j.id=_job AND (has_business_permission(j.pharmacy_id,coalesce(j.pickup_branch_id,s.branch_id),'deliveries.manage',true) OR has_business_permission(j.buyer_pharmacy_id,o.branch_id,'deliveries.manage',true)));
$function$
;
CREATE OR REPLACE FUNCTION public.can_manage_delivery(_job uuid) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_fa24c2972d1b5109f629($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_834e391040472a197af7(_path text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT auth.uid() IS NOT NULL AND (is_platform_admin() OR (EXISTS(SELECT 1 FROM pharmacies WHERE owner_id=auth.uid()) AND _path=(SELECT value->>'qr_path' FROM platform_settings WHERE key='subscription_checkout')));
$function$
;
CREATE OR REPLACE FUNCTION public.can_read_billing_asset(_path text) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_834e391040472a197af7($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_ce3266366461b4c85b11(_pharmacy uuid, _recipient uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND owner_id=_recipient) OR EXISTS(SELECT 1 FROM pharmacy_memberships m JOIN pharmacy_access_roles r ON r.id=m.access_role_id AND r.pharmacy_id=m.pharmacy_id WHERE m.pharmacy_id=_pharmacy AND m.user_id=_recipient AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive' AND m.organization_access AND coalesce(cardinality(m.branch_ids),0)=0 AND m.branch_id IS NULL AND r.permissions @> ARRAY['reports.finance','reports.organization']);
$function$
;
CREATE OR REPLACE FUNCTION public.can_receive_business_report(_pharmacy uuid, _recipient uuid) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_ce3266366461b4c85b11($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_7f8c198d51e25defac60(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy)
 AND (_branch IS NULL OR EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy))
 AND (is_platform_admin() OR is_pharmacy_owner(_pharmacy) OR (
 afyadawa_private.permission_base(_pharmacy,_branch,'reports.finance',false)
 AND (afyadawa_private.permission_base(_pharmacy,_branch,'shifts.finance',false) OR
 (EXISTS(SELECT 1 FROM pharmacy_memberships m WHERE m.pharmacy_id=_pharmacy AND m.user_id=auth.uid() AND m.role='manager' AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive') AND afyadawa_private.permission_base(_pharmacy,_branch,'shifts.manage',false)))));
$function$
;
CREATE OR REPLACE FUNCTION public.can_reconcile_shift(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_7f8c198d51e25defac60($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_ddd7ba41a9c4e8fc9afc(_job uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM delivery_jobs j LEFT JOIN sales s ON s.id=j.sale_id LEFT JOIN wholesale_orders o ON o.id=j.wholesale_order_id WHERE j.id=_job AND (has_business_permission(j.pharmacy_id,coalesce(j.pickup_branch_id,s.branch_id),'deliveries.view') OR has_business_permission(j.buyer_pharmacy_id,o.branch_id,'deliveries.view')));
$function$
;
CREATE OR REPLACE FUNCTION public.can_see_delivery(_job uuid) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_ddd7ba41a9c4e8fc9afc($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_a5869a8b4034f32c2900(_pharmacy_id uuid, _roles user_role[])
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT public.is_platform_admin()
    OR (public.pharmacy_is_current(_pharmacy_id) AND public.has_pharmacy_role(_pharmacy_id, _roles))
$function$
;
CREATE OR REPLACE FUNCTION public.can_write_pharmacy(_pharmacy_id uuid, _roles user_role[]) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_a5869a8b4034f32c2900($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_8219a466f0004b009733(_occurrence uuid, _expected_revision integer, _reason text)
 RETURNS TABLE(schedule_id uuid, occurrence_id uuid, revision integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE o public.shift_schedule_occurrences;
BEGIN
  IF coalesce(trim(_reason), '') = '' OR length(_reason) > 300 THEN RAISE EXCEPTION 'A cancellation reason of up to 300 characters is required'; END IF;
  SELECT * INTO o FROM public.shift_schedule_occurrences WHERE id = _occurrence FOR UPDATE;
  IF o.id IS NULL THEN RAISE EXCEPTION 'Scheduled occurrence not found'; END IF;
  PERFORM public.require_business_permission(o.pharmacy_id, o.branch_id, 'shifts.manage', true);
  IF o.status = 'cancelled' THEN
    IF o.cancelled_reason = _reason THEN RETURN QUERY SELECT o.schedule_id, o.id, o.revision; RETURN; END IF;
    RAISE EXCEPTION 'This occurrence is already cancelled';
  END IF;
  IF _expected_revision IS NULL OR o.revision <> _expected_revision THEN
    RAISE EXCEPTION 'This occurrence changed after you opened it. Reload before cancelling.' USING ERRCODE = '40001';
  END IF;
  UPDATE public.shift_schedule_occurrences SET status = 'cancelled', revision = o.revision + 1, cancelled_reason = _reason WHERE id = o.id;
  INSERT INTO public.shift_schedule_events(schedule_id, occurrence_id, pharmacy_id, actor_id, action, revision, details)
  VALUES(o.schedule_id, o.id, o.pharmacy_id, auth.uid(), 'occurrence_cancelled', o.revision + 1, jsonb_build_object('before', to_jsonb(o), 'reason', _reason));
  PERFORM public.sync_shift_occurrence_reminder(o.id);
  PERFORM public.notify_user(o.user_id, o.pharmacy_id, 'warning', 'Scheduled shift cancelled',
    'A roster occurrence was cancelled. Open My Schedule for the current details.', '/pharmacy?id=' || o.pharmacy_id::text || '#shifts/schedule');
  RETURN QUERY SELECT o.schedule_id, o.id, o.revision + 1;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.cancel_shift_occurrence_internal(_occurrence uuid, _expected_revision integer, _reason text) RETURNS TABLE(schedule_id uuid, occurrence_id uuid, revision integer)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_8219a466f0004b009733($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_f7abe98e98dbeecf3b97(_schedule uuid, _expected_revision integer, _reason text)
 RETURNS TABLE(schedule_id uuid, revision integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s public.shift_schedules;
DECLARE o public.shift_schedule_occurrences;
BEGIN
  IF coalesce(trim(_reason), '') = '' OR length(_reason) > 300 THEN RAISE EXCEPTION 'A cancellation reason of up to 300 characters is required'; END IF;
  SELECT * INTO s FROM public.shift_schedules WHERE id = _schedule FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Schedule not found'; END IF;
  PERFORM public.require_business_permission(s.pharmacy_id, s.branch_id, 'shifts.manage', true);
  IF s.status = 'cancelled' THEN RETURN QUERY SELECT s.id, s.revision; RETURN; END IF;
  IF _expected_revision IS NULL OR s.revision <> _expected_revision THEN
    RAISE EXCEPTION 'This schedule changed after you opened it. Reload before cancelling.' USING ERRCODE = '40001';
  END IF;
  UPDATE public.shift_schedules SET status = 'cancelled', revision = s.revision + 1 WHERE id = s.id;
  FOR o IN SELECT * FROM public.shift_schedule_occurrences x WHERE x.schedule_id = s.id AND x.status <> 'cancelled' AND x.ends_at > now() FOR UPDATE LOOP
    UPDATE public.shift_schedule_occurrences SET status = 'cancelled', revision = o.revision + 1, cancelled_reason = _reason WHERE id = o.id;
    INSERT INTO public.shift_schedule_events(schedule_id, occurrence_id, pharmacy_id, actor_id, action, revision, details)
    VALUES(s.id, o.id, s.pharmacy_id, auth.uid(), 'occurrence_cancelled', o.revision + 1, jsonb_build_object('before', to_jsonb(o), 'reason', _reason));
    PERFORM public.sync_shift_occurrence_reminder(o.id);
  END LOOP;
  INSERT INTO public.shift_schedule_events(schedule_id, pharmacy_id, actor_id, action, revision, details)
  VALUES(s.id, s.pharmacy_id, auth.uid(), 'schedule_cancelled', s.revision + 1, jsonb_build_object('before', to_jsonb(s), 'reason', _reason));
  PERFORM public.notify_user(s.user_id, s.pharmacy_id, 'warning', 'Shift schedule cancelled',
    'Future occurrences in this roster were cancelled. Attendance history was not changed.', '/pharmacy?id=' || s.pharmacy_id::text || '#shifts/schedule');
  RETURN QUERY SELECT s.id, s.revision + 1;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.cancel_shift_schedule_internal(_schedule uuid, _expected_revision integer, _reason text) RETURNS TABLE(schedule_id uuid, revision integer)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_f7abe98e98dbeecf3b97($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_3e358af400d66fc60ea8(_transfer uuid, _note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _t stock_transfers;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM public.stock_transfers WHERE id=_transfer),(SELECT to_branch_id FROM public.stock_transfers WHERE id=_transfer),'inventory.transfer',true);
  SELECT * INTO _t FROM stock_transfers WHERE id=_transfer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer not found'; END IF;
  IF _t.status NOT IN ('pending','approved') THEN RAISE EXCEPTION 'Only transfers not yet dispatched can be cancelled'; END IF;
  IF NOT (_t.requested_by = auth.uid() AND _t.status='pending') AND NOT public.can_write_pharmacy(_t.pharmacy_id, ARRAY['manager']::user_role[]) THEN RAISE EXCEPTION 'Not allowed to cancel'; END IF;
  UPDATE stock_transfers SET status='cancelled', decision_note=coalesce(_note, decision_note), updated_at=now() WHERE id=_transfer;
  INSERT INTO stock_transfer_events(transfer_id, action, actor_id, note) VALUES (_transfer,'cancelled',auth.uid(),_note);
END $function$
;
CREATE OR REPLACE FUNCTION public.cancel_stock_transfer(_transfer uuid, _note text DEFAULT NULL::text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_3e358af400d66fc60ea8($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_3c994adbc5754f18ad14(_shift uuid DEFAULT NULL::uuid)
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d shift_report_deliveries; recipient text;
BEGIN
 FOR d IN SELECT * FROM shift_report_deliveries WHERE (_shift IS NULL OR shift_id=_shift) AND attempts<8 AND next_attempt_at<=now()
 AND (status IN ('pending','failed') OR (status='sending' AND lease_until<now())) ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 10 LOOP
  -- Resend idempotency retention is 24h; uncertain old sends require review instead of duplicate mail.
  IF d.status='sending' AND d.created_at<now()-interval '23 hours' THEN
   UPDATE shift_report_deliveries SET status='uncertain',last_error='Delivery outcome requires review after idempotency window' WHERE id=d.id; CONTINUE;
  END IF;
  SELECT coalesce(d.payload->>'recipient_email',nullif(trim(p.email),'')) INTO recipient FROM pharmacies p WHERE p.id=d.pharmacy_id;
  IF recipient IS NULL OR recipient !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' THEN UPDATE shift_report_deliveries SET status='failed',attempts=attempts+1,last_error='Business contact email is missing or invalid',next_attempt_at=now()+interval '1 hour' WHERE id=d.id; CONTINUE; END IF;
  UPDATE shift_report_deliveries SET payload=jsonb_set(payload,'{recipient_email}',to_jsonb(recipient)),status='sending',attempts=attempts+1,lease_until=now()+interval '5 minutes' WHERE id=d.id;
  RETURN NEXT to_jsonb(d)||jsonb_build_object('recipient',recipient,'business',(SELECT name FROM pharmacies WHERE id=d.pharmacy_id),
   'employee',(SELECT full_name FROM profiles WHERE id=(d.payload->'shift'->>'user_id')::uuid),
   'branch',(SELECT name FROM branches WHERE id=(d.payload->'shift'->>'branch_id')::uuid));
 END LOOP;
END $function$
;
CREATE OR REPLACE FUNCTION public.claim_shift_reports(_shift uuid DEFAULT NULL::uuid) RETURNS SETOF jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_3c994adbc5754f18ad14($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_b848478bdbd0fe41cb13()
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d public.shift_start_deliveries; details record; subscription public.shift_push_subscriptions; token uuid;
BEGIN
 -- Existing attendance reminders remain unchanged. The same routine delivers both roster bell stages.
 UPDATE public.shift_schedule_reminders SET status='cancelled',cancelled_at=now() WHERE status='pending' AND remind_at<=now()-interval '5 minutes';
 PERFORM public.shift_reminders();
 -- Queue channels only in their five-minute stage window. Never catch up stale stages after an outage.
 INSERT INTO public.shift_start_deliveries(reminder_id,channel,destination)
 SELECT r.id,'email','employee' FROM public.shift_schedule_reminders r JOIN public.shift_schedule_occurrences o ON o.id=r.occurrence_id
 WHERE r.reminder_key IN ('upcoming-60-v'||o.revision,'upcoming-30-v'||o.revision) AND r.status<>'cancelled'
 AND r.remind_at<=now() AND r.remind_at>now()-interval '5 minutes' AND o.starts_at>now() AND o.status='working' AND o.deleted_at IS NULL
 ON CONFLICT DO NOTHING;
 INSERT INTO public.shift_start_deliveries(reminder_id,channel,destination)
 SELECT r.id,'push',p.id::text FROM public.shift_schedule_reminders r JOIN public.shift_schedule_occurrences o ON o.id=r.occurrence_id
 JOIN public.shift_push_subscriptions p ON p.user_id=o.user_id AND p.active
 WHERE r.reminder_key IN ('upcoming-60-v'||o.revision,'upcoming-30-v'||o.revision) AND r.status<>'cancelled'
 AND r.remind_at<=now() AND r.remind_at>now()-interval '5 minutes' AND o.starts_at>now() AND o.status='working' AND o.deleted_at IS NULL
 ON CONFLICT DO NOTHING;
 FOR d IN SELECT * FROM public.shift_start_deliveries WHERE (status='pending' OR status='sending' AND lease_until<now()) AND attempts<3 AND next_attempt_at<=now() ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 50 LOOP
  SELECT o.*,r.reminder_key,r.remind_at,r.status reminder_status,p.name business_name,b.name branch_name,u.email,u.email_confirmed_at INTO details
  FROM public.shift_schedule_reminders r JOIN public.shift_schedule_occurrences o ON o.id=r.occurrence_id
  JOIN public.pharmacies p ON p.id=o.pharmacy_id JOIN public.branches b ON b.id=o.branch_id JOIN auth.users u ON u.id=o.user_id WHERE r.id=d.reminder_id;
  IF details.id IS NULL OR details.status<>'working' OR details.deleted_at IS NOT NULL OR details.starts_at<=now() OR details.reminder_status='cancelled'
   OR details.remind_at<=now()-interval '5 minutes' OR details.reminder_key NOT IN ('upcoming-60-v'||details.revision,'upcoming-30-v'||details.revision)
   OR NOT EXISTS(SELECT 1 FROM public.branches b WHERE b.id=details.branch_id AND b.is_active)
   OR NOT EXISTS(SELECT 1 FROM public.shift_schedules s WHERE s.id=details.schedule_id AND s.status='active')
   OR NOT EXISTS(SELECT 1 FROM public.pharmacy_memberships m WHERE m.pharmacy_id=details.pharmacy_id AND m.user_id=details.user_id AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive'
     AND CASE WHEN coalesce(cardinality(m.branch_ids),0)>0 THEN details.branch_id=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN m.branch_id=details.branch_id ELSE true END)
  THEN UPDATE public.shift_start_deliveries SET status='cancelled',lease_until=NULL,last_error='Reminder is stale or access was revoked' WHERE id=d.id; CONTINUE; END IF;
  IF d.channel='email' AND (details.email_confirmed_at IS NULL OR coalesce(details.email,'') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') THEN
    UPDATE public.shift_start_deliveries SET status='skipped',last_error='Employee confirmed email unavailable' WHERE id=d.id; CONTINUE;
  END IF;
  subscription:=NULL;
  IF d.channel='push' THEN
   SELECT * INTO subscription FROM public.shift_push_subscriptions WHERE id::text=d.destination AND user_id=details.user_id AND active;
   IF subscription.id IS NULL THEN UPDATE public.shift_start_deliveries SET status='skipped',last_error='Device subscription inactive' WHERE id=d.id; CONTINUE; END IF;
  END IF;
  token:=gen_random_uuid();
  UPDATE public.shift_start_deliveries SET status='sending',attempts=attempts+1,lease_token=token,lease_until=now()+interval '90 seconds' WHERE id=d.id;
  RETURN NEXT jsonb_build_object('id',d.id,'token',token,'channel',d.channel,'email',CASE WHEN d.channel='email' THEN details.email END,
   'userId',details.user_id,'pharmacyId',details.pharmacy_id,'business',details.business_name,'branch',details.branch_name,'startsAt',details.starts_at,'timezone',details.timezone,
   'minutes',CASE WHEN details.reminder_key LIKE 'upcoming-60-%' THEN 60 ELSE 30 END,
   'subscription',CASE WHEN d.channel='push' THEN jsonb_build_object('endpoint',subscription.endpoint,'keys',jsonb_build_object('p256dh',subscription.p256dh,'auth',subscription.auth_secret)) END);
 END LOOP;
END $function$
;
CREATE OR REPLACE FUNCTION public.claim_shift_start_deliveries() RETURNS SETOF jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_b848478bdbd0fe41cb13();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_6355cb601e03fa0f134b(_counted numeric, _note text, _to_user uuid, _handover_cash numeric, _handover jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ BEGIN RAISE EXCEPTION 'Use blind shift closing to declare all payment methods'; END $function$
;
CREATE OR REPLACE FUNCTION public.close_shift(_counted numeric, _note text, _to_user uuid, _handover_cash numeric, _handover jsonb) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_6355cb601e03fa0f134b($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_7415430f8203eb83418b(_pharmacy uuid, _action text, _counted numeric, _to_user uuid DEFAULT NULL::uuid, _note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ BEGIN RAISE EXCEPTION 'Use blind shift closing to declare all payment methods'; END $function$
;
CREATE OR REPLACE FUNCTION public.close_shift(_pharmacy uuid, _action text, _counted numeric, _to_user uuid DEFAULT NULL::uuid, _note text DEFAULT NULL::text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_7415430f8203eb83418b($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_6c5f2047662d0e540e1f(_shift uuid, _counted numeric, _note text, _to_user uuid DEFAULT NULL::uuid, _handover_cash numeric DEFAULT 0, _handover jsonb DEFAULT '{}'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ BEGIN RAISE EXCEPTION 'Use blind shift closing to declare all payment methods'; END $function$
;
CREATE OR REPLACE FUNCTION public.close_shift_checked(_shift uuid, _counted numeric, _note text, _to_user uuid DEFAULT NULL::uuid, _handover_cash numeric DEFAULT 0, _handover jsonb DEFAULT '{}'::jsonb) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_6c5f2047662d0e540e1f($1,$2,$3,$4,$5,$6);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_7bde10e0b0b8252587b7()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET statement_timeout TO '10s'
AS $function$
BEGIN
  IF coalesce(auth.role(),'')<>'service_role' THEN
    RAISE EXCEPTION 'Service role required' USING ERRCODE='42501';
  END IF;
  RETURN jsonb_build_object('version',1,'capturedAt',statement_timestamp(),'users',
    coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',u.id,'email',lower(u.email),'passwordHash',u.encrypted_password,
      'confirmed',u.email_confirmed_at IS NOT NULL,
      'bannedUntil',u.banned_until,'deleted',u.deleted_at IS NOT NULL,
      'anonymous',coalesce(u.is_anonymous,false),'sso',coalesce(u.is_sso_user,false),
      'mfa',EXISTS(SELECT 1 FROM auth.mfa_factors f WHERE f.user_id=u.id AND f.status='verified'),
      'passwordRequired',EXISTS(SELECT 1 FROM public.account_onboarding o WHERE o.user_id=u.id AND o.password_required),
      'updatedAt',u.updated_at
    ) ORDER BY u.id) FROM auth.users u),'[]'::jsonb));
END;
$function$
;
CREATE OR REPLACE FUNCTION public.cloudhike_continuity_identities() RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_7bde10e0b0b8252587b7();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_b5714c8a192c269b84b7()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET statement_timeout TO '30s'
 SET "TimeZone" TO 'UTC'
AS $function$
DECLARE events jsonb; shapes jsonb; storage_tables jsonb:='[]'; t record; data_text text;
BEGIN
  IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Service role required' USING ERRCODE='42501'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',q.id::text,'seq',q.seq::text,'table',q.table_name,
    'old',q.old_row,'new',q.new_row) ORDER BY q.seq),'[]') INTO events
  FROM afyadawa_private.cloudhike_change_queue q WHERE q.transaction_id IN (
    SELECT transaction_id FROM afyadawa_private.cloudhike_change_queue GROUP BY transaction_id ORDER BY min(seq) LIMIT 50);
  SELECT coalesce(jsonb_agg(afyadawa_private.cloudhike_shape(format('public.%I',names.name)::regclass)),'[]') INTO shapes
  FROM (SELECT DISTINCT e->>'table' AS name FROM jsonb_array_elements(events) e) names;
  FOR t IN SELECT c.oid,c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='storage' AND c.relname IN ('buckets','objects') AND c.relkind='r' LOOP
    EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(r)),''[]''::jsonb)::text FROM storage.%I r',t.relname) INTO data_text;
    storage_tables:=storage_tables||jsonb_build_array(afyadawa_private.cloudhike_shape(t.oid::regclass)||jsonb_build_object(
      'rows',data_text,'count',jsonb_array_length(data_text::jsonb),'checksum',md5(data_text)));
  END LOOP;
  RETURN jsonb_build_object('version',1,'capturedAt',statement_timestamp(),
    'schemaVersion',(SELECT max(version) FROM supabase_migrations.schema_migrations),
    'events',events,'tables',shapes,'storageTables',storage_tables,
    'pendingEvents',(SELECT count(*) FROM afyadawa_private.cloudhike_change_queue),
    'requiresSnapshot',EXISTS(SELECT 1 FROM jsonb_array_elements(events) e WHERE e->>'old' IS NULL AND e->>'new' IS NULL)
      OR EXISTS(SELECT 1 FROM jsonb_array_elements(shapes) s WHERE jsonb_typeof(s)<>'object' OR jsonb_array_length(s->'keys')=0),
    'users',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'email',email,'created_at',created_at,
      'updated_at',updated_at,'email_confirmed_at',email_confirmed_at)) FROM auth.users),'[]'),
    'files',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'bucket',bucket_id,'name',name,'updatedAt',updated_at,
      'size',metadata->>'size','contentType',metadata->>'mimetype')) FROM storage.objects),'[]'));
END $function$
;
CREATE OR REPLACE FUNCTION public.cloudhike_mirror_changes() RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_b5714c8a192c269b84b7();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_0aad9c47150cb360590d()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET statement_timeout TO '30s'
AS $function$
DECLARE payload jsonb;
BEGIN
  IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Service role required' USING ERRCODE='42501'; END IF;
  IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('r','p') AND NOT c.relispartition
      AND NOT EXISTS(SELECT 1 FROM pg_trigger g WHERE g.tgrelid=c.oid AND g.tgname='afyadawa_cloudhike_change'))
    THEN RAISE EXCEPTION 'Source schema changed; prepare and retry the snapshot'; END IF;
  payload:=afyadawa_private.cloudhike_mirror_snapshot_core();
  payload:=jsonb_set(payload,'{tables}',(SELECT jsonb_agg(t.value || jsonb_build_object('keys',
    afyadawa_private.cloudhike_shape(format('%I.%I',t.value->>'schema',t.value->>'name')::regclass)->'keys'))
    FROM jsonb_array_elements(payload->'tables') t));
  RETURN payload || jsonb_build_object('schemaVersion',(SELECT max(version) FROM supabase_migrations.schema_migrations),
    'outboxEventIds',coalesce((SELECT jsonb_agg(id::text) FROM afyadawa_private.cloudhike_change_queue),'[]'));
END $function$
;
CREATE OR REPLACE FUNCTION public.cloudhike_mirror_snapshot() RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_0aad9c47150cb360590d();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_e390f3eda8348987c6b2(_review uuid, _expected integer, _rows jsonb, _prescriptions jsonb, _excluded integer, _receive_stock boolean, _create_categories boolean, _confirmed boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF EXISTS(SELECT 1 FROM covlo_document_reviews WHERE id=_review AND session_id IS NOT NULL) THEN RAISE EXCEPTION 'Open DataMap to validate and approve this staged document'; END IF;
 RETURN commit_covlo_document_review_legacy(_review,_expected,_rows,_prescriptions,_excluded,_receive_stock,_create_categories,_confirmed);
END $function$
;
CREATE OR REPLACE FUNCTION public.commit_covlo_document_review(_review uuid, _expected integer, _rows jsonb, _prescriptions jsonb, _excluded integer, _receive_stock boolean, _create_categories boolean, _confirmed boolean) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_e390f3eda8348987c6b2($1,$2,$3,$4,$5,$6,$7,$8);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_6384cde4d3ed83555aff(_review uuid, _expected integer, _rows jsonb, _prescriptions jsonb, _excluded integer, _receive_stock boolean, _create_categories boolean, _confirmed boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d covlo_document_reviews; b branches; p products; r jsonb; item jsonb; entry jsonb; category_name text; fp text;
 new_rows jsonb:='[]'; batch_rows jsonb:='[]'; ids jsonb:='[]'; v_result jsonb; rx_id uuid; imported integer:=0; receipts integer:=0; skipped integer:=0; proposed integer;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() FOR UPDATE;
 IF d.id IS NULL OR NOT can_access_covlo_scope(d.pharmacy_id,d.branch_id) THEN RAISE EXCEPTION 'Document review access denied'; END IF;
 
 PERFORM require_business_permission(d.pharmacy_id,d.branch_id,'documents.import',true);
 PERFORM require_business_permission(d.pharmacy_id,d.branch_id,'documents.edit',true);
 IF d.kind='general' OR EXISTS(SELECT 1 FROM jsonb_array_elements(d.chunks) x WHERE x->'analysis'->>'document_type' IS DISTINCT FROM d.kind) THEN RAISE EXCEPTION 'This document is for analysis only. Sales and valuation reports cannot be imported as inventory.' USING ERRCODE='42501'; END IF;
 IF d.kind='inventory' THEN PERFORM require_business_permission(d.pharmacy_id,d.branch_id,'products.import',true);
 ELSE PERFORM require_business_permission(d.pharmacy_id,d.branch_id,'prescriptions.create',true); END IF;
 
 IF d.status='committed' THEN RETURN d.result; END IF;
 IF _confirmed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Human review and confirmation required'; END IF;
 IF _expected IS NULL OR d.expires_at<now() OR d.revision<>_expected THEN RAISE EXCEPTION 'Document changed or expired. Reload the review' USING ERRCODE='40001'; END IF;
 IF jsonb_array_length(d.chunks)<>d.expected_chunks THEN RAISE EXCEPTION 'Analyze every section before inserting records'; END IF;
 IF jsonb_typeof(_rows) IS DISTINCT FROM 'array' OR jsonb_typeof(_prescriptions) IS DISTINCT FROM 'array' OR _excluded IS NULL OR _excluded<0 OR octet_length(_rows::text)+octet_length(_prescriptions::text)>10000000 THEN RAISE EXCEPTION 'Invalid approved records'; END IF;
 SELECT * INTO b FROM branches WHERE id=d.branch_id AND pharmacy_id=d.pharmacy_id AND is_active FOR SHARE;
 IF b.id IS NULL OR NOT can_access_branch(d.pharmacy_id,b.id) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
 SELECT sum(jsonb_array_length(x->'analysis'->(CASE d.kind WHEN 'inventory' THEN 'rows' ELSE 'prescriptions' END))) INTO proposed FROM jsonb_array_elements(d.chunks) x;
 IF (CASE d.kind WHEN 'inventory' THEN jsonb_array_length(_rows) ELSE jsonb_array_length(_prescriptions) END)+_excluded<>proposed THEN RAISE EXCEPTION 'Every proposed row must be approved or explicitly excluded'; END IF;
 fp:='covlo:'||d.branch_id::text||':'||d.fingerprint;
 PERFORM pg_advisory_xact_lock(hashtextextended(d.pharmacy_id::text||fp,0));
 IF d.kind='inventory' THEN
  IF jsonb_array_length(_prescriptions)<>0 OR jsonb_array_length(_rows) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Approve between 1 and 5000 product rows'; END IF;
  PERFORM require_business_permission(d.pharmacy_id,NULL,'products.create',true);
  IF EXISTS(SELECT 1 FROM import_history WHERE pharmacy_id=d.pharmacy_id AND fingerprint IN (fp,fp||':batches')) THEN RAISE EXCEPTION 'This source file was already imported for this branch. Review import history'; END IF;
  FOR r IN SELECT * FROM jsonb_array_elements(_rows) LOOP
   IF r-ARRAY['existing_product_id','source_name','name','sku','generic_name','brand_name','dosage_form','strength','unit_of_measurement','packaging','category_name','quantity','cost_price','selling_price','batch_number','expiry_date','source_refs','suggested_fields','issues']<>'{}' THEN RAISE EXCEPTION 'Unapproved product fields'; END IF;
   IF nullif(btrim(r->>'name'),'') IS NULL OR length(r->>'name')>300 OR nullif(btrim(r->>'sku'),'') IS NULL OR length(r->>'sku')>80 OR nullif(btrim(r->>'unit_of_measurement'),'') IS NULL THEN RAISE EXCEPTION 'Review product name, SKU and selling unit'; END IF;
   IF nullif(r->>'selling_price','') IS NULL OR (r->>'selling_price')::numeric<0 OR (r->>'selling_price')::numeric>1e12 OR (r->>'selling_price')::numeric::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Review the selling price for every product'; END IF;
   IF nullif(r->>'cost_price','') IS NULL OR (r->>'cost_price')::numeric<0 OR (r->>'cost_price')::numeric>1e12 OR (r->>'cost_price')::numeric::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Review the purchase cost for every product'; END IF;
   IF _receive_stock AND (coalesce(r->>'quantity','') !~ '^[0-9]+$' OR (r->>'quantity')::numeric>1000000) THEN RAISE EXCEPTION 'Review whole-number received quantities'; END IF;
   p:=NULL;
   IF nullif(r->>'existing_product_id','') IS NOT NULL THEN
    SELECT * INTO p FROM products WHERE id=(r->>'existing_product_id')::uuid AND pharmacy_id=d.pharmacy_id;
    IF p.id IS NULL THEN RAISE EXCEPTION 'Existing product must belong to this business'; END IF;
   ELSIF EXISTS(SELECT 1 FROM products WHERE pharmacy_id=d.pharmacy_id AND (lower(sku)=lower(r->>'sku') OR lower(regexp_replace(name,'[^[:alnum:]]','','g'))=lower(regexp_replace(r->>'name','[^[:alnum:]]','','g')))) THEN
    RAISE EXCEPTION 'A product already matches this SKU or name. Select the existing product or exclude the row';
   END IF;
   IF p.id IS NOT NULL THEN
    IF _receive_stock AND (r->>'quantity')::integer>0 THEN
     PERFORM require_business_permission(d.pharmacy_id,b.id,'inventory.receive',true);
     batch_rows:=batch_rows||jsonb_build_array(jsonb_build_object('product_sku',p.sku,'branch_code',b.code,'quantity',r->>'quantity','cost_per_unit',r->>'cost_price','batch_number',r->>'batch_number','expiry_date',r->>'expiry_date'));
    ELSE skipped:=skipped+1; END IF;
   ELSE
    category_name:=nullif(btrim(r->>'category_name'),'');
    IF category_name IS NOT NULL AND NOT EXISTS(SELECT 1 FROM categories WHERE pharmacy_id=d.pharmacy_id AND lower(name)=lower(category_name)) THEN
     IF _create_categories IS DISTINCT FROM true THEN RAISE EXCEPTION 'Review suggested categories or authorize creating them'; END IF;
     PERFORM save_business_entry(d.pharmacy_id,'categories',jsonb_build_object('name',category_name,'slug','covlo-'||substr(md5(category_name),1,12)),NULL);
    END IF;
    entry:=(r-ARRAY['existing_product_id','source_name','source_refs','suggested_fields','issues'])||jsonb_build_object('quantity',CASE WHEN _receive_stock THEN r->>'quantity' ELSE '0' END,'branch_code',b.code,'is_active',true);
    IF _receive_stock AND (r->>'quantity')::integer>0 THEN PERFORM require_business_permission(d.pharmacy_id,b.id,'inventory.receive',true); END IF;
    new_rows:=new_rows||jsonb_build_array(entry);
   END IF;
  END LOOP;
  IF jsonb_array_length(new_rows)>0 THEN
   v_result:=import_business_rows(d.pharmacy_id,'products',new_rows,fp,d.file_name);
   IF v_result->>'status' IS DISTINCT FROM 'completed' THEN RAISE EXCEPTION '%',v_result->>'error'; END IF;
   imported:=jsonb_array_length(new_rows);
  END IF;
  IF jsonb_array_length(batch_rows)>0 THEN
   v_result:=import_business_rows(d.pharmacy_id,'batches',batch_rows,fp||':batches',d.file_name);
   IF v_result->>'status' IS DISTINCT FROM 'completed' THEN RAISE EXCEPTION '%',v_result->>'error'; END IF;
   receipts:=jsonb_array_length(batch_rows);
  END IF;
  v_result:=jsonb_build_object('products_created',imported,'existing_batch_receipts',receipts,'existing_products_unchanged',skipped,'excluded',_excluded);
 ELSE
  IF jsonb_array_length(_rows)<>0 OR jsonb_array_length(_prescriptions) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Approve between 1 and 100 prescriptions'; END IF;
  FOR r IN SELECT * FROM jsonb_array_elements(_prescriptions) LOOP
   IF r-ARRAY['patient_name','patient_phone','prescriber','notes','source_refs','medicines','issues']<>'{}' OR nullif(btrim(r->>'patient_name'),'') IS NULL OR length(r->>'patient_name')>200 OR jsonb_typeof(r->'medicines') IS DISTINCT FROM 'array' OR jsonb_array_length(r->'medicines') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Review patient identification and medicine rows'; END IF;
   entry:='[]';
   FOR item IN SELECT * FROM jsonb_array_elements(r->'medicines') LOOP
    IF item-ARRAY['written_name','product_id','quantity','instructions','uncertain']<>'{}' OR coalesce((item->>'uncertain')::boolean,true) OR coalesce(item->>'quantity','') !~ '^[0-9]+$' OR (item->>'quantity')::numeric NOT BETWEEN 1 AND 100000 OR length(coalesce(item->>'instructions',''))>1000 THEN RAISE EXCEPTION 'Resolve uncertain medicine details and quantities before saving'; END IF;
    SELECT * INTO p FROM products WHERE id=(item->>'product_id')::uuid AND pharmacy_id=d.pharmacy_id AND is_active;
    IF p.id IS NULL THEN RAISE EXCEPTION 'Select an active product from this business for every medicine'; END IF;
    entry:=entry||jsonb_build_array(jsonb_build_object('product_id',p.id,'name',p.name,'quantity',(item->>'quantity')::integer,'instructions',item->>'instructions'));
   END LOOP;
   INSERT INTO prescriptions(pharmacy_id,branch_id,created_by,patient_name,patient_phone,prescriber,notes,items,status)
   VALUES(d.pharmacy_id,b.id,auth.uid(),r->>'patient_name',left(r->>'patient_phone',50),left(r->>'prescriber',200),left(coalesce(r->>'notes',''),4000)||E'\nCovlo source review: '||d.id::text,entry,'pending') RETURNING id INTO rx_id;
   ids:=ids||jsonb_build_array(rx_id);
  END LOOP;
  v_result:=jsonb_build_object('prescriptions_created',jsonb_array_length(ids),'ids',ids,'status','pending','excluded',_excluded);
 END IF;
 UPDATE covlo_document_reviews SET status='committed',result=v_result,revision=revision+1 WHERE id=d.id;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(d.pharmacy_id,auth.uid(),'covlo_document_committed','covlo_document_reviews',d.id::text,jsonb_build_object('kind',d.kind,'branch_id',b.id,'counts',v_result- 'ids','human_confirmed',true));
 RETURN v_result;
END $function$
;
CREATE OR REPLACE FUNCTION public.commit_covlo_document_review_legacy(_review uuid, _expected integer, _rows jsonb, _prescriptions jsonb, _excluded integer, _receive_stock boolean, _create_categories boolean, _confirmed boolean) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_6384cde4d3ed83555aff($1,$2,$3,$4,$5,$6,$7,$8);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_c6d23794da98259f9d36(_secret text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Service role required' USING ERRCODE='42501'; END IF;
  INSERT INTO afyadawa_private.cloudhike_mirror_schedule(singleton,worker_url,secret)
  VALUES(true,'https://www.afyadawa.co.tz/api/internal/cloudhike-mirror',_secret)
  ON CONFLICT(singleton) DO UPDATE SET secret=excluded.secret;
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname='cloudhike-readonly-mirror';
  PERFORM cron.schedule('cloudhike-readonly-mirror','*/5 * * * *',
    $job$SELECT net.http_post(url:=worker_url,headers:=jsonb_build_object('Authorization','Bearer '||secret,'Content-Type','application/json'),body:='{}'::jsonb,timeout_milliseconds:=180000) FROM afyadawa_private.cloudhike_mirror_schedule$job$);
END;
$function$
;
CREATE OR REPLACE FUNCTION public.configure_cloudhike_mirror(_secret text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_c6d23794da98259f9d36($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_30bab6aa7f86e966fa0a(_config jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE secret_id uuid;
BEGIN
 IF jsonb_typeof(_config)<>'object' OR coalesce(_config->>'worker_url','') !~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/shift-reminders-dispatch$'
 OR length(coalesce(_config->>'cron_secret',''))<40 OR length(coalesce(_config->>'vapid_public',''))<>87 OR length(coalesce(_config->>'vapid_private',''))<>43
 OR nullif(_config->>'resend_key','') IS NULL THEN RAISE EXCEPTION 'Invalid reminder channel configuration'; END IF;
 SELECT id INTO secret_id FROM vault.secrets WHERE name='afyadawa_shift_start_channels';
 IF secret_id IS NULL THEN PERFORM vault.create_secret(_config::text,'afyadawa_shift_start_channels','Shift email/push provider configuration');
 ELSE PERFORM vault.update_secret(secret_id,_config::text); END IF;
END $function$
;
CREATE OR REPLACE FUNCTION public.configure_shift_start_delivery(_config jsonb) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_30bab6aa7f86e966fa0a($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_8c6d602debe7825358c4(_order uuid, _review jsonb, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare o public.wholesale_orders;
begin
 select * into o from public.wholesale_orders where id=_order for update;
 if not found or not afyadawa_private.order_case_access(_order,'buyer',true) then raise exception 'Receiving-branch permission required' using errcode='42501'; end if;
 if o.status='completed' then return; end if;
 if o.status<>'delivered' then raise exception 'The source must mark delivery complete before final receipt review'; end if;
 if length(coalesce(_note,''))>4000 then raise exception 'Receiving note must be at most 4000 characters'; end if;
 if jsonb_typeof(_review) is distinct from 'array' or jsonb_array_length(_review)<>(select count(*) from public.wholesale_order_items where order_id=_order) then raise exception 'Review every product on this order'; end if;
 if exists(select 1 from jsonb_array_elements(_review) e where e-array['item_id','condition']<>'{}'::jsonb or coalesce(e->>'condition','')<>'good' or not exists(select 1 from public.wholesale_order_items i where i.order_id=_order and i.id::text=e->>'item_id'))
 or (select count(distinct e->>'item_id') from jsonb_array_elements(_review) e)<>jsonb_array_length(_review) then raise exception 'Confirm every original product as acceptable, or report the affected products. Quantities cannot change'; end if;
 perform afyadawa_private.receive_wholesale_manifest(_order,_note);
 insert into public.order_resolution_events(order_id,actor_id,action,note,items) values(_order,auth.uid(),'receipt_confirmed',left(coalesce(_note,'Products reviewed and received'),4000),_review);
end $function$
;
CREATE OR REPLACE FUNCTION public.confirm_order_receipt(_order uuid, _review jsonb, _note text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_8c6d602debe7825358c4($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_ddbb62b095b27c43a4db()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$ BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 UPDATE afyadawa_private.continuity_certificates SET closed=true WHERE NOT closed;
 DELETE FROM afyadawa_private.continuity_certificates c WHERE closed AND NOT EXISTS(SELECT 1 FROM afyadawa_private.continuity_origins o WHERE o.certificate_id=c.id);
END $function$
;
CREATE OR REPLACE FUNCTION public.continuity_close_certificates() RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_ddbb62b095b27c43a4db();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_c09c6c1b054a349e5c7d(_actor uuid, _shift uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE s public.employee_shifts; claims text:=current_setting('request.jwt.claims',true); BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 SELECT * INTO s FROM public.employee_shifts WHERE (_shift IS NOT NULL AND id=_shift) OR
  (_shift IS NULL AND user_id=_actor AND ended_at IS NULL) ORDER BY started_at DESC LIMIT 1 FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',_actor,'role','authenticated')::text,true);
 IF s.user_id<>_actor THEN PERFORM public.require_business_permission(s.pharmacy_id,s.branch_id,'shifts.manage',true); END IF;
 IF NOT public.can_access_branch(s.pharmacy_id,s.branch_id) THEN RAISE EXCEPTION 'Branch access denied' USING ERRCODE='42501'; END IF;
 IF s.branch_id IS NOT NULL THEN INSERT INTO afyadawa_private.continuity_pauses VALUES(s.user_id,s.branch_id) ON CONFLICT DO NOTHING; END IF;
 PERFORM set_config('request.jwt.claims',coalesce(claims,''),true);
 RETURN jsonb_build_object('userId',s.user_id,'branchId',s.branch_id);
END $function$
;
CREATE OR REPLACE FUNCTION public.continuity_close_context(_actor uuid, _shift uuid DEFAULT NULL::uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_c09c6c1b054a349e5c7d($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_02f098382824c4a920f9(_enabled boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN PERFORM afyadawa_private.require_continuity_service(); UPDATE afyadawa_private.continuity_control SET enabled=_enabled WHERE singleton; END $function$
;
CREATE OR REPLACE FUNCTION public.continuity_configure(_enabled boolean) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_02f098382824c4a920f9($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_c2a1b4ce360c46673f76()
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN PERFORM afyadawa_private.require_continuity_service(); RETURN clock_timestamp(); END $function$
;
CREATE OR REPLACE FUNCTION public.continuity_health() RETURNS timestamp with time zone
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer timestamp with time zone;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_c2a1b4ce360c46673f76();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_79beda3ac59a5889336a(_user uuid, _branch uuid, _paused boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$ BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 IF _paused THEN INSERT INTO afyadawa_private.continuity_pauses VALUES(_user,_branch) ON CONFLICT DO NOTHING;
 ELSE DELETE FROM afyadawa_private.continuity_pauses WHERE user_id=_user AND branch_id=_branch; END IF;
END $function$
;
CREATE OR REPLACE FUNCTION public.continuity_pause_user(_user uuid, _branch uuid, _paused boolean) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_79beda3ac59a5889336a($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_b5623e046fece83d2658()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET statement_timeout TO '25s'
AS $function$
DECLARE b record; u record; s public.employee_shifts; r record; claims text:=current_setting('request.jwt.claims',true);
 pct integer; delta integer; held integer; until_time timestamptz; policy jsonb; zone text; BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 SELECT reserve_percent INTO pct FROM afyadawa_private.continuity_control WHERE singleton AND enabled;
 IF pct IS NULL THEN RETURN jsonb_build_object('enabled',false); END IF;
 FOR u IN SELECT id FROM auth.users WHERE email_confirmed_at IS NOT NULL AND deleted_at IS NULL AND NOT coalesce(is_anonymous,false)
  AND NOT coalesce(is_sso_user,false) AND (banned_until IS NULL OR banned_until<now()) AND coalesce(encrypted_password,'')<>''
  AND NOT EXISTS(SELECT 1 FROM auth.mfa_factors f WHERE f.user_id=auth.users.id AND f.status='verified')
  AND NOT EXISTS(SELECT 1 FROM public.account_onboarding o WHERE o.user_id=auth.users.id AND o.password_required)
 LOOP
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u.id,'role','authenticated')::text,true);
  FOR r IN SELECT br.*,ph.name business,ph.status,ph.trial_ends_at,ph.subscription_ends_at,ph.settings AS business_settings FROM public.branches br
   JOIN public.pharmacies ph ON ph.id=br.pharmacy_id WHERE br.is_active IS NOT FALSE AND ph.business_type IN('pharmacy','supplier')
   AND public.pharmacy_is_current(ph.id) AND public.can_access_branch(ph.id,br.id)
   AND public.can_write_pharmacy(ph.id,ARRAY['manager','pharmacist','cashier']::public.user_role[])
   AND public.has_business_permission(ph.id,br.id,'sales.create',true) AND public.has_business_permission(ph.id,br.id,'sales.payments',true)
   ORDER BY br.id
  LOOP
   IF EXISTS(SELECT 1 FROM afyadawa_private.continuity_pauses WHERE user_id=u.id AND branch_id=r.id) THEN CONTINUE; END IF;
   policy:=afyadawa_private.operation_policy(r.pharmacy_id,u.id,r.id);
   SELECT * INTO s FROM public.employee_shifts WHERE user_id=u.id AND pharmacy_id=r.pharmacy_id AND branch_id=r.id AND ended_at IS NULL FOR UPDATE;
   IF (s.id IS NULL AND coalesce((policy->>'require_active')::boolean,true)) OR s.status='on_break' THEN CONTINUE; END IF;
   until_time:=least(now()+interval '4 hours',CASE WHEN r.status='trial' THEN r.trial_ends_at ELSE r.subscription_ends_at END,
    CASE WHEN s.id IS NOT NULL THEN s.started_at+make_interval(hours=>coalesce((policy->>'maximum_hours')::int,24),mins=>s.extended_minutes) ELSE NULL END);
   
   zone:=coalesce(r.business_settings->'operations'->'branch_timezones'->>r.id::text,r.business_settings->'shifts'->>'timezone','Africa/Dar_es_Salaam');
   IF NOT coalesce((policy->>'allow_overnight')::boolean,true) THEN IF s.id IS NOT NULL AND (s.started_at AT TIME ZONE zone)::date<>(clock_timestamp() AT TIME ZONE zone)::date THEN CONTINUE; END IF;
    until_time:=least(until_time,(((clock_timestamp() AT TIME ZONE zone)::date+1)::timestamp AT TIME ZONE zone));
   END IF;
   IF until_time<=now() THEN CONTINUE; END IF;
 
   IF NOT EXISTS(SELECT 1 FROM afyadawa_private.continuity_certificates WHERE user_id=u.id AND branch_id=r.id AND NOT closed AND valid_until>now()) THEN
    INSERT INTO afyadawa_private.continuity_certificates(user_id,pharmacy_id,branch_id,shift_id,valid_until,can_discount)
    VALUES(u.id,r.pharmacy_id,r.id,s.id,until_time,public.has_business_permission(r.pharmacy_id,r.id,'sales.discount',true));
   END IF;
  END LOOP;
 END LOOP;
 -- Row locks and the same product order as checkout serialize real allocation.
 FOR b IN SELECT ib.*,p.name,p.selling_price FROM public.inventory_batches ib JOIN public.products p ON p.id=ib.product_id
   JOIN public.branches br ON br.id=ib.branch_id AND br.pharmacy_id=ib.pharmacy_id
   JOIN public.pharmacies ph ON ph.id=ib.pharmacy_id
   WHERE ib.quantity>1 AND ib.expiry_date>=(clock_timestamp() AT TIME ZONE 'Africa/Dar_es_Salaam')::date
     AND p.selling_price>=0 AND p.selling_price<'Infinity'::numeric AND p.is_active IS NOT FALSE AND br.is_active IS NOT FALSE AND ph.business_type IN('pharmacy','supplier')
     AND public.pharmacy_is_current(ph.id) AND EXISTS(SELECT 1 FROM afyadawa_private.continuity_certificates c WHERE c.branch_id=ib.branch_id AND NOT c.closed AND c.valid_until>now()) ORDER BY ib.product_id,ib.id
 LOOP
  PERFORM 1 FROM public.products WHERE id=b.product_id FOR UPDATE;
  SELECT ib.*,p.name,p.selling_price INTO b FROM public.inventory_batches ib JOIN public.products p ON p.id=ib.product_id WHERE ib.id=b.id FOR UPDATE OF ib;
  SELECT coalesce(sum(quantity),0)::int INTO held FROM afyadawa_private.continuity_reservations WHERE batch_id=b.id;
  delta:=least(greatest(1,floor(b.quantity*pct/100.0)::int)-held,greatest(0,b.quantity-held-1),greatest(0,public.transfer_available_qty(b.product_id,b.branch_id,NULL)-1));
  IF delta>0 THEN INSERT INTO afyadawa_private.continuity_reservations(batch_id,pharmacy_id,branch_id,product_id,quantity,unit_price,unit_cost,product_name,expiry_date)
   VALUES(b.id,b.pharmacy_id,b.branch_id,b.product_id,delta,b.selling_price,b.cost_per_unit,b.name,b.expiry_date); END IF;
 END LOOP;

 PERFORM set_config('request.jwt.claims',coalesce(claims,''),true);
 RETURN jsonb_build_object('enabled',true,'capturedAt',statement_timestamp(),
  'reservations',coalesce((SELECT jsonb_agg(to_jsonb(x)||jsonb_build_object('unit_price',x.unit_price::text,'unit_cost',x.unit_cost::text)) FROM afyadawa_private.continuity_reservations x WHERE quantity>0),'[]'),
  'certificates',coalesce((SELECT jsonb_agg(to_jsonb(x)||jsonb_build_object('business',ph.name,'branch',report_branch.name,'branch_code',report_branch.code))
   FROM afyadawa_private.continuity_certificates x JOIN public.pharmacies ph ON ph.id=x.pharmacy_id JOIN public.branches report_branch ON report_branch.id=x.branch_id
   WHERE NOT x.closed AND x.valid_until>now()),'[]'));
END $function$
;
CREATE OR REPLACE FUNCTION public.continuity_prepare() RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_b5623e046fece83d2658();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_6771642339cbecf125ab(_known uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET statement_timeout TO '25s'
AS $function$
DECLARE snapshot jsonb; changed uuid[]; pct integer; release_lines jsonb;
BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 DELETE FROM afyadawa_private.continuity_reservations WHERE quantity=0;
 snapshot:=public.continuity_prepare();
 IF NOT coalesce((snapshot->>'enabled')::boolean,false) THEN RETURN snapshot; END IF;
 SELECT reserve_percent INTO pct FROM afyadawa_private.continuity_control WHERE singleton;
 SELECT coalesce(array_agg(DISTINCT batch_id),'{}') INTO changed FROM (
  SELECT r.batch_id FROM afyadawa_private.continuity_reservations r
  JOIN public.inventory_batches b ON b.id=r.batch_id JOIN public.products p ON p.id=r.product_id
  JOIN public.branches br ON br.id=r.branch_id
  WHERE r.quantity>0 AND (r.unit_price IS DISTINCT FROM p.selling_price OR r.unit_cost IS DISTINCT FROM b.cost_per_unit
   OR r.product_name IS DISTINCT FROM p.name OR r.expiry_date<(clock_timestamp() AT TIME ZONE 'Africa/Dar_es_Salaam')::date
   OR p.is_active IS FALSE OR br.is_active IS FALSE OR NOT public.pharmacy_is_current(r.pharmacy_id)
   OR NOT EXISTS(SELECT 1 FROM afyadawa_private.continuity_certificates c WHERE c.branch_id=r.branch_id AND NOT c.closed AND c.valid_until>now()))
  UNION
  SELECT b.id FROM afyadawa_private.continuity_reservations r JOIN public.inventory_batches b ON b.id=r.batch_id
  WHERE r.quantity>0 GROUP BY b.id,b.quantity HAVING sum(r.quantity)>CASE WHEN b.quantity>1 THEN greatest(1,floor(b.quantity*pct/100.0)::int) ELSE 0 END
 ) changes;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'quantity',quantity) ORDER BY id),'[]') INTO release_lines
 FROM afyadawa_private.continuity_reservations WHERE batch_id=ANY(changed) AND quantity>0;
 snapshot:=jsonb_set(snapshot,'{reservations}',coalesce((SELECT jsonb_agg(entry) FROM jsonb_array_elements(snapshot->'reservations') entry
  WHERE NOT((entry->>'id')::uuid=ANY(coalesce(_known,'{}')))),'[]'));
 RETURN snapshot||jsonb_build_object('rotate',cardinality(changed)>0,'release',release_lines);
END $function$
;
CREATE OR REPLACE FUNCTION public.continuity_prepare_delta(_known uuid[]) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_6771642339cbecf125ab($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_382840dfb32bca5c466f(_id uuid, _lines jsonb, _certificates uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE line jsonb; previous text; fingerprint text:=encode(sha256(convert_to(jsonb_build_array(_lines,_certificates)::text,'UTF8')),'hex'); BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 PERFORM pg_advisory_xact_lock(hashtextextended(_id::text,0));
 SELECT r.request_hash INTO previous FROM afyadawa_private.continuity_releases r WHERE id=_id;
 IF FOUND THEN IF previous IS DISTINCT FROM fingerprint THEN RAISE EXCEPTION 'Release identity mismatch'; END IF; RETURN; END IF;
 FOR line IN SELECT * FROM jsonb_array_elements(_lines) ORDER BY value->>'id' LOOP
  IF coalesce((line->>'quantity')::int,0)<0 THEN RAISE EXCEPTION 'Invalid release'; END IF;
  UPDATE afyadawa_private.continuity_reservations SET quantity=quantity-(line->>'quantity')::int
   WHERE id=(line->>'id')::uuid AND quantity>=(line->>'quantity')::int;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reserved stock release mismatch'; END IF;
 END LOOP;
 UPDATE afyadawa_private.continuity_certificates SET closed=true WHERE id=ANY(_certificates);
 INSERT INTO afyadawa_private.continuity_releases VALUES(_id,fingerprint);
 DELETE FROM afyadawa_private.continuity_reservations WHERE quantity=0;
 DELETE FROM afyadawa_private.continuity_certificates c WHERE closed AND NOT EXISTS(SELECT 1 FROM afyadawa_private.continuity_origins o WHERE o.certificate_id=c.id);
END $function$
;
CREATE OR REPLACE FUNCTION public.continuity_release(_id uuid, _lines jsonb, _certificates uuid[]) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_382840dfb32bca5c466f($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_effe3ea649b7499ce1bf(_pharmacy uuid, _branch uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$ BEGIN
 PERFORM public.require_business_permission(_pharmacy,_branch,'sales.create',true);
 RETURN coalesce((SELECT jsonb_object_agg(batch_id,qty) FROM
   (SELECT batch_id,sum(quantity) qty FROM afyadawa_private.continuity_reservations WHERE pharmacy_id=_pharmacy AND branch_id=_branch AND quantity>0 GROUP BY batch_id) r),'{}');
END $function$
;
CREATE OR REPLACE FUNCTION public.continuity_reserved_by_batch(_pharmacy uuid, _branch uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_effe3ea649b7499ce1bf($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_70edd52fadd5c525e077(_user uuid, _id uuid, _pharmacy uuid, _branch uuid, _payload jsonb, _captured_at timestamp with time zone, _certificate uuid, _allocations jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE fingerprint text; prior public.offline_operations; cert afyadawa_private.continuity_certificates;
 line jsonb; allocation jsonb; reserved afyadawa_private.continuity_reservations; v_subtotal numeric:=0; v_discount numeric;
 amount numeric; claims text:=current_setting('request.jwt.claims',true); result jsonb;
BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(_pharmacy,_branch,'sale',_payload,_captured_at)::text,'UTF8')),'hex');
 PERFORM pg_advisory_xact_lock(hashtextextended(_id::text,0));
 SELECT * INTO prior FROM public.offline_operations WHERE id=_id;
 IF FOUND THEN IF prior.user_id<>_user OR prior.request_hash<>fingerprint THEN RAISE EXCEPTION 'Sale identity mismatch'; END IF; RETURN prior.result; END IF;
 SELECT * INTO cert FROM afyadawa_private.continuity_certificates WHERE id=_certificate AND user_id=_user AND pharmacy_id=_pharmacy AND branch_id=_branch FOR UPDATE;
 IF NOT FOUND OR _captured_at<cert.issued_at OR _captured_at>cert.valid_until OR _captured_at>clock_timestamp()+interval '1 minute' THEN RAISE EXCEPTION 'Outage sale certificate mismatch'; END IF;
 IF _payload->>'method' NOT IN ('cash','mpesa','tigopesa','airtel','card','bank') OR jsonb_array_length(_allocations)=0 THEN RAISE EXCEPTION 'Invalid outage sale'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(_payload->'items') x GROUP BY (x->>'product_id')::uuid HAVING count(*)>1) THEN RAISE EXCEPTION 'Duplicate product'; END IF;
 FOR line IN SELECT * FROM jsonb_array_elements(_payload->'items') LOOP
  IF (line->>'quantity')::int<=0 OR (SELECT sum((a->>'quantity')::int) FROM jsonb_array_elements(_allocations) a WHERE (a->>'product_id')::uuid=(line->>'product_id')::uuid) IS DISTINCT FROM (line->>'quantity')::bigint THEN RAISE EXCEPTION 'Incomplete reservation allocation'; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(_allocations) a WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(_payload->'items') x WHERE (x->>'product_id')::uuid=(a->>'product_id')::uuid)) THEN RAISE EXCEPTION 'Unexpected allocation'; END IF;
 INSERT INTO afyadawa_private.continuity_origins VALUES(_id,_certificate,fingerprint,_captured_at);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',_user,'role','service_role')::text,true);
 PERFORM set_config('afyadawa.continuity_settlement',_id::text,true);
 INSERT INTO public.sales(id,pharmacy_id,branch_id,cashier_id,invoice_number,subtotal,discount,tax,total,payment_status,payment_method,created_at)
 VALUES(_id,_pharmacy,_branch,_user,'CONT-'||upper(_id::text),0,0,0,0,'paid',_payload->>'method',_captured_at);
 FOR allocation IN SELECT * FROM jsonb_array_elements(_allocations) ORDER BY value->>'product_id',value->>'reservation_id' LOOP
  SELECT * INTO reserved FROM afyadawa_private.continuity_reservations WHERE id=(allocation->>'reservation_id')::uuid FOR UPDATE;
  IF NOT FOUND OR reserved.pharmacy_id<>_pharmacy OR reserved.branch_id<>_branch OR reserved.product_id<>(allocation->>'product_id')::uuid
   OR (allocation->>'quantity')::int<=0 OR reserved.quantity<(allocation->>'quantity')::int
   OR reserved.expiry_date<(_captured_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date
   OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(_payload->'items') x WHERE (x->>'product_id')::uuid=reserved.product_id AND (x->>'unit_price')::numeric=reserved.unit_price) THEN RAISE EXCEPTION 'Verified reservation required'; END IF;
  PERFORM 1 FROM public.products WHERE id=reserved.product_id FOR UPDATE;
  PERFORM 1 FROM public.inventory_batches WHERE id=reserved.batch_id FOR UPDATE;
  UPDATE afyadawa_private.continuity_reservations SET quantity=quantity-(allocation->>'quantity')::int WHERE id=reserved.id;
  UPDATE public.inventory_batches SET quantity=quantity-(allocation->>'quantity')::int,updated_at=now() WHERE id=reserved.batch_id;
  amount:=reserved.unit_price*(allocation->>'quantity')::int; v_subtotal:=v_subtotal+amount;
  INSERT INTO public.sale_items(sale_id,product_id,batch_id,quantity,unit_price,total_price,created_at)
  VALUES(_id,reserved.product_id,reserved.batch_id,(allocation->>'quantity')::int,reserved.unit_price,amount,_captured_at);
 UPDATE public.sale_items SET report_unit_cost=reserved.unit_cost,report_product_name=reserved.product_name WHERE sale_id=_id AND product_id=reserved.product_id AND batch_id=reserved.batch_id;
  INSERT INTO public.stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,reference_id,notes,created_by,created_at)
  VALUES(_pharmacy,reserved.product_id,reserved.batch_id,'sale',-(allocation->>'quantity')::int,_id,'Reconciled outage sale',_user,_captured_at);
 END LOOP;
 v_discount:=coalesce((_payload->>'discount')::numeric,0);
 IF v_discount<0 OR v_discount>v_subtotal OR v_discount::text IN ('NaN','Infinity','-Infinity') OR (v_discount>0 AND NOT cert.can_discount) THEN RAISE EXCEPTION 'Invalid discount'; END IF;
 UPDATE public.sales SET subtotal=v_subtotal,discount=v_discount,total=v_subtotal-v_discount WHERE id=_id;
 INSERT INTO public.sale_payments(sale_id,amount,payment_method,reference_code,paid_at) VALUES(_id,v_subtotal-v_discount,_payload->>'method',nullif(_payload->>'reference',''),_captured_at);
 result:=jsonb_build_object('id',_id,'kind','sale','captured_at',_captured_at,'synced_at',clock_timestamp(),'backend','cloudhike');
 INSERT INTO public.offline_operations(id,user_id,pharmacy_id,branch_id,kind,request_hash,captured_at,result)
 VALUES(_id,_user,_pharmacy,_branch,'sale',fingerprint,_captured_at,result);
 INSERT INTO public.audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,_user,'continuity_reconciled','sale',_id::text,jsonb_build_object('certificate',_certificate,'captured_at',_captured_at));
 PERFORM set_config('request.jwt.claims',coalesce(claims,''),true);
 PERFORM set_config('afyadawa.continuity_settlement','',true);
 RETURN result;
END $function$
;
CREATE OR REPLACE FUNCTION public.continuity_settle(_user uuid, _id uuid, _pharmacy uuid, _branch uuid, _payload jsonb, _captured_at timestamp with time zone, _certificate uuid, _allocations jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_70edd52fadd5c525e077($1,$2,$3,$4,$5,$6,$7,$8);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_68c79a1425a0cdaf7616(_user uuid, _pharmacy uuid, _branch uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE claims text:=current_setting('request.jwt.claims',true); result jsonb;
BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',_user,'role','authenticated')::text,true);
 PERFORM public.require_business_permission(_pharmacy,_branch,'sales.create',true);
 PERFORM public.require_business_permission(_pharmacy,_branch,'sales.payments',true);
 IF NOT public.can_access_branch(_pharmacy,_branch) THEN RAISE EXCEPTION 'Branch access denied' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'price',p.selling_price,
 'quantity',public.transfer_available_qty(p.id,_branch,NULL)) ORDER BY p.name),'[]') INTO result
 FROM public.products p WHERE p.pharmacy_id=_pharmacy AND p.is_active IS NOT FALSE;
 PERFORM set_config('request.jwt.claims',coalesce(claims,''),true);
 RETURN result;
END $function$
;
CREATE OR REPLACE FUNCTION public.continuity_source_catalogue(_user uuid, _pharmacy uuid, _branch uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_68c79a1425a0cdaf7616($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_77ff52e038c9180731c6(_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare claims text:=current_setting('request.jwt.claims',true); result jsonb;
begin
 perform afyadawa_private.require_continuity_service();
 if not exists(select 1 from auth.users where id=_user and deleted_at is null and email_confirmed_at is not null and (banned_until is null or banned_until<now())) then
  raise exception 'Sign in again to access checkout.' using errcode='42501';
 end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',_user,'role','authenticated')::text,true);
 select jsonb_build_object('isAdministrator',public.is_platform_admin(),'branches',coalesce(jsonb_agg(jsonb_build_object(
  'id',b.id,'pharmacyId',b.pharmacy_id,'business',p.name,'name',b.name,
  'canDiscount',public.has_business_permission(p.id,b.id,'sales.discount',true)
 ) order by p.name,b.name),'[]')) into result
 from public.branches b join public.pharmacies p on p.id=b.pharmacy_id
 where b.is_active is not false and public.pharmacy_is_current(p.id)
 and public.can_access_branch(p.id,b.id)
 and public.has_business_permission(p.id,b.id,'sales.create',true)
 and public.has_business_permission(p.id,b.id,'sales.payments',true);
 perform set_config('request.jwt.claims',coalesce(claims,''),true);
 return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.continuity_source_context(_user uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_77ff52e038c9180731c6($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_cbc2daecf34b95b890bd(_user uuid, _id uuid, _pharmacy uuid, _branch uuid, _payload jsonb, _captured_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE claims text:=current_setting('request.jwt.claims',true); old_gateway text:=coalesce(current_setting('afyadawa.continuity_gateway',true),'');
 receipt jsonb; fingerprint text; previous public.offline_operations; rejected afyadawa_private.continuity_source_rejections;
BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(_pharmacy,_branch,'sale',_payload,_captured_at)::text,'UTF8')),'hex');
 PERFORM pg_advisory_xact_lock(hashtextextended(_id::text,0));
 -- Resolve an already accepted request before account/permission changes. The
 -- internal worker must still recover its receipt after the cashier is revoked.
 SELECT * INTO previous FROM public.offline_operations WHERE id=_id;
 IF FOUND THEN
  IF previous.user_id<>_user OR previous.request_hash<>fingerprint THEN RAISE EXCEPTION 'Sale identity mismatch' USING ERRCODE='42501'; END IF;
  receipt:=previous.result;
 ELSE
  SELECT * INTO rejected FROM afyadawa_private.continuity_source_rejections WHERE id=_id;
  IF FOUND THEN
   IF rejected.user_id<>_user OR rejected.request_hash<>fingerprint THEN RAISE EXCEPTION 'Sale identity mismatch' USING ERRCODE='42501'; END IF;
   RETURN rejected.result;
  END IF;
  BEGIN
   IF EXISTS(SELECT 1 FROM public.account_onboarding WHERE user_id=_user AND password_required) OR
    NOT EXISTS(SELECT 1 FROM auth.users WHERE id=_user AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL
    AND NOT coalesce(is_anonymous,false) AND (banned_until IS NULL OR banned_until<now())) THEN
    RAISE EXCEPTION 'Account unavailable' USING ERRCODE='42501';
   END IF;
   PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',_user,'role','authenticated')::text,true);
   PERFORM set_config('afyadawa.continuity_gateway','yes',true);
   receipt:=public.sync_offline_operation_v2(_id,_pharmacy,_branch,'sale',_payload,_captured_at);
  EXCEPTION WHEN insufficient_privilege OR raise_exception OR SQLSTATE 'PST01' OR SQLSTATE 'PST02'
   OR check_violation OR invalid_text_representation OR numeric_value_out_of_range THEN
   -- Every business write in the subtransaction is rolled back before this
   -- terminal receipt is stored, preventing later retries from charging it.
   receipt:=jsonb_build_object('status','rejected','code',SQLSTATE,'message',SQLERRM,'synced_at',clock_timestamp());
   INSERT INTO afyadawa_private.continuity_source_rejections VALUES(_id,_user,fingerprint,receipt);
  END;
  PERFORM set_config('request.jwt.claims',coalesce(claims,''),true);
  PERFORM set_config('afyadawa.continuity_gateway',old_gateway,true);
 END IF;
 IF receipt->>'status' IS DISTINCT FROM 'rejected' THEN
  SELECT receipt||jsonb_build_object('backend','supabase','invoice',s.invoice_number,'total',s.total::text)
  INTO receipt FROM public.sales s WHERE s.id=(receipt->>'id')::uuid;
 END IF;
 RETURN receipt;
END $function$
;
CREATE OR REPLACE FUNCTION public.continuity_source_sale(_user uuid, _id uuid, _pharmacy uuid, _branch uuid, _payload jsonb, _captured_at timestamp with time zone) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_cbc2daecf34b95b890bd($1,$2,$3,$4,$5,$6);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_08962093281c8ce6600d(_pharmacy uuid, _batch uuid, _quantity integer, _reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE b inventory_batches%ROWTYPE; reserved bigint; other_stock bigint;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,(SELECT branch_id FROM inventory_batches WHERE id=_batch AND pharmacy_id=_pharmacy),'inventory.adjust',true);
 IF NOT public.can_write_pharmacy(_pharmacy,ARRAY['manager','inventory_manager','pharmacist']::user_role[]) THEN RAISE EXCEPTION 'Stock correction is not permitted'; END IF;
 IF _quantity IS NULL OR _quantity<0 OR trim(coalesce(_reason,''))='' THEN RAISE EXCEPTION 'Non-negative quantity and a reason are required'; END IF;
 SELECT * INTO b FROM inventory_batches WHERE id=_batch AND pharmacy_id=_pharmacy;
 IF NOT FOUND OR NOT coalesce(public.can_access_branch(_pharmacy,b.branch_id),false) THEN RAISE EXCEPTION 'Batch access denied'; END IF;
 PERFORM 1 FROM products WHERE id=b.product_id FOR UPDATE;
 SELECT * INTO b FROM inventory_batches WHERE id=_batch FOR UPDATE;
 SELECT coalesce(sum(i.approved_qty),0) INTO reserved FROM stock_transfer_items i JOIN stock_transfers t ON t.id=i.transfer_id WHERE t.pharmacy_id=_pharmacy AND t.from_branch_id=b.branch_id AND t.status='approved' AND i.product_id=b.product_id;
 SELECT coalesce(sum(quantity),0) INTO other_stock FROM inventory_batches WHERE product_id=b.product_id AND branch_id=b.branch_id AND id<>_batch AND expiry_date>=current_date;
 IF b.expiry_date>=current_date AND other_stock+_quantity<reserved THEN RAISE EXCEPTION 'Stock is reserved for an approved transfer'; END IF;
 UPDATE inventory_batches SET quantity=_quantity,updated_at=now() WHERE id=_batch;
 INSERT INTO stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,notes,created_by) VALUES(_pharmacy,b.product_id,_batch,'adjustment',_quantity-b.quantity,_reason,auth.uid());
END $function$
;
CREATE OR REPLACE FUNCTION public.correct_batch_stock(_pharmacy uuid, _batch uuid, _quantity integer, _reason text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_08962093281c8ce6600d($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_0c4c13750dd19fef755b(_pharmacy uuid, _type text, _payload jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE prefix text; n int; items jsonb := '[]'::jsonb; it jsonb; sub numeric := 0; disc numeric; rate numeric; tx numeric; new_id uuid; v_source_sale_id uuid; q numeric; p numeric;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,(SELECT branch_id FROM sales WHERE id=public.try_uuid(_payload->>'source_sale_id') AND pharmacy_id=_pharmacy),'documents.edit',true);
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT public.can_write_pharmacy(_pharmacy, ARRAY['manager','pharmacist','cashier','accountant','inventory_manager']::public.user_role[]) THEN RAISE EXCEPTION 'Not allowed to create documents for this business'; END IF;
  prefix := CASE _type WHEN 'invoice' THEN 'INV' WHEN 'proforma' THEN 'PRO' WHEN 'delivery_note' THEN 'DN' WHEN 'label' THEN 'LBL' ELSE NULL END;
  IF prefix IS NULL THEN RAISE EXCEPTION 'Unknown document type'; END IF;
  v_source_sale_id := public.try_uuid(_payload->>'source_sale_id');
  IF v_source_sale_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.sales s WHERE s.id = v_source_sale_id AND s.pharmacy_id = _pharmacy) THEN RAISE EXCEPTION 'Sale not found'; END IF;
    SELECT COALESCE(jsonb_agg(jsonb_build_object('name', pr.name, 'description', concat_ws(' ', pr.strength, pr.dosage_form), 'quantity', si.quantity, 'unit_price', si.unit_price, 'barcode', pr.barcode, 'batch', b.batch_number, 'expiry', b.expiry_date)), '[]')
      INTO _payload FROM public.sale_items si JOIN public.products pr ON pr.id = si.product_id LEFT JOIN public.inventory_batches b ON b.id = si.batch_id WHERE si.sale_id = v_source_sale_id;
    _payload := jsonb_build_object('items', _payload, 'discount', (SELECT COALESCE(discount,0) FROM public.sales WHERE id = v_source_sale_id), 'payment_info', (SELECT 'Paid by ' || COALESCE(payment_method,'cash') || ' · ' || invoice_number FROM public.sales WHERE id = v_source_sale_id), 'source_sale_id', v_source_sale_id);
  END IF;
  FOR it IN SELECT * FROM jsonb_array_elements(COALESCE(_payload->'items','[]')) LOOP
    q := COALESCE((it->>'quantity')::numeric, 0); p := COALESCE((it->>'unit_price')::numeric, 0);
    IF q <= 0 OR p < 0 OR COALESCE(trim(it->>'name'),'') = '' THEN RAISE EXCEPTION 'Each line needs a name, quantity above 0 and a price'; END IF;
    items := items || jsonb_build_object('name', it->>'name', 'description', it->>'description', 'quantity', q, 'unit_price', p, 'total', round(q*p, 2), 'barcode', it->>'barcode', 'batch', it->>'batch', 'expiry', it->>'expiry');
    sub := sub + round(q*p, 2);
  END LOOP;
  IF jsonb_array_length(items) = 0 THEN RAISE EXCEPTION 'Add at least one line'; END IF;
  disc := LEAST(GREATEST(COALESCE((_payload->>'discount')::numeric, 0), 0), sub);
  rate := LEAST(GREATEST(COALESCE((_payload->>'tax_rate')::numeric, 0), 0), 100);
  tx := round((sub - disc) * rate / 100, 2);
  PERFORM pg_advisory_xact_lock(hashtext(_pharmacy::text || prefix));
  SELECT COALESCE(MAX(NULLIF(regexp_replace(doc_number, '\D', '', 'g'), '')::int), 0) + 1 INTO n FROM public.business_documents WHERE pharmacy_id = _pharmacy AND doc_type = _type;
  INSERT INTO public.business_documents(pharmacy_id, doc_type, doc_number, status, customer, items, subtotal, discount, tax_rate, tax, total, payment_info, delivery_info, notes, source_sale_id, created_by)
  VALUES (_pharmacy, _type, prefix || '-' || lpad(n::text, 6, '0'),
    CASE WHEN _type = 'invoice' AND v_source_sale_id IS NOT NULL THEN 'paid' WHEN _type = 'proforma' THEN 'draft' ELSE 'issued' END,
    COALESCE(_payload->'customer', '{}'::jsonb), items, sub, disc, rate, tx, sub - disc + tx,
    _payload->>'payment_info', _payload->>'delivery_info', _payload->>'notes', v_source_sale_id, auth.uid())
  RETURNING id INTO new_id;
  INSERT INTO public.business_document_events(document_id, actor_id, action) VALUES (new_id, auth.uid(), 'created');
  RETURN new_id;
END $function$
;
CREATE OR REPLACE FUNCTION public.create_business_document(_pharmacy uuid, _type text, _payload jsonb) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_0c4c13750dd19fef755b($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_092f4f034a3fbd034a01(_pharmacy uuid, _branch uuid, _kind text, _name text, _fingerprint text, _chunks integer, _sources integer, _thread uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE r covlo_document_reviews;
BEGIN
 IF auth.uid() IS NULL OR NOT can_access_covlo_scope(_pharmacy,_branch) THEN RAISE EXCEPTION 'Document scope access denied'; END IF;
 IF _branch IS NULL OR NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy AND is_active) THEN RAISE EXCEPTION 'Choose an active permitted branch'; END IF;
 PERFORM require_business_permission(_pharmacy,_branch,'documents.upload',true);
 IF _kind NOT IN ('inventory','prescription','general') OR length(_name) NOT BETWEEN 1 AND 120 OR _fingerprint !~ '^[a-f0-9]{64}$' OR _chunks NOT BETWEEN 1 AND 200 OR _sources NOT BETWEEN 1 AND 20000 THEN RAISE EXCEPTION 'Invalid document metadata'; END IF;
 IF NOT EXISTS(SELECT 1 FROM covlo_threads WHERE id=_thread AND user_id=auth.uid() AND pharmacy_id=_pharmacy AND branch_id=_branch) THEN RAISE EXCEPTION 'Document conversation scope denied'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('covlo-doc:'||auth.uid()::text,0));
 IF (SELECT count(*) FROM covlo_document_reviews WHERE user_id=auth.uid() AND created_at>now()-interval '1 hour')>=20 THEN RAISE EXCEPTION 'Document review limit reached. Try again later'; END IF;
 INSERT INTO covlo_document_reviews(pharmacy_id,branch_id,user_id,thread_id,kind,file_name,fingerprint,expected_chunks,source_count)
 VALUES(_pharmacy,_branch,auth.uid(),_thread,_kind,_name,_fingerprint,_chunks,_sources) RETURNING * INTO r;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'covlo_document_started','covlo_document_reviews',r.id::text,jsonb_build_object('kind',_kind,'branch_id',_branch,'sections',_chunks));
 RETURN to_jsonb(r);
END $function$
;
CREATE OR REPLACE FUNCTION public.create_covlo_document_review(_pharmacy uuid, _branch uuid, _kind text, _name text, _fingerprint text, _chunks integer, _sources integer, _thread uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_092f4f034a3fbd034a01($1,$2,$3,$4,$5,$6,$7,$8);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_945ec80d1dff65dbd2fd(_pharmacy uuid, _order uuid, _dropoff text, _recipient text, _phone text, _lat double precision, _lng double precision, _note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_id uuid; v_trk text; v_buyer uuid; v_pickup text; v_branch uuid;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,NULL,'deliveries.manage',true);

 IF NOT public.can_write_pharmacy(_pharmacy, ARRAY['manager','pharmacist','cashier','inventory_manager']::public.user_role[]) AND NOT public.is_platform_admin() THEN RAISE EXCEPTION 'You cannot create deliveries for this business'; END IF;
 IF coalesce(trim(_dropoff),'')='' THEN RAISE EXCEPTION 'Delivery address is required'; END IF;
 IF _order IS NOT NULL THEN
  SELECT buyer_pharmacy_id INTO v_buyer FROM public.wholesale_orders WHERE id=_order AND supplier_id=_pharmacy;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found for this supplier'; END IF;
  IF EXISTS(SELECT 1 FROM public.delivery_jobs WHERE wholesale_order_id=_order AND status<>'cancelled') THEN RAISE EXCEPTION 'This order already has a delivery'; END IF;
 END IF;
 SELECT b.id,coalesce(nullif(trim(b.address),''),nullif(concat_ws(', ',nullif(trim(p.address),''),nullif(trim(p.city),'')),'')) INTO v_branch,v_pickup
 FROM public.pharmacies p LEFT JOIN LATERAL (SELECT id,address FROM public.branches WHERE pharmacy_id=p.id AND is_main=true ORDER BY created_at,id LIMIT 1) b ON true WHERE p.id=_pharmacy;
 v_trk:=public.next_tracking_number(_pharmacy);
 INSERT INTO public.delivery_jobs(tracking_number,pharmacy_id,buyer_pharmacy_id,wholesale_order_id,pickup_branch_id,pickup_address,dropoff_address,recipient_name,recipient_phone,dropoff_lat,dropoff_lng,note,created_by)
 VALUES(v_trk,_pharmacy,v_buyer,_order,v_branch,v_pickup,trim(_dropoff),nullif(trim(_recipient),''),nullif(trim(_phone),''),_lat,_lng,nullif(trim(_note),''),auth.uid()) RETURNING id INTO v_id;
 INSERT INTO public.delivery_job_events(job_id,status,actor_id,note) VALUES(v_id,'pending',auth.uid(),'Tracking number '||v_trk||' created');
 RETURN v_id;
END $function$
;
CREATE OR REPLACE FUNCTION public.create_delivery_job(_pharmacy uuid, _order uuid, _dropoff text, _recipient text, _phone text, _lat double precision, _lng double precision, _note text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_945ec80d1dff65dbd2fd($1,$2,$3,$4,$5,$6,$7,$8);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_72a9c44f9f44b661b2ab(_pharmacy uuid, _filters jsonb, _theme text, _kind text, _request uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE existing generated_business_reports; src jsonb; at_time timestamptz:=clock_timestamp(); mode text;
BEGIN
 mode:=CASE _kind WHEN 'sales-ranking' THEN 'ranking' WHEN 'employee' THEN 'employee' WHEN 'shift' THEN 'shift' WHEN 'targets' THEN 'targets' END;
 IF mode IS NULL OR _request IS NULL OR _theme<>ALL(ARRAY['light-navy','midnight-blue','electric-indigo','graphite-dark','sunset-orange','turquoise-contrast','purple-gradient']) THEN RAISE EXCEPTION 'Invalid report request'; END IF;
 IF _theme<>'light-navy' AND NOT report_feature_enabled(_pharmacy,'themes') THEN RAISE EXCEPTION 'Custom report themes unavailable'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('intelligence-report:'||_request::text,0));
 SELECT * INTO existing FROM generated_business_reports WHERE id=_request;
 IF existing.id IS NOT NULL THEN
  IF existing.created_by<>auth.uid() OR existing.pharmacy_id<>_pharmacy OR existing.filters<>_filters OR existing.theme<>_theme OR existing.kind<>_kind THEN RAISE EXCEPTION 'Report request conflicts with an existing request'; END IF;
  at_time:=existing.as_of;
 END IF;
 src:=reporting_source(_pharmacy,_filters,mode,at_time);
 INSERT INTO generated_business_reports(id,pharmacy_id,branch_id,created_by,kind,filters,theme,as_of) VALUES(_request,_pharmacy,try_uuid(_filters->>'branch_id'),auth.uid(),_kind,_filters,_theme,at_time) ON CONFLICT(id) DO NOTHING;
 RETURN jsonb_build_object('id',_request,'theme',_theme,'kind',_kind,'filters',_filters,'source',src);
END $function$
;
CREATE OR REPLACE FUNCTION public.create_intelligence_report(_pharmacy uuid, _filters jsonb, _theme text, _kind text, _request uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_72a9c44f9f44b661b2ab($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_55fd9eba02611574290d(_user_id uuid, _payload jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_plan public.subscription_plans%ROWTYPE;
  v_type text := COALESCE(NULLIF(_payload->>'business_type',''), 'pharmacy');
  v_billing text := COALESCE(NULLIF(_payload->>'billing_choice',''), 'trial');
  v_existing public.pharmacies%ROWTYPE;
  v_id uuid;
  v_email text;
BEGIN
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF v_type NOT IN ('pharmacy','supplier') THEN v_type := 'pharmacy'; END IF;
  IF COALESCE(trim(_payload->>'business_name'),'') = '' THEN RAISE EXCEPTION 'Business name is required'; END IF;
  SELECT * INTO v_plan FROM public.subscription_plans WHERE slug = COALESCE(_payload->>'plan_slug','starter') AND is_active IS NOT FALSE;
  IF v_plan.id IS NULL THEN RAISE EXCEPTION 'Please choose a valid plan'; END IF;
  -- Every plan offers the free 30-day trial.
  IF v_billing NOT IN ('trial','annual') THEN v_billing := 'trial'; END IF;
  SELECT email INTO v_email FROM auth.users WHERE id = _user_id;
  SELECT * INTO v_existing FROM public.pharmacies WHERE owner_id = _user_id ORDER BY created_at DESC LIMIT 1;
  IF v_existing.id IS NOT NULL AND v_existing.status::text <> 'rejected' THEN
    RAISE EXCEPTION 'This account already has a registration';
  END IF;
  IF v_existing.id IS NOT NULL THEN
    UPDATE public.pharmacies SET
      name = trim(_payload->>'business_name'), business_type = v_type, plan_id = v_plan.id, billing_choice = v_billing,
      phone = NULLIF(_payload->>'phone',''), city = COALESCE(NULLIF(_payload->>'city',''), 'Dar es Salaam'),
      address = NULLIF(_payload->>'address',''), registration_number = NULLIF(_payload->>'registration_number',''),
      tax_number = NULLIF(_payload->>'tax_number',''), owner_name = NULLIF(_payload->>'owner_name',''),
      status = 'pending', review_note = NULL, updated_at = now()
    WHERE id = v_existing.id;
    v_id := v_existing.id;
  ELSE
    INSERT INTO public.pharmacies (name, business_type, plan_id, billing_choice, email, phone, city, address,
                                   registration_number, tax_number, owner_name, owner_id, status)
    VALUES (trim(_payload->>'business_name'), v_type, v_plan.id, v_billing, v_email,
            NULLIF(_payload->>'phone',''), COALESCE(NULLIF(_payload->>'city',''), 'Dar es Salaam'),
            NULLIF(_payload->>'address',''), NULLIF(_payload->>'registration_number',''),
            NULLIF(_payload->>'tax_number',''), NULLIF(_payload->>'owner_name',''), _user_id, 'pending')
    RETURNING id INTO v_id;
  END IF;
  IF v_billing = 'annual' AND COALESCE(trim(_payload->>'payment_reference'),'') <> '' THEN
    INSERT INTO public.subscription_payments (pharmacy_id, plan_id, amount_tzs, method, reference, submitted_by)
    VALUES (v_id, v_plan.id, public.plan_yearly_price(v_plan.id),
            COALESCE(NULLIF(_payload->>'payment_method',''), 'mobile_money'), trim(_payload->>'payment_reference'), _user_id);
  END IF;
  INSERT INTO public.audit_logs (pharmacy_id, user_id, action, entity, entity_id, details)
  VALUES (v_id, _user_id, 'registration_submitted', 'pharmacy', v_id::text,
          jsonb_build_object('plan', v_plan.slug, 'billing', v_billing, 'type', v_type));
  RETURN v_id;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.create_registration(_user_id uuid, _payload jsonb) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_55fd9eba02611574290d($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_bf538e383d9a5ae5eb5a(_pharmacy uuid, _branch uuid, _items jsonb, _method text, _discount numeric, _reference text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Africa/Dar_es_Salaam'
AS $function$
DECLARE _id uuid := gen_random_uuid(); _it jsonb; _p record; _b record; _qty int; _need int; _take int;
  _sub numeric := 0; _disc numeric := greatest(coalesce(_discount,0),0); _stock bigint;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,_branch,'sales.create',true);PERFORM public.require_business_permission(_pharmacy,_branch,'sales.payments',true);IF coalesce(_discount,0)>0 THEN PERFORM public.require_business_permission(_pharmacy,_branch,'sales.discount',true); END IF;
  IF NOT public.can_write_pharmacy(_pharmacy, ARRAY['manager','pharmacist','cashier']::user_role[]) THEN
    RAISE EXCEPTION 'You cannot sell for this pharmacy (check your role and subscription)'; END IF;
  IF NOT EXISTS (SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy AND is_active IS NOT FALSE) THEN
    RAISE EXCEPTION 'Choose an open branch'; END IF;
  IF NOT coalesce(public.can_access_branch(_pharmacy,_branch),false) THEN RAISE EXCEPTION 'Branch access denied'; END IF; IF _method NOT IN ('cash','mpesa','tigopesa','airtel','card','bank') THEN RAISE EXCEPTION 'Unknown payment method'; END IF;
  IF jsonb_array_length(coalesce(_items,'[]'::jsonb)) = 0 THEN RAISE EXCEPTION 'The cart is empty'; END IF;

  INSERT INTO sales(id, pharmacy_id, branch_id, cashier_id, invoice_number, subtotal, discount, tax, total, payment_status, payment_method)
  VALUES (_id, _pharmacy, _branch, auth.uid(), 'INV-' || to_char(now(),'YYMMDD') || '-' || upper(substr(_id::text,1,5)), 0, 0, 0, 0, 'paid', _method);

  FOR _it IN SELECT * FROM jsonb_array_elements(_items) ORDER BY value->>'product_id' LOOP
    _qty := (_it->>'quantity')::int;
    IF _qty IS NULL OR _qty <= 0 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
    SELECT * INTO _p FROM products WHERE id = public.try_uuid(_it->>'product_id') AND pharmacy_id=_pharmacy AND is_active IS NOT FALSE;
    IF NOT FOUND THEN RAISE EXCEPTION 'A product is not available'; END IF; PERFORM 1 FROM products WHERE id=_p.id FOR UPDATE;
    SELECT public.transfer_available_qty(_p.id,_branch,NULL) INTO _stock;
    IF _qty > _stock THEN RAISE EXCEPTION USING ERRCODE = 'PST01', MESSAGE = format('Only %s of %s left in this branch', _stock, _p.name); END IF;
    _need := _qty;
    FOR _b IN SELECT * FROM inventory_batches WHERE product_id=_p.id AND branch_id=_branch AND quantity>0 AND expiry_date>=current_date
      ORDER BY expiry_date, id FOR UPDATE LOOP
      EXIT WHEN _need <= 0;
      _take := least(_need, afyadawa_private.continuity_batch_available(_b.id,_b.quantity)); IF _take<=0 THEN CONTINUE; END IF;
      UPDATE inventory_batches SET quantity = quantity - _take, updated_at = now() WHERE id=_b.id;
      INSERT INTO sale_items(sale_id, product_id, batch_id, quantity, unit_price, total_price)
      VALUES (_id, _p.id, _b.id, _take, _p.selling_price, _p.selling_price*_take);
      INSERT INTO stock_movements(pharmacy_id, product_id, batch_id, movement_type, quantity, reference_id, notes, created_by)
      VALUES (_pharmacy, _p.id, _b.id, 'sale', -_take, _id, 'Sale', auth.uid());
      _need := _need - _take;
    END LOOP;
    IF _need > 0 THEN RAISE EXCEPTION USING ERRCODE = 'PST01', MESSAGE = 'Stock changed. The complete sale was rejected; no stock or payment was saved.'; END IF;
    _sub := _sub + _p.selling_price*_qty;
  END LOOP;
  _disc := least(_disc, _sub);
  UPDATE sales SET subtotal=_sub, discount=_disc, total=_sub-_disc WHERE id=_id;
  INSERT INTO sale_payments(sale_id, amount, payment_method, reference_code, paid_at)
  VALUES (_id, _sub-_disc, _method, nullif(trim(_reference),''), now());
  RETURN _id;
END $function$
;
CREATE OR REPLACE FUNCTION public.create_sale(_pharmacy uuid, _branch uuid, _items jsonb, _method text, _discount numeric, _reference text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_bf538e383d9a5ae5eb5a($1,$2,$3,$4,$5,$6);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_d3b8f482464f21b4b89c(_sale uuid, _dropoff text, _recipient text, _phone text, _note text, _pickup_lat double precision, _pickup_lng double precision, _dropoff_lat double precision, _dropoff_lng double precision, _pickup_address text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s public.sales; v uuid; pickup text; trk text;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM sales WHERE id=_sale),(SELECT branch_id FROM sales WHERE id=_sale),'sales.create',true);

 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 SELECT * INTO s FROM public.sales WHERE id=_sale FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Sale not found'; END IF;
 IF NOT public.can_write_pharmacy(s.pharmacy_id,ARRAY['manager','pharmacist','cashier','inventory_manager']::public.user_role[]) OR NOT public.can_access_branch(s.pharmacy_id,s.branch_id) THEN RAISE EXCEPTION 'You cannot dispatch this sale'; END IF;
 SELECT id INTO v FROM public.delivery_jobs WHERE sale_id=_sale AND status NOT IN ('delivered','cancelled','returned'); IF FOUND THEN RETURN v; END IF;
 SELECT id INTO v FROM public.delivery_jobs WHERE sale_id=_sale AND status='delivered' ORDER BY created_at DESC LIMIT 1; IF FOUND THEN RETURN v; END IF;
 IF NOT public.pharmacy_has_plan_feature(s.pharmacy_id,'delivery') THEN RAISE EXCEPTION 'Delivery management requires an eligible current plan'; END IF;
 IF coalesce(trim(_dropoff),'')='' THEN RAISE EXCEPTION 'Delivery address is required'; END IF;
 PERFORM public.validate_delivery_coordinates(_pickup_lat,_pickup_lng);
 PERFORM public.validate_delivery_coordinates(_dropoff_lat,_dropoff_lng);
 -- Branches have no coordinates: canonical address wins over caller snapshots.
 SELECT coalesce(nullif(trim(b.address),''),nullif(concat_ws(', ',nullif(trim(p.address),''),nullif(trim(p.city),'')),'')) INTO pickup FROM public.pharmacies p LEFT JOIN public.branches b ON b.id=s.branch_id AND b.pharmacy_id=p.id WHERE p.id=s.pharmacy_id;
 LOOP
  trk:=public.next_tracking_number(s.pharmacy_id);
  BEGIN
   INSERT INTO public.delivery_jobs(tracking_number,pharmacy_id,sale_id,pickup_branch_id,status,pickup_address,pickup_lat,pickup_lng,dropoff_address,dropoff_lat,dropoff_lng,recipient_name,recipient_phone,note,created_by)
   VALUES(trk,s.pharmacy_id,_sale,s.branch_id,'in_process',pickup,NULL,NULL,trim(_dropoff),_dropoff_lat,_dropoff_lng,nullif(trim(_recipient),''),nullif(trim(_phone),''),nullif(trim(_note),''),auth.uid()) RETURNING id INTO v;
   EXIT;
  EXCEPTION WHEN unique_violation THEN
   SELECT id INTO v FROM public.delivery_jobs WHERE sale_id=_sale AND status NOT IN ('delivered','cancelled','returned'); IF FOUND THEN RETURN v; END IF;
  END;
 END LOOP;
 INSERT INTO public.delivery_job_events(job_id,status,actor_id,action,new_status,note) VALUES(v,'in_process',auth.uid(),'created','in_process','Sent from till');
 RETURN v;
END $function$
;
CREATE OR REPLACE FUNCTION public.create_sale_delivery(_sale uuid, _dropoff text, _recipient text, _phone text, _note text, _pickup_lat double precision, _pickup_lng double precision, _dropoff_lat double precision, _dropoff_lng double precision, _pickup_address text DEFAULT NULL::text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_d3b8f482464f21b4b89c($1,$2,$3,$4,$5,$6,$7,$8,$9,$10);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_6f6eb5a1434d78cc39d2(_sale uuid, _dropoff text, _recipient text, _phone text, _note text)
 RETURNS uuid
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ SELECT public.create_sale_delivery(_sale,_dropoff,_recipient,_phone,_note,NULL::double precision,NULL::double precision,NULL::double precision,NULL::double precision,NULL::text) $function$
;
CREATE OR REPLACE FUNCTION public.create_sale_delivery(_sale uuid, _dropoff text, _recipient text, _phone text, _note text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_6f6eb5a1434d78cc39d2($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_4c52330413e35c7cb6c0(_pharmacy uuid, _branch uuid, _target text, _write boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT auth.uid() IS NOT NULL AND can_access_covlo_scope(_pharmacy,_branch)
 AND EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy AND is_active)
 AND CASE _target
 WHEN 'inventory' THEN has_business_permission(_pharmacy,_branch,'products.import',_write) AND has_business_permission(_pharmacy,NULL,'prices.buying',false) AND has_business_permission(_pharmacy,NULL,'prices.selling',false)
 WHEN 'purchase_draft' THEN has_business_permission(_pharmacy,NULL,'procurement.manage',_write) AND has_business_permission(_pharmacy,NULL,'prices.buying',false) AND has_business_permission(_pharmacy,NULL,'prices.selling',false)
 WHEN 'expense' THEN has_business_permission(_pharmacy,NULL,'expenses.manage',_write) AND has_business_permission(_pharmacy,NULL,'reports.finance',false)
 WHEN 'prescription' THEN has_business_permission(_pharmacy,_branch,'prescriptions.create',_write) OR (EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type='supplier') AND (is_platform_admin() OR is_pharmacy_owner(_pharmacy)) AND has_business_permission(_pharmacy,_branch,'documents.manage',_write))
 WHEN 'employee_document' THEN has_business_permission(_pharmacy,NULL,'staff.view',false) AND has_business_permission(_pharmacy,_branch,'documents.manage',_write)
 WHEN 'receipt' THEN has_business_permission(_pharmacy,NULL,'reports.finance',false) AND has_business_permission(_pharmacy,_branch,'documents.manage',_write)
 WHEN 'general' THEN has_business_permission(_pharmacy,_branch,'documents.manage',_write)
 ELSE false END;
$function$
;
CREATE OR REPLACE FUNCTION public.datamap_allowed(_pharmacy uuid, _branch uuid, _target text, _write boolean DEFAULT false) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_4c52330413e35c7cb6c0($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_c13f7286a930a996d012(_review uuid, _expected integer, _confirmed boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare d public.covlo_document_reviews; a jsonb; w jsonb; prior public.datamap_business_reports; report_id uuid; dest text; dt text;
begin
  select * into d from public.covlo_document_reviews where id=_review and user_id=auth.uid() and kind='general' and session_id is null for update;
  if not found then raise exception 'Document unavailable in your business and branch' using errcode='42501'; end if;
  a:=public.authorize_document_action(d.pharmacy_id,d.branch_id,'edit',d.id);
  if not (a->>'allowed')::boolean then raise exception '%',a->>'reason' using errcode='42501'; end if;
  if _confirmed is distinct from true then raise exception 'Review and explicitly confirm the extracted document'; end if;
  w:=d.business_payload->'working';dt:=w->>'document_type';
  if dt in ('sales_report','financial_report','expense') then perform public.require_business_permission(d.pharmacy_id,d.branch_id,'reports.finance',true); end if;
  if dt='stock_valuation' then perform public.require_business_permission(d.pharmacy_id,d.branch_id,'inventory.valuation',false); end if;
  if d.business_revision is distinct from _expected or w is null or jsonb_array_length(d.business_payload->'sections')<>d.expected_chunks then raise exception 'Review the complete latest extraction before saving'; end if;
  if not exists(select 1 from storage.objects where bucket_id='datamap-originals' and name=d.original_path) then raise exception 'Original document evidence is missing'; end if;
  if not exists(select 1 from afyadawa_private.datamap_verified_originals v join storage.objects o on o.id=v.object_id where v.review_id=d.id and v.fingerprint=d.fingerprint and o.name=d.original_path and o.bucket_id='datamap-originals') then raise exception 'Verified original evidence is required before archiving'; end if;
  dest:=case dt when 'sales_report' then 'sales-reports/overview' when 'financial_report' then 'sales-reports/profit-loss' when 'stock_valuation' then 'inventory' when 'inventory' then 'inventory' when 'purchase_order' then 'orders' when 'expense' then 'expenses' when 'prescription' then 'rx-capture' when 'employee_document' then 'staff' else 'documents' end;
  perform pg_advisory_xact_lock(hashtextextended(d.pharmacy_id::text||d.branch_id::text||d.fingerprint,0));
  select * into prior from public.datamap_business_reports where pharmacy_id=d.pharmacy_id and branch_id=d.branch_id and fingerprint=d.fingerprint;
  if found then
    update public.covlo_document_reviews set business_status=case when prior.review_id=d.id then 'saved' else 'duplicate' end where id=d.id;
    return jsonb_build_object('id',prior.id,'duplicate',prior.review_id<>d.id,'destination',prior.destination);
  end if;
  insert into public.datamap_business_reports(review_id,pharmacy_id,branch_id,created_by,fingerprint,document_type,destination,file_name,original_path,starts_on,ends_on,payload)
    values(d.id,d.pharmacy_id,d.branch_id,auth.uid(),d.fingerprint,dt,dest,d.file_name,d.original_path,nullif(w->'reporting_period'->>'starts_on','')::date,nullif(w->'reporting_period'->>'ends_on','')::date,w) returning id into report_id;
  update public.covlo_document_reviews set business_status='saved',status='committed',result=jsonb_build_object('archive_id',report_id,'destination',dest,'transactional_records_created',0),updated_at=now() where id=d.id;
  insert into public.audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) values(d.pharmacy_id,auth.uid(),'datamap.business.saved','datamap_business_reports',report_id::text,jsonb_build_object('branch_id',d.branch_id,'review_id',d.id,'revision',d.business_revision,'transactional_records_created',0));
  return jsonb_build_object('id',report_id,'duplicate',false,'destination',dest);
end $function$
;
CREATE OR REPLACE FUNCTION public.datamap_archive_business_report(_review uuid, _expected integer, _confirmed boolean) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_c13f7286a930a996d012($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_56328ae7de5b92a7a118(_review uuid, _mime text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare d public.covlo_document_reviews; a jsonb;
begin
  select * into d from public.covlo_document_reviews where id=_review and user_id=auth.uid() and kind='general' and session_id is null for update;
  if not found then raise exception 'Document unavailable in your business and branch' using errcode='42501'; end if;
  a:=public.authorize_document_action(d.pharmacy_id,d.branch_id,'upload',d.id);
  if not (a->>'allowed')::boolean then raise exception '%',a->>'reason' using errcode='42501'; end if;
  if d.business_payload is null then
    update public.covlo_document_reviews set original_path=d.pharmacy_id::text||'/'||auth.uid()::text||'/'||d.id::text||'/original',mime_type=left(_mime,150),
      business_payload='{"sections":[],"working":null}',business_status='uploaded' where id=d.id returning * into d;
  end if;
  return to_jsonb(d);
end $function$
;
CREATE OR REPLACE FUNCTION public.datamap_begin_business_review(_review uuid, _mime text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_56328ae7de5b92a7a118($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_1340032976e993721b44(_pharmacy uuid, _branch uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare a jsonb; result jsonb;
begin
  a:=public.document_action_access(_pharmacy,_branch,'analyze');
  if auth.uid() is null or not (a->>'allowed')::boolean then raise exception 'Missing documents.analyze in this branch' using errcode='42501'; end if;
  select jsonb_object_agg(table_name,columns) into result from (
    select table_name,jsonb_agg(jsonb_build_object('name',column_name,'type',data_type,'nullable',is_nullable='YES') order by ordinal_position) columns
    from information_schema.columns where table_schema='public' and table_name in ('products','inventory_batches','purchase_orders','expenses','prescriptions','business_documents','datamap_business_reports','sales','sale_items','wholesale_orders','pharmacy_memberships') group by table_name
  ) s;
  return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.datamap_business_schema(_pharmacy uuid, _branch uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_1340032976e993721b44($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_f930a4faf0f0da72877e(_review uuid, _expected integer, _status text, _message text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare d public.covlo_document_reviews; a jsonb;
begin
  select * into d from public.covlo_document_reviews where id=_review and user_id=auth.uid() and business_payload is not null for update;
  if not found then raise exception 'Document unavailable in this business and branch' using errcode='42501'; end if;
  a:=public.authorize_document_action(d.pharmacy_id,d.branch_id,'view',d.id);
  if not (a->>'allowed')::boolean then raise exception '%',a->>'reason' using errcode='42501'; end if;
  if d.status='committed' or _expected is distinct from d.business_revision then raise exception 'Document changed or was already saved'; end if;
  if _status is null or _status not in ('analyzing','classified','review','missing_information','duplicate','destination_recommended','permission_restricted','unsupported','failed') then raise exception 'Invalid document processing status'; end if;
  update public.covlo_document_reviews set business_status=_status,last_error=case when _status in ('failed','permission_restricted','unsupported') then left(_message,500) else null end,updated_at=now() where id=d.id;
  insert into public.audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) values(d.pharmacy_id,auth.uid(),'datamap.business.status','covlo_document_reviews',d.id::text,jsonb_build_object('branch_id',d.branch_id,'status',_status,'message',left(_message,500)));
end $function$
;
CREATE OR REPLACE FUNCTION public.datamap_business_status(_review uuid, _expected integer, _status text, _message text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_f930a4faf0f0da72877e($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_475e48cf8e93ff4db03e(_pharmacy uuid, _branch uuid, _name text, _fingerprint text, _chunks integer, _sources integer, _mime text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare a jsonb; d public.covlo_document_reviews; thread uuid;
begin
  a:=public.authorize_document_action(_pharmacy,_branch,'upload',null);
  if not (a->>'allowed')::boolean or not public.can_access_covlo_scope(_pharmacy,_branch)
    or not exists(select 1 from public.branches where id=_branch and pharmacy_id=_pharmacy and is_active)
    then raise exception '%',coalesce(a->>'reason','Authorized active branch required') using errcode='42501'; end if;
  if _name is null or length(_name) not between 1 and 120 or _fingerprint is null or _fingerprint!~'^[a-f0-9]{64}$'
    or _chunks is null or _chunks not between 1 and 200 or _sources is null or _sources not between 1 and 20000 then raise exception 'Invalid document upload metadata'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||_pharmacy::text||_branch::text||_fingerprint,0));
  select * into d from public.covlo_document_reviews where pharmacy_id=_pharmacy and branch_id=_branch and user_id=auth.uid() and fingerprint=_fingerprint and business_payload is not null order by created_at desc limit 1;
  if found then return to_jsonb(d); end if;
  if (select count(*) from public.covlo_document_reviews where user_id=auth.uid() and created_at>now()-interval '1 hour')>=100 then raise exception 'Document upload rate limit reached. Resume an existing review or try later'; end if;
  insert into public.covlo_threads(pharmacy_id,branch_id,user_id,title) values(_pharmacy,_branch,auth.uid(),left('DataMap: '||_name,60)) returning id into thread;
  insert into public.covlo_document_reviews(pharmacy_id,branch_id,user_id,thread_id,kind,file_name,fingerprint,expected_chunks,source_count)
    values(_pharmacy,_branch,auth.uid(),thread,'general',_name,_fingerprint,_chunks,_sources) returning * into d;
  return public.datamap_begin_business_review(d.id,_mime);
end $function$
;
CREATE OR REPLACE FUNCTION public.datamap_create_business_review(_pharmacy uuid, _branch uuid, _name text, _fingerprint text, _chunks integer, _sources integer, _mime text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_475e48cf8e93ff4db03e($1,$2,$3,$4,$5,$6,$7);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_f3dd2e55df8b34b24a89(_session uuid, _name text, _fingerprint text, _mime text, _mode text, _working jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s datamap_sessions;d covlo_document_reviews;t uuid;rid uuid:=gen_random_uuid();
BEGIN
 SELECT * INTO s FROM datamap_sessions WHERE id=_session AND user_id=auth.uid();
 IF s.id IS NULL OR NOT datamap_allowed(s.pharmacy_id,s.branch_id,_working->>'target',true) THEN RAISE EXCEPTION 'Capture scope denied' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(_working->'rows') IS DISTINCT FROM 'array' OR jsonb_array_length(_working->'rows')<>0 THEN RAISE EXCEPTION 'Capture must start with an empty workspace'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('datamap-capture:'||s.id::text,0));
 IF (SELECT count(*) FROM covlo_document_reviews WHERE session_id=s.id)>=200 THEN RAISE EXCEPTION 'Split sessions at 200 captures'; END IF;
 SELECT * INTO d FROM covlo_document_reviews WHERE session_id=s.id AND fingerprint=_fingerprint LIMIT 1;
 IF d.id IS NOT NULL THEN RETURN to_jsonb(d); END IF;
 INSERT INTO covlo_threads(pharmacy_id,branch_id,user_id,title) VALUES(s.pharmacy_id,s.branch_id,auth.uid(),left('DataMap: '||_name,60)) RETURNING id INTO t;
 INSERT INTO covlo_document_reviews(id,pharmacy_id,branch_id,user_id,thread_id,kind,file_name,fingerprint,expected_chunks,source_count,session_id,working,mime_type,capture_mode,original_path,expires_at,page_order)
 VALUES(rid,s.pharmacy_id,s.branch_id,auth.uid(),t,CASE _working->>'target' WHEN 'prescription' THEN 'prescription' WHEN 'inventory' THEN 'inventory' WHEN 'purchase_draft' THEN 'inventory' ELSE 'general' END,left(_name,120),_fingerprint,0,0,s.id,_working,left(_mime,150),_mode,s.pharmacy_id::text||'/'||auth.uid()::text||'/'||s.id::text||'/'||rid::text||'/original',now()+interval '365 days',(SELECT count(*) FROM covlo_document_reviews WHERE session_id=s.id)) RETURNING * INTO d;
 INSERT INTO datamap_versions(review_id,revision,stage,reason,actor_id,snapshot) VALUES(d.id,1,'capture','Capture registered',auth.uid(),_working);
 RETURN to_jsonb(d);
END $function$
;
CREATE OR REPLACE FUNCTION public.datamap_create_capture(_session uuid, _name text, _fingerprint text, _mime text, _mode text, _working jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_f3dd2e55df8b34b24a89($1,$2,$3,$4,$5,$6);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_dc78060536bc67431820(_pharmacy uuid, _branch uuid, _name text, _target text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s datamap_sessions;
BEGIN
 IF NOT datamap_allowed(_pharmacy,_branch,_target,true) THEN RAISE EXCEPTION 'DataMap permission denied' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('datamap-session:'||auth.uid()::text,0));
 IF (SELECT count(*) FROM datamap_sessions WHERE user_id=auth.uid() AND created_at>now()-interval '1 hour')>=40 THEN RAISE EXCEPTION 'Session limit reached'; END IF;
 INSERT INTO datamap_sessions(pharmacy_id,branch_id,user_id,name) VALUES(_pharmacy,_branch,auth.uid(),_name) RETURNING * INTO s;
 RETURN to_jsonb(s);
END $function$
;
CREATE OR REPLACE FUNCTION public.datamap_create_session(_pharmacy uuid, _branch uuid, _name text, _target text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_dc78060536bc67431820($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_801ebcd06f8752375fc9(_review uuid, _write boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT EXISTS(SELECT 1 FROM covlo_document_reviews d WHERE d.id=_review AND d.session_id IS NOT NULL AND d.user_id=auth.uid()
 AND (public.document_action_access(d.pharmacy_id,d.branch_id,'view')->>'allowed')::boolean
 AND (NOT _write OR (public.document_action_access(d.pharmacy_id,d.branch_id,'edit')->>'allowed')::boolean)
 AND (NOT _write OR d.working->>'target'<>'inventory' OR (public.document_action_access(d.pharmacy_id,d.branch_id,'import')->>'allowed')::boolean)
 AND datamap_allowed(d.pharmacy_id,d.branch_id,d.working->>'target',_write)
 AND NOT EXISTS(SELECT 1 FROM datamap_versions v WHERE v.review_id=d.id AND
 (NOT datamap_allowed(d.pharmacy_id,d.branch_id,v.snapshot->>'target',_write)
 OR (_write AND v.snapshot->>'target'='inventory' AND NOT (public.document_action_access(d.pharmacy_id,d.branch_id,'import')->>'allowed')::boolean))));
$function$
;
CREATE OR REPLACE FUNCTION public.datamap_document_allowed(_review uuid, _write boolean DEFAULT false) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_801ebcd06f8752375fc9($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_44f5af9d70947f30d93e(_capture uuid, _parent uuid, _row text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d covlo_document_reviews;p covlo_document_reviews;
BEGIN
 PERFORM 1 FROM covlo_document_reviews WHERE id IN(_capture,_parent) ORDER BY id FOR UPDATE;
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_capture AND user_id=auth.uid();SELECT * INTO p FROM covlo_document_reviews WHERE id=_parent AND user_id=auth.uid();
 IF d.id IS NULL OR p.id IS NULL OR d.id=p.id OR NOT datamap_document_allowed(d.id,true) OR NOT datamap_document_allowed(p.id,true) OR d.pharmacy_id<>p.pharmacy_id OR d.branch_id<>p.branch_id OR d.session_id<>p.session_id OR d.status='committed' OR p.status='committed' OR d.capture_mode NOT IN ('packaging','barcode') OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p.working->'rows') r WHERE r->>'id'=_row) THEN RAISE EXCEPTION 'Capture must belong to this authorized staged product and branch' USING ERRCODE='42501'; END IF;
 IF d.parent_capture_id IS NOT NULL AND (d.parent_capture_id<>p.id OR d.target_row_id<>_row) THEN RAISE EXCEPTION 'This capture is already assigned to another staged row'; END IF;
 UPDATE covlo_document_reviews SET parent_capture_id=p.id,target_row_id=_row,updated_at=now() WHERE id=d.id RETURNING * INTO d;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(d.pharmacy_id,auth.uid(),'datamap_capture_linked','covlo_document_reviews',d.id::text,jsonb_build_object('parent_review',p.id,'row',_row,'branch_id',d.branch_id));
 RETURN to_jsonb(d);
END $function$
;
CREATE OR REPLACE FUNCTION public.datamap_link_capture(_capture uuid, _parent uuid, _row text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_44f5af9d70947f30d93e($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_87edc7733322127da967(_parent uuid, _expected integer, _children uuid[], _confirmed boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d covlo_document_reviews;c covlo_document_reviews;w jsonb;r jsonb;newrows jsonb;refs jsonb;
BEGIN
 IF _confirmed IS DISTINCT FROM true OR _children IS NULL OR cardinality(_children) NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'Confirm related pages before combining'; END IF;
 -- Lock in a deterministic order across all pages/devices.
 PERFORM 1 FROM covlo_document_reviews WHERE id=ANY(array_append(_children,_parent)) ORDER BY id FOR UPDATE;
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_parent AND user_id=auth.uid();
 IF d.id IS NULL OR NOT datamap_document_allowed(d.id,true) THEN RAISE EXCEPTION 'Document grouping access denied'; END IF;
 IF (_expected IS NULL OR d.work_revision<>_expected) OR d.status='committed' OR d.group_id IS NOT NULL OR d.chunks='[]' OR jsonb_array_length(d.chunks)<>d.expected_chunks THEN RAISE EXCEPTION 'Complete extraction and use an ungrouped draft as the first page'; END IF;
 w:=d.working;
 FOR c IN SELECT * FROM covlo_document_reviews WHERE id=ANY(_children) ORDER BY array_position(_children,id) LOOP
  IF c.id=d.id OR c.user_id<>auth.uid() OR c.pharmacy_id<>d.pharmacy_id OR c.branch_id<>d.branch_id OR c.session_id<>d.session_id OR NOT datamap_document_allowed(c.id,true) OR c.status='committed' OR c.group_id IS NOT NULL OR c.working->>'target'<>w->>'target' OR jsonb_array_length(c.chunks)<>c.expected_chunks OR c.chunks='[]' THEN RAISE EXCEPTION 'Only complete, related drafts in the same user, session, branch and destination can be combined'; END IF;
  IF nullif(w->'meta'->>'reference','') IS NOT NULL AND nullif(c.working->'meta'->>'reference','') IS NOT NULL AND lower(w->'meta'->>'reference')<>lower(c.working->'meta'->>'reference') THEN RAISE EXCEPTION 'Document references differ. Keep unrelated documents separate'; END IF;
  IF nullif(w->'meta'->>'supplier_name','') IS NOT NULL AND nullif(c.working->'meta'->>'supplier_name','') IS NOT NULL AND lower(w->'meta'->>'supplier_name')<>lower(c.working->'meta'->>'supplier_name') THEN RAISE EXCEPTION 'Supplier identities differ. Do not combine these documents'; END IF;
  IF nullif(w->'meta'->>'currency','') IS NOT NULL AND nullif(c.working->'meta'->>'currency','') IS NOT NULL AND upper(w->'meta'->>'currency')<>upper(c.working->'meta'->>'currency') THEN RAISE EXCEPTION 'Currencies differ. Keep these documents separate until a verified conversion is approved'; END IF; newrows:='[]';
  FOR r IN SELECT * FROM jsonb_array_elements(c.working->'rows') LOOP
   newrows:=newrows||jsonb_build_array(r||jsonb_build_object('id',c.id::text||':'||md5(r->>'id'),'values',r->'values'||jsonb_build_object('source_document_id',c.id)));
  END LOOP;
  w:=jsonb_set(w,'{rows}',w->'rows'||newrows);
  INSERT INTO datamap_document_links(parent_id,child_id,child_revision,created_by) VALUES(d.id,c.id,c.work_revision,auth.uid());
  UPDATE covlo_document_reviews SET group_id=d.id,processing_status='archived',updated_at=now() WHERE id=c.id;
 END LOOP;
 IF (SELECT count(*) FROM datamap_document_links WHERE parent_id=d.id)<>cardinality(_children) THEN RAISE EXCEPTION 'One or more selected pages are missing or repeated'; END IF;
 PERFORM datamap_save(d.id,_expected,w,'Combined explicitly confirmed related pages; originals preserved');
 UPDATE covlo_document_reviews SET group_id=id WHERE id=d.id RETURNING * INTO d;
 RETURN to_jsonb(d);
END $function$
;
CREATE OR REPLACE FUNCTION public.datamap_merge_documents(_parent uuid, _expected integer, _children uuid[], _confirmed boolean) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_87edc7733322127da967($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_d1694da0d9d6af69372e(_review uuid, _expected integer, _dry_run boolean DEFAULT true, _confirmed boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d covlo_document_reviews;c covlo_document_reviews;l datamap_document_links;outcome jsonb;r jsonb;source text;supplier uuid;
BEGIN
 IF _dry_run IS NULL OR _confirmed IS NULL OR _expected IS NULL OR (NOT _dry_run AND _confirmed IS DISTINCT FROM true) THEN RAISE EXCEPTION 'Explicit mode, current revision and human confirmation are required'; END IF;
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_document_allowed(d.id,true) THEN RAISE EXCEPTION 'DataMap scope denied'; END IF;
 IF d.parent_capture_id IS NOT NULL THEN RAISE EXCEPTION 'This is supporting evidence for another staged document. Approve its fields on the linked parent row'; END IF; IF d.group_id IS NOT NULL AND d.group_id<>d.id THEN RAISE EXCEPTION 'This page belongs to a combined document. Open the first page to import'; END IF;
 IF d.status='committed' THEN RETURN d.result; END IF;
 FOR l IN SELECT * FROM datamap_document_links WHERE parent_id=d.id ORDER BY child_id LOOP
  SELECT * INTO c FROM covlo_document_reviews WHERE id=l.child_id FOR UPDATE;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(c.chunks) section WHERE section->'analysis'->>'document_type'='proforma') AND d.working->>'target'<>'purchase_draft' THEN RAISE EXCEPTION 'A related original is a proforma. The combined document must remain a draft purchase'; END IF; IF c.work_revision<>l.child_revision OR c.status='committed' OR NOT datamap_document_allowed(c.id,true) THEN RAISE EXCEPTION 'A related page changed or is outside current permissions. Separate and review the pages again'; END IF;
 END LOOP;
 outcome:=datamap_post_guarded(_review,_expected,_dry_run,_confirmed);
 IF NOT _dry_run THEN
  UPDATE covlo_document_reviews SET status='committed',processing_status='imported',imported_at=now(),result=outcome||jsonb_build_object('combined_into',d.id),updated_at=now() WHERE id IN(SELECT child_id FROM datamap_document_links WHERE parent_id=d.id);
  FOR r IN SELECT * FROM jsonb_array_elements(d.working->'rows') LOOP
   IF NOT coalesce((r->>'excluded')::boolean,false) AND coalesce((r->>'remember_alias')::boolean,false) AND coalesce((r->>'match_confirmed')::boolean,false) AND nullif(r->>'matched_product_id','') IS NOT NULL THEN
    source:=nullif(btrim(r->'values'->>'source_name'),'');supplier:=nullif(d.working->'meta'->>'supplier_id','')::uuid;
    IF source IS NOT NULL AND EXISTS(SELECT 1 FROM products WHERE id=(r->>'matched_product_id')::uuid AND pharmacy_id=d.pharmacy_id) AND (supplier IS NULL OR EXISTS(SELECT 1 FROM suppliers WHERE id=supplier AND pharmacy_id=d.pharmacy_id)) THEN
     INSERT INTO datamap_product_aliases(pharmacy_id,supplier_id,alias,product_id,approved_by,review_id) VALUES(d.pharmacy_id,supplier,source,(r->>'matched_product_id')::uuid,auth.uid(),d.id) ON CONFLICT DO NOTHING;
    END IF;
   END IF;
  END LOOP;
 END IF;
 RETURN outcome;
END $function$
;
CREATE OR REPLACE FUNCTION public.datamap_post(_review uuid, _expected integer, _dry_run boolean DEFAULT true, _confirmed boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_d1694da0d9d6af69372e($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_8798112f1897ca9db3fa(_review uuid, _expected integer, _dry_run boolean DEFAULT true, _confirmed boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d covlo_document_reviews;r jsonb;b jsonb;cost numeric;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() AND session_id IS NOT NULL FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_document_allowed(d.id,true) THEN RAISE EXCEPTION 'DataMap access denied' USING ERRCODE='42501'; END IF;
 IF d.status='committed' THEN RETURN d.result; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(d.chunks) c WHERE c->'analysis'->>'document_type'='proforma') AND d.working->>'target'<>'purchase_draft' THEN RAISE EXCEPTION 'The original extraction identifies a proforma. It must remain a draft purchase'; END IF;
 FOR r IN SELECT * FROM jsonb_array_elements(d.working->'rows') LOOP
  IF coalesce((r->>'excluded')::boolean,false) THEN CONTINUE; END IF;
  FOR b IN SELECT * FROM jsonb_array_elements(coalesce(r->'batches','[]')) LOOP
   IF nullif(b->>'capture_id','') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM covlo_document_reviews cap WHERE cap.id=(b->>'capture_id')::uuid AND cap.user_id=auth.uid() AND cap.pharmacy_id=d.pharmacy_id AND cap.branch_id=d.branch_id AND cap.parent_capture_id=d.id AND cap.target_row_id=r->>'id') THEN RAISE EXCEPTION 'The physical batch capture does not belong to this reviewed row'; END IF; cost:=coalesce(nullif(b->>'cost_per_unit','')::numeric,nullif(r->'values'->>'cost_price','')::numeric);
   IF cost IS NULL OR cost<0 OR cost>1e12 OR cost::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Verify every physical batch purchase cost'; END IF;
   IF nullif(b->>'manufacturing_date','') IS NOT NULL AND ((b->>'manufacturing_date')::date>current_date OR (b->>'manufacturing_date')::date>(b->>'expiry_date')::date) THEN RAISE EXCEPTION 'Verify manufacturing date against receipt and expiry dates'; END IF;
  END LOOP;
 END LOOP;
 RETURN datamap_post_transaction(_review,_expected,_dry_run,_confirmed);
END $function$
;
CREATE OR REPLACE FUNCTION public.datamap_post_guarded(_review uuid, _expected integer, _dry_run boolean DEFAULT true, _confirmed boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_8798112f1897ca9db3fa($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_6a60aa20b5bf8f70bd49(_review uuid, _expected integer, _dry_run boolean DEFAULT true, _confirmed boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d covlo_document_reviews;w jsonb;r jsonb;v jsonb;p products;b branches;batch jsonb;ids jsonb:='[]';snapshots jsonb:='[]';
 target text;pid uuid;recordid uuid;orderid uuid;category text;entry jsonb;items jsonb;medicine jsonb;count_rows integer:=0;total numeric:=0;cost numeric;sell numeric;qty integer;tokens jsonb:='{}';nowversion text;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() AND session_id IS NOT NULL FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_document_allowed(d.id,true) THEN RAISE EXCEPTION 'DataMap posting access denied' USING ERRCODE='42501'; END IF;
 IF d.status='committed' THEN RETURN d.result; END IF;
 IF (_expected IS NULL OR d.work_revision<>_expected) OR d.processing_status='archived' THEN RAISE EXCEPTION 'Document changed. Reload before approving' USING ERRCODE='40001'; END IF;
 IF jsonb_array_length(d.raw_sources)=0 OR jsonb_array_length(d.chunks)<>d.expected_chunks THEN RAISE EXCEPTION 'Extract and review every section first'; END IF;
 w:=d.working;target:=w->>'target';
 IF target NOT IN ('inventory','purchase_draft','expense','prescription') THEN RAISE EXCEPTION 'This document is for review, export and archive. It cannot post operational records'; END IF;
 IF coalesce((w->'meta'->>'purpose_confirmed')::boolean,false) IS NOT TRUE THEN RAISE EXCEPTION 'Confirm the destination and document purpose'; END IF;
 IF target IN ('inventory','purchase_draft','expense') AND (w->'meta'->>'currency'<>'TZS' OR coalesce((w->'meta'->>'currency_confirmed')::boolean,false) IS NOT TRUE) THEN RAISE EXCEPTION 'Confirm TZS currency; foreign currency conversion requires separate approval'; END IF;
 IF w->'meta'->>'document_type'='proforma' AND target<>'purchase_draft' THEN RAISE EXCEPTION 'A proforma must remain a draft purchase; it cannot receive stock or confirm a payment'; END IF;
 SELECT * INTO b FROM branches WHERE id=d.branch_id AND pharmacy_id=d.pharmacy_id AND is_active FOR SHARE;
 IF b.id IS NULL OR NOT can_access_branch(d.pharmacy_id,b.id) THEN RAISE EXCEPTION 'Branch is no longer available'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('datamap-post:'||d.pharmacy_id::text||':'||d.branch_id::text||':'||d.fingerprint,0));
 IF EXISTS(SELECT 1 FROM covlo_document_reviews WHERE id<>d.id AND pharmacy_id=d.pharmacy_id AND branch_id=d.branch_id AND fingerprint=d.fingerprint AND status='committed') THEN RAISE EXCEPTION 'This source has already been imported. Open its saved history'; END IF;
 IF target='purchase_draft' THEN
  IF NOT coalesce((w->'meta'->>'supplier_confirmed')::boolean,false) OR NOT EXISTS(SELECT 1 FROM suppliers WHERE id=(w->'meta'->>'supplier_id')::uuid AND pharmacy_id=d.pharmacy_id AND is_active) THEN RAISE EXCEPTION 'Select and confirm the registered supplier'; END IF;
  IF NOT _dry_run THEN
   INSERT INTO purchase_orders(pharmacy_id,supplier_id,order_number,status,total_amount,created_by) VALUES(d.pharmacy_id,(w->'meta'->>'supplier_id')::uuid,'DM-'||d.id::text,'draft',0,auth.uid()) RETURNING id INTO orderid;
  END IF;
 END IF;
 FOR r IN SELECT * FROM jsonb_array_elements(w->'rows') LOOP
  IF coalesce((r->>'excluded')::boolean,false) THEN CONTINUE; END IF;
  count_rows:=count_rows+1;v:=r->'values';pid:=NULL;
  IF target IN ('inventory','purchase_draft') THEN
   IF coalesce((r->>'match_confirmed')::boolean,false) IS NOT TRUE OR coalesce((r->>'price_confirmed')::boolean,false) IS NOT TRUE OR coalesce((r->>'cost_confirmed')::boolean,false) IS NOT TRUE THEN RAISE EXCEPTION 'Confirm product identity, selling price and purchase units for row %',r->>'id'; END IF;
   IF nullif(btrim(v->>'name'),'') IS NULL OR nullif(btrim(v->>'sku'),'') IS NULL OR nullif(btrim(v->>'unit_of_measurement'),'') IS NULL THEN RAISE EXCEPTION 'Name, SKU and selling unit are required on row %',r->>'id'; END IF;
   cost:=nullif(v->>'cost_price','')::numeric;sell:=nullif(v->>'selling_price','')::numeric;
   IF cost IS NULL OR sell IS NULL OR cost<0 OR sell<0 OR cost>1e12 OR sell>1e12 OR cost::text IN ('NaN','Infinity','-Infinity') OR sell::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Verify finite non-negative purchase and selling prices'; END IF;
   IF nullif(r->>'matched_product_id','') IS NOT NULL THEN
    SELECT * INTO p FROM products WHERE id=(r->>'matched_product_id')::uuid AND pharmacy_id=d.pharmacy_id AND is_active FOR UPDATE;
    IF p.id IS NULL OR p.updated_at::text::timestamptz IS DISTINCT FROM nullif(r->>'matched_updated_at','')::timestamptz THEN RAISE EXCEPTION 'Matched product changed or is unavailable. Match again before importing' USING ERRCODE='40001'; END IF;
    pid:=p.id;tokens:=tokens||jsonb_build_object(p.id,p.updated_at);
   ELSIF EXISTS(SELECT 1 FROM products WHERE pharmacy_id=d.pharmacy_id AND (lower(sku)=lower(v->>'sku') OR lower(regexp_replace(name,'[^[:alnum:]]','','g'))=lower(regexp_replace(v->>'name','[^[:alnum:]]','','g')))) THEN RAISE EXCEPTION 'Product already exists. Match row % to the registered product',r->>'id'; END IF;
   category:=nullif(btrim(v->>'category_name'),'');
   IF pid IS NULL AND category IS NOT NULL AND NOT EXISTS(SELECT 1 FROM categories WHERE pharmacy_id=d.pharmacy_id AND lower(name)=lower(category)) THEN
    IF NOT coalesce((w->>'create_categories')::boolean,false) THEN RAISE EXCEPTION 'Resolve category % or approve its creation',category; END IF;
    PERFORM require_business_permission(d.pharmacy_id,NULL,'products.edit',true);
    IF NOT _dry_run THEN PERFORM save_business_entry(d.pharmacy_id,'categories',jsonb_build_object('name',category,'slug','dm-'||substr(md5(category),1,16)),NULL); END IF;
   END IF;
   IF pid IS NULL THEN
    PERFORM require_business_permission(d.pharmacy_id,NULL,'products.create',true);
    IF NOT _dry_run THEN
     SELECT jsonb_object_agg(key,value) INTO entry FROM jsonb_each(v) WHERE key=ANY(ARRAY['name','sku','barcode','generic_name','brand_name','dosage_form','strength','unit_of_measurement','packaging','cost_price','selling_price','category_name','supplier_name','is_prescription_required']);
     pid:=save_business_entry(d.pharmacy_id,'products',entry||jsonb_build_object('quantity','0','is_active',true),NULL);
    END IF;
   ELSIF coalesce((r->>'update_selling_price')::boolean,false) THEN
    PERFORM require_business_permission(d.pharmacy_id,NULL,'products.edit',true);
    IF NOT _dry_run THEN UPDATE products SET selling_price=sell,updated_at=now() WHERE id=pid AND pharmacy_id=d.pharmacy_id; END IF;
   END IF;
   IF target='purchase_draft' OR coalesce((w->>'receive_stock')::boolean,false) THEN
    IF coalesce(v->>'quantity','') !~ '^[0-9]+$' OR (v->>'quantity')::numeric NOT BETWEEN 1 AND 1000000 THEN RAISE EXCEPTION 'Verify received/ordered whole-number quantity on row %',r->>'id'; END IF;
    qty:=(v->>'quantity')::integer;total:=total+qty*cost;
    IF target='purchase_draft' THEN
     IF NOT _dry_run THEN INSERT INTO purchase_order_items(purchase_order_id,product_id,quantity,unit_cost,total_cost) VALUES(orderid,pid,qty,cost,qty*cost); END IF;
    ELSE
     PERFORM require_business_permission(d.pharmacy_id,d.branch_id,'inventory.receive',true);
     IF coalesce((w->'meta'->>'physical_receipt_confirmed')::boolean,false) IS NOT TRUE THEN RAISE EXCEPTION 'Confirm physical stock receipt separately'; END IF;
     items:=CASE WHEN jsonb_array_length(coalesce(r->'batches','[]'))>0 THEN r->'batches' ELSE jsonb_build_array(jsonb_build_object('batch_number',v->>'batch_number','expiry_date',v->>'expiry_date','quantity',qty,'cost_per_unit',cost)) END;
     IF (SELECT sum((x->>'quantity')::numeric) FROM jsonb_array_elements(items) x)<>qty THEN RAISE EXCEPTION 'Physical batch quantities do not match the approved total'; END IF;
     FOR batch IN SELECT * FROM jsonb_array_elements(items) LOOP
      IF nullif(btrim(batch->>'batch_number'),'') IS NULL OR nullif(batch->>'expiry_date','') IS NULL OR (batch->>'expiry_date')::date<current_date OR coalesce(batch->>'quantity','') !~ '^[0-9]+$' OR (batch->>'quantity')::numeric NOT BETWEEN 1 AND 1000000 THEN RAISE EXCEPTION 'Verify physical batch number, unexpired expiry date and positive quantity'; END IF;
      IF NOT _dry_run THEN
       recordid:=save_business_entry(d.pharmacy_id,'batches',jsonb_build_object('product_sku',(SELECT sku FROM products WHERE id=pid),'branch_code',b.code,'quantity',batch->>'quantity','cost_per_unit',coalesce(nullif(batch->>'cost_per_unit',''),cost::text),'batch_number',batch->>'batch_number','expiry_date',batch->>'expiry_date','manufacturing_date',batch->>'manufacturing_date'),NULL);
       ids:=ids||jsonb_build_array(jsonb_build_object('row',r->>'id','table','inventory_batches','id',recordid));
       snapshots:=snapshots||jsonb_build_array(jsonb_build_object('table','inventory_batches','id',recordid,'record',(SELECT to_jsonb(ib) FROM inventory_batches ib WHERE id=recordid)));
      END IF;
     END LOOP;
    END IF;
   END IF;
   IF NOT _dry_run THEN
    ids:=ids||jsonb_build_array(jsonb_build_object('row',r->>'id','table','products','id',pid));
    snapshots:=snapshots||jsonb_build_array(jsonb_build_object('table','products','id',pid,'record',(SELECT to_jsonb(pr) FROM products pr WHERE id=pid)));
   END IF;
  ELSIF target='expense' THEN
   IF nullif(v->>'category','') IS NULL OR nullif(v->>'expense_date','') IS NULL OR nullif(v->>'amount','') IS NULL OR (v->>'amount')::numeric<=0 OR (v->>'amount')::numeric>1e12 OR (v->>'amount')::numeric::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Verify expense category, date and positive finite amount'; END IF;
   PERFORM (v->>'expense_date')::date;
   IF NOT _dry_run THEN
    INSERT INTO expenses(pharmacy_id,category,amount,expense_date,description,recorded_by) VALUES(d.pharmacy_id,left(v->>'category',200),(v->>'amount')::numeric,(v->>'expense_date')::date,left(v->>'description',4000),auth.uid()) RETURNING id INTO recordid;
    ids:=ids||jsonb_build_array(jsonb_build_object('row',r->>'id','table','expenses','id',recordid));
    snapshots:=snapshots||jsonb_build_array(jsonb_build_object('table','expenses','id',recordid,'record',(SELECT to_jsonb(e) FROM expenses e WHERE id=recordid)));
   END IF;
  ELSE
   IF NOT coalesce((r->>'match_confirmed')::boolean,false) OR nullif(v->>'patient_name','') IS NULL THEN RAISE EXCEPTION 'Verify the prescription transcription and patient'; END IF;
   items:=(v->>'medicines')::jsonb;
   IF jsonb_typeof(items) IS DISTINCT FROM 'array' OR jsonb_array_length(items) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Select the exact medicine products'; END IF;
   entry:='[]';
   FOR medicine IN SELECT * FROM jsonb_array_elements(items) LOOP
    SELECT * INTO p FROM products WHERE id=nullif(medicine->>'product_id','')::uuid AND pharmacy_id=d.pharmacy_id AND is_active;
    IF p.id IS NULL OR coalesce((medicine->>'uncertain')::boolean,true) OR coalesce(medicine->>'quantity','') !~ '^[0-9]+$' OR (medicine->>'quantity')::numeric NOT BETWEEN 1 AND 100000 THEN RAISE EXCEPTION 'Resolve uncertain medicine identities and quantities before pending capture'; END IF;
    entry:=entry||jsonb_build_array(jsonb_build_object('product_id',p.id,'name',p.name,'quantity',(medicine->>'quantity')::integer,'instructions',left(medicine->>'instructions',1000)));
   END LOOP;
   IF NOT _dry_run THEN
    INSERT INTO prescriptions(pharmacy_id,branch_id,created_by,patient_name,patient_phone,prescriber,notes,items,status) VALUES(d.pharmacy_id,d.branch_id,auth.uid(),left(v->>'patient_name',200),left(v->>'patient_phone',50),left(v->>'prescriber',200),left(v->>'notes',4000),entry,'pending') RETURNING id INTO recordid;
    ids:=ids||jsonb_build_array(jsonb_build_object('row',r->>'id','table','prescriptions','id',recordid));
    snapshots:=snapshots||jsonb_build_array(jsonb_build_object('table','prescriptions','id',recordid,'record',(SELECT to_jsonb(pr) FROM prescriptions pr WHERE id=recordid)));
   END IF;
  END IF;
 END LOOP;
 IF count_rows=0 THEN RAISE EXCEPTION 'At least one included row is required'; END IF;
 IF _dry_run THEN
  UPDATE covlo_document_reviews SET validation=jsonb_build_object('token',gen_random_uuid(),'revision',work_revision,'validated_at',now(),'issues','[]'::jsonb,'ready',true,'impact',jsonb_build_object('rows',count_rows),'product_versions',tokens),processing_status='validated',updated_at=now() WHERE id=d.id RETURNING * INTO d;
  RETURN d.validation;
 END IF;
 IF _confirmed IS DISTINCT FROM true OR d.validation IS NULL OR (d.validation->>'revision')::integer<>d.work_revision THEN RAISE EXCEPTION 'Validate the latest saved version, then confirm the import'; END IF;
 IF orderid IS NOT NULL THEN
  UPDATE purchase_orders SET total_amount=total WHERE id=orderid;
  ids:=ids||jsonb_build_array(jsonb_build_object('row','document','table','purchase_orders','id',orderid));
  snapshots:=snapshots||jsonb_build_array(jsonb_build_object('table','purchase_orders','id',orderid,'record',(SELECT to_jsonb(po) FROM purchase_orders po WHERE id=orderid)));
 END IF;
 entry:=jsonb_build_object('rows_imported',count_rows,'target',target,'records',ids,'snapshots',snapshots,'committed_at',now(),'review_id',d.id,'revision',d.work_revision);
 UPDATE covlo_document_reviews SET status='committed',result=entry,imported_at=now(),processing_status='imported',updated_at=now() WHERE id=d.id;
 INSERT INTO datamap_versions(review_id,revision,stage,reason,actor_id,snapshot) VALUES(d.id,d.work_revision+1,'committed','Approved atomic import',auth.uid(),w);
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(d.pharmacy_id,auth.uid(),'datamap_imported','covlo_document_reviews',d.id::text,jsonb_build_object('branch_id',d.branch_id,'target',target,'rows',count_rows,'revision',d.work_revision));
 RETURN entry;
END $function$
;
CREATE OR REPLACE FUNCTION public.datamap_post_transaction(_review uuid, _expected integer, _dry_run boolean DEFAULT true, _confirmed boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_6a60aa20b5bf8f70bd49($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_e554d0e3ae82f4f7d4fc(_review uuid, _expected integer, _confirmed boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d covlo_document_reviews;w jsonb;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() AND session_id IS NOT NULL FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_document_allowed(d.id,true) THEN RAISE EXCEPTION 'Document access denied' USING ERRCODE='42501'; END IF;
 IF _confirmed IS DISTINCT FROM true OR _expected IS NULL OR d.work_revision<>_expected OR d.status='committed' OR d.group_id IS NOT NULL OR d.raw_sources='[]' THEN RAISE EXCEPTION 'Confirm a fresh extraction of the current ungrouped draft'; END IF;
 UPDATE datamap_versions SET evidence=jsonb_build_object('analyses',d.chunks,'source_count',d.source_count,'extraction_restarted_at',now()) WHERE review_id=d.id AND revision=d.work_revision AND evidence IS NULL;
 w:=jsonb_set(d.working,'{rows}','[]');
 w:=jsonb_set(w,'{meta,purpose_confirmed}','false');w:=jsonb_set(w,'{meta,physical_receipt_confirmed}','false');
 PERFORM datamap_save(d.id,_expected,w,'Started a fresh extraction version; previous analysis and corrections retained');
 UPDATE covlo_document_reviews SET chunks='[]',processing_status='captured',last_error=NULL,validation=NULL,updated_at=now() WHERE id=d.id RETURNING * INTO d;
 RETURN to_jsonb(d);
END $function$
;
CREATE OR REPLACE FUNCTION public.datamap_reextract(_review uuid, _expected integer, _confirmed boolean) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_e554d0e3ae82f4f7d4fc($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_a9ebdd6359ab11685ae3(_review uuid, _expected integer, _fingerprint text, _adjustments jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d covlo_document_reviews;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() AND session_id IS NOT NULL FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_document_allowed(d.id,true) THEN RAISE EXCEPTION 'Capture access denied' USING ERRCODE='42501'; END IF;
 IF d.processed_fingerprint=_fingerprint AND d.capture_adjustments=_adjustments THEN RETURN to_jsonb(d); END IF;
 IF _expected IS NULL OR d.work_revision<>_expected OR d.status='committed' OR d.raw_sources<>'[]' OR d.processed_path IS NOT NULL OR _fingerprint IS NULL OR _fingerprint !~ '^[a-f0-9]{64}$' OR jsonb_typeof(_adjustments) IS DISTINCT FROM 'object' OR octet_length(_adjustments::text)>2000 OR _adjustments-ARRAY['crop','rotation','corners']<>'{}' THEN RAISE EXCEPTION 'This capture changed. Transformations must be saved before extraction'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='datamap-originals' AND name=d.original_path) OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='datamap-originals' AND name=d.original_path||'.processed') THEN RAISE EXCEPTION 'Save both original and processed photographs first'; END IF;
 PERFORM datamap_save(d.id,_expected,d.working,'Saved an immutable processed image; unedited original retained');
 UPDATE covlo_document_reviews SET processed_path=original_path||'.processed',processed_fingerprint=_fingerprint,capture_adjustments=_adjustments,updated_at=now() WHERE id=d.id RETURNING * INTO d;
 UPDATE datamap_versions SET evidence=jsonb_build_object('original_path',d.original_path,'original_fingerprint',d.fingerprint,'processed_path',d.processed_path,'processed_fingerprint',d.processed_fingerprint,'adjustments',_adjustments) WHERE review_id=d.id AND revision=d.work_revision;
 RETURN to_jsonb(d);
END $function$
;
CREATE OR REPLACE FUNCTION public.datamap_register_processed(_review uuid, _expected integer, _fingerprint text, _adjustments jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_a9ebdd6359ab11685ae3($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_816af9cc1cf608090141(_review uuid, _expected integer, _working jsonb, _reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d covlo_document_reviews;changes jsonb:='[]';r jsonb;oldrow jsonb;k text;v jsonb;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() AND session_id IS NOT NULL FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_document_allowed(d.id,true) OR NOT datamap_allowed(d.pharmacy_id,d.branch_id,_working->>'target',true) THEN RAISE EXCEPTION 'DataMap scope denied' USING ERRCODE='42501'; END IF;
 IF d.status='committed' THEN RAISE EXCEPTION 'Imported snapshots are immutable. Create a separate correction document'; END IF;
 IF (_expected IS NULL OR d.work_revision<>_expected) THEN RAISE EXCEPTION 'Another device changed this document. Reload before saving' USING ERRCODE='40001'; END IF;
 IF jsonb_typeof(_working->'rows') IS DISTINCT FROM 'array' OR jsonb_array_length(_working->'rows')>5000 OR octet_length(_working::text)>10000000 OR length(_reason)>300 THEN RAISE EXCEPTION 'Invalid staged workspace'; END IF;
 FOR r IN SELECT * FROM jsonb_array_elements(_working->'rows') LOOP
  SELECT x INTO oldrow FROM jsonb_array_elements(coalesce(d.working->'rows','[]')) x WHERE x->>'id'=r->>'id';
  FOR k,v IN SELECT * FROM jsonb_each(r->'values') LOOP
   IF oldrow->'values'->k IS DISTINCT FROM v THEN changes:=changes||jsonb_build_array(jsonb_build_object('row',r->>'id','field',k,'before',oldrow->'values'->k,'after',v,'source','manual')); END IF;
  END LOOP;
 END LOOP;
 UPDATE covlo_document_reviews SET working=_working,work_revision=work_revision+1,validation=NULL,processing_status=CASE WHEN processing_status IN ('awaiting_upload','captured','extracting','failed') THEN processing_status ELSE 'review' END,updated_at=now() WHERE id=d.id RETURNING * INTO d;
 INSERT INTO datamap_versions(review_id,revision,stage,reason,actor_id,snapshot,changes) VALUES(d.id,d.work_revision,'working',_reason,auth.uid(),_working,changes);
 RETURN to_jsonb(d);
END $function$
;
CREATE OR REPLACE FUNCTION public.datamap_save(_review uuid, _expected integer, _working jsonb, _reason text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_816af9cc1cf608090141($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_1afeee67d681e31e9c55(_review uuid, _expected integer, _payload jsonb, _stage text, _reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare d public.covlo_document_reviews; a jsonb; old_payload jsonb;
begin
  select * into d from public.covlo_document_reviews where id=_review and user_id=auth.uid() and session_id is null and kind='general' for update;
  if not found or d.business_payload is null then raise exception 'Document unavailable in your business and branch' using errcode='42501'; end if;
  a:=public.authorize_document_action(d.pharmacy_id,d.branch_id,case when _stage='correction' then 'edit' else 'analyze' end,d.id);
  if not (a->>'allowed')::boolean then raise exception '%',a->>'reason' using errcode='42501'; end if;
  if d.status='committed' then raise exception 'Saved historical documents are immutable. Upload a separate correction document'; end if;
  if _expected is null or _expected<>d.business_revision then raise exception 'Document changed on another device. Reload before saving' using errcode='40001'; end if;
  if _stage not in ('analysis','correction','failed') or length(trim(_reason)) not between 1 and 500
    or jsonb_typeof(_payload) is distinct from 'object' or octet_length(_payload::text)>12000000 or jsonb_typeof(_payload->'sections') is distinct from 'array'
    or jsonb_array_length(_payload->'sections')>d.expected_chunks then raise exception 'Invalid business document review'; end if;
  if _stage='analysis' and jsonb_array_length(_payload->'sections')<>jsonb_array_length(d.business_payload->'sections')+1 then raise exception 'Save the next analysis section exactly once'; end if;
  if _stage='analysis' and ((_payload->'sections')-(jsonb_array_length(_payload->'sections')-1)) is distinct from d.business_payload->'sections' then raise exception 'Earlier extraction sections are immutable'; end if;
  if _stage='correction' and _payload->'sections' is distinct from d.business_payload->'sections' then raise exception 'Original extraction history cannot be changed'; end if;
  if not exists(select 1 from storage.objects where bucket_id='datamap-originals' and name=d.original_path) then raise exception 'Preserve the original document before saving extraction'; end if;
  if _stage<>'failed' and not exists(select 1 from afyadawa_private.datamap_verified_originals v join storage.objects o on o.id=v.object_id where v.review_id=d.id and v.fingerprint=d.fingerprint and o.name=d.original_path and o.bucket_id='datamap-originals') then raise exception 'The server must verify the original file hash before extraction can be saved'; end if;
  old_payload:=d.business_payload;
  update public.covlo_document_reviews set business_payload=_payload,business_revision=business_revision+1,
    business_status=case when _stage='failed' then 'failed' when jsonb_array_length(_payload->'sections')=expected_chunks then 'review' else 'analyzing' end,
    last_error=case when _stage='failed' then left(_reason,500) else null end,updated_at=now() where id=d.id returning * into d;
  insert into public.datamap_business_versions(review_id,revision,actor_id,stage,reason,before_value,after_value)
    values(d.id,d.business_revision,auth.uid(),_stage,_reason,old_payload,_payload);
  insert into public.audit_logs(pharmacy_id,user_id,action,entity,entity_id,details)
    values(d.pharmacy_id,auth.uid(),'datamap.business.'||_stage,'covlo_document_reviews',d.id::text,jsonb_build_object('branch_id',d.branch_id,'revision',d.business_revision,'reason',_reason));
  return to_jsonb(d);
end $function$
;
CREATE OR REPLACE FUNCTION public.datamap_save_business_review(_review uuid, _expected integer, _payload jsonb, _stage text, _reason text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_1afeee67d681e31e9c55($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_3e7b420f314078ad40bd(_parent uuid, _expected integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d covlo_document_reviews;w jsonb;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_parent AND user_id=auth.uid() FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_document_allowed(d.id,true) OR d.status='committed' OR (_expected IS NULL OR d.work_revision<>_expected) THEN RAISE EXCEPTION 'Grouped document changed or cannot be separated'; END IF;
 SELECT snapshot INTO w FROM datamap_versions WHERE review_id=d.id AND revision=(SELECT max(revision)-1 FROM datamap_versions WHERE review_id=d.id AND reason LIKE 'Combined explicitly%');
 IF w IS NULL THEN RAISE EXCEPTION 'No original ungrouped version found'; END IF;
 PERFORM datamap_save(d.id,_expected,w,'Separated related pages into their original staged documents');
 UPDATE covlo_document_reviews SET group_id=NULL,processing_status='review' WHERE id IN(SELECT child_id FROM datamap_document_links WHERE parent_id=d.id) OR id=d.id;
 DELETE FROM datamap_document_links WHERE parent_id=d.id;
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_parent;
 RETURN to_jsonb(d);
END $function$
;
CREATE OR REPLACE FUNCTION public.datamap_separate_documents(_parent uuid, _expected integer) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_3e7b420f314078ad40bd($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_dbe2eaa3bd411f0c4271(_review uuid, _expected integer, _status text, _error text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d covlo_document_reviews;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() AND session_id IS NOT NULL FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_document_allowed(d.id,true) THEN RAISE EXCEPTION 'Document access denied'; END IF;
 IF (_expected IS NULL OR d.work_revision<>_expected) OR d.status='committed' OR _status NOT IN ('failed','archived','review') THEN RAISE EXCEPTION 'Document changed or invalid transition'; END IF;
 UPDATE covlo_document_reviews SET processing_status=_status,last_error=left(_error,1000),updated_at=now() WHERE id=d.id RETURNING * INTO d;
 RETURN to_jsonb(d);
END $function$
;
CREATE OR REPLACE FUNCTION public.datamap_set_status(_review uuid, _expected integer, _status text, _error text DEFAULT NULL::text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_dbe2eaa3bd411f0c4271($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_2c68af71ac99e2dd63d2(_review uuid, _expected integer, _index integer, _analysis jsonb, _working jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d covlo_document_reviews;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() AND session_id IS NOT NULL FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_document_allowed(d.id,true) THEN RAISE EXCEPTION 'Document access denied'; END IF;
 IF (_expected IS NULL OR d.work_revision<>_expected) OR d.status<>'draft' OR _index<>jsonb_array_length(d.chunks) OR _index>=jsonb_array_length(d.raw_sources) THEN RAISE EXCEPTION 'Document changed or section already processed. Reload'; END IF;
 IF octet_length(_analysis::text)>2000000 THEN RAISE EXCEPTION 'Analysis too large'; END IF;
 -- Same save routine gives every extraction a revision, actor and immutable snapshot.
 PERFORM datamap_save(d.id,_expected,_working,'Extracted section '||(_index+1)::text);
 UPDATE covlo_document_reviews SET chunks=chunks||jsonb_build_array(jsonb_build_object('index',_index,'analysis',_analysis)),processing_status=CASE WHEN _index+1=expected_chunks THEN 'review' ELSE 'extracting' END,last_error=NULL WHERE id=d.id RETURNING * INTO d;
 RETURN to_jsonb(d);
END $function$
;
CREATE OR REPLACE FUNCTION public.datamap_store_analysis(_review uuid, _expected integer, _index integer, _analysis jsonb, _working jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_2c68af71ac99e2dd63d2($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_95ff20a028a3d8bb273b(_review uuid, _expected integer, _sources jsonb, _count integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d covlo_document_reviews;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() AND session_id IS NOT NULL FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_document_allowed(d.id,true) THEN RAISE EXCEPTION 'Document access denied'; END IF;
 IF (_expected IS NULL OR d.work_revision<>_expected) OR d.status<>'draft' THEN RAISE EXCEPTION 'Document changed. Reload'; END IF;
 IF d.raw_sources<>'[]' THEN RETURN to_jsonb(d); END IF;
 IF jsonb_typeof(_sources) IS DISTINCT FROM 'array' OR jsonb_array_length(_sources) NOT BETWEEN 1 AND 200 OR _count NOT BETWEEN 1 AND 20000 OR octet_length(_sources::text)>30000000 THEN RAISE EXCEPTION 'Invalid sources'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='datamap-originals' AND name=d.original_path) THEN RAISE EXCEPTION 'Save the original file first'; END IF;
 UPDATE covlo_document_reviews SET raw_sources=_sources,source_count=_count,expected_chunks=jsonb_array_length(_sources),processing_status='captured',updated_at=now() WHERE id=d.id RETURNING * INTO d;
 RETURN to_jsonb(d);
END $function$
;
CREATE OR REPLACE FUNCTION public.datamap_store_sources(_review uuid, _expected integer, _sources jsonb, _count integer) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_95ff20a028a3d8bb273b($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_cf1a4ea2867d8d7df3aa(_review uuid, _actor uuid, _hash text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare d public.covlo_document_reviews; object_uuid uuid;
begin
  select * into d from public.covlo_document_reviews where id=_review and user_id=_actor and kind='general' and business_payload is not null;
  if not found or _hash is distinct from d.fingerprint then raise exception 'Original document hash does not match this review'; end if;
  select id into object_uuid from storage.objects where bucket_id='datamap-originals' and name=d.original_path;
  if object_uuid is null then raise exception 'Original document evidence is missing'; end if;
  insert into afyadawa_private.datamap_verified_originals(review_id,object_id,fingerprint) values(d.id,object_uuid,_hash)
    on conflict(review_id) do update set object_id=excluded.object_id,fingerprint=excluded.fingerprint,verified_at=now();
end $function$
;
CREATE OR REPLACE FUNCTION public.datamap_verify_business_original(_review uuid, _actor uuid, _hash text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_cf1a4ea2867d8d7df3aa($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_a3552556a964e6f44602(_review uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE d public.covlo_document_reviews; a jsonb;
BEGIN
 SELECT * INTO d FROM public.covlo_document_reviews WHERE id=_review AND user_id=auth.uid() FOR UPDATE;
 IF d.id IS NULL THEN RAISE EXCEPTION 'Document unavailable in your assigned scope' USING ERRCODE='42501'; END IF;
 a:=public.document_action_access(d.pharmacy_id,d.branch_id,'delete');
 IF NOT (a->>'allowed')::boolean THEN RAISE EXCEPTION '%',a->>'reason' USING ERRCODE='42501'; END IF;
 IF d.status='committed' OR d.session_id IS NOT NULL THEN RAISE EXCEPTION 'Imported or staged documents retain their audit history; use the existing archive workflow.'; END IF;
 DELETE FROM public.covlo_document_reviews WHERE id=d.id;
 INSERT INTO public.audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(d.pharmacy_id,auth.uid(),'documents.deleted','covlo_document_reviews',d.id::text,jsonb_build_object('branch_id',d.branch_id,'authorization_result','allowed'));
 RETURN jsonb_build_object('deleted',true);
END $function$
;
CREATE OR REPLACE FUNCTION public.delete_document_draft(_review uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_a3552556a964e6f44602($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_8ba5f69d929b57eff950(_id uuid, _confirmation text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE expense expenses%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR _confirmation IS DISTINCT FROM 'DELETE' THEN RAISE EXCEPTION 'Confirm expense deletion'; END IF;
 SELECT * INTO expense FROM expenses WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Expense not found'; END IF;
 IF expense.pharmacy_id IS NULL THEN
  IF NOT is_platform_admin() THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 ELSE PERFORM require_business_permission(expense.pharmacy_id,NULL,'expenses.manage',true); END IF;
 DELETE FROM expenses WHERE id=_id;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(expense.pharmacy_id,auth.uid(),'deleted','expenses',_id::text,jsonb_build_object('category',expense.category,'amount',expense.amount,'expense_date',expense.expense_date));
 RETURN _id;
END $function$
;
CREATE OR REPLACE FUNCTION public.delete_expense_record(_id uuid, _confirmation text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_8ba5f69d929b57eff950($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_efcf99b345427fd9b66c(_schedule uuid, _occurrence uuid, _expected_revision integer, _reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s shift_schedules; o shift_schedule_occurrences;
BEGIN
 SELECT * INTO s FROM shift_schedules WHERE id=_schedule FOR UPDATE;
 IF s.id IS NULL OR auth.uid() IS NULL THEN RAISE EXCEPTION 'Schedule not found'; END IF;
 PERFORM require_business_permission(s.pharmacy_id,s.branch_id,'shifts.manage',true);
 IF length(btrim(coalesce(_reason,''))) NOT BETWEEN 3 AND 300 THEN RAISE EXCEPTION 'A deletion reason is required'; END IF;
 IF _occurrence IS NULL THEN
  IF s.deleted_at IS NOT NULL THEN RETURN jsonb_build_object('deleted',true); END IF;
  IF s.revision<>_expected_revision OR _expected_revision IS NULL THEN RAISE EXCEPTION 'Schedule changed. Reload before deleting' USING ERRCODE='40001'; END IF;
  PERFORM cancel_shift_schedule_internal(s.id,s.revision,_reason);
  UPDATE shift_schedules SET deleted_at=now(),deleted_by=auth.uid(),revision=revision+1 WHERE id=s.id;
  UPDATE shift_schedule_occurrences SET deleted_at=now(),deleted_by=auth.uid(),revision=revision+1 WHERE schedule_id=s.id AND deleted_at IS NULL;
 ELSE
  SELECT * INTO o FROM shift_schedule_occurrences WHERE id=_occurrence AND schedule_id=s.id FOR UPDATE;
  IF o.id IS NULL THEN RAISE EXCEPTION 'Scheduled date not found'; END IF;
  IF o.deleted_at IS NOT NULL THEN RETURN jsonb_build_object('deleted',true); END IF;
  IF o.revision<>_expected_revision OR _expected_revision IS NULL THEN RAISE EXCEPTION 'Scheduled date changed. Reload before deleting' USING ERRCODE='40001'; END IF;
  IF o.status<>'cancelled' THEN PERFORM cancel_shift_occurrence_internal(o.id,o.revision,_reason); END IF;
  UPDATE shift_schedule_occurrences SET deleted_at=now(),deleted_by=auth.uid(),revision=revision+1 WHERE id=o.id;
 END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(s.pharmacy_id,auth.uid(),'shift_schedule_deleted','shift_schedules',s.id::text,jsonb_build_object('occurrence_id',_occurrence,'reason',_reason,'attendance_unchanged',true));
 RETURN jsonb_build_object('deleted',true,'attendance_unchanged',true);
END $function$
;
CREATE OR REPLACE FUNCTION public.delete_shift_schedule_entry(_schedule uuid, _occurrence uuid, _expected_revision integer, _reason text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_efcf99b345427fd9b66c($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_0433f40377a0b2394544(_job uuid, _action text, _reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ DECLARE j public.delivery_jobs; target text; BEGIN
 IF NOT public.can_manage_delivery(_job) THEN RAISE EXCEPTION 'Delivery access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO j FROM public.delivery_jobs WHERE id=_job FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Delivery not found'; END IF; IF coalesce(trim(_reason),'')='' OR length(_reason)>500 THEN RAISE EXCEPTION 'Give an exception reason (max 500 characters)'; END IF; IF j.status IN ('delivered','cancelled','returned') THEN RAISE EXCEPTION 'Delivery already closed'; END IF; IF _action IN ('cancel','reassign') THEN IF NOT public.can_write_pharmacy(j.pharmacy_id,ARRAY['manager']::public.user_role[]) THEN RAISE EXCEPTION 'Only an authorized owner, manager or administrator may cancel or reassign'; END IF; IF _action='reassign' AND public.delivery_workflow_status(j.status) NOT IN ('in_process','pickup') THEN RAISE EXCEPTION 'Reassignment is only allowed before collection'; END IF; target:=CASE _action WHEN 'cancel' THEN 'cancelled' ELSE 'in_process' END; ELSE IF j.rider_id IS DISTINCT FROM auth.uid() OR NOT public.is_active_delivery_rider(j.pharmacy_id,auth.uid()) OR NOT public.pharmacy_has_plan_feature(j.pharmacy_id,'delivery') THEN RAISE EXCEPTION 'Only the assigned active rider may report delivery failure or return'; END IF; target:=CASE WHEN _action='failed' AND public.delivery_workflow_status(j.status) IN ('in_process','pickup','in_transit','arrived') THEN 'failed' WHEN _action='start_return' AND j.status='failed' THEN 'returning' WHEN _action='returned' AND j.status='returning' THEN 'returned' END; IF target IS NULL THEN RAISE EXCEPTION 'Invalid failure/return sequence'; END IF; END IF; UPDATE public.delivery_jobs SET status=target,exception_reason=trim(_reason),updated_at=now(),cancelled_at=CASE WHEN target='cancelled' THEN now() ELSE cancelled_at END,failed_at=CASE WHEN target='failed' THEN now() ELSE failed_at END,returned_at=CASE WHEN target='returned' THEN now() ELSE returned_at END,rider_id=CASE WHEN _action='reassign' THEN NULL ELSE rider_id END,assignment_state=CASE WHEN _action='reassign' THEN 'available' ELSE assignment_state END,accepted_at=CASE WHEN _action='reassign' THEN NULL ELSE accepted_at END,pickup_started_at=CASE WHEN _action='reassign' THEN NULL ELSE pickup_started_at END,pickup_arrived_at=CASE WHEN _action='reassign' THEN NULL ELSE pickup_arrived_at END WHERE id=_job; INSERT INTO public.delivery_job_events(job_id,status,actor_id,action,previous_status,new_status,note,previous_rider_id) VALUES(_job,target,auth.uid(),_action,j.status,target,trim(_reason),CASE WHEN _action='reassign' THEN j.rider_id END); END $function$
;
CREATE OR REPLACE FUNCTION public.delivery_exception(_job uuid, _action text, _reason text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_0433f40377a0b2394544($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_f8f0a73c5d3e7d14ac8a()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE config jsonb;
BEGIN
 config:=public.get_shift_start_delivery_config();
 IF config->>'worker_url' IS NULL THEN RETURN; END IF;
 PERFORM net.http_post(url:=config->>'worker_url',headers:=jsonb_build_object('Content-Type','application/json','x-reminder-secret',config->>'cron_secret'),body:='{}'::jsonb,timeout_milliseconds:=45000);
END $function$
;
CREATE OR REPLACE FUNCTION public.dispatch_shift_start_tick() RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_f8f0a73c5d3e7d14ac8a();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_2a32017d481c59868faf(_transfer uuid, _note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _t stock_transfers; _i record; _b record; _left int; _take int;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM public.stock_transfers WHERE id=_transfer),(SELECT from_branch_id FROM public.stock_transfers WHERE id=_transfer),'inventory.dispatch',true);
  SELECT * INTO _t FROM stock_transfers WHERE id=_transfer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer not found'; END IF;
  IF NOT public.can_write_pharmacy(_t.pharmacy_id, ARRAY['manager','inventory_manager']::user_role[]) OR NOT public.can_access_branch(_t.pharmacy_id, _t.from_branch_id) THEN RAISE EXCEPTION 'Not allowed to dispatch from this branch'; END IF;
  IF _t.status <> 'approved' THEN RAISE EXCEPTION 'Only approved transfers can be dispatched'; END IF;
  FOR _i IN SELECT i.*, p.name FROM stock_transfer_items i JOIN products p ON p.id=i.product_id WHERE transfer_id=_transfer AND coalesce(approved_qty,0)>0 ORDER BY i.product_id LOOP
    PERFORM 1 FROM products WHERE id=_i.product_id FOR UPDATE; _left := _i.approved_qty;
    FOR _b IN SELECT * FROM inventory_batches WHERE product_id=_i.product_id AND branch_id=_t.from_branch_id AND quantity>0 AND expiry_date>=current_date ORDER BY expiry_date, created_at FOR UPDATE LOOP
      EXIT WHEN _left = 0;
      _take := least(_left, _b.quantity);
      UPDATE inventory_batches SET quantity=quantity-_take, updated_at=now() WHERE id=_b.id;
      INSERT INTO stock_transfer_batches(item_id, source_batch_id, batch_number, expiry_date, cost_per_unit, quantity) VALUES (_i.id, _b.id, _b.batch_number, _b.expiry_date, _b.cost_per_unit, _take);
      INSERT INTO stock_movements(pharmacy_id, product_id, batch_id, movement_type, quantity, reference_id, notes, created_by)
      VALUES (_t.pharmacy_id, _i.product_id, _b.id, 'transfer_out', -_take, _transfer, 'Transfer '||_t.transfer_number, auth.uid());
      _left := _left - _take;
    END LOOP;
    IF _left > 0 THEN RAISE EXCEPTION 'Not enough unexpired stock of % to dispatch', _i.name; END IF;
    UPDATE stock_transfer_items SET dispatched_qty=_i.approved_qty WHERE id=_i.id;
  END LOOP;
  UPDATE stock_transfers SET status='in_transit', dispatched_by=auth.uid(), dispatched_at=now(), updated_at=now() WHERE id=_transfer;
  INSERT INTO stock_transfer_events(transfer_id, action, actor_id, note) VALUES (_transfer,'dispatched',auth.uid(),_note);
END $function$
;
CREATE OR REPLACE FUNCTION public.dispatch_stock_transfer(_transfer uuid, _note text DEFAULT NULL::text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_2a32017d481c59868faf($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_82488b49cdde1c754bd7(_pharmacy uuid, _branch uuid, _action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE permission text:='documents.'||_action; reason text;
BEGIN
 IF auth.uid() IS NULL THEN reason:='Sign in before processing documents.';
 ELSIF _action NOT IN('view','upload','analyze','edit','import','export','delete') THEN reason:='Unsupported document action.';
 ELSIF NOT public.can_access_branch(_pharmacy,_branch) OR NOT public.user_belongs_to_pharmacy(_pharmacy) THEN reason:='This account is not assigned to the requested business or branch. Select an assigned branch; ask the owner to review membership.';
 ELSIF _branch IS NOT NULL AND NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy AND is_active) THEN reason:='Select an active branch within this business.';
 ELSIF _action NOT IN('view','export') AND NOT public.is_platform_admin() AND NOT public.pharmacy_is_current(_pharmacy) THEN reason:='The business subscription is read-only. Ask the owner to renew before processing documents.';
 ELSIF NOT public.has_business_permission(_pharmacy,_branch,permission,_action NOT IN('view','export')) THEN reason:='Missing permission: '||permission||'. Ask the business owner to grant it for the selected branch.';


 ELSIF _action='analyze' AND NOT public.has_business_permission(_pharmacy,_branch,'ai.use',true) THEN reason:='Missing permission: ai.use for document analysis in this branch. Ask the business owner to update your access profile.';
 END IF;
 RETURN jsonb_build_object('allowed',reason IS NULL,'permission',permission,'reason',reason,'userId',auth.uid(),'pharmacyId',_pharmacy,'branchId',_branch);
END $function$
;
CREATE OR REPLACE FUNCTION public.document_action_access(_pharmacy uuid, _branch uuid, _action text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_82488b49cdde1c754bd7($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_815e22ebf3809d62e70d(_shift uuid, _retry boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s employee_shifts; r shift_sales_reports;
BEGIN
 SELECT * INTO s FROM employee_shifts WHERE id=_shift FOR UPDATE;
 IF auth.uid() IS NULL OR s.id IS NULL OR NOT can_reconcile_shift(s.pharmacy_id,s.branch_id) THEN RAISE EXCEPTION 'Shift report access denied'; END IF;
 IF s.ended_at IS NULL THEN RAISE EXCEPTION 'Close the shift before opening its final report'; END IF;
 SELECT * INTO r FROM shift_sales_reports WHERE shift_id=s.id ORDER BY revision DESC LIMIT 1;
 IF r.shift_id IS NULL OR (_retry AND r.status='failed') THEN
  PERFORM public.require_business_permission(s.pharmacy_id,s.branch_id,'reports.finance',true);
  INSERT INTO shift_sales_reports(shift_id,pharmacy_id,branch_id,revision,status,payload)
  VALUES(s.id,s.pharmacy_id,s.branch_id,coalesce(r.revision,1),'ready',afyadawa_private.build_shift_sales_report(s.id))
  ON CONFLICT(shift_id,revision) DO UPDATE SET status='ready',payload=EXCLUDED.payload,last_error=NULL RETURNING * INTO r;
 END IF;
 RETURN to_jsonb(r);
END $function$
;
CREATE OR REPLACE FUNCTION public.end_shift_sales_report(_shift uuid, _retry boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_815e22ebf3809d62e70d($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_611fc90d0618fc606649(_pharmacy_id uuid, _days integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Administrator access required'; END IF;
  IF _days IS NULL OR _days < 1 OR _days > 365 THEN RAISE EXCEPTION 'Days must be between 1 and 365'; END IF;
  UPDATE public.pharmacies SET status = 'trial',
    trial_ends_at = GREATEST(COALESCE(trial_ends_at, now()), now()) + make_interval(days => _days), updated_at = now()
  WHERE id = _pharmacy_id;
  INSERT INTO public.audit_logs (pharmacy_id, user_id, action, entity, entity_id, details)
  VALUES (_pharmacy_id, auth.uid(), 'trial_extended', 'pharmacy', _pharmacy_id::text, jsonb_build_object('days', _days));
END;
$function$
;
CREATE OR REPLACE FUNCTION public.extend_trial(_pharmacy_id uuid, _days integer) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_611fc90d0618fc606649($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_c3fc30a533cd8878c8f8(_audit uuid, _model text, _operation text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF _operation NOT IN ('speech_to_text','text_to_speech') OR _model NOT IN ('openai/whisper-large-v3','elevenlabs/eleven-v3') THEN RAISE EXCEPTION 'Unsupported audio operation'; END IF;
 UPDATE covlo_usage_audits SET status='completed',model=_model,metering_basis='reserved_audio_estimate',total_tokens=reserved_tokens,reserved_tokens=0,prompt_tokens=0,completion_tokens=0,tool_names=ARRAY[_operation],finalized_at=now() WHERE id=_audit AND status='admitted';
 IF NOT FOUND THEN RAISE EXCEPTION 'Audio usage reservation is unavailable'; END IF;
END $function$
;
CREATE OR REPLACE FUNCTION public.finalize_covlo_audio_request(_audit uuid, _model text, _operation text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_c3fc30a533cd8878c8f8($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_dd1dc7fec65c5b4bbb57(_audit_id uuid, _status text, _model text DEFAULT NULL::text, _prompt_tokens integer DEFAULT 0, _completion_tokens integer DEFAULT 0, _total_tokens integer DEFAULT NULL::integer, _tool_names text[] DEFAULT '{}'::text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_row public.covlo_usage_audits%ROWTYPE;
  v_total integer;
BEGIN
  IF _status NOT IN ('completed', 'failed', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid finalization status: %', _status;
  END IF;

  IF COALESCE(_prompt_tokens, 0) < 0 OR COALESCE(_completion_tokens, 0) < 0 OR (_total_tokens IS NOT NULL AND _total_tokens < 0) THEN
    RAISE EXCEPTION 'Token counts must be >= 0';
  END IF;

  SELECT * INTO v_row
  FROM public.covlo_usage_audits
  WHERE id = _audit_id
  FOR UPDATE;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Audit record not found';
  END IF;

  IF v_row.status <> 'admitted' THEN
    RAISE EXCEPTION 'Audit record already finalized with status %', v_row.status;
  END IF;

  v_total := COALESCE(_total_tokens, COALESCE(_prompt_tokens, 0) + COALESCE(_completion_tokens, 0));

  UPDATE public.covlo_usage_audits
  SET status = _status,
      model = COALESCE(NULLIF(trim(_model), ''), model),
      prompt_tokens = COALESCE(_prompt_tokens, 0),
      completion_tokens = COALESCE(_completion_tokens, 0),
      total_tokens = v_total,
      reserved_tokens = 0,
      tool_names = COALESCE(_tool_names, '{}'::text[]),
      finalized_at = now()
  WHERE id = _audit_id;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.finalize_covlo_request(_audit_id uuid, _status text, _model text DEFAULT NULL::text, _prompt_tokens integer DEFAULT 0, _completion_tokens integer DEFAULT 0, _total_tokens integer DEFAULT NULL::integer, _tool_names text[] DEFAULT '{}'::text[]) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_dd1dc7fec65c5b4bbb57($1,$2,$3,$4,$5,$6,$7);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_6a2163b43356032f97f7(_id uuid, _token uuid, _sent boolean, _error text DEFAULT NULL::text, _expired boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d public.shift_start_deliveries;
BEGIN
 SELECT * INTO d FROM public.shift_start_deliveries WHERE id=_id AND lease_token=_token AND status='sending' FOR UPDATE;
 IF d.id IS NULL THEN RETURN; END IF;
 UPDATE public.shift_start_deliveries SET status=CASE WHEN _sent THEN 'sent' WHEN _expired OR attempts>=3 THEN 'failed' ELSE 'pending' END,
 sent_at=CASE WHEN _sent THEN now() ELSE NULL END,lease_until=NULL,lease_token=NULL,last_error=CASE WHEN _sent THEN NULL ELSE left(coalesce(_error,'Delivery failed'),300) END,
 next_attempt_at=now()+interval '20 seconds' WHERE id=d.id;
 IF _expired AND d.channel='push' THEN UPDATE public.shift_push_subscriptions SET active=false,updated_at=now() WHERE id::text=d.destination; END IF;
END $function$
;
CREATE OR REPLACE FUNCTION public.finish_shift_start_delivery(_id uuid, _token uuid, _sent boolean, _error text DEFAULT NULL::text, _expired boolean DEFAULT false) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_6a2163b43356032f97f7($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_9830d43fd027da84aa66(_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE r generated_business_reports; mode text;
BEGIN
 SELECT * INTO r FROM generated_business_reports WHERE id=_id AND created_by=auth.uid();
 IF r.id IS NULL THEN RAISE EXCEPTION 'Report not found or access denied'; END IF;
 mode:=CASE r.kind WHEN 'sales-ranking' THEN 'ranking' ELSE r.kind END;
 RETURN jsonb_build_object('id',r.id,'theme',r.theme,'kind',r.kind,'filters',r.filters,'source',reporting_source(r.pharmacy_id,r.filters,mode,r.as_of));
END $function$
;
CREATE OR REPLACE FUNCTION public.get_intelligence_report(_id uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_9830d43fd027da84aa66($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_24b45958aa367b9c68e3(_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE r generated_business_reports; result jsonb; branch text;
BEGIN
 SELECT * INTO r FROM generated_business_reports WHERE id=_id AND created_by=auth.uid();
 IF r.id IS NULL OR NOT report_feature_enabled(r.pharmacy_id,'exports') THEN RAISE EXCEPTION 'Authorized report export required'; END IF;
 result:=get_intelligence_report(_id);
 IF coalesce((result->'source'->'scope'->>'organization')::boolean,false) THEN
  PERFORM require_business_permission(r.pharmacy_id,NULL,'reports.export',false);
 ELSE
  FOR branch IN SELECT jsonb_array_elements_text(result->'source'->'scope'->'branch_ids') LOOP PERFORM require_business_permission(r.pharmacy_id,branch::uuid,'reports.export',false); END LOOP;
 END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(r.pharmacy_id,auth.uid(),'report_export_authorized','generated_business_reports',r.id::text,jsonb_build_object('kind',r.kind,'scope',result->'source'->'scope'));
 RETURN result;
END $function$
;
CREATE OR REPLACE FUNCTION public.get_intelligence_report_export(_id uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_24b45958aa367b9c68e3($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_eee366289b07ba4a7d5a(_job uuid)
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ SELECT json_build_object('id',j.id,'tracking_number',j.tracking_number,'status',j.status,'workflow_status',public.delivery_workflow_status(j.status),'pickup_address',j.pickup_address,'dropoff_address',j.dropoff_address,'pickup_lat',j.pickup_lat,'pickup_lng',j.pickup_lng,'dropoff_lat',j.dropoff_lat,'dropoff_lng',j.dropoff_lng,'rider_lat',CASE WHEN j.status IN ('delivered','cancelled','returned','failed') THEN NULL ELSE j.rider_lat END,'rider_lng',CASE WHEN j.status IN ('delivered','cancelled','returned','failed') THEN NULL ELSE j.rider_lng END,'rider_seen_at',j.rider_seen_at,'created_at',j.created_at,'pickup_started_at',j.pickup_started_at,'pickup_arrived_at',j.pickup_arrived_at,'collected_at',j.collected_at,'destination_arrived_at',j.destination_arrived_at,'delivered_at',j.delivered_at,'cancelled_at',j.cancelled_at,'failed_at',j.failed_at,'returned_at',j.returned_at) FROM public.delivery_jobs j WHERE j.id=_job LIMIT 1 $function$
;
CREATE OR REPLACE FUNCTION public.get_public_delivery_tracking(_job uuid) RETURNS json
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer json;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_eee366289b07ba4a7d5a($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_649754a9a219a11711ed(_shift uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s employee_shifts; d shift_declarations; r shift_reconciliations;
BEGIN SELECT * INTO s FROM employee_shifts WHERE id=_shift;
 IF NOT coalesce(can_reconcile_shift(s.pharmacy_id,s.branch_id),false) THEN RAISE EXCEPTION 'Management reconciliation access required'; END IF;
 SELECT * INTO d FROM shift_declarations WHERE shift_id=_shift; IF d.id IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO r FROM shift_reconciliations WHERE shift_id=_shift;
 RETURN jsonb_build_object('shift_id',_shift,'submitted_at',d.submitted_at,'notes',d.notes,'rows',jsonb_build_array(
 jsonb_build_object('method','Cash','recorded',(r.recorded->>'expected_cash')::numeric,'declared',d.cash,'variance',(r.variances->>'cash')::numeric),
 jsonb_build_object('method','Mobile money','recorded',(r.recorded->>'mobile')::numeric,'declared',d.mobile,'variance',(r.variances->>'mobile')::numeric),
 jsonb_build_object('method','Card','recorded',(r.recorded->>'card')::numeric,'declared',d.card,'variance',(r.variances->>'card')::numeric),
 jsonb_build_object('method','Bank transfer','recorded',(r.recorded->>'bank')::numeric,'declared',d.bank,'variance',(r.variances->>'bank')::numeric)),
 'variance',(r.variances->>'total')::numeric,'status',r.status,'revision',r.revision,'review_note',r.review_note,'exceptions',r.exceptions,
 'audit',(SELECT coalesce(jsonb_agg(jsonb_build_object('action',action,'at',at,'actor',actor_id,'details',details) ORDER BY at),'[]') FROM shift_reconciliation_audit WHERE shift_id=_shift));
END $function$
;
CREATE OR REPLACE FUNCTION public.get_shift_reconciliation(_shift uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_649754a9a219a11711ed($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_a32c25513afa38ea77ce()
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT decrypted_secret::jsonb FROM vault.decrypted_secrets WHERE name='afyadawa_shift_start_channels'
$function$
;
CREATE OR REPLACE FUNCTION public.get_shift_start_delivery_config() RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_a32c25513afa38ea77ce();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_4e3ca0ec28cf606a0da2()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF auth.uid() IS NULL OR NOT (is_platform_admin() OR EXISTS(SELECT 1 FROM pharmacies WHERE owner_id=auth.uid())) THEN RAISE EXCEPTION 'Business owner required'; END IF;
 RETURN coalesce((SELECT value FROM platform_settings WHERE key='subscription_checkout'),'{"accounts":[],"qr_path":"","instructions":""}'::jsonb);
END $function$
;
CREATE OR REPLACE FUNCTION public.get_subscription_checkout_settings() RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_4e3ca0ec28cf606a0da2();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_66c24f0b6cd892c27c5a(_pharmacy uuid, _permission text, _write boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT public.has_business_permission(_pharmacy,NULL,_permission,_write)
 OR EXISTS(SELECT 1 FROM branches b WHERE b.pharmacy_id=_pharmacy AND public.has_business_permission(_pharmacy,b.id,_permission,_write));
$function$
;
CREATE OR REPLACE FUNCTION public.has_any_business_permission(_pharmacy uuid, _permission text, _write boolean DEFAULT false) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_66c24f0b6cd892c27c5a($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_1bdc3abbff5a2c7076d7(_pharmacy uuid, _branch uuid, _permission text, _write boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT afyadawa_private.permission_base(_pharmacy,_branch,_permission,_write)
 AND (NOT (_permission=ANY(ARRAY['sales.history','reports.finance','reports.view']) AND EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type='pharmacy'))
 OR public.can_reconcile_shift(_pharmacy,_branch));
$function$
;
CREATE OR REPLACE FUNCTION public.has_business_permission(_pharmacy uuid, _branch uuid, _permission text, _write boolean DEFAULT false) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_1bdc3abbff5a2c7076d7($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_6c1346030e75b69246b1(_pharmacy_id uuid, _roles user_role[])
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT _pharmacy_id IS NOT NULL AND (
    public.is_pharmacy_owner(_pharmacy_id)
    OR EXISTS (SELECT 1 FROM public.pharmacy_memberships
               WHERE pharmacy_id = _pharmacy_id AND user_id = auth.uid()
                 AND is_active = true AND coalesce(employment_status,'active') <> 'inactive' AND role = ANY(_roles))
  )
$function$
;
CREATE OR REPLACE FUNCTION public.has_pharmacy_role(_pharmacy_id uuid, _roles user_role[]) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_6c1346030e75b69246b1($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_c5ac3bf3697cbb3c3958(_user_id uuid, _role user_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$function$
;
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role user_role) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_c5ac3bf3697cbb3c3958($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_954a5af121abdcd8ab22(_pharmacy uuid, _module text, _rows jsonb, _fingerprint text, _file_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE r jsonb; n int:=0; message text;
BEGIN
 IF NOT public.has_any_business_permission(_pharmacy,CASE _module WHEN 'products' THEN 'products.import' WHEN 'batches' THEN 'inventory.receive' WHEN 'branches' THEN 'branches.create' WHEN 'staff' THEN 'staff.invite' WHEN 'suppliers' THEN 'suppliers.create' ELSE 'products.edit' END,true) THEN RAISE EXCEPTION 'Import permission denied'; END IF;
 IF NOT public.can_write_pharmacy(_pharmacy,CASE WHEN _module='staff' THEN ARRAY[]::user_role[] WHEN _module='branches' THEN ARRAY['manager']::user_role[] ELSE ARRAY['manager','inventory_manager','pharmacist']::user_role[] END) THEN RAISE EXCEPTION 'Import is not permitted'; END IF;
 IF _module NOT IN ('products','batches','branches','suppliers','categories','staff') THEN RAISE EXCEPTION 'Unsupported import module'; END IF;
 IF _rows IS NULL OR jsonb_typeof(_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Import between 1 and 5000 rows at a time'; END IF;
 IF jsonb_array_length(_rows)<1 OR jsonb_array_length(_rows)>5000 THEN RAISE EXCEPTION 'Import between 1 and 5000 rows at a time'; END IF;

 IF _module IN('products','batches') THEN
  FOR r IN SELECT DISTINCT jsonb_build_object('branch_code',coalesce(nullif(btrim(x->>'branch_code'),''),'')) FROM jsonb_array_elements(_rows) x LOOP
   PERFORM public.require_business_permission(_pharmacy,(SELECT id FROM public.branches WHERE pharmacy_id=_pharmacy AND code=r->>'branch_code'),'documents.import',true);
  END LOOP;
 END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_pharmacy::text||_module||_fingerprint,0));
 IF EXISTS(SELECT 1 FROM import_history WHERE pharmacy_id=_pharmacy AND module=_module AND fingerprint=_fingerprint) THEN RAISE EXCEPTION 'This file was already processed; review import history before retrying'; END IF;
 BEGIN
  FOR r IN SELECT * FROM jsonb_array_elements(_rows) LOOP
   n:=n+1;
   IF jsonb_typeof(r) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Each import row must be an object'; END IF;

   IF _module='products' THEN
    -- Serialize business catalogue writes so concurrent files cannot create duplicate categories.
    PERFORM 1 FROM public.pharmacies WHERE id=_pharmacy FOR UPDATE;
    IF nullif(btrim(r->>'category_name'),'') IS NOT NULL THEN
     IF length(btrim(r->>'category_name'))>200 THEN RAISE EXCEPTION 'Category name must be 200 characters or fewer'; END IF;
     IF (SELECT count(*) FROM public.categories WHERE pharmacy_id=_pharmacy AND lower(btrim(name))=lower(btrim(r->>'category_name')))>1 THEN
      RAISE EXCEPTION 'Ambiguous category name: %',r->>'category_name';
     END IF;
     IF NOT EXISTS(SELECT 1 FROM public.categories WHERE pharmacy_id=_pharmacy AND lower(btrim(name))=lower(btrim(r->>'category_name'))) THEN
      PERFORM public.save_business_entry(_pharmacy,'categories',jsonb_build_object('name',btrim(r->>'category_name'),'slug','import-'||md5(lower(btrim(r->>'category_name'))),'is_active',true),NULL);
     END IF;
     IF NOT EXISTS(SELECT 1 FROM public.categories WHERE pharmacy_id=_pharmacy AND lower(btrim(name))=lower(btrim(r->>'category_name')) AND is_active) THEN
      RAISE EXCEPTION 'Category is inactive: %. Ask the business owner to reactivate it.',r->>'category_name';
     END IF;
     r:=jsonb_set(r,'{category_name}',to_jsonb((SELECT name FROM public.categories WHERE pharmacy_id=_pharmacy AND lower(btrim(name))=lower(btrim(r->>'category_name')))));
    END IF;
    IF nullif(btrim(r->>'unit_of_measurement'),'') IS NOT NULL THEN
     r:=jsonb_set(r,'{unit_of_measurement}',to_jsonb(coalesce(
      ('{"bot":"bottle","btl":"bottle","btls":"bottle","bottles":"bottle","pc":"piece","pcs":"piece","pieces":"piece","tab":"tablet","tabs":"tablet","tablets":"tablet","cap":"capsule","caps":"capsule","capsules":"capsule","boxes":"box","outers":"outer","packs":"pack","vials":"vial","amp":"ampoule","amps":"ampoule","ampoules":"ampoule","sachets":"sachet","tubes":"tube","strips":"strip","blisters":"blister","pairs":"pair","kits":"kit","inhalers":"inhaler","puffs":"puff","drops":"drop","syringes":"syringe","doses":"dose"}'::jsonb)->>regexp_replace(lower(btrim(r->>'unit_of_measurement')),'\.$',''),
      regexp_replace(lower(btrim(r->>'unit_of_measurement')),'\.$',''))));
    END IF;
   END IF;
   PERFORM public.save_business_entry(_pharmacy,_module,r,NULL);

  END LOOP;
 EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS message=MESSAGE_TEXT;
  INSERT INTO import_history(pharmacy_id,created_by,module,fingerprint,file_name,failed_count,status,error_message) VALUES(_pharmacy,auth.uid(),_module,_fingerprint,left(_file_name,200),jsonb_array_length(_rows),'failed','Row '||n||': '||message);
  RETURN jsonb_build_object('status','failed','successful_count',0,'failed_count',jsonb_array_length(_rows),'error','Row '||n||': '||message);
 END;
 INSERT INTO import_history(pharmacy_id,created_by,module,fingerprint,file_name,successful_count,status) VALUES(_pharmacy,auth.uid(),_module,_fingerprint,left(_file_name,200),n,'completed');
 RETURN jsonb_build_object('status','completed','successful_count',n,'failed_count',0);
END $function$
;
CREATE OR REPLACE FUNCTION public.import_business_rows(_pharmacy uuid, _module text, _rows jsonb, _fingerprint text, _file_name text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_954a5af121abdcd8ab22($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_a6bf988a2840abb66882(_pharmacy uuid, _branches uuid[] DEFAULT NULL::uuid[])
 RETURNS TABLE(product_id uuid, branch_id uuid, quantity bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF _branches IS NULL THEN PERFORM public.require_business_permission(_pharmacy,NULL,'inventory.organization',false);
 ELSIF EXISTS(SELECT 1 FROM unnest(_branches) b WHERE NOT public.has_business_permission(_pharmacy,b,'inventory.view')) THEN RAISE EXCEPTION 'Inventory access denied'; END IF;
  IF auth.uid() IS NULL OR NOT public.user_belongs_to_pharmacy(_pharmacy) AND NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Inventory access denied'; END IF;
 IF _branches IS NOT NULL AND EXISTS(SELECT 1 FROM unnest(_branches) b WHERE NOT coalesce(public.can_access_branch(_pharmacy,b),false)) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
 RETURN QUERY SELECT i.product_id,t.from_branch_id,sum(coalesce(i.approved_qty,0))::bigint
 FROM stock_transfers t JOIN stock_transfer_items i ON i.transfer_id=t.id
 WHERE t.pharmacy_id=_pharmacy AND t.status='approved' AND public.can_access_branch(_pharmacy,t.from_branch_id)
 AND (_branches IS NULL OR t.from_branch_id=ANY(_branches)) GROUP BY i.product_id,t.from_branch_id;
END $function$
;
CREATE OR REPLACE FUNCTION public.inventory_reservations(_pharmacy uuid, _branches uuid[] DEFAULT NULL::uuid[]) RETURNS TABLE(product_id uuid, branch_id uuid, quantity bigint)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_a6bf988a2840abb66882($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_88ab7577fdb81556579b(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid, _search text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE row_value jsonb; scope_ids uuid[]; branch_row record;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 IF _branch IS NOT NULL THEN
  PERFORM require_business_permission(_pharmacy,_branch,'inventory.view',false);
  PERFORM require_business_permission(_pharmacy,_branch,'prices.buying',false);
  PERFORM require_business_permission(_pharmacy,_branch,'reports.export',false);
  scope_ids:=ARRAY[_branch];
 ELSE
  PERFORM require_business_permission(_pharmacy,NULL,'inventory.organization',false);
  PERFORM require_business_permission(_pharmacy,NULL,'inventory.view',false);
  PERFORM require_business_permission(_pharmacy,NULL,'prices.buying',false);
  PERFORM require_business_permission(_pharmacy,NULL,'reports.export',false);
  FOR branch_row IN SELECT id FROM branches WHERE pharmacy_id=_pharmacy LOOP
   PERFORM require_business_permission(_pharmacy,branch_row.id,'inventory.view',false);
   PERFORM require_business_permission(_pharmacy,branch_row.id,'prices.buying',false);
   PERFORM require_business_permission(_pharmacy,branch_row.id,'reports.export',false);
  END LOOP;
  scope_ids:=ARRAY(SELECT id FROM branches WHERE pharmacy_id=_pharmacy);
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('product',p.name,'sku',p.sku,'branch',coalesce(br.name,'Unassigned'),'batch',b.batch_number,'expiry',b.expiry_date,'quantity',b.quantity,'unitCost',b.cost_per_unit,'value',b.quantity*b.cost_per_unit,'expired',b.expiry_date<current_date) ORDER BY p.name,br.name,b.expiry_date,b.id),'[]') INTO row_value
 FROM inventory_batches b JOIN products p ON p.id=b.product_id AND p.pharmacy_id=b.pharmacy_id
 LEFT JOIN branches br ON br.id=b.branch_id AND br.pharmacy_id=b.pharmacy_id
 WHERE b.pharmacy_id=_pharmacy AND (b.branch_id=ANY(scope_ids) OR (_branch IS NULL AND b.branch_id IS NULL)) AND b.quantity<>0
 AND (coalesce(_search,'')='' OR position(lower(left(_search,200)) in lower(concat_ws(' ',p.name,p.generic_name,p.sku)))>0);
 RETURN jsonb_build_object('asOf',now(),'rows',row_value,'currency','TZS','basis','Physical batch quantities at recorded batch cost; includes expired stock, shown separately. No current product cost substituted.');
END $function$
;
CREATE OR REPLACE FUNCTION public.inventory_stock_value(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid, _search text DEFAULT ''::text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_88ab7577fdb81556579b($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_478043685329696513a1(_pharmacy uuid, _user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT _user IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM user_roles WHERE user_id=_user AND role='super_admin')
 AND NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND owner_id=_user)
 AND EXISTS(SELECT 1 FROM pharmacy_memberships WHERE pharmacy_id=_pharmacy AND user_id=_user AND role='delivery_rider' AND is_active AND employment_status='active')
 AND NOT EXISTS(SELECT 1 FROM pharmacy_memberships WHERE pharmacy_id=_pharmacy AND user_id=_user AND role='manager' AND is_active);
$function$
;
CREATE OR REPLACE FUNCTION public.is_active_delivery_rider(_pharmacy uuid, _user uuid) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_478043685329696513a1($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_37bc1da043c531a6fb9a(_pharmacy_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.pharmacies WHERE id = _pharmacy_id AND owner_id = auth.uid())
$function$
;
CREATE OR REPLACE FUNCTION public.is_pharmacy_owner(_pharmacy_id uuid) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_37bc1da043c531a6fb9a($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_584f16a104fd12cf6a23()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT public.has_role(auth.uid(), 'super_admin')
$function$
;
CREATE OR REPLACE FUNCTION public.is_platform_admin() RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_584f16a104fd12cf6a23();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_c840fdc255574bcdb472(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid, _from integer DEFAULT 0, _to integer DEFAULT 99)
 RETURNS SETOF prescriptions
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type='supplier') OR NOT (is_platform_admin() OR is_pharmacy_owner(_pharmacy)) OR NOT can_access_branch(_pharmacy,_branch) THEN RAISE EXCEPTION 'Prescription ledger access denied' USING ERRCODE='42501'; END IF;
 PERFORM require_business_permission(_pharmacy,_branch,'documents.view',false);
 IF _from IS NULL OR _to IS NULL OR _from<0 OR _to<_from OR _to-_from>999 THEN RAISE EXCEPTION 'Invalid ledger range'; END IF;
 RETURN QUERY SELECT * FROM prescriptions WHERE pharmacy_id=_pharmacy AND (_branch IS NULL OR branch_id=_branch) ORDER BY created_at DESC,id LIMIT (_to-_from+1) OFFSET _from;
END $function$
;
CREATE OR REPLACE FUNCTION public.list_supplier_prescription_ledger(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid, _from integer DEFAULT 0, _to integer DEFAULT 99) RETURNS SETOF prescriptions
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_c840fdc255574bcdb472($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_c0e3c3d508ff8b29f8e6(_pharmacy uuid, _branch uuid, _minutes integer, _opening_cash numeric DEFAULT 0, _drawer text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 RETURN start_shift(_pharmacy,_branch,_minutes,_opening_cash,_drawer);
END $function$
;
CREATE OR REPLACE FUNCTION public.manual_start_shift(_pharmacy uuid, _branch uuid, _minutes integer, _opening_cash numeric DEFAULT 0, _drawer text DEFAULT NULL::text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_c0e3c3d508ff8b29f8e6($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_066e2c4f32003598cc3f(_pharmacy uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  UPDATE public.employee_shifts SET auto_started = true WHERE user_id = auth.uid() AND pharmacy_id = _pharmacy AND ended_at IS NULL;
$function$
;
CREATE OR REPLACE FUNCTION public.mark_shift_auto_started(_pharmacy uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_066e2c4f32003598cc3f($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_8f37b95791209e84bf5e(_schedule uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s public.shift_schedules;
DECLARE d date;
DECLARE rule jsonb;
DECLARE occurrence_kind text;
DECLARE desired_dates date[] := '{}'::date[];
DECLARE b record;
DECLARE old_row public.shift_schedule_occurrences;
DECLARE new_row public.shift_schedule_occurrences;
DECLARE conflict_row public.shift_schedule_occurrences;
DECLARE amount integer := 0;
DECLARE rotation_length integer;
DECLARE rotation_offset integer;
BEGIN
  SELECT * INTO s FROM public.shift_schedules WHERE id = _schedule;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Schedule not found'; END IF;
  rotation_length := CASE WHEN s.recurrence = 'rotation' THEN jsonb_array_length(s.rotation) ELSE 0 END;

  IF s.status = 'active' THEN
    FOR d IN SELECT generate_series(s.start_date, s.end_date, interval '1 day')::date LOOP
      rule := NULL;
      IF s.recurrence = 'once' THEN
        rule := jsonb_build_object('status', s.occurrence_status, 'start', s.start_time, 'end', s.end_time);
      ELSIF s.recurrence = 'weekly' THEN
        SELECT value INTO rule FROM jsonb_array_elements(s.weekly_days)
          WHERE (value->>'weekday')::integer = extract(dow from d)::integer LIMIT 1;
      ELSE
        SELECT value INTO rule FROM jsonb_array_elements(s.rotation)
          WHERE (value->>'day_offset')::integer = mod(mod(d - s.rotation_anchor_date, rotation_length) + rotation_length, rotation_length) LIMIT 1;
      END IF;
      IF rule IS NULL THEN CONTINUE; END IF;
      occurrence_kind := rule->>'status';
      SELECT * INTO b FROM public.shift_schedule_bounds(d, occurrence_kind, rule->>'start', rule->>'end', s.timezone);
      desired_dates := array_append(desired_dates, d);

      IF occurrence_kind IN ('off', 'leave') AND s.recurrence = 'once' THEN
        FOR conflict_row IN
          SELECT * FROM public.shift_schedule_occurrences o
          WHERE o.pharmacy_id = s.pharmacy_id AND o.user_id = s.user_id AND o.schedule_id <> s.id
            AND o.status = 'working'
            AND tstzrange(o.starts_at, o.ends_at, '[)') && tstzrange(b.starts_at, b.ends_at, '[)')
          FOR UPDATE
        LOOP
          UPDATE public.shift_schedule_occurrences
            SET status = 'cancelled', revision = conflict_row.revision + 1,
              cancelled_reason = 'Replaced by a dated ' || occurrence_kind || ' exception'
            WHERE id = conflict_row.id;
          INSERT INTO public.shift_schedule_events(schedule_id, occurrence_id, pharmacy_id, actor_id, action, revision, details)
          VALUES(conflict_row.schedule_id, conflict_row.id, conflict_row.pharmacy_id, auth.uid(), 'occurrence_cancelled_by_exception', conflict_row.revision + 1,
            jsonb_build_object('before', to_jsonb(conflict_row), 'exception_schedule', s.id));
          PERFORM public.sync_shift_occurrence_reminder(conflict_row.id);
        END LOOP;
      END IF;

      IF occurrence_kind = 'working' THEN
        IF EXISTS (
          SELECT 1 FROM public.shift_schedule_occurrences o
          WHERE o.pharmacy_id = s.pharmacy_id AND o.user_id = s.user_id AND o.schedule_id <> s.id
            AND o.status = 'working' AND tstzrange(o.starts_at, o.ends_at, '[)') && tstzrange(b.starts_at, b.ends_at, '[)')
        ) THEN RAISE EXCEPTION 'This employee already has an overlapping working assignment'; END IF;
        SELECT * INTO conflict_row FROM public.shift_schedule_occurrences o
          WHERE o.pharmacy_id = s.pharmacy_id AND o.user_id = s.user_id AND o.schedule_id <> s.id
            AND o.status IN ('off', 'leave') AND tstzrange(o.starts_at, o.ends_at, '[)') && tstzrange(b.starts_at, b.ends_at, '[)')
          ORDER BY o.starts_at,o.id LIMIT 1;
        IF FOUND THEN
          IF s.recurrence <> 'once' THEN
            -- The existing cancellation/audit/reminder loop handles any old work row.
            desired_dates := array_remove(desired_dates,d);
            CONTINUE;
          END IF;
          RAISE EXCEPTION USING ERRCODE='23P01', MESSAGE=format('Working shift overlaps %s on %s. Edit or cancel that Leave/OFF scheduled date before assigning work.',upper(conflict_row.status),conflict_row.occurrence_date);
        END IF;
      END IF;

      SELECT * INTO old_row FROM public.shift_schedule_occurrences
        WHERE schedule_id = s.id AND occurrence_date = d FOR UPDATE;
      IF old_row.id IS NULL THEN
        INSERT INTO public.shift_schedule_occurrences(
          schedule_id, pharmacy_id, branch_id, user_id, occurrence_date, local_end_date,
          timezone, starts_at, ends_at, status, shift_label
        ) VALUES (
          s.id, s.pharmacy_id, s.branch_id, s.user_id, d, b.local_end_date,
          s.timezone, b.starts_at, b.ends_at, occurrence_kind, s.shift_label
        ) RETURNING * INTO new_row;
        INSERT INTO public.shift_schedule_events(schedule_id, occurrence_id, pharmacy_id, actor_id, action, revision, details)
        VALUES(s.id, new_row.id, s.pharmacy_id, auth.uid(), 'occurrence_created', 1, jsonb_build_object('after', to_jsonb(new_row)));
        PERFORM public.sync_shift_occurrence_reminder(new_row.id);
      ELSIF old_row.branch_id IS DISTINCT FROM s.branch_id OR old_row.user_id IS DISTINCT FROM s.user_id
        OR old_row.timezone IS DISTINCT FROM s.timezone OR old_row.starts_at IS DISTINCT FROM b.starts_at
        OR old_row.ends_at IS DISTINCT FROM b.ends_at OR old_row.local_end_date IS DISTINCT FROM b.local_end_date
        OR old_row.status IS DISTINCT FROM occurrence_kind OR old_row.shift_label IS DISTINCT FROM s.shift_label THEN
        UPDATE public.shift_schedule_occurrences
          SET branch_id = s.branch_id, user_id = s.user_id, timezone = s.timezone,
            starts_at = b.starts_at, ends_at = b.ends_at, local_end_date = b.local_end_date,
            status = occurrence_kind, shift_label = s.shift_label, revision = old_row.revision + 1,
            cancelled_reason = NULL
          WHERE id = old_row.id RETURNING * INTO new_row;
        INSERT INTO public.shift_schedule_events(schedule_id, occurrence_id, pharmacy_id, actor_id, action, revision, details)
        VALUES(s.id, old_row.id, s.pharmacy_id, auth.uid(), 'occurrence_changed', new_row.revision,
          jsonb_build_object('before', to_jsonb(old_row), 'after', to_jsonb(new_row)));
        PERFORM public.sync_shift_occurrence_reminder(old_row.id);
      END IF;
      amount := amount + 1;
    END LOOP;
  END IF;

  FOR old_row IN
    SELECT * FROM public.shift_schedule_occurrences o
    WHERE o.schedule_id = s.id AND o.status <> 'cancelled'
      AND (s.status = 'cancelled' OR NOT o.occurrence_date = ANY(desired_dates))
    FOR UPDATE
  LOOP
    UPDATE public.shift_schedule_occurrences
      SET status = 'cancelled', revision = old_row.revision + 1, cancelled_reason = 'Removed by schedule revision'
      WHERE id = old_row.id;
    INSERT INTO public.shift_schedule_events(schedule_id, occurrence_id, pharmacy_id, actor_id, action, revision, details)
    VALUES(s.id, old_row.id, s.pharmacy_id, auth.uid(), 'occurrence_cancelled', old_row.revision + 1,
      jsonb_build_object('before', to_jsonb(old_row)));
    PERFORM public.sync_shift_occurrence_reminder(old_row.id);
  END LOOP;
  RETURN amount;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.materialize_shift_schedule(_schedule uuid) RETURNS integer
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer integer;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_8f37b95791209e84bf5e($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_6e1479b65a418693d570()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 RETURN jsonb_build_object('roles',(SELECT coalesce(jsonb_agg(role ORDER BY role),'[]') FROM user_roles WHERE user_id=auth.uid()),
 'owned',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]') FROM pharmacies WHERE owner_id=auth.uid()),
 'memberships',(SELECT coalesce(jsonb_agg(jsonb_build_object('business',pharmacy_id,'role',role,'profile',access_role_id,'active',is_active,'employment',employment_status,'branches',branch_ids,'organization',organization_access,'revision',access_revision) ORDER BY pharmacy_id),'[]') FROM pharmacy_memberships WHERE user_id=auth.uid()));
END $function$
;
CREATE OR REPLACE FUNCTION public.my_dashboard_roles() RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_6e1479b65a418693d570();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_3f16e61433d55a1d5f37()
 RETURNS TABLE(id uuid, pharmacy_id uuid, pharmacy_name text, role user_role, branch_name text, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT i.id, i.pharmacy_id, p.name, i.role, b.name, i.created_at
  FROM public.pharmacy_invites i
  JOIN public.pharmacies p ON p.id = i.pharmacy_id
  LEFT JOIN public.branches b ON b.id = i.branch_id
  WHERE i.status = 'pending'
    AND lower(i.email) = (SELECT lower(u.email) FROM auth.users u WHERE u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL)
  ORDER BY i.created_at DESC
$function$
;
CREATE OR REPLACE FUNCTION public.my_invitations() RETURNS TABLE(id uuid, pharmacy_id uuid, pharmacy_name text, role user_role, branch_name text, created_at timestamp with time zone)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_3f16e61433d55a1d5f37();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_dfbd1bd39ea09c54c796()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 SELECT jsonb_build_object('shift',jsonb_build_object('id',s.id,'pharmacy_id',s.pharmacy_id,'branch_id',s.branch_id,'user_id',s.user_id,'status',s.status,'started_at',s.started_at,'ended_at',s.ended_at,'scheduled_minutes',s.scheduled_minutes,'extended_minutes',s.extended_minutes,'break_seconds',s.break_seconds,'break_started_at',s.break_started_at,'handover_to',s.handover_to,'handover_from_shift',s.handover_from_shift,'accepted_at',s.accepted_at,'note',null),'business',p.name,'business_type',p.business_type,'status',p.status)
 INTO result FROM employee_shifts s JOIN pharmacies p ON p.id=s.pharmacy_id WHERE s.user_id=auth.uid() AND s.ended_at IS NULL;
 RETURN result;
END $function$
;
CREATE OR REPLACE FUNCTION public.my_open_shift() RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_dfbd1bd39ea09c54c796();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_488387d79b924ecfea98(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF auth.uid() IS NULL OR NOT (user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()) OR (_branch IS NOT NULL AND NOT can_access_branch(_pharmacy,_branch)) THEN RAISE EXCEPTION 'Assigned business and branch required'; END IF;
 RETURN afyadawa_private.operation_policy(_pharmacy,auth.uid(),_branch);
END $function$
;
CREATE OR REPLACE FUNCTION public.my_operation_policy(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_488387d79b924ecfea98($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_55b12536122d17d5c384(_shift uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s employee_shifts; d shift_declarations;
BEGIN SELECT * INTO s FROM employee_shifts WHERE id=_shift AND user_id=auth.uid();
 IF s.id IS NULL OR NOT user_belongs_to_pharmacy(s.pharmacy_id) OR (s.branch_id IS NOT NULL AND NOT can_access_branch(s.pharmacy_id,s.branch_id)) THEN RAISE EXCEPTION 'Own assigned shift required'; END IF;
 SELECT * INTO d FROM shift_declarations WHERE shift_id=s.id;
 IF d.id IS NULL THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('cash',d.cash,'mobile',d.mobile,'card',d.card,'bank',d.bank,'notes',d.notes,'submitted_at',d.submitted_at);
END $function$
;
CREATE OR REPLACE FUNCTION public.my_shift_declaration(_shift uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_55b12536122d17d5c384($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_5ebc57d68a6af72d378e(_pharmacy uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_trk text; v_prefix text;
BEGIN
  LOOP
    SELECT string_agg(chr(65 + floor(random() * 26)::int), '') INTO v_prefix FROM generate_series(1, 3);
    v_trk := v_prefix || to_char(now() AT TIME ZONE 'Africa/Dar_es_Salaam', 'DDMMYYYY');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.delivery_jobs WHERE tracking_number = v_trk);
  END LOOP;
  RETURN v_trk;
END $function$
;
CREATE OR REPLACE FUNCTION public.next_tracking_number(_pharmacy uuid) RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer text;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_5ebc57d68a6af72d378e($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_13a4ff5ad845f93b98ce(_user uuid, _pharmacy uuid, _kind text, _title text, _body text, _link text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  INSERT INTO notifications(user_id, pharmacy_id, kind, title, body, link)
  SELECT _user, _pharmacy, _kind, _title, _body, _link WHERE _user IS NOT NULL;
$function$
;
CREATE OR REPLACE FUNCTION public.notify_user(_user uuid, _pharmacy uuid, _kind text, _title text, _body text, _link text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_13a4ff5ad845f93b98ce($1,$2,$3,$4,$5,$6);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_cac479c886ad7e59f46e(_pharmacy uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 PERFORM require_business_permission(_pharmacy,NULL,'settings.manage',false);
 RETURN coalesce((SELECT settings->'operations' FROM pharmacies WHERE id=_pharmacy),'{}')||jsonb_build_object('revision',coalesce((SELECT (settings->'operations'->>'revision')::int FROM pharmacies WHERE id=_pharmacy),0));
END $function$
;
CREATE OR REPLACE FUNCTION public.operational_settings(_pharmacy uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_cac479c886ad7e59f46e($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_7b7ee020cb9cdec5c8ff(_pharmacy uuid, _side text, _branch uuid DEFAULT NULL::uuid, _order uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare result jsonb;
begin
 if auth.uid() is null or _side is null or _side not in ('buyer','supplier') then raise exception 'Sign in and choose an order scope' using errcode='42501'; end if;
 if not (public.is_platform_admin() or public.user_belongs_to_pharmacy(_pharmacy)) then raise exception 'Business membership is required to view orders' using errcode='42501'; end if;
 if _side='supplier' then perform public.require_business_permission(_pharmacy,null,'procurement.view',false);
 elsif _branch is not null and not (public.can_access_branch(_pharmacy,_branch) and (public.has_business_permission(_pharmacy,_branch,'inventory.view') or public.has_business_permission(_pharmacy,_branch,'procurement.view'))) then
  raise exception 'Order or inventory viewing permission is required for this branch' using errcode='42501';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',o.id,'number',o.order_number,'status',o.status,'createdAt',o.created_at,'branchId',o.branch_id,
  'branchName',(select name from public.branches where id=o.branch_id),
  'partnerName',(select name from public.pharmacies where id=case when _side='supplier' then o.buyer_pharmacy_id else o.supplier_id end),
  'canManage',_side='supplier' and public.has_business_permission(_pharmacy,null,'procurement.manage',true) and public.can_write_pharmacy(_pharmacy,array['manager','inventory_manager']::public.user_role[]),
  'canAdvance',_side='supplier' and public.has_business_permission(_pharmacy,null,'deliveries.manage',true) and public.can_write_pharmacy(_pharmacy,array['manager','inventory_manager','delivery_rider']::public.user_role[]),
  'canReceive',_side='buyer' and public.has_business_permission(_pharmacy,o.branch_id,'procurement.receive',true) and public.can_write_pharmacy(_pharmacy,array['manager','inventory_manager']::public.user_role[]),
  'discrepancy',(select jsonb_build_object('note',d.note,'resolution',d.resolution_note,'resolved',d.resolved_at is not null) from public.order_receipt_discrepancies d where d.order_id=o.id),
  'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',i.product_name,'quantity',i.quantity,
   'batches',coalesce((select jsonb_agg(jsonb_build_object('number',a.batch_number,'expiry',a.expiry_date,'quantity',a.quantity) order by a.expiry_date,a.id) from public.wholesale_order_allocations a where a.item_id=i.id),'[]'::jsonb)) order by i.id) from public.wholesale_order_items i where i.order_id=o.id),'[]'::jsonb)
 ) order by o.created_at desc,o.id),'[]'::jsonb) into result
 from public.wholesale_orders o
 where (_order is null or o.id=_order)
 and case when _side='supplier' then o.supplier_id=_pharmacy else o.buyer_pharmacy_id=_pharmacy and (_branch is null or o.branch_id=_branch)
  and public.can_access_branch(_pharmacy,o.branch_id)
  and (public.has_business_permission(_pharmacy,o.branch_id,'inventory.view') or public.has_business_permission(_pharmacy,o.branch_id,'procurement.view')) end;
 return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.order_fulfillment(_pharmacy uuid, _side text, _branch uuid DEFAULT NULL::uuid, _order uuid DEFAULT NULL::uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_7b7ee020cb9cdec5c8ff($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_13d81a6e991fcfd3cd43(_order uuid, _action text, _note text, _expected bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare o public.wholesale_orders; d public.order_receipt_discrepancies;
begin
 select * into o from public.wholesale_orders where id=_order for update;
 if not found or not afyadawa_private.order_case_access(_order,null,true) then raise exception 'Order resolution permission required' using errcode='42501'; end if;
 select * into d from public.order_receipt_discrepancies where order_id=_order for update;
 if not found then raise exception 'No delivery case exists'; end if;
 if _expected is distinct from d.revision then raise exception 'This case changed. Refresh before responding'; end if;
 if nullif(trim(_note),'') is null or length(_note)>4000 then raise exception 'Add a clear resolution note (up to 4000 characters)'; end if;
 if _action='propose' then
  if not afyadawa_private.order_case_access(_order,'supplier',true) or auth.uid()=d.reported_by then raise exception 'An independent source manager must propose a resolution' using errcode='42501'; end if;
  if d.state not in ('open','proposed') then raise exception 'This case cannot receive a new proposal'; end if;
  update public.order_receipt_discrepancies set state='proposed',proposal_note=trim(_note),proposed_by=auth.uid(),revision=revision+1 where order_id=_order;
 elsif _action='agree' then
  if not afyadawa_private.order_case_access(_order,'buyer',true) or auth.uid()=d.proposed_by then raise exception 'The authorized receiver must independently agree' using errcode='42501'; end if;
  if d.state<>'proposed' then raise exception 'There is no current proposal to accept'; end if;
  update public.order_receipt_discrepancies set state='agreed',accepted_by=auth.uid(),resolved_by=d.proposed_by,resolved_at=now(),resolution_note=d.proposal_note,revision=revision+1 where order_id=_order;
 elsif _action='escalate' then
  if d.state not in ('open','proposed') then raise exception 'Only an unresolved case can be escalated'; end if;
  update public.order_receipt_discrepancies set state='escalated',revision=revision+1 where order_id=_order;
 elsif _action in ('admin_release','admin_hold') then
  if not public.is_platform_admin() or auth.uid()=d.reported_by or auth.uid()=d.proposed_by then raise exception 'An independent platform administrator must review this escalation' using errcode='42501'; end if;
  if d.state<>'escalated' then raise exception 'This case has not been escalated'; end if;
  if length(trim(_note))<10 then raise exception 'Document the administrator findings'; end if;
  if _action='admin_release' then update public.order_receipt_discrepancies set state='agreed',resolved_by=auth.uid(),resolved_at=now(),resolution_note=trim(_note),revision=revision+1 where order_id=_order;
  else update public.order_receipt_discrepancies set revision=revision+1 where order_id=_order; end if;
 elsif _action='comment' then update public.order_receipt_discrepancies set revision=revision+1 where order_id=_order;
 else raise exception 'Unknown resolution action'; end if;
 insert into public.order_resolution_events(order_id,actor_id,action,note) values(_order,auth.uid(),_action,trim(_note));
end $function$
;
CREATE OR REPLACE FUNCTION public.order_resolution_action(_order uuid, _action text, _note text, _expected bigint) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_13d81a6e991fcfd3cd43($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_c4e42ed85ca28a180ece(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
 if auth.uid() is null or not (public.is_platform_admin() or public.user_belongs_to_pharmacy(_pharmacy)) then raise exception 'Business membership required' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'number',o.order_number,'state',d.state,'note',d.note,'branchId',o.branch_id,'side',case when o.supplier_id=_pharmacy then 'supplier' else 'buyer' end) order by d.reported_at desc)
 from public.wholesale_orders o join public.order_receipt_discrepancies d on d.order_id=o.id
 where (o.supplier_id=_pharmacy and afyadawa_private.order_case_access(o.id,'supplier') or o.buyer_pharmacy_id=_pharmacy and (_branch is null or o.branch_id=_branch) and afyadawa_private.order_case_access(o.id,'buyer'))),'[]'::jsonb);
end $function$
;
CREATE OR REPLACE FUNCTION public.order_resolution_cases(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_c4e42ed85ca28a180ece($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_23f05791e2e2e1a993a7(_order uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
 if not afyadawa_private.order_case_access(_order) then raise exception 'Order viewing permission required' using errcode='42501'; end if;
 return jsonb_build_object('case',(select to_jsonb(d) from public.order_receipt_discrepancies d where order_id=_order),'events',coalesce((select jsonb_agg(jsonb_build_object('id',id,'action',action,'note',note,'created_at',created_at) order by created_at,id) from public.order_resolution_events where order_id=_order),'[]'::jsonb));
end $function$
;
CREATE OR REPLACE FUNCTION public.order_resolution_details(_order uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_23f05791e2e2e1a993a7($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_f92e4856d589b4db1985(_pharmacy_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.pharmacies
    WHERE id = _pharmacy_id
      AND ((status = 'trial' AND trial_ends_at > now())
        OR (status = 'active' AND (subscription_ends_at IS NULL OR subscription_ends_at > now())))
  )
$function$
;
CREATE OR REPLACE FUNCTION public.pharmacy_is_current(_pharmacy_id uuid) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_f92e4856d589b4db1985($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_c1e4a3d629f112d484e1(_pharmacy_id uuid)
 RETURNS TABLE(membership_id uuid, user_id uuid, full_name text, email text, role user_role, branch_id uuid, is_active boolean, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT m.id,m.user_id,p.full_name,p.email,m.role,m.branch_id,m.is_active AND coalesce(m.employment_status,'active')<>'inactive',m.created_at
 FROM pharmacy_memberships m JOIN profiles p ON p.id=m.user_id
 WHERE m.pharmacy_id=_pharmacy_id AND (has_business_permission(_pharmacy_id,NULL,'staff.view') OR EXISTS(
 SELECT 1 FROM branches b WHERE b.pharmacy_id=_pharmacy_id AND has_business_permission(_pharmacy_id,b.id,'staff.view')
 AND (coalesce(cardinality(m.branch_ids),0)=0 AND m.branch_id IS NULL OR b.id=ANY(m.branch_ids) OR b.id=m.branch_id)))
 ORDER BY m.created_at;
$function$
;
CREATE OR REPLACE FUNCTION public.pharmacy_staff(_pharmacy_id uuid) RETURNS TABLE(membership_id uuid, user_id uuid, full_name text, email text, role user_role, branch_id uuid, is_active boolean, created_at timestamp with time zone)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_c1e4a3d629f112d484e1($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_d6d215f005c1b68989ab(_job uuid, _lat double precision, _lng double precision)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ BEGIN
 IF NOT public.can_manage_delivery(_job) THEN RAISE EXCEPTION 'Delivery access denied' USING ERRCODE='42501'; END IF;
 IF _lat IS NULL OR _lng IS NULL THEN RAISE EXCEPTION 'GPS coordinates are required'; END IF; PERFORM public.validate_delivery_coordinates(_lat,_lng); UPDATE public.delivery_jobs j SET rider_lat=_lat,rider_lng=_lng,rider_seen_at=now(),updated_at=now() WHERE id=_job AND rider_id=auth.uid() AND assignment_state='assigned' AND public.is_active_delivery_rider(j.pharmacy_id,auth.uid()) AND public.pharmacy_has_plan_feature(j.pharmacy_id,'delivery') AND public.delivery_workflow_status(j.status) IN ('in_process','pickup','in_transit','arrived','returning'); IF NOT FOUND THEN RAISE EXCEPTION 'GPS rejected: delivery is not active or you are not its assigned active rider'; END IF; END $function$
;
CREATE OR REPLACE FUNCTION public.ping_delivery_location(_job uuid, _lat double precision, _lng double precision) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_d6d215f005c1b68989ab($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_5bb664600e13e59a4f53(_buyer uuid, _supplier uuid, _branch uuid, _items jsonb, _method text, _reference text, _receipt_path text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _id uuid := gen_random_uuid(); _it jsonb; _p record; _qty int; _stock bigint; _total numeric := 0;
BEGIN
 PERFORM public.require_business_permission(_buyer,_branch,'procurement.manage',true);
 IF NOT coalesce(public.can_access_branch(_buyer,_branch),false) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
  IF NOT public.can_write_pharmacy(_buyer, ARRAY['manager','inventory_manager']::user_role[]) THEN
    RAISE EXCEPTION 'You cannot place orders for this pharmacy (check your role and subscription)'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pharmacies WHERE id = _buyer AND business_type = 'pharmacy') THEN
    RAISE EXCEPTION 'Only pharmacies can order from suppliers'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pharmacies WHERE id = _supplier AND business_type = 'supplier') OR NOT public.pharmacy_is_current(_supplier) THEN
    RAISE EXCEPTION 'This supplier is not available'; END IF;
  IF NOT EXISTS (SELECT 1 FROM branches WHERE id = _branch AND pharmacy_id = _buyer) THEN
    RAISE EXCEPTION 'Choose one of your branches to receive the stock'; END IF;
  IF coalesce(trim(_reference),'') = '' AND coalesce(_receipt_path,'') = '' THEN
    RAISE EXCEPTION 'Add the payment reference or attach the receipt'; END IF;
  IF _receipt_path IS NOT NULL AND split_part(_receipt_path,'/',1) <> auth.uid()::text THEN
    RAISE EXCEPTION 'Invalid receipt'; END IF;
  IF jsonb_array_length(coalesce(_items,'[]'::jsonb)) = 0 THEN RAISE EXCEPTION 'The order is empty'; END IF;

  INSERT INTO wholesale_orders(id, order_number, buyer_pharmacy_id, supplier_id, branch_id, payment_method, payment_reference, receipt_path, created_by)
  VALUES (_id, 'WO-' || to_char(now(),'YYMMDD') || '-' || upper(substr(_id::text,1,5)), _buyer, _supplier, _branch, _method, nullif(trim(_reference),''), _receipt_path, auth.uid());

  FOR _it IN SELECT * FROM jsonb_array_elements(_items) LOOP
    _qty := (_it->>'quantity')::int;
    IF _qty IS NULL OR _qty <= 0 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
    SELECT * INTO _p FROM products WHERE id = public.try_uuid(_it->>'product_id') AND pharmacy_id = _supplier AND is_active IS NOT FALSE;
    IF NOT FOUND THEN RAISE EXCEPTION 'A product is no longer available'; END IF;
    SELECT coalesce(sum(quantity),0) INTO _stock FROM inventory_batches WHERE product_id = _p.id AND quantity > 0 AND expiry_date >= current_date;
    IF _qty > _stock THEN RAISE EXCEPTION 'Only % of % in stock', _stock, _p.name; END IF;
    INSERT INTO wholesale_order_items(order_id, supplier_product_id, product_name, quantity, unit_price, total_price)
    VALUES (_id, _p.id, _p.name || coalesce(' ' || nullif(_p.strength,''),''), _qty, _p.selling_price, _p.selling_price * _qty);
    _total := _total + _p.selling_price * _qty;
  END LOOP;
  UPDATE wholesale_orders SET total_amount = _total WHERE id = _id;
  RETURN _id;
END $function$
;
CREATE OR REPLACE FUNCTION public.place_wholesale_order(_buyer uuid, _supplier uuid, _branch uuid, _items jsonb, _method text, _reference text, _receipt_path text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_5bb664600e13e59a4f53($1,$2,$3,$4,$5,$6,$7);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_5804f26e3ddef4e4cf7e(_plan_id uuid)
 RETURNS numeric
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT COALESCE(NULLIF(price_tzs_annual, 0), price_tzs_monthly * 12, 0) FROM public.subscription_plans WHERE id = _plan_id
$function$
;
CREATE OR REPLACE FUNCTION public.plan_yearly_price(_plan_id uuid) RETURNS numeric
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer numeric;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_5804f26e3ddef4e4cf7e($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_2f9c1dfbeeacad94f036(_supplier uuid)
 RETURNS TABLE(product text, strength text, units_90d bigint, units_30d bigint, units_prev_30d bigint, pharmacies bigint, your_stock bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 PERFORM public.require_business_permission(_supplier,NULL,'reports.view',false);
 IF NOT public.pharmacy_has_plan_feature(_supplier,'forecasting') THEN RAISE EXCEPTION 'Market demand forecasting requires an eligible plan and current subscription'; END IF;
 RETURN QUERY SELECT * FROM public.platform_demand_trends_internal(_supplier);
END $function$
;
CREATE OR REPLACE FUNCTION public.platform_demand_trends(_supplier uuid) RETURNS TABLE(product text, strength text, units_90d bigint, units_30d bigint, units_prev_30d bigint, pharmacies bigint, your_stock bigint)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_2f9c1dfbeeacad94f036($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_ac47487cdc08554572bc(_supplier uuid)
 RETURNS TABLE(product text, strength text, units_90d bigint, units_30d bigint, units_prev_30d bigint, pharmacies bigint, your_stock bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT (public.is_platform_admin() OR EXISTS (
    SELECT 1 FROM pharmacies p WHERE p.id = _supplier AND p.business_type = 'supplier'
      AND (p.owner_id = auth.uid() OR EXISTS (SELECT 1 FROM pharmacy_memberships m WHERE m.pharmacy_id = p.id AND m.user_id = auth.uid() AND m.is_active)))) THEN
    RAISE EXCEPTION 'Only suppliers can view platform demand';
  END IF;
  RETURN QUERY
  WITH s AS (
    SELECT lower(trim(coalesce(nullif(pr.generic_name,''), pr.name))) AS k,
           max(coalesce(nullif(pr.generic_name,''), pr.name)) OVER (PARTITION BY lower(trim(coalesce(nullif(pr.generic_name,''), pr.name)))) AS label,
           coalesce(pr.strength,'') AS st, si.quantity, sa.created_at, sa.pharmacy_id
    FROM sale_items si JOIN sales sa ON sa.id = si.sale_id JOIN products pr ON pr.id = si.product_id
    JOIN pharmacies ph ON ph.id = sa.pharmacy_id AND ph.business_type = 'pharmacy'
    WHERE sa.created_at >= now() - interval '90 days'
  ), agg AS (
    SELECT k, max(label) AS label, max(st) AS st,
      sum(quantity)::bigint AS u90,
      sum(quantity) FILTER (WHERE created_at >= now() - interval '30 days')::bigint AS u30,
      sum(quantity) FILTER (WHERE created_at < now() - interval '30 days' AND created_at >= now() - interval '60 days')::bigint AS up,
      count(DISTINCT pharmacy_id)::bigint AS n
    FROM s GROUP BY k
  )
  SELECT a.label, a.st, a.u90, coalesce(a.u30,0), coalesce(a.up,0), a.n,
    coalesce((SELECT sum(b.quantity) FROM inventory_batches b JOIN products p2 ON p2.id = b.product_id
      WHERE b.pharmacy_id = _supplier AND b.expiry_date > current_date
        AND lower(trim(coalesce(nullif(p2.generic_name,''), p2.name))) = a.k),0)::bigint
  FROM agg a WHERE a.n >= 2
  ORDER BY a.u30 DESC NULLS LAST, a.u90 DESC LIMIT 50;
END $function$
;
CREATE OR REPLACE FUNCTION public.platform_demand_trends_internal(_supplier uuid) RETURNS TABLE(product text, strength text, units_90d bigint, units_30d bigint, units_prev_30d bigint, pharmacies bigint, your_stock bigint)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_ac47487cdc08554572bc($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_e896adfdbf9d93337422()
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE t record; changed boolean:=false;
BEGIN
  IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Service role required' USING ERRCODE='42501'; END IF;
  FOR t IN SELECT c.relname,c.oid FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p') AND NOT c.relispartition
      AND NOT EXISTS(SELECT 1 FROM pg_trigger g WHERE g.tgrelid=c.oid AND g.tgname='afyadawa_cloudhike_change') LOOP
    EXECUTE format('CREATE TRIGGER afyadawa_cloudhike_change AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION afyadawa_private.capture_cloudhike_change()',t.relname);
    EXECUTE format('CREATE TRIGGER afyadawa_cloudhike_truncate AFTER TRUNCATE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION afyadawa_private.capture_cloudhike_change()',t.relname);
    changed:=true;
  END LOOP;
  RETURN changed;
END $function$
;
CREATE OR REPLACE FUNCTION public.prepare_cloudhike_mirror() RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_e896adfdbf9d93337422();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_cbe19674c22601aa5be1(_pharmacy uuid, _configuration jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF NOT is_pharmacy_owner(_pharmacy) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Business owner access required'; END IF;
 PERFORM validate_business_hours_draft(_configuration);
 RETURN evaluate_business_hours(_configuration,clock_timestamp());
END $function$
;
CREATE OR REPLACE FUNCTION public.preview_business_hours(_pharmacy uuid, _configuration jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_cbe19674c22601aa5be1($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_35935a74aa23abbc9270(_transfer uuid, _items jsonb, _note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare t public.stock_transfers; payload jsonb;
begin
  select * into t from public.stock_transfers where id=_transfer for update;
  if not found then raise exception 'Transfer not found or inaccessible'; end if;
  perform public.require_business_permission(t.pharmacy_id,t.to_branch_id,'inventory.receive',true);
  if not public.can_access_branch(t.pharmacy_id,t.to_branch_id) then raise exception 'Receiving branch access is required'; end if;
  if jsonb_typeof(_items) is distinct from 'array' or jsonb_array_length(_items)>500 then raise exception 'Invalid receiving comments'; end if;
  if exists(select 1 from jsonb_array_elements(_items) e where jsonb_typeof(e)<>'object'
    or e ?| array['received','damaged','quantity','received_qty','damaged_qty']
    or exists(select 1 from jsonb_object_keys(e) k where k not in ('item_id','note'))
    or not exists(select 1 from public.stock_transfer_items i where i.transfer_id=_transfer and i.id::text=e->>'item_id')
    or length(coalesce(e->>'note',''))>2000)
    then raise exception 'Received quantities are locked to the dispatch record. Send item comments only.'; end if;
  if (select count(*) from jsonb_array_elements(_items))<>(select count(distinct e->>'item_id') from jsonb_array_elements(_items) e)
    then raise exception 'Duplicate receipt item'; end if;
  if exists(select 1 from public.stock_receipt_discrepancies where transfer_id=_transfer and resolved_at is null)
    then raise exception 'This delivery has an unresolved discrepancy. An independent authorized manager must resolve it first.'; end if;
  if t.status in ('received','partially_received') then return t.status; end if;
  if t.status<>'in_transit' then raise exception 'Only dispatched stock can be received'; end if;
  if exists(select 1 from public.stock_transfer_items i where i.transfer_id=_transfer and coalesce(i.dispatched_qty,0)<>(select coalesce(sum(b.quantity),0) from public.stock_transfer_batches b where b.item_id=i.id))
    then raise exception 'The batch manifest does not match dispatched quantities. Ask the dispatch manager to investigate.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('item_id',i.id,'received',i.dispatched_qty,'damaged',0,
    'note',(select e->>'note' from jsonb_array_elements(_items) e where e->>'item_id'=i.id::text))),'[]') into payload
  from public.stock_transfer_items i where i.transfer_id=_transfer and i.dispatched_qty>0;
  return afyadawa_private.receive_stock_transfer_manifest(_transfer,payload,_note);
end $function$
;
CREATE OR REPLACE FUNCTION public.receive_stock_transfer(_transfer uuid, _items jsonb, _note text DEFAULT NULL::text) RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer text;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_35935a74aa23abbc9270($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_9bf10b54472c3559ed25(_order uuid, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
 if not afyadawa_private.order_case_access(_order,'buyer',true) then raise exception 'Receiving-branch permission required' using errcode='42501'; end if;
 if exists(select 1 from public.wholesale_orders where id=_order and status='completed') then return; end if;
 raise exception 'Review and confirm each delivered product before adding stock';
end $function$
;
CREATE OR REPLACE FUNCTION public.receive_wholesale_order(_order uuid, _note text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_9bf10b54472c3559ed25($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_15d874bba56ed776bba8(_kind text, _amount numeric, _note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE uid uuid := auth.uid(); s public.employee_shifts; id uuid;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM employee_shifts WHERE user_id=auth.uid() AND ended_at IS NULL LIMIT 1),(SELECT branch_id FROM employee_shifts WHERE user_id=auth.uid() AND ended_at IS NULL LIMIT 1),'shifts.view',true);

  IF _kind NOT IN ('paid_out','drop','refund') THEN RAISE EXCEPTION 'Unknown cash movement'; END IF;
  IF COALESCE(_amount, 0) <= 0 THEN RAISE EXCEPTION 'Amount must be above zero'; END IF;
  IF COALESCE(trim(_note), '') = '' THEN RAISE EXCEPTION 'Add a reason'; END IF;
  SELECT * INTO s FROM public.employee_shifts WHERE user_id = uid AND ended_at IS NULL FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Start a shift first'; END IF;
  INSERT INTO public.shift_cash_movements(shift_id, pharmacy_id, kind, amount, note, created_by) VALUES (s.id, s.pharmacy_id, _kind, _amount, trim(_note), uid) RETURNING shift_cash_movements.id INTO id;
  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, note) VALUES (s.id, s.pharmacy_id, uid, 'cash_' || _kind, _amount || ' — ' || trim(_note));
  RETURN id;
END $function$
;
CREATE OR REPLACE FUNCTION public.record_shift_cash(_kind text, _amount numeric, _note text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_15d874bba56ed776bba8($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_367be1cb11c77ebfefd3(_endpoint text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 UPDATE public.shift_push_subscriptions SET active=false,updated_at=now() WHERE endpoint=_endpoint AND user_id=auth.uid();
END $function$
;
CREATE OR REPLACE FUNCTION public.remove_shift_push_subscription(_endpoint text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_367be1cb11c77ebfefd3($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_d451653bc800b2748ca9(_pharmacy uuid, _feature text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT auth.uid() IS NOT NULL AND (is_platform_admin() OR EXISTS(SELECT 1 FROM pharmacies p JOIN subscription_plans s ON s.id=p.plan_id WHERE p.id=_pharmacy AND user_belongs_to_pharmacy(p.id) AND pharmacy_is_current(p.id) AND coalesce((s.report_features->>_feature)::boolean,false)))
 AND _feature=ANY(ARRAY['shift_manager','employee_reports','analytics','ranking','themes','email','targets','exports']);
$function$
;
CREATE OR REPLACE FUNCTION public.report_feature_enabled(_pharmacy uuid, _feature text) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_d451653bc800b2748ca9($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_8d19855196ad054f9e0c(_order uuid, _items jsonb, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare o public.wholesale_orders; d public.order_receipt_discrepancies;
begin
 select * into o from public.wholesale_orders where id=_order for update;
 if not found or not afyadawa_private.order_case_access(_order,'buyer',true) then raise exception 'Receiving-branch permission required' using errcode='42501'; end if;
 if o.status not in ('dispatched','in_transit','delivered') then raise exception 'Problems can be reported for dispatched deliveries before receipt'; end if;
 if nullif(trim(_note),'') is null or length(_note)>4000 then raise exception 'Describe the delivery problem (up to 4000 characters)'; end if;
 if jsonb_typeof(_items) is distinct from 'array' or jsonb_array_length(_items) not between 1 and 500 then raise exception 'Select the products with a problem'; end if;
 if exists(select 1 from jsonb_array_elements(_items) e where e-array['item_id','condition','note']<>'{}'::jsonb
  or coalesce(e->>'condition','') not in ('damaged','missing','wrong_product','expired','other') or length(coalesce(e->>'note',''))>1000
  or not exists(select 1 from public.wholesale_order_items i where i.order_id=_order and i.id::text=e->>'item_id'))
  or (select count(distinct e->>'item_id') from jsonb_array_elements(_items) e)<>jsonb_array_length(_items) then raise exception 'Choose each affected order product once; quantities cannot be changed'; end if;
 select * into d from public.order_receipt_discrepancies where order_id=_order;
 if found and d.resolved_at is null then
  if d.reported_by=auth.uid() and d.item_issues=_items and d.note=_note then return; end if;
  raise exception 'An active case already exists. Add a comment in the Resolution Center';
 end if;
 insert into public.order_receipt_discrepancies(order_id,reported_by,note,item_issues)
 values(_order,auth.uid(),trim(_note),_items)
 on conflict(order_id) do update set reported_by=auth.uid(),reported_at=now(),note=excluded.note,item_issues=_items,state='open',resolved_by=null,resolved_at=null,resolution_note=null,proposed_by=null,proposal_note=null,accepted_by=null,revision=order_receipt_discrepancies.revision+1;
 insert into public.order_resolution_events(order_id,actor_id,action,note,items) values(_order,auth.uid(),'reported',trim(_note),_items);
 insert into public.wholesale_order_events(order_id,status,actor_id,note) values(_order,o.status,auth.uid(),'Delivery problem reported; inventory receipt on hold');
end $function$
;
CREATE OR REPLACE FUNCTION public.report_order_item_issues(_order uuid, _items jsonb, _note text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_8d19855196ad054f9e0c($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_37e574932b43714c7cd2(_order uuid, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare o public.wholesale_orders; d public.order_receipt_discrepancies;
begin
  select * into o from public.wholesale_orders where id=_order for update;
  if not found then raise exception 'Order not found or inaccessible'; end if;
  perform public.require_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.receive',true);
  if not public.can_access_branch(o.buyer_pharmacy_id,o.branch_id) then raise exception 'Receiving branch access required'; end if;
  if o.status not in ('dispatched','in_transit','delivered') then raise exception 'Only dispatched deliveries can be disputed'; end if;
  if nullif(trim(_note),'') is null then raise exception 'Describe how the delivery differs from the order'; end if;
  select * into d from public.order_receipt_discrepancies where order_id=_order;
  if found then
    if d.reported_by=auth.uid() and d.note=_note and d.resolved_at is null then return; end if;
    if d.resolved_at is null then raise exception 'A discrepancy is already recorded; contact the source manager'; end if;
    update public.order_receipt_discrepancies set reported_by=auth.uid(),note=_note,reported_at=now(),resolved_by=null,resolved_at=null,resolution_note=null where order_id=_order;
    insert into public.wholesale_order_events(order_id,status,actor_id,note) values(_order,o.status,auth.uid(),'Receipt discrepancy reopened: '||_note);
    return;
  end if;
  insert into public.order_receipt_discrepancies(order_id,reported_by,note) values(_order,auth.uid(),_note);
  insert into public.wholesale_order_events(order_id,status,actor_id,note) values(_order,o.status,auth.uid(),'Receipt on hold: '||_note);
end $function$
;
CREATE OR REPLACE FUNCTION public.report_order_receipt_discrepancy(_order uuid, _note text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_37e574932b43714c7cd2($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_38ec77fa230f68f6be48(_transfer uuid, _items jsonb, _note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare t public.stock_transfers;
begin
  select * into t from public.stock_transfers where id=_transfer for update;
  if not found then raise exception 'Transfer not found or inaccessible'; end if;
  perform public.require_business_permission(t.pharmacy_id,t.to_branch_id,'inventory.receive',true);
  if not public.can_access_branch(t.pharmacy_id,t.to_branch_id) then raise exception 'Receiving branch access is required'; end if;
  if t.status<>'in_transit' then raise exception 'Only an in-transit delivery can be disputed'; end if;
  if jsonb_typeof(_items) is distinct from 'array' or jsonb_array_length(_items)>500 or length(coalesce(_note,''))>4000
    then raise exception 'Invalid discrepancy comments'; end if;
  if exists(select 1 from jsonb_array_elements(_items) e where jsonb_typeof(e)<>'object'
    or exists(select 1 from jsonb_object_keys(e) k where k not in ('item_id','note'))
    or not exists(select 1 from public.stock_transfer_items i where i.transfer_id=_transfer and i.id::text=e->>'item_id')
    or length(coalesce(e->>'note',''))>2000)
    then raise exception 'Report item comments only; receiving quantities cannot be changed'; end if;
  if nullif(trim(_note),'') is null and not exists(select 1 from jsonb_array_elements(_items) e where nullif(trim(e->>'note'),'') is not null)
    then raise exception 'Describe how this delivery differs from the dispatch record'; end if;
  if exists(select 1 from public.stock_receipt_discrepancies where transfer_id=_transfer) then
    if exists(select 1 from public.stock_receipt_discrepancies where transfer_id=_transfer and reported_by=auth.uid() and comments=_items and note is not distinct from _note) then return 'disputed'; end if;
    raise exception 'A discrepancy is already recorded for this transfer; contact the reviewing manager';
  end if;
  insert into public.stock_receipt_discrepancies(transfer_id,reported_by,comments,note) values(_transfer,auth.uid(),_items,_note);
  insert into public.stock_transfer_events(transfer_id,action,actor_id,note) values(_transfer,'receipt_disputed',auth.uid(),_note);
  return 'disputed';
end $function$
;
CREATE OR REPLACE FUNCTION public.report_stock_receipt_discrepancy(_transfer uuid, _items jsonb, _note text DEFAULT NULL::text) RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer text;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_38ec77fa230f68f6be48($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_2e85d460afc91148916b(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE p pharmacies; selected uuid[]; can_finance boolean; can_monitor boolean;
BEGIN
 IF auth.uid() IS NULL OR NOT (user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()) THEN RAISE EXCEPTION 'Business access denied'; END IF;
 SELECT * INTO p FROM pharmacies WHERE id=_pharmacy;
 IF _branch IS NOT NULL AND NOT can_access_branch(_pharmacy,_branch) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
 SELECT coalesce(array_agg(id),'{}') INTO selected FROM branches WHERE pharmacy_id=_pharmacy AND (_branch IS NULL OR id=_branch) AND can_access_branch(_pharmacy,id);
 can_finance:=afyadawa_private.report_branch_allowed(_pharmacy,_branch) OR (_branch IS NULL AND EXISTS(SELECT 1 FROM unnest(selected) b WHERE afyadawa_private.report_branch_allowed(_pharmacy,b)));
 can_monitor:=afyadawa_private.can_monitor_shifts(_pharmacy,_branch) OR (_branch IS NULL AND EXISTS(SELECT 1 FROM unnest(selected) b WHERE afyadawa_private.can_monitor_shifts(_pharmacy,b)));
 RETURN jsonb_build_object('business',jsonb_build_object('id',p.id,'name',p.name,'business_type',p.business_type,'currency','TZS'),'timezone',coalesce(p.settings->'shifts'->>'timezone','Africa/Dar_es_Salaam'),'server_time',clock_timestamp(),
 'branches',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'timezone',coalesce(p.settings->'operations'->'branch_timezones'->>id::text,p.settings->'shifts'->>'timezone','Africa/Dar_es_Salaam')) ORDER BY name),'[]') FROM branches WHERE id=ANY(selected)),
 'capabilities',jsonb_build_object('finance',can_finance,'monitor',can_monitor,'organization',afyadawa_private.report_branch_allowed(_pharmacy,NULL),'settings',has_business_permission(_pharmacy,NULL,'settings.manage'),'targets',has_business_permission(_pharmacy,_branch,'targets.manage'),'analytics',has_business_permission(_pharmacy,_branch,'reports.analytics'),'ranking',has_business_permission(_pharmacy,_branch,'reports.ranking'),'employee_reports',has_business_permission(_pharmacy,_branch,'shifts.reports'),'export',has_business_permission(_pharmacy,_branch,'reports.export'),'email',has_business_permission(_pharmacy,_branch,'shifts.email'),'profit',has_business_permission(_pharmacy,_branch,'reports.profit')),
 'features',(SELECT report_features FROM subscription_plans WHERE id=p.plan_id),
 'preferences',(SELECT jsonb_build_object('layout',layout,'theme',theme) FROM business_report_preferences WHERE pharmacy_id=p.id AND user_id=auth.uid()),
 'policy',afyadawa_private.operation_policy(_pharmacy,auth.uid(),_branch));
END $function$
;
CREATE OR REPLACE FUNCTION public.reporting_context(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_2e85d460afc91148916b($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_4f9982bf06d0a5cc38a5(_pharmacy uuid, _filters jsonb, _kind text DEFAULT 'analytics'::text, _as_of timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE p pharmacies; b uuid:=try_uuid(_filters->>'branch_id'); d1 date; d2 date; permitted uuid[]; organization boolean; profit boolean; facts jsonb; staff jsonb; shifts jsonb; wholesale jsonb; mode_permission text; feature text; at_time timestamptz:=coalesce(_as_of,clock_timestamp()); zone text;
BEGIN
 IF auth.uid() IS NULL OR NOT (user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()) THEN RAISE EXCEPTION 'Business access denied'; END IF;
 IF jsonb_typeof(_filters)<>'object' OR _filters - ARRAY['starts_on','ends_on','branch_id','employee_ids','shift_ids','category_ids','product_groups','channels','grouping','ranking_metric','starts_at','ends_at'] <> '{}' THEN RAISE EXCEPTION 'Invalid report filters'; END IF;
 IF coalesce(_filters->>'branch_id','')<>'' AND b IS NULL THEN RAISE EXCEPTION 'Invalid branch'; END IF;
 IF coalesce(_filters->>'starts_on','') !~ '^\d{4}-\d{2}-\d{2}$' OR coalesce(_filters->>'ends_on','') !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Calendar reporting dates required'; END IF;
 d1:=(_filters->>'starts_on')::date;d2:=(_filters->>'ends_on')::date;
 IF d2<d1 OR d2-d1>3660 OR at_time>clock_timestamp()+interval '5 seconds' THEN RAISE EXCEPTION 'Invalid report period'; END IF;
 FOR feature IN SELECT unnest(ARRAY['employee_ids','shift_ids','category_ids','product_groups','channels']) LOOP
  IF _filters ? feature AND (jsonb_typeof(_filters->feature)<>'array' OR jsonb_array_length(_filters->feature)>200) THEN RAISE EXCEPTION 'Invalid selection filter'; END IF;
 END LOOP;
 feature:=CASE _kind WHEN 'analytics' THEN 'analytics' WHEN 'ranking' THEN 'ranking' WHEN 'employee' THEN 'employee_reports' WHEN 'shift' THEN 'shift_manager' WHEN 'targets' THEN 'targets' END;
 mode_permission:=CASE _kind WHEN 'analytics' THEN 'reports.analytics' WHEN 'ranking' THEN 'reports.ranking' WHEN 'employee' THEN 'shifts.reports' WHEN 'shift' THEN 'shifts.manage' WHEN 'targets' THEN 'reports.view' END;
 IF feature IS NULL OR NOT report_feature_enabled(_pharmacy,feature) OR (_kind='ranking' AND NOT report_feature_enabled(_pharmacy,'analytics')) THEN RAISE EXCEPTION 'Reporting feature unavailable'; END IF;
 organization:=b IS NULL AND afyadawa_private.report_branch_allowed(_pharmacy,NULL) AND has_business_permission(_pharmacy,NULL,mode_permission) AND (_kind<>'ranking' OR has_business_permission(_pharmacy,NULL,'reports.analytics'));
 SELECT coalesce(array_agg(id),'{}') INTO permitted FROM branches WHERE pharmacy_id=_pharmacy AND (b IS NULL OR id=b) AND afyadawa_private.report_branch_allowed(_pharmacy,id) AND has_business_permission(_pharmacy,id,mode_permission) AND (_kind<>'ranking' OR has_business_permission(_pharmacy,id,'reports.analytics'));
 IF b IS NOT NULL AND NOT b=ANY(permitted) OR NOT organization AND cardinality(permitted)=0 THEN RAISE EXCEPTION 'Authorized financial report scope required'; END IF;
 SELECT * INTO p FROM pharmacies WHERE id=_pharmacy;zone:=coalesce(p.settings->'operations'->'branch_timezones'->>b::text,p.settings->'shifts'->>'timezone','Africa/Dar_es_Salaam');
 profit:=has_business_permission(_pharmacy,b,'reports.profit') AND has_business_permission(_pharmacy,b,'prices.buying');
 IF b IS NULL AND NOT organization THEN profit:=NOT EXISTS(SELECT 1 FROM unnest(permitted) x WHERE NOT has_business_permission(_pharmacy,x,'reports.profit') OR NOT has_business_permission(_pharmacy,x,'prices.buying')); END IF;
 IF (SELECT count(*) FROM sales WHERE pharmacy_id=_pharmacy AND created_at>=d1::timestamptz-interval '2 days' AND created_at<(d2+1)::timestamptz+interval '2 days' AND (branch_id=ANY(permitted) OR branch_id IS NULL AND organization))>100000 THEN RAISE EXCEPTION 'Choose a narrower reporting period (over 100,000 transactions)'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'branch_id',s.branch_id,'branch_name',coalesce(s.report_branch_name,br.name,'Unassigned branch'),'employee_id',s.cashier_id,'employee_name',coalesce(s.report_employee_name,pr.full_name,'Unassigned employee'),'avatar_url',pr.avatar_url,'shift_id',s.shift_id,'created_at',s.created_at,'local_at',s.created_at AT TIME ZONE coalesce(p.settings->'operations'->'branch_timezones'->>s.branch_id::text,p.settings->'shifts'->>'timezone','Africa/Dar_es_Salaam'),'channel',coalesce(s.report_channel,'unclassified'),'status',s.payment_status,'subtotal',s.subtotal,'discount',s.discount,'tax',s.tax,'total',s.total,
 'items',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'product_id',i.product_id,'name',coalesce(i.report_product_name,product.name,'Historical product'),'quantity',i.quantity,'unit_price',i.unit_price,'total',i.total_price,'unit_cost',CASE WHEN profit THEN i.report_unit_cost END,'classification',afyadawa_private.medicine_reporting_classification(i.report_classification,product.report_classification,coalesce(i.report_category_name,c.name)),'unit_multiplier',i.report_unit_multiplier,'base_unit',i.report_base_unit,'category_id',coalesce(i.report_category_id,product.category_id),'category',coalesce(i.report_category_name,c.name,'Unclassified'),'group',coalesce(i.report_group_name,nullif(product.dosage_form,''),'Unclassified'),'historical_attributes',coalesce(i.report_classification,'unknown')='unknown') ORDER BY i.id),'[]') FROM sale_items i LEFT JOIN products product ON product.id=i.product_id AND product.pharmacy_id=s.pharmacy_id LEFT JOIN categories c ON c.id=product.category_id AND (c.pharmacy_id=s.pharmacy_id OR c.pharmacy_id IS NULL) WHERE i.sale_id=s.id)) ORDER BY s.created_at,s.id),'[]') INTO facts
 FROM sales s LEFT JOIN branches br ON br.id=s.branch_id LEFT JOIN profiles pr ON pr.id=s.cashier_id
 WHERE s.pharmacy_id=_pharmacy AND (s.branch_id=ANY(permitted) OR s.branch_id IS NULL AND organization) AND s.created_at<=at_time
 AND s.created_at>=d1::timestamptz-interval '2 days' AND s.created_at<(d2+1)::timestamptz+interval '2 days'
 AND (s.created_at AT TIME ZONE coalesce(p.settings->'operations'->'branch_timezones'->>s.branch_id::text,p.settings->'shifts'->>'timezone','Africa/Dar_es_Salaam'))::date BETWEEN d1 AND d2
 AND (coalesce(_filters->>'starts_at','')='' OR s.created_at>=(_filters->>'starts_at')::timestamptz) AND (coalesce(_filters->>'ends_at','')='' OR s.created_at<(_filters->>'ends_at')::timestamptz)
 AND (jsonb_array_length(coalesce(_filters->'employee_ids','[]'))=0 OR s.cashier_id::text IN (SELECT jsonb_array_elements_text(_filters->'employee_ids')))
 AND (jsonb_array_length(coalesce(_filters->'shift_ids','[]'))=0 OR s.shift_id::text IN (SELECT jsonb_array_elements_text(_filters->'shift_ids')));
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'branch_id',s.branch_id,'branch_name',coalesce(br.name,'Unassigned branch'),'user_id',s.user_id,'employee_name',coalesce(pr.full_name,'Historical employee'),'avatar_url',pr.avatar_url,'role',m.role,'status',s.status,'started_at',s.started_at,'ended_at',s.ended_at,'shift_number',s.shift_number,'opening_cash',s.opening_cash,'counted_cash',s.counted_cash,'expected_cash',s.expected_cash,'cash_difference',s.cash_difference,'review_status',s.review_status,'review_note',s.review_note,'break_seconds',s.break_seconds,'break_started_at',s.break_started_at,'last_activity_at',s.last_activity_at,'scheduled_minutes',s.scheduled_minutes,'extended_minutes',s.extended_minutes,'timezone',coalesce(p.settings->'operations'->'branch_timezones'->>s.branch_id::text,p.settings->'shifts'->>'timezone','Africa/Dar_es_Salaam'),
 'reconciliation',(SELECT jsonb_build_object('recorded',r.recorded,'variances',r.variances,'status',r.status,'revision',r.revision,'exceptions',r.exceptions,'declared',(SELECT jsonb_build_object('cash',d.cash,'mobile',d.mobile,'card',d.card,'bank',d.bank,'submitted_at',d.submitted_at) FROM shift_declarations d WHERE d.shift_id=s.id)) FROM shift_reconciliations r WHERE r.shift_id=s.id),
 'deliveries',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id,'revision',d.revision,'status',d.status,'attempts',d.attempts,'last_error',d.last_error,'sent_at',d.sent_at)),'[]') FROM shift_report_deliveries d WHERE d.shift_id=s.id)) ORDER BY s.started_at DESC,s.id),'[]') INTO shifts
 FROM employee_shifts s LEFT JOIN branches br ON br.id=s.branch_id LEFT JOIN profiles pr ON pr.id=s.user_id LEFT JOIN pharmacy_memberships m ON m.pharmacy_id=s.pharmacy_id AND m.user_id=s.user_id
 WHERE s.pharmacy_id=_pharmacy AND (s.branch_id=ANY(permitted) OR s.branch_id IS NULL AND organization) AND s.started_at<=at_time
 AND s.started_at<(d2+1)::timestamp AT TIME ZONE zone AND coalesce(s.ended_at,at_time)>=d1::timestamp AT TIME ZONE zone
 AND (jsonb_array_length(coalesce(_filters->'employee_ids','[]'))=0 OR s.user_id::text IN (SELECT jsonb_array_elements_text(_filters->'employee_ids')))
 AND (jsonb_array_length(coalesce(_filters->'shift_ids','[]'))=0 OR s.id::text IN (SELECT jsonb_array_elements_text(_filters->'shift_ids')));
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',pr.id,'name',pr.full_name,'avatar_url',pr.avatar_url,'role',m.role,'branch_ids',m.branch_ids,'branch_id',m.branch_id)),'[]') INTO staff FROM pharmacy_memberships m JOIN profiles pr ON pr.id=m.user_id WHERE m.pharmacy_id=_pharmacy AND m.is_active AND (organization OR m.branch_id=ANY(permitted) OR m.branch_ids&&permitted OR m.branch_id IS NULL AND cardinality(m.branch_ids)=0);
 -- Supplier confirmations are organization-scoped unless reliable historical supplier-branch attribution exists.
 IF p.business_type='supplier' AND organization THEN
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',o.id,'branch_id',NULL,'branch_name','Unassigned supplier branch','employee_id',o.reviewed_by,'employee_name',coalesce(pr.full_name,'Unassigned employee'),'avatar_url',pr.avatar_url,'shift_id',NULL,'created_at',o.reviewed_at,'local_at',o.reviewed_at AT TIME ZONE zone,'channel','wholesale','status','paid','subtotal',o.total_amount,'discount',0,'tax',0,'total',o.total_amount,'items',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'product_id',i.supplier_product_id,'name',i.product_name,'quantity',i.quantity,'unit_price',i.unit_price,'total',i.total_price,'classification','unknown','unit_multiplier',NULL,'base_unit',NULL,'unit_cost',CASE WHEN profit AND i.quantity>0 THEN (SELECT c.total_cost/i.quantity FROM afyadawa_private.wholesale_cost_snapshots c WHERE c.item_id=i.id) END,'category','Unclassified','category_id',NULL,'group','Unclassified','historical_attributes',true)),'[]') FROM wholesale_order_items i WHERE i.order_id=o.id)) ORDER BY o.reviewed_at,o.id),'[]') INTO wholesale
 FROM wholesale_orders o LEFT JOIN profiles pr ON pr.id=o.reviewed_by WHERE o.supplier_id=_pharmacy AND o.status IN ('confirmed','preparing','dispatched','in_transit','delivered','completed') AND o.reviewed_at<=at_time AND (o.reviewed_at AT TIME ZONE zone)::date BETWEEN d1 AND d2
 AND (jsonb_array_length(coalesce(_filters->'employee_ids','[]'))=0 OR o.reviewed_by::text IN (SELECT jsonb_array_elements_text(_filters->'employee_ids')));
 facts:=facts||wholesale;
 END IF;
 RETURN jsonb_build_object('business',jsonb_build_object('id',p.id,'name',p.name,'business_type',p.business_type,'currency','TZS'),'timezone',zone,'as_of',at_time,'scope',jsonb_build_object('branch_id',b,'branch_ids',permitted,'organization',organization,'profit',profit),'sales',facts,'shifts',shifts,'staff',staff,
 'targets',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM sales_targets t WHERE t.pharmacy_id=p.id AND (t.branch_id=ANY(permitted) OR t.branch_id IS NULL AND organization) AND t.status='active' AND t.starts_on<=d2 AND t.ends_on>=d1),
 'expenses',CASE WHEN organization THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'date',expense_date,'amount',amount,'category',category)),'[]') FROM expenses WHERE pharmacy_id=p.id AND expense_date BETWEEN d1 AND d2 AND created_at<=at_time) ELSE NULL END,
 'coverage',jsonb_build_object('partial_refunds_recorded',false,'supplier_branch_attribution',false,'medicine_classification','Transaction-time classification preferred; linked current product/category resolves historical unknowns. Unclassified lines are excluded. AMP uses recorded medicine quantities sold, not stock balances or clinical dose conversion.','costs','Historical unsnapshotted costs are unavailable','calendar_days','Inclusive local calendar dates; exclusive next midnight','refund_policy','Fully refunded transactions contribute zero revenue and units; cancelled/void/pending are excluded'));
END $function$
;
CREATE OR REPLACE FUNCTION public.reporting_source(_pharmacy uuid, _filters jsonb, _kind text DEFAULT 'analytics'::text, _as_of timestamp with time zone DEFAULT NULL::timestamp with time zone) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_4f9982bf06d0a5cc38a5($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_d4c43f70b275b8cc909b(_shift uuid, _minutes integer, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s employee_shifts;
BEGIN
 SELECT * INTO s FROM employee_shifts WHERE id=_shift AND user_id=auth.uid() AND ended_at IS NULL FOR UPDATE;
 IF s.id IS NULL OR _minutes NOT BETWEEN 1 AND 720 OR coalesce(trim(_note),'')='' THEN RAISE EXCEPTION 'Active shift, minutes and reason required'; END IF;
 PERFORM require_business_permission(s.pharmacy_id,s.branch_id,'shifts.view',true);
 INSERT INTO shift_events(shift_id,pharmacy_id,actor_id,action,minutes,note) VALUES(s.id,s.pharmacy_id,auth.uid(),'extension_requested',_minutes,_note);
 PERFORM notify_user(p.owner_id,s.pharmacy_id,'warning','Shift extension requested',_minutes||' minutes requested: '||_note,NULL) FROM pharmacies p WHERE p.id=s.pharmacy_id;
END $function$
;
CREATE OR REPLACE FUNCTION public.request_shift_extension(_shift uuid, _minutes integer, _note text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_d4c43f70b275b8cc909b($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_4ff14c2fd1ecd62613c6(_pharmacy uuid, _to_branch uuid, _from_branch uuid, _items jsonb, _priority text DEFAULT 'normal'::text, _reason text DEFAULT NULL::text, _notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _id uuid; _it jsonb; _n int := 0;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,_to_branch,'inventory.transfer',true);
  IF NOT public.can_write_pharmacy(_pharmacy, ARRAY['manager','pharmacist','cashier','inventory_manager','accountant']::user_role[]) THEN RAISE EXCEPTION 'Not allowed to request stock'; END IF;
  IF NOT public.can_access_branch(_pharmacy, _to_branch) THEN RAISE EXCEPTION 'You can only request stock for your own branch'; END IF;
  IF NOT EXISTS (SELECT 1 FROM branches WHERE id=_to_branch AND pharmacy_id=_pharmacy AND coalesce(is_active,true)) THEN RAISE EXCEPTION 'Destination branch not found'; END IF;
  IF _from_branch IS NOT NULL AND (_from_branch=_to_branch OR NOT EXISTS (SELECT 1 FROM branches WHERE id=_from_branch AND pharmacy_id=_pharmacy)) THEN RAISE EXCEPTION 'Choose a different source branch'; END IF;
  IF _priority NOT IN ('low','normal','high','urgent') THEN _priority := 'normal'; END IF;
  INSERT INTO stock_transfers(pharmacy_id, transfer_number, from_branch_id, to_branch_id, priority, reason, notes, requested_by)
  VALUES (_pharmacy, 'TO-'||to_char(now(),'YYYYMMDD')||'-'||upper(substr(md5(gen_random_uuid()::text),1,5)), _from_branch, _to_branch, _priority, nullif(trim(_reason),''), nullif(trim(_notes),''), auth.uid())
  RETURNING id INTO _id;
  FOR _it IN SELECT * FROM jsonb_array_elements(coalesce(_items,'[]')) LOOP
    IF NOT EXISTS (SELECT 1 FROM products WHERE id=(_it->>'product_id')::uuid AND pharmacy_id=_pharmacy) THEN RAISE EXCEPTION 'Unknown product'; END IF;
    IF coalesce((_it->>'quantity')::int,0) <= 0 THEN RAISE EXCEPTION 'Quantities must be above zero'; END IF;
    INSERT INTO stock_transfer_items(transfer_id, product_id, requested_qty) VALUES (_id, (_it->>'product_id')::uuid, (_it->>'quantity')::int);
    _n := _n + 1;
  END LOOP;
  IF _n = 0 THEN RAISE EXCEPTION 'Add at least one product'; END IF;
  INSERT INTO stock_transfer_events(transfer_id, action, actor_id, note) VALUES (_id, 'requested', auth.uid(), _reason);
  RETURN _id;
END $function$
;
CREATE OR REPLACE FUNCTION public.request_stock_transfer(_pharmacy uuid, _to_branch uuid, _from_branch uuid, _items jsonb, _priority text DEFAULT 'normal'::text, _reason text DEFAULT NULL::text, _notes text DEFAULT NULL::text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_4ff14c2fd1ecd62613c6($1,$2,$3,$4,$5,$6,$7);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_c04b182e1432619a4776(_buyer uuid, _supplier uuid, _branch uuid, _items jsonb, _note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare _id uuid:=gen_random_uuid(); item jsonb; p public.products; qty int; total numeric:=0;
begin
  perform public.require_business_permission(_buyer,_branch,'procurement.manage',true);
  if not public.can_access_branch(_buyer,_branch) or not public.can_write_pharmacy(_buyer,array['manager','inventory_manager']::public.user_role[])
    then raise exception 'Authorized procurement access is required'; end if;
  if _buyer=_supplier or not exists(select 1 from public.pharmacies s where s.id=_supplier and public.pharmacy_is_current(s.id)
    and (s.business_type='supplier' or exists(select 1 from public.business_stock_connections c where c.source_id=s.id and c.buyer_id=_buyer and c.enabled)))
    then raise exception 'Source unavailable. Pharmacy sources must explicitly share their catalogue with your business.'; end if;
  if not exists(select 1 from public.branches where id=_branch and pharmacy_id=_buyer and is_active) then raise exception 'Choose an active receiving branch'; end if;
  if jsonb_typeof(_items) is distinct from 'array' or jsonb_array_length(_items) not between 1 and 500 then raise exception 'Choose 1 to 500 products'; end if;
  if exists(select 1 from jsonb_array_elements(_items) e where coalesce(e->>'quantity','') !~ '^[1-9][0-9]{0,5}$') then raise exception 'Enter whole positive quantities'; end if;
  if (select count(distinct e->>'product_id') from jsonb_array_elements(_items) e)<>jsonb_array_length(_items) then raise exception 'Combine repeated products'; end if;
  insert into public.wholesale_orders(id,order_number,buyer_pharmacy_id,supplier_id,branch_id,status,payment_method,delivery_note,created_by)
    values(_id,'QR-'||to_char(now(),'YYMMDD')||'-'||upper(substr(_id::text,1,5)),_buyer,_supplier,_branch,'quote_requested','pending',nullif(trim(_note),''),auth.uid());
  for item in select value from jsonb_array_elements(_items) loop
    qty:=(item->>'quantity')::int;
    select * into p from public.products where products.id=public.try_uuid(item->>'product_id') and pharmacy_id=_supplier and is_active for share;
    if not found then raise exception 'Source product is no longer available'; end if;
    insert into public.wholesale_order_items(order_id,supplier_product_id,product_name,quantity,unit_price,total_price)
      values(_id,p.id,p.name||coalesce(' '||nullif(p.strength,''),''),qty,p.selling_price,p.selling_price*qty);
    total:=total+p.selling_price*qty;
  end loop;
  update public.wholesale_orders set total_amount=total where wholesale_orders.id=_id;
  return _id;
end $function$
;
CREATE OR REPLACE FUNCTION public.request_wholesale_quote(_buyer uuid, _supplier uuid, _branch uuid, _items jsonb, _note text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_c04b182e1432619a4776($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_8cc47b8244468a87d631(_pharmacy uuid, _branch uuid, _kind text)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE d jsonb; BEGIN
 d:=public.document_action_access(_pharmacy,_branch,'analyze');
 IF NOT (d->>'allowed')::boolean THEN RAISE EXCEPTION '%',d->>'reason' USING ERRCODE='42501'; END IF;
 IF _kind NOT IN('inventory','prescription','general') THEN RAISE EXCEPTION 'Unsupported document purpose'; END IF;
END $function$
;
CREATE OR REPLACE FUNCTION public.require_covlo_document_permission(_pharmacy uuid, _branch uuid, _kind text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_8cc47b8244468a87d631($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_599eb2451b4a57a49afc(_order uuid, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare rev bigint;
begin select revision into rev from public.order_receipt_discrepancies where order_id=_order;
 perform public.order_resolution_action(_order,'propose',_note,rev); end $function$
;
CREATE OR REPLACE FUNCTION public.resolve_order_receipt_discrepancy(_order uuid, _note text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_599eb2451b4a57a49afc($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_3c64441396c2a4800062(_transfer uuid, _items jsonb, _note text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare t public.stock_transfers; d public.stock_receipt_discrepancies; result text;
begin
  select * into t from public.stock_transfers where id=_transfer for update;
  if not found then raise exception 'Transfer not found or inaccessible'; end if;
  perform public.require_business_permission(t.pharmacy_id,t.to_branch_id,'inventory.approve_transfer',true);
  perform public.require_business_permission(t.pharmacy_id,t.to_branch_id,'inventory.receive',true);
  select * into d from public.stock_receipt_discrepancies where transfer_id=_transfer for update;
  if not found then raise exception 'No reported discrepancy exists'; end if;
  if d.reported_by=auth.uid() then raise exception 'Another authorized manager must verify this discrepancy'; end if;
  if d.resolved_at is not null then return t.status; end if;
  if nullif(trim(_note),'') is null then raise exception 'A resolution reason is required'; end if;
  if jsonb_typeof(_items) is distinct from 'array' then raise exception 'Verify every dispatched item'; end if;
  if jsonb_array_length(_items)<>(select count(*) from public.stock_transfer_items where transfer_id=_transfer and dispatched_qty>0)
    or (select count(distinct e->>'item_id') from jsonb_array_elements(_items) e)<>jsonb_array_length(_items)
    or exists(select 1 from jsonb_array_elements(_items) e where not exists(select 1 from public.stock_transfer_items i where i.transfer_id=_transfer and i.id::text=e->>'item_id' and i.dispatched_qty>0)
      or not (e ? 'received' and e ? 'damaged') or jsonb_typeof(e->'received')<>'number' or jsonb_typeof(e->'damaged')<>'number'
      or (e->>'received')::numeric<>trunc((e->>'received')::numeric) or (e->>'damaged')::numeric<>trunc((e->>'damaged')::numeric))
    then raise exception 'Verify every dispatched item exactly once using whole quantities'; end if;
  result:=afyadawa_private.receive_stock_transfer_manifest(_transfer,_items,_note);
  update public.stock_receipt_discrepancies set resolved_by=auth.uid(),resolved_at=now(),resolution_note=_note where transfer_id=_transfer;
  insert into public.stock_transfer_events(transfer_id,action,actor_id,note) values(_transfer,'discrepancy_resolved',auth.uid(),_note);
  return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.resolve_stock_receipt_discrepancy(_transfer uuid, _items jsonb, _note text) RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer text;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_3c64441396c2a4800062($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_e1f6cd9e3f1be67ea033(_order uuid, _accept boolean, _method text, _reference text, _receipt_path text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _o record;
BEGIN
 PERFORM public.require_business_permission((SELECT buyer_pharmacy_id FROM public.wholesale_orders WHERE id=_order),(SELECT branch_id FROM public.wholesale_orders WHERE id=_order),'procurement.manage',true);
  SELECT * INTO _o FROM wholesale_orders WHERE id = _order FOR UPDATE;
  IF FOUND AND NOT coalesce(public.can_access_branch(_o.buyer_pharmacy_id,_o.branch_id),false) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quote not found'; END IF;
  IF NOT public.can_write_pharmacy(_o.buyer_pharmacy_id, ARRAY['manager','inventory_manager']::user_role[]) THEN
    RAISE EXCEPTION 'Only the requesting pharmacy can answer this quote'; END IF;
  IF NOT _accept THEN
    IF _o.status NOT IN ('quote_requested','quoted') THEN RAISE EXCEPTION 'This quote is no longer open'; END IF;
    PERFORM set_config('app.order_note', 'Declined by pharmacy', true);
    UPDATE wholesale_orders SET status='cancelled' WHERE id=_order; RETURN;
  END IF;
  IF _o.status <> 'quoted' THEN RAISE EXCEPTION 'Wait for the supplier to send prices'; END IF;
  IF coalesce(trim(_reference),'') = '' AND coalesce(_receipt_path,'') = '' THEN
    RAISE EXCEPTION 'Add the payment reference or attach the receipt'; END IF;
  IF _receipt_path IS NOT NULL AND split_part(_receipt_path,'/',1) <> auth.uid()::text THEN RAISE EXCEPTION 'Invalid receipt'; END IF;
  UPDATE wholesale_orders SET status='payment_submitted', payment_method=_method, payment_reference=nullif(trim(_reference),''), receipt_path=_receipt_path WHERE id=_order;
END $function$
;
CREATE OR REPLACE FUNCTION public.respond_wholesale_quote(_order uuid, _accept boolean, _method text, _reference text, _receipt_path text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_e1f6cd9e3f1be67ea033($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_76d0c9b7b1302be4c504(_id uuid, _decision text, _method text, _note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _rx record; _sale uuid;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM public.prescriptions WHERE id=_id),(SELECT branch_id FROM public.prescriptions WHERE id=_id),'prescriptions.dispense',true);
  SELECT * INTO _rx FROM prescriptions WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Prescription not found'; END IF;
  IF NOT public.can_write_pharmacy(_rx.pharmacy_id, ARRAY['manager','pharmacist']::user_role[]) THEN
    RAISE EXCEPTION 'Only a pharmacist or manager can dispense'; END IF;
  IF NOT coalesce(public.can_access_branch(_rx.pharmacy_id,_rx.branch_id),false) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
  IF _rx.status <> 'pending' THEN RAISE EXCEPTION 'Already handled'; END IF;
  IF _decision = 'reject' THEN
    UPDATE prescriptions SET status='rejected', review_note=_note, dispensed_by=auth.uid(), dispensed_at=now() WHERE id=_id;
    RETURN NULL;
  ELSIF _decision <> 'dispense' THEN RAISE EXCEPTION 'Unknown decision'; END IF;
  IF _rx.branch_id IS NULL THEN RAISE EXCEPTION 'Prescription has no branch'; END IF;
  _sale := public.create_sale(_rx.pharmacy_id, _rx.branch_id, _rx.items, _method, 0, NULL);
  UPDATE sales SET is_prescription_sale = true, prescription_notes = concat_ws(' · ', _rx.patient_name, _rx.prescriber, _rx.notes) WHERE id=_sale;
  UPDATE prescriptions SET status='dispensed', sale_id=_sale, review_note=_note, dispensed_by=auth.uid(), dispensed_at=now() WHERE id=_id;
  RETURN _sale;
END $function$
;
CREATE OR REPLACE FUNCTION public.review_prescription(_id uuid, _decision text, _method text, _note text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_76d0c9b7b1302be4c504($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_d1ca3e14de8ab5c1dd65(_pharmacy_id uuid, _decision text, _note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE p pharmacies; days integer; pay_id uuid; pending_count integer;
BEGIN
 IF auth.uid() IS NULL OR NOT is_platform_admin() THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 IF _decision NOT IN ('approve','reject') OR _decision IS NULL THEN RAISE EXCEPTION 'Unknown decision'; END IF;
 -- Match payment-review lock order (payment, then business).
 PERFORM id FROM subscription_payments WHERE pharmacy_id=_pharmacy_id AND status='pending' ORDER BY id FOR UPDATE;
 SELECT * INTO p FROM pharmacies WHERE id=_pharmacy_id FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Registration not found'; END IF;
 IF p.status::text<>'pending' THEN
  IF _decision='approve' AND p.approved_at IS NOT NULL THEN RETURN; END IF;
  RAISE EXCEPTION 'Registration already reviewed; use subscription controls';
 END IF;
 IF _decision='reject' THEN
  UPDATE pharmacies SET status='rejected',review_note=_note,updated_at=now() WHERE id=p.id;
 ELSIF p.billing_choice='trial' THEN
  SELECT coalesce((value->>'pharmacy_trial_days')::int,30) INTO days FROM platform_settings WHERE key='monetization';
  UPDATE pharmacies SET status='trial',trial_ends_at=now()+make_interval(days=>coalesce(days,30)),approved_at=now(),approved_by=auth.uid(),review_note=_note,updated_at=now() WHERE id=p.id;
 ELSE
  SELECT count(*) INTO pending_count FROM subscription_payments WHERE pharmacy_id=p.id AND status='pending';
  IF pending_count<>1 THEN RAISE EXCEPTION 'Review an individual payment first, or use subscription controls for an access grant'; END IF;
  SELECT id INTO pay_id FROM subscription_payments WHERE pharmacy_id=p.id AND status='pending';
  PERFORM review_subscription_payment(pay_id,'confirm',_note);
  UPDATE pharmacies SET review_note=_note WHERE id=p.id;
 END IF;
 IF _decision='approve' AND p.owner_id IS NOT NULL THEN
  INSERT INTO user_roles(user_id,role) VALUES(p.owner_id,CASE WHEN p.business_type='supplier' THEN 'supplier'::user_role ELSE 'pharmacy_owner'::user_role END) ON CONFLICT DO NOTHING;
 END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(p.id,auth.uid(),'registration_'||_decision,'pharmacy',p.id::text,jsonb_build_object('note',_note));
END $function$
;
CREATE OR REPLACE FUNCTION public.review_registration(_pharmacy_id uuid, _decision text, _note text DEFAULT NULL::text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_d1ca3e14de8ab5c1dd65($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_46020d554de9a54bf7fa(_shift uuid, _decision text, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE uid uuid := auth.uid(); s public.employee_shifts;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM public.employee_shifts WHERE id=_shift),(SELECT branch_id FROM public.employee_shifts WHERE id=_shift),'shifts.manage',true);
  SELECT * INTO s FROM public.employee_shifts WHERE id = _shift FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Shift not found'; END IF;
  IF NOT (public.is_pharmacy_owner(s.pharmacy_id) OR public.has_pharmacy_role(s.pharmacy_id, ARRAY['manager']::public.user_role[]) OR public.is_platform_admin()) THEN
    RAISE EXCEPTION 'Only owners or managers can review shifts'; END IF;
  IF s.user_id = uid AND NOT public.is_pharmacy_owner(s.pharmacy_id) THEN RAISE EXCEPTION 'You cannot review your own shift'; END IF;
  IF s.ended_at IS NULL THEN RAISE EXCEPTION 'Shift is still open'; END IF;
  IF _decision NOT IN ('approved','flagged','explanation_requested') THEN RAISE EXCEPTION 'Unknown decision'; END IF;
  IF _decision <> 'approved' AND COALESCE(trim(_note),'') = '' THEN RAISE EXCEPTION 'Add a review note'; END IF;
  UPDATE public.employee_shifts SET review_status = _decision, review_note = NULLIF(trim(_note),''), reviewed_by = uid, reviewed_at = now(), updated_at = now() WHERE id = s.id;
  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, note) VALUES (s.id, s.pharmacy_id, uid, 'review_' || _decision, _note);
  PERFORM public.notify_user(s.user_id, s.pharmacy_id, CASE WHEN _decision = 'approved' THEN 'success' ELSE 'warning' END,
    'Shift ' || COALESCE(s.shift_number,'') || ' ' || replace(_decision,'_',' '), _note, NULL);
END $function$
;
CREATE OR REPLACE FUNCTION public.review_shift(_shift uuid, _decision text, _note text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_46020d554de9a54bf7fa($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_cbb2d1c00f087b66c049(_shift uuid, _revision integer, _decision text, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE r shift_reconciliations; s employee_shifts;
BEGIN SELECT * INTO r FROM shift_reconciliations WHERE shift_id=_shift FOR UPDATE;
 IF r.shift_id IS NULL OR NOT can_reconcile_shift(r.pharmacy_id,r.branch_id) THEN RAISE EXCEPTION 'Management reconciliation access required'; END IF;
 PERFORM require_business_permission(r.pharmacy_id,r.branch_id,'shifts.manage',true);
 SELECT * INTO s FROM employee_shifts WHERE id=_shift;
 IF s.user_id=auth.uid() AND NOT is_pharmacy_owner(r.pharmacy_id) THEN RAISE EXCEPTION 'Another authorized manager must review your declaration'; END IF;
 IF r.revision IS DISTINCT FROM _revision THEN RAISE EXCEPTION 'Review changed; reload before submitting'; END IF;
 IF _decision NOT IN ('approved','flagged') OR _note IS NULL OR length(trim(_note))=0 OR length(_note)>5000 THEN RAISE EXCEPTION 'Decision and review note required'; END IF;
 IF _decision='approved' AND jsonb_array_length(r.exceptions)>0 THEN RAISE EXCEPTION 'Resolve source-record exceptions before approval; flag this reconciliation for investigation'; END IF;
 UPDATE shift_reconciliations SET status=_decision,revision=revision+1,reviewed_by=auth.uid(),reviewed_at=clock_timestamp(),review_note=_note WHERE shift_id=_shift;
 INSERT INTO shift_reconciliation_audit(shift_id,pharmacy_id,branch_id,actor_id,action,details) VALUES(_shift,r.pharmacy_id,r.branch_id,auth.uid(),_decision,jsonb_build_object('note',_note,'previous_revision',_revision));
END $function$
;
CREATE OR REPLACE FUNCTION public.review_shift_reconciliation(_shift uuid, _revision integer, _decision text, _note text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_cbb2d1c00f087b66c049($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_77bc28a59237f8095a92(_transfer uuid, _decision text, _from_branch uuid, _items jsonb, _note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _t stock_transfers; _i record; _q int; _avail int; _any boolean := false;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM public.stock_transfers WHERE id=_transfer),coalesce(_from_branch,(SELECT from_branch_id FROM public.stock_transfers WHERE id=_transfer),(SELECT to_branch_id FROM public.stock_transfers WHERE id=_transfer)),'inventory.approve_transfer',true);
  SELECT * INTO _t FROM stock_transfers WHERE id=_transfer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer not found'; END IF;
  IF NOT public.can_write_pharmacy(_t.pharmacy_id, ARRAY['manager']::user_role[]) THEN RAISE EXCEPTION 'Only the owner or a manager can approve transfers'; END IF;
  IF NOT (coalesce(public.can_access_branch(_t.pharmacy_id,_t.to_branch_id),false) OR (_t.from_branch_id IS NOT NULL AND coalesce(public.can_access_branch(_t.pharmacy_id,_t.from_branch_id),false))) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
  IF _t.status <> 'pending' THEN RAISE EXCEPTION 'This request was already reviewed'; END IF;
  IF _decision = 'reject' THEN
    UPDATE stock_transfers SET status='rejected', decision_note=_note, approved_by=auth.uid(), approved_at=now(), updated_at=now() WHERE id=_transfer;
    INSERT INTO stock_transfer_events(transfer_id, action, actor_id, note) VALUES (_transfer,'rejected',auth.uid(),_note);
    RETURN;
  END IF;
  _from_branch := coalesce(_from_branch, _t.from_branch_id);
  IF _from_branch IS NULL OR _from_branch=_t.to_branch_id OR NOT EXISTS (SELECT 1 FROM branches WHERE id=_from_branch AND pharmacy_id=_t.pharmacy_id) THEN RAISE EXCEPTION 'Choose a source branch'; END IF;
  IF NOT public.can_access_branch(_t.pharmacy_id, _from_branch) THEN RAISE EXCEPTION 'Source branch is outside your assigned branches'; END IF;
  FOR _i IN SELECT i.*, p.name FROM stock_transfer_items i JOIN products p ON p.id=i.product_id WHERE transfer_id=_transfer ORDER BY i.product_id LOOP
    PERFORM 1 FROM products WHERE id=_i.product_id FOR UPDATE; PERFORM 1 FROM inventory_batches WHERE product_id=_i.product_id AND branch_id=_from_branch ORDER BY id FOR UPDATE;
    SELECT (e->>'quantity')::int INTO _q FROM jsonb_array_elements(coalesce(_items,'[]')) e WHERE (e->>'item_id')::uuid=_i.id;
    _q := least(coalesce(_q, _i.requested_qty), _i.requested_qty);
    IF _q < 0 THEN _q := 0; END IF;
    _avail := public.transfer_available_qty(_i.product_id, _from_branch, _transfer);
    IF _q > _avail THEN RAISE EXCEPTION '% has only % available in the source branch', _i.name, greatest(_avail,0); END IF;
    UPDATE stock_transfer_items SET approved_qty=_q WHERE id=_i.id;
    IF _q > 0 THEN _any := true; END IF;
  END LOOP;
  IF NOT _any THEN RAISE EXCEPTION 'Approve at least one quantity, or reject the request'; END IF;
  UPDATE stock_transfers SET status='approved', from_branch_id=_from_branch, decision_note=_note, approved_by=auth.uid(), approved_at=now(), updated_at=now() WHERE id=_transfer;
  INSERT INTO stock_transfer_events(transfer_id, action, actor_id, note) VALUES (_transfer,'approved',auth.uid(),_note);
END $function$
;
CREATE OR REPLACE FUNCTION public.review_stock_transfer(_transfer uuid, _decision text, _from_branch uuid, _items jsonb, _note text DEFAULT NULL::text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_77bc28a59237f8095a92($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_6723092a11a24eae7c66(_payment_id uuid, _decision text, _note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_pay public.subscription_payments%ROWTYPE;
  v_ph public.pharmacies%ROWTYPE;
  v_target_status text;
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;

  IF _decision = 'confirm' THEN
    v_target_status := 'confirmed';
  ELSIF _decision = 'reject' THEN
    v_target_status := 'rejected';
  ELSE
    RAISE EXCEPTION 'Unknown decision';
  END IF;

  SELECT * INTO v_pay
  FROM public.subscription_payments
  WHERE id = _payment_id
  FOR UPDATE;

  IF v_pay.id IS NULL THEN
    RAISE EXCEPTION 'Payment not found';
  END IF;

  SELECT * INTO v_ph
  FROM public.pharmacies
  WHERE id = v_pay.pharmacy_id
  FOR UPDATE;

  IF v_ph.id IS NULL THEN
    RAISE EXCEPTION 'Business not found';
  END IF;

  -- Identical repeated review is a safe no-op
  IF v_pay.status = v_target_status THEN
    RETURN;
  END IF;

  -- Conflicting review on an already-decided payment is rejected
  IF v_pay.status <> 'pending' THEN
    RAISE EXCEPTION 'Payment already % and cannot be %', v_pay.status, v_target_status;
  END IF;

  IF _decision = 'confirm' THEN
    UPDATE public.subscription_payments
    SET status = 'confirmed',
        reviewed_by = auth.uid(),
        reviewed_at = now(),
        review_note = _note
    WHERE id = _payment_id;

    UPDATE public.pharmacies
    SET status = 'active',
        billing_choice = 'annual',
        plan_id = COALESCE(v_pay.plan_id, plan_id),
        subscription_ends_at = GREATEST(COALESCE(subscription_ends_at, now()), now()) + make_interval(months => v_pay.period_months),
        approved_at = COALESCE(approved_at, now()),
        approved_by = COALESCE(approved_by, auth.uid()),
        updated_at = now()
    WHERE id = v_pay.pharmacy_id;

    IF v_ph.owner_id IS NOT NULL THEN
      INSERT INTO public.user_roles (user_id, role)
      VALUES (
        v_ph.owner_id,
        CASE
          WHEN v_ph.business_type = 'supplier' THEN 'supplier'::public.user_role
          ELSE 'pharmacy_owner'::public.user_role
        END
      )
      ON CONFLICT DO NOTHING;
    END IF;
  ELSE
    UPDATE public.subscription_payments
    SET status = 'rejected',
        reviewed_by = auth.uid(),
        reviewed_at = now(),
        review_note = _note
    WHERE id = _payment_id;
  END IF;

  INSERT INTO public.audit_logs (pharmacy_id, user_id, action, entity, entity_id, details)
  VALUES (
    v_pay.pharmacy_id,
    auth.uid(),
    'payment_' || _decision,
    'subscription_payment',
    _payment_id::text,
    jsonb_build_object('note', _note)
  );
END;
$function$
;
CREATE OR REPLACE FUNCTION public.review_subscription_payment(_payment_id uuid, _decision text, _note text DEFAULT NULL::text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_6723092a11a24eae7c66($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_ba09caa74d28d3855968(_order uuid, _decision text, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Africa/Dar_es_Salaam'
AS $function$
declare o public.wholesale_orders; item record; batch record; need int; take int; protected int;
begin
  select * into o from public.wholesale_orders where id=_order for update;
  if not found then raise exception 'Order not found'; end if;
  perform public.require_business_permission(o.supplier_id,null,'procurement.manage',true);
  if not public.can_access_branch(o.supplier_id,null) or not public.can_write_pharmacy(o.supplier_id,array['manager','inventory_manager']::public.user_role[]) then raise exception 'Business-wide source procurement access required'; end if;
  if o.status<>'payment_submitted' then raise exception 'This order was already reviewed'; end if;
  if _decision='reject' then update public.wholesale_orders set status='rejected',supplier_note=_note,reviewed_by=auth.uid(),reviewed_at=now() where id=_order; return; end if;
  if _decision<>'accept' then raise exception 'Unknown decision'; end if;
  perform set_config('app.wholesale_transfer','on',true);
  -- Same product locks and ordering used by transfer/sale paths.
  perform 1 from public.products p where p.id in(select supplier_product_id from public.wholesale_order_items where order_id=_order) order by p.id for update;
  for item in select * from public.wholesale_order_items where order_id=_order order by supplier_product_id loop
    if not exists(select 1 from public.products where id=item.supplier_product_id and pharmacy_id=o.supplier_id and is_active) then raise exception 'Source product is no longer available'; end if;
    need:=item.quantity;
    for batch in select b.* from public.inventory_batches b join public.branches br on br.id=b.branch_id and br.pharmacy_id=o.supplier_id and br.is_active
      where b.product_id=item.supplier_product_id and b.pharmacy_id=o.supplier_id and b.quantity>0 and b.expiry_date>=current_date order by b.expiry_date,b.created_at,b.id for update of b loop
      exit when need=0;
      select coalesce(sum(quantity),0)::int into protected from afyadawa_private.continuity_reservations where batch_id=batch.id;
      take:=least(need,greatest(0,batch.quantity-protected),public.transfer_available_qty(item.supplier_product_id,batch.branch_id,null));
      if take<=0 then continue; end if;
      update public.inventory_batches set quantity=quantity-take,updated_at=now() where id=batch.id;
      insert into public.stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,reference_id,notes,created_by)
        values(o.supplier_id,item.supplier_product_id,batch.id,'wholesale_out',-take,_order,'Order '||o.order_number,auth.uid());
      insert into public.wholesale_order_allocations(order_id,item_id,batch_number,expiry_date,quantity) values(_order,item.id,batch.batch_number,batch.expiry_date,take);
      need:=need-take;
    end loop;
    if need<>0 then raise exception 'Not enough unreserved, unexpired stock of % to fill this order',item.product_name; end if;
  end loop;
  update public.wholesale_orders set status='confirmed',supplier_note=_note,reviewed_by=auth.uid(),reviewed_at=now() where id=_order;
end $function$
;
CREATE OR REPLACE FUNCTION public.review_wholesale_order(_order uuid, _decision text, _note text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_ba09caa74d28d3855968($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_6d98548409f31efd41ca(_pharmacy uuid, _name text, _permissions text[], _id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE id uuid; owner boolean;
BEGIN
 owner:=public.is_platform_admin() OR public.is_pharmacy_owner(_pharmacy);
 IF NOT public.has_business_permission(_pharmacy,NULL,'staff.permissions',true) THEN RAISE EXCEPTION 'Permission management denied'; END IF;
 IF NOT coalesce(_permissions <@ business_permission_codes(),false) OR length(trim(_name)) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'Invalid access profile'; END IF;
 IF NOT owner AND EXISTS(SELECT 1 FROM unnest(_permissions) p WHERE NOT public.has_business_permission(_pharmacy,NULL,p)) THEN RAISE EXCEPTION 'You cannot grant permissions you do not hold'; END IF;
 IF _id IS NULL THEN
  INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,permissions) VALUES(_pharmacy,'custom-'||gen_random_uuid(),trim(_name),_permissions) RETURNING pharmacy_access_roles.id INTO id;
 ELSE
  UPDATE pharmacy_access_roles SET name=trim(_name),permissions=_permissions,updated_at=clock_timestamp() WHERE pharmacy_id=_pharmacy AND pharmacy_access_roles.id=_id RETURNING pharmacy_access_roles.id INTO id;
  IF id IS NULL THEN RAISE EXCEPTION 'Access profile not found'; END IF;
 END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'access_profile_saved','pharmacy_access_roles',id::text,jsonb_build_object('name',trim(_name),'permissions',_permissions));
 RETURN id;
END $function$
;
CREATE OR REPLACE FUNCTION public.save_access_profile(_pharmacy uuid, _name text, _permissions text[], _id uuid DEFAULT NULL::uuid) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_6d98548409f31efd41ca($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_b7f4b280b6c8bb6a91db(_pharmacy uuid, _module text, _row jsonb, _id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_id uuid; v_product uuid; v_branch uuid; v_category uuid; v_supplier uuid; v_branches uuid[]:='{}'; v text; v_image text; v_quantity int; v_batch uuid; v_expiry date; v_received date; v_cost numeric; v_profile jsonb; v_key text;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,CASE WHEN _module='batches' THEN (SELECT id FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(trim(_row->>'branch_code')) LIMIT 1) ELSE NULL END,CASE _module WHEN 'products' THEN CASE WHEN _id IS NULL THEN 'products.create' ELSE 'products.edit' END WHEN 'batches' THEN 'inventory.receive' WHEN 'branches' THEN CASE WHEN _id IS NULL THEN 'branches.create' ELSE 'branches.manage' END WHEN 'staff' THEN 'staff.invite' WHEN 'settings' THEN 'settings.manage' WHEN 'suppliers' THEN CASE WHEN _id IS NULL THEN 'suppliers.create' ELSE 'suppliers.edit' END ELSE 'products.edit' END,true);
 PERFORM 1 FROM pharmacies WHERE id=_pharmacy FOR UPDATE;
 IF _module IN ('staff','settings') THEN
  IF NOT public.has_business_permission(_pharmacy,NULL,CASE WHEN _module='staff' THEN 'staff.invite' ELSE 'settings.manage' END,true) THEN RAISE EXCEPTION 'Only the owner or administrator can manage staff and business settings'; END IF;
 ELSIF _module='branches' THEN
  IF NOT public.can_write_pharmacy(_pharmacy,ARRAY['manager']::user_role[]) THEN RAISE EXCEPTION 'Branch management is not permitted'; END IF;
 ELSE
  IF NOT public.can_write_pharmacy(_pharmacy,ARRAY['manager','inventory_manager','pharmacist']::user_role[]) THEN RAISE EXCEPTION 'Stock management is not permitted'; END IF;
 END IF;

 IF _module='products' THEN
  v_image := nullif(btrim(_row->>'image_url'),'');
  
  IF v_image IS NOT NULL THEN
   IF left(v_image,length(_pharmacy::text)+1) <> _pharmacy::text||'/'
      OR v_image !~ '^[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)+$'
      OR v_image ~ '(^|/)\.{1,2}(/|$)' THEN
    RAISE EXCEPTION 'image_url must be a product-images path inside this pharmacy folder';
   END IF;
  END IF;
  IF btrim(coalesce(_row->>'name',''))='' OR nullif(btrim(_row->>'selling_price'),'') IS NULL THEN RAISE EXCEPTION 'Product name and selling price are required'; END IF;
  IF nullif(btrim(_row->>'quantity'),'') IS NULL THEN v_quantity:=0;
  ELSE
   IF btrim(_row->>'quantity') !~ '^[0-9]+$' THEN RAISE EXCEPTION 'Opening stock quantity must be a non-negative whole number'; END IF;
   v_quantity:=btrim(_row->>'quantity')::int;
  END IF;
  IF _id IS NOT NULL AND v_quantity>0 THEN RAISE EXCEPTION 'Use batch receipt to add stock to an existing product'; END IF;
  IF v_quantity>0 THEN
   IF nullif(btrim(_row->>'branch_code'),'') IS NULL OR nullif(btrim(_row->>'batch_number'),'') IS NULL OR nullif(btrim(_row->>'expiry_date'),'') IS NULL THEN RAISE EXCEPTION 'Opening stock requires branch_code, batch_number and expiry_date'; END IF;
   IF (SELECT count(*) FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(btrim(_row->>'branch_code')) AND is_active IS TRUE)<>1 THEN RAISE EXCEPTION 'Unknown, ambiguous or closed branch_code'; END IF;
   SELECT id INTO v_branch FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(btrim(_row->>'branch_code')) AND is_active IS TRUE FOR SHARE;
   IF NOT coalesce(public.can_access_branch(_pharmacy,v_branch),false) THEN RAISE EXCEPTION 'Branch access is not permitted'; END IF;
   v_expiry:=btrim(_row->>'expiry_date')::date;
   v_received:=coalesce(nullif(btrim(_row->>'received_date'),'')::date,current_date);
   IF v_expiry<v_received THEN RAISE EXCEPTION 'Expiry date must not be before received date'; END IF;
   v_cost:=coalesce(nullif(btrim(_row->>'cost_per_unit'),'')::numeric,nullif(btrim(_row->>'cost_price'),'')::numeric,0);
   IF v_cost<0 OR v_cost::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Invalid opening stock cost_per_unit'; END IF;
  END IF;
  IF nullif(_row->>'category_name','') IS NOT NULL THEN
   SELECT id INTO v_category FROM categories WHERE pharmacy_id=_pharmacy AND lower(name)=lower(_row->>'category_name');
   IF v_category IS NULL OR (SELECT count(*) FROM categories WHERE pharmacy_id=_pharmacy AND lower(name)=lower(_row->>'category_name'))<>1 THEN RAISE EXCEPTION 'Unknown or ambiguous category_name'; END IF;
  END IF;
  IF nullif(_row->>'supplier_name','') IS NOT NULL THEN
   SELECT id INTO v_supplier FROM suppliers WHERE pharmacy_id=_pharmacy AND lower(name)=lower(_row->>'supplier_name');
   IF v_supplier IS NULL OR (SELECT count(*) FROM suppliers WHERE pharmacy_id=_pharmacy AND lower(name)=lower(_row->>'supplier_name'))<>1 THEN RAISE EXCEPTION 'Unknown or ambiguous supplier_name'; END IF;
  END IF;
  IF _id IS NULL THEN
   INSERT INTO products(pharmacy_id,name,generic_name,brand_name,description,sku,barcode,dosage_form,strength,unit_of_measurement,packaging,cost_price,selling_price,min_stock_level,is_prescription_required,category_id,supplier_id,is_active,image_url)
   VALUES(_pharmacy,_row->>'name',_row->>'generic_name',_row->>'brand_name',_row->>'description',nullif(_row->>'sku',''),_row->>'barcode',_row->>'dosage_form',_row->>'strength',_row->>'unit_of_measurement',_row->>'packaging',coalesce(nullif(_row->>'cost_price','')::numeric,0),(_row->>'selling_price')::numeric,coalesce(nullif(_row->>'min_stock_level','')::integer,0),coalesce(nullif(_row->>'is_prescription_required','')::boolean,false),v_category,v_supplier,coalesce(nullif(_row->>'is_active','')::boolean,true),v_image) RETURNING id INTO v_id;
  ELSE
   UPDATE products SET name=_row->>'name',generic_name=_row->>'generic_name',brand_name=_row->>'brand_name',description=_row->>'description',sku=nullif(_row->>'sku',''),barcode=_row->>'barcode',dosage_form=_row->>'dosage_form',strength=_row->>'strength',unit_of_measurement=_row->>'unit_of_measurement',packaging=_row->>'packaging',cost_price=coalesce(nullif(_row->>'cost_price','')::numeric,0),selling_price=(_row->>'selling_price')::numeric,min_stock_level=coalesce(nullif(_row->>'min_stock_level','')::int,0),is_prescription_required=coalesce(nullif(_row->>'is_prescription_required','')::boolean,false),category_id=v_category,supplier_id=v_supplier,is_active=coalesce(nullif(_row->>'is_active','')::boolean,true),image_url=coalesce(v_image,image_url),updated_at=now() WHERE id=_id AND pharmacy_id=_pharmacy RETURNING id INTO v_id;
  END IF;
  IF v_quantity>0 THEN
   INSERT INTO inventory_batches(pharmacy_id,product_id,branch_id,batch_number,quantity,cost_per_unit,manufacturing_date,expiry_date,received_date)
   VALUES(_pharmacy,v_id,v_branch,btrim(_row->>'batch_number'),v_quantity,v_cost,nullif(btrim(_row->>'manufacturing_date'),'')::date,v_expiry,v_received) RETURNING id INTO v_batch;
   INSERT INTO stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,notes,created_by)
   VALUES(_pharmacy,v_id,v_batch,'stock_in',v_quantity,'Opening stock / product creation',auth.uid());
  END IF;
 ELSIF _module='batches' THEN
  SELECT id INTO v_product FROM products WHERE pharmacy_id=_pharmacy AND lower(sku)=lower(_row->>'product_sku');
  SELECT id INTO v_branch FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(_row->>'branch_code') AND is_active IS NOT FALSE;
  IF v_product IS NULL THEN RAISE EXCEPTION 'Unknown product_sku'; END IF;
  IF v_branch IS NULL THEN RAISE EXCEPTION 'Unknown or closed branch_code'; END IF;
  IF _id IS NOT NULL THEN RAISE EXCEPTION 'Use audited stock correction to change quantities'; END IF;
  IF EXISTS(SELECT 1 FROM inventory_batches WHERE pharmacy_id=_pharmacy AND product_id=v_product AND branch_id=v_branch AND lower(batch_number)=lower(_row->>'batch_number')) THEN RAISE EXCEPTION 'Batch already exists; use stock correction'; END IF;
  IF coalesce((_row->>'quantity')::int,0)<=0 THEN RAISE EXCEPTION 'Opening stock quantity must be greater than zero'; END IF;
  INSERT INTO inventory_batches(pharmacy_id,product_id,branch_id,batch_number,quantity,cost_per_unit,manufacturing_date,expiry_date,received_date) VALUES(_pharmacy,v_product,v_branch,_row->>'batch_number',(_row->>'quantity')::int,coalesce(nullif(_row->>'cost_per_unit','')::numeric,0),nullif(_row->>'manufacturing_date','')::date,(_row->>'expiry_date')::date,coalesce(nullif(_row->>'received_date','')::date,current_date)) RETURNING id INTO v_id;
  INSERT INTO stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,notes,created_by) VALUES(_pharmacy,v_product,v_id,'stock_in',(_row->>'quantity')::int,'Opening stock / batch receipt',auth.uid());
 ELSIF _module='branches' THEN
  IF _id IS NULL THEN
   INSERT INTO branches(pharmacy_id,name,code,address,phone,is_main,is_active,manager_id) VALUES(_pharmacy,_row->>'name',nullif(_row->>'code',''),_row->>'address',_row->>'phone',false,coalesce(nullif(_row->>'is_active','')::boolean,true),nullif(_row->>'manager_id','')::uuid) RETURNING id INTO v_id;
  ELSE
   UPDATE branches SET name=_row->>'name',code=nullif(_row->>'code',''),address=_row->>'address',phone=_row->>'phone',is_active=coalesce(nullif(_row->>'is_active','')::boolean,true),manager_id=nullif(_row->>'manager_id','')::uuid,updated_at=now() WHERE id=_id AND pharmacy_id=_pharmacy RETURNING id INTO v_id;
  END IF;
  IF coalesce(nullif(_row->>'is_main','')::boolean,false) THEN
   UPDATE branches SET is_main=false WHERE pharmacy_id=_pharmacy AND id<>v_id;
   UPDATE branches SET is_main=true,is_active=true WHERE id=v_id;
  END IF;
 ELSIF _module='suppliers' THEN
  IF trim(coalesce(_row->>'name',''))='' THEN RAISE EXCEPTION 'Supplier name is required'; END IF;
  IF EXISTS(SELECT 1 FROM suppliers WHERE pharmacy_id=_pharmacy AND lower(name)=lower(_row->>'name') AND id IS DISTINCT FROM _id) THEN RAISE EXCEPTION 'Duplicate supplier name'; END IF;
  IF _id IS NULL THEN
   INSERT INTO suppliers(pharmacy_id,name,contact_name,email,phone,address,tax_id,is_active) VALUES(_pharmacy,_row->>'name',_row->>'contact_name',_row->>'email',_row->>'phone',_row->>'address',_row->>'tax_id',coalesce(nullif(_row->>'is_active','')::boolean,true)) RETURNING id INTO v_id;
  ELSE
   UPDATE suppliers SET name=_row->>'name',contact_name=_row->>'contact_name',email=_row->>'email',phone=_row->>'phone',address=_row->>'address',tax_id=_row->>'tax_id',is_active=coalesce(nullif(_row->>'is_active','')::boolean,true) WHERE id=_id AND pharmacy_id=_pharmacy RETURNING id INTO v_id;
  END IF;
 ELSIF _module='categories' THEN
  IF trim(coalesce(_row->>'name',''))='' OR trim(coalesce(_row->>'slug',''))='' THEN RAISE EXCEPTION 'Category name and slug are required'; END IF;
  IF _id IS NULL THEN
   INSERT INTO categories(pharmacy_id,name,slug,description,is_active) VALUES(_pharmacy,_row->>'name',_row->>'slug',_row->>'description',coalesce(nullif(_row->>'is_active','')::boolean,true)) RETURNING id INTO v_id;
  ELSE
   UPDATE categories SET name=_row->>'name',slug=_row->>'slug',description=_row->>'description',is_active=coalesce(nullif(_row->>'is_active','')::boolean,true) WHERE id=_id AND pharmacy_id=_pharmacy RETURNING id INTO v_id;
  END IF;
 ELSIF _module='staff' THEN
  IF _id IS NOT NULL THEN RAISE EXCEPTION 'Use staff management to update joined staff'; END IF;
  IF nullif(_row->>'branch_codes','') IS NOT NULL THEN
   FOR v IN SELECT trim(x) FROM unnest(string_to_array(_row->>'branch_codes',';')) x LOOP
    SELECT id INTO v_branch FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(v);
    IF v_branch IS NULL THEN RAISE EXCEPTION 'Unknown branch code: %',v; END IF;
    v_branches:=array_append(v_branches,v_branch);
   END LOOP;
  END IF;
  INSERT INTO pharmacy_invites(pharmacy_id,email,full_name,phone,staff_id,job_title,role,employment_status,branch_id,branch_ids,invited_by) VALUES(_pharmacy,lower(trim(_row->>'email')),_row->>'full_name',_row->>'phone',_row->>'staff_id',_row->>'job_title',(_row->>'role')::user_role,coalesce(nullif(_row->>'employment_status',''),'active'),CASE WHEN cardinality(v_branches)=1 THEN v_branches[1] ELSE NULL END,v_branches,auth.uid()) RETURNING id INTO v_id;
 ELSIF _module='settings' THEN
  IF _id IS NOT NULL AND _id<>_pharmacy THEN RAISE EXCEPTION 'Profile belongs to another business'; END IF;
  SELECT coalesce(settings->'business_profile','{}'::jsonb) INTO v_profile FROM pharmacies WHERE id=_pharmacy;
  FOREACH v_key IN ARRAY ARRAY['website','whatsapp','instagram','facebook','landmarks','latitude','longitude'] LOOP
   IF _row ? v_key THEN v_profile:=jsonb_set(v_profile,ARRAY[v_key],to_jsonb(coalesce(btrim(_row->>v_key),''))); END IF;
  END LOOP;
  UPDATE pharmacies SET settings=jsonb_set(coalesce(settings,'{}'::jsonb),'{business_profile}',v_profile),name=_row->>'name',registration_number=_row->>'registration_number',tax_number=_row->>'tax_number',email=_row->>'email',phone=_row->>'phone',address=_row->>'address',city=_row->>'city',country=_row->>'country',owner_name=_row->>'owner_name',updated_at=now() WHERE id=_pharmacy RETURNING id INTO v_id;
 ELSE RAISE EXCEPTION 'Unsupported entry module';
 END IF;
 IF v_id IS NULL THEN RAISE EXCEPTION 'Record not found in this business'; END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id) VALUES(_pharmacy,auth.uid(),CASE WHEN _id IS NULL THEN 'created' ELSE 'updated' END,_module,v_id::text);
 RETURN v_id;
END $function$
;
CREATE OR REPLACE FUNCTION public.save_business_entry(_pharmacy uuid, _module text, _row jsonb, _id uuid DEFAULT NULL::uuid) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_b7f4b280b6c8bb6a91db($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_6c54e07c4588b719ccaa(_pharmacy uuid, _configuration jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE current_settings jsonb; rules jsonb;
BEGIN
 IF NOT is_pharmacy_owner(_pharmacy) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Business owner access required'; END IF;
 IF NOT pharmacy_is_current(_pharmacy) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Current subscription required'; END IF;
 PERFORM validate_business_hours_draft(_configuration);
 SELECT coalesce(settings,'{}'::jsonb) INTO current_settings FROM pharmacies WHERE id=_pharmacy FOR UPDATE;
 rules:=coalesce(current_settings->'shifts','{}'::jsonb)||jsonb_build_object('hours_enabled',(_configuration->>'enabled')::boolean,'timezone',_configuration->>'timezone','report_mode',_configuration->>'report_mode','turnover_time',_configuration->>'turnover_time','weekly',_configuration->'weekly','centralized_hours',true,'hours_updated_at',clock_timestamp(),'hours_updated_by',auth.uid());
 UPDATE pharmacies SET settings=jsonb_set(current_settings,'{shifts}',rules),updated_at=now() WHERE id=_pharmacy;
END $function$
;
CREATE OR REPLACE FUNCTION public.save_business_hours(_pharmacy uuid, _configuration jsonb) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_6c54e07c4588b719ccaa($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_ea7351e2d453c4a44610(_pharmacy uuid, _row jsonb, _id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE current_settings jsonb; shelves jsonb; previous jsonb; shelf jsonb; branch uuid; shelf_id uuid:=coalesce(_id,gen_random_uuid()); active boolean;
BEGIN
 PERFORM require_business_permission(_pharmacy,NULL,'settings.manage',true);
 IF jsonb_typeof(_row) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Shelf details are required'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(_row) k(name) WHERE k.name<>ALL(ARRAY['name','code','description','branch_id','is_active'])) THEN RAISE EXCEPTION 'Unsupported shelf field'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(_row) v WHERE v.key<>'is_active' AND jsonb_typeof(v.value) IS DISTINCT FROM 'string') THEN RAISE EXCEPTION 'Shelf fields must be text'; END IF;
 IF length(btrim(coalesce(_row->>'name',''))) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Shelf name must be 1 to 100 characters'; END IF;
 IF coalesce(_row->>'code','') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$' THEN RAISE EXCEPTION 'Shelf code must be 1 to 40 letters, numbers, hyphens or underscores'; END IF;
 IF length(coalesce(_row->>'description',''))>500 THEN RAISE EXCEPTION 'Shelf description must be no more than 500 characters'; END IF;
 IF _row ? 'is_active' AND jsonb_typeof(_row->'is_active') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Shelf active status must be true or false'; END IF;
 branch:=try_uuid(_row->>'branch_id');
 IF branch IS NULL OR NOT EXISTS(SELECT 1 FROM branches WHERE id=branch AND pharmacy_id=_pharmacy) OR NOT can_access_branch(_pharmacy,branch) THEN RAISE EXCEPTION 'Select an accessible branch in this business'; END IF;
 SELECT coalesce(settings,'{}'::jsonb) INTO current_settings FROM pharmacies WHERE id=_pharmacy FOR UPDATE;
 shelves:=coalesce(current_settings->'shelves','[]'::jsonb);
 IF jsonb_typeof(shelves)<>'array' THEN RAISE EXCEPTION 'Stored shelf data requires review'; END IF;
 SELECT value INTO previous FROM jsonb_array_elements(shelves) WHERE value->>'id'=shelf_id::text;
 IF _id IS NOT NULL AND previous IS NULL THEN RAISE EXCEPTION 'Shelf not found in this business'; END IF;
 active:=coalesce((_row->>'is_active')::boolean,(previous->>'is_active')::boolean,true);
 IF active AND NOT EXISTS(SELECT 1 FROM branches WHERE id=branch AND is_active) THEN RAISE EXCEPTION 'Active shelves require an active branch'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(shelves) s WHERE s->>'branch_id'=branch::text AND lower(s->>'code')=lower(_row->>'code') AND s->>'id'<>shelf_id::text) THEN RAISE EXCEPTION 'Shelf code already exists in this branch'; END IF;
 shelf:=jsonb_build_object('id',shelf_id,'name',btrim(_row->>'name'),'code',upper(_row->>'code'),'description',btrim(coalesce(_row->>'description','')),'branch_id',branch,'is_active',active,'created_at',coalesce(previous->>'created_at',now()::text),'updated_at',now());
 IF _id IS NULL THEN shelves:=shelves||jsonb_build_array(shelf);
 ELSE SELECT coalesce(jsonb_agg(CASE WHEN value->>'id'=shelf_id::text THEN shelf ELSE value END ORDER BY n),'[]'::jsonb) INTO shelves FROM jsonb_array_elements(shelves) WITH ORDINALITY v(value,n); END IF;
 UPDATE pharmacies SET settings=jsonb_set(current_settings,'{shelves}',shelves),updated_at=now() WHERE id=_pharmacy;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),CASE WHEN _id IS NULL THEN 'created' WHEN NOT active THEN 'archived' ELSE 'updated' END,'shelves',shelf_id::text,jsonb_build_object('previous',previous,'next',shelf));
 RETURN shelf_id;
END $function$
;
CREATE OR REPLACE FUNCTION public.save_business_shelf(_pharmacy uuid, _row jsonb, _id uuid DEFAULT NULL::uuid) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_ea7351e2d453c4a44610($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_4b8ed9ea86e3c8674ae1(_review uuid, _index integer, _hash text, _analysis jsonb, _expected integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE r covlo_document_reviews; existing jsonb; count_rows integer;
BEGIN
 SELECT * INTO r FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() FOR UPDATE;
 IF r.id IS NULL OR NOT can_access_covlo_scope(r.pharmacy_id,r.branch_id) THEN RAISE EXCEPTION 'Document review access denied'; END IF;
 PERFORM require_covlo_document_permission(r.pharmacy_id,r.branch_id,r.kind);
 IF r.status<>'draft' OR r.expires_at<now() THEN RAISE EXCEPTION 'This document review is closed or expired'; END IF;
 IF _index IS NULL OR _index<0 OR _index>=r.expected_chunks OR _hash IS NULL OR _hash !~ '^[a-f0-9]{64}$' OR jsonb_typeof(_analysis) IS DISTINCT FROM 'object' OR octet_length(_analysis::text)>2000000 THEN RAISE EXCEPTION 'Invalid document section'; END IF;
 IF _analysis-ARRAY['document_type','summary','rows','prescriptions','ignored','warnings']<>'{}' OR (_analysis->>'document_type' NOT IN ('inventory','prescription','other','sales_report','stock_valuation','financial_report') OR (_analysis->>'document_type' NOT IN ('inventory','prescription') AND (jsonb_array_length(_analysis->'rows')<>0 OR jsonb_array_length(_analysis->'prescriptions')<>0)) OR (r.kind<>'general' AND _analysis->>'document_type' IN ('inventory','prescription') AND _analysis->>'document_type'<>r.kind)) OR jsonb_typeof(_analysis->'rows') IS DISTINCT FROM 'array' OR jsonb_typeof(_analysis->'prescriptions') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid proposal shape'; END IF;
 SELECT x INTO existing FROM jsonb_array_elements(r.chunks) x WHERE (x->>'index')::integer=_index;
 IF existing IS NOT NULL THEN
  IF existing->>'hash'<>_hash THEN RAISE EXCEPTION 'This document section changed. Start a new review'; END IF;
  RETURN to_jsonb(r);
 END IF;
 IF _expected IS NULL OR r.revision<>_expected THEN RAISE EXCEPTION 'Document changed. Reload before saving this section' USING ERRCODE='40001'; END IF;
 SELECT coalesce(sum(jsonb_array_length(x->'analysis'->'rows')),0)+jsonb_array_length(_analysis->'rows') INTO count_rows FROM jsonb_array_elements(r.chunks) x;
 IF count_rows>5000 THEN RAISE EXCEPTION 'The document exceeds 5000 product rows. Split it; nothing was imported'; END IF;
 UPDATE covlo_document_reviews SET chunks=chunks||jsonb_build_array(jsonb_build_object('index',_index,'hash',_hash,'analysis',_analysis)),revision=revision+1 WHERE id=r.id RETURNING * INTO r;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(r.pharmacy_id,auth.uid(),'covlo_document_section_reviewed','covlo_document_reviews',r.id::text,jsonb_build_object('section',_index,'revision',r.revision));
 RETURN to_jsonb(r);
END $function$
;
CREATE OR REPLACE FUNCTION public.save_covlo_document_chunk(_review uuid, _index integer, _hash text, _analysis jsonb, _expected integer) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_4b8ed9ea86e3c8674ae1($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_55449b53af8f6423ad33(_pharmacy uuid, _configuration jsonb, _revision integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF length(_configuration::text)>100000 THEN RAISE EXCEPTION 'Configuration too large'; END IF;
 PERFORM set_config('app.operations_write','on',true);
 PERFORM afyadawa_private.save_operational_settings(_pharmacy,_configuration,_revision);
 PERFORM set_config('app.operations_write','off',true);
END $function$
;
CREATE OR REPLACE FUNCTION public.save_operational_settings(_pharmacy uuid, _configuration jsonb, _revision integer) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_55449b53af8f6423ad33($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_ba9c50fb07f786f936e3(_pharmacy uuid, _layout jsonb, _theme text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF auth.uid() IS NULL OR NOT (user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()) THEN RAISE EXCEPTION 'Business access required'; END IF;
 IF jsonb_typeof(_layout)<>'array' OR jsonb_array_length(_layout)>30 OR length(_layout::text)>5000 OR _theme<>ALL(ARRAY['light-navy','midnight-blue','electric-indigo','graphite-dark','sunset-orange','turquoise-contrast','purple-gradient']) THEN RAISE EXCEPTION 'Invalid report preferences'; END IF;
 INSERT INTO business_report_preferences(pharmacy_id,user_id,layout,theme) VALUES(_pharmacy,auth.uid(),_layout,_theme) ON CONFLICT(pharmacy_id,user_id) DO UPDATE SET layout=excluded.layout,theme=excluded.theme,revision=business_report_preferences.revision+1,updated_at=now();
END $function$
;
CREATE OR REPLACE FUNCTION public.save_report_preferences(_pharmacy uuid, _layout jsonb, _theme text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_ba9c50fb07f786f936e3($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_15b9d21cbeaa0702df60(_pharmacy uuid, _row jsonb, _id uuid DEFAULT NULL::uuid, _revision integer DEFAULT 0)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE b uuid:=try_uuid(_row->>'branch_id'); u uuid:=try_uuid(_row->>'employee_id'); result uuid; previous sales_targets;
BEGIN
 PERFORM require_business_permission(_pharmacy,b,'targets.manage',true);
 IF NOT report_feature_enabled(_pharmacy,'targets') THEN RAISE EXCEPTION 'Sales targets unavailable on this plan'; END IF;
 IF _row - ARRAY['name','amount','period','starts_on','ends_on','branch_id','employee_id','status'] <> '{}' THEN RAISE EXCEPTION 'Unknown target field'; END IF;
 IF b IS NOT NULL AND NOT EXISTS(SELECT 1 FROM branches WHERE id=b AND pharmacy_id=_pharmacy) THEN RAISE EXCEPTION 'Invalid branch'; END IF;
 IF u IS NOT NULL AND NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND owner_id=u) AND NOT EXISTS(SELECT 1 FROM pharmacy_memberships m WHERE m.pharmacy_id=_pharmacy AND m.user_id=u AND m.is_active AND (b IS NULL OR CASE WHEN cardinality(m.branch_ids)>0 THEN b=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN b=m.branch_id ELSE true END)) THEN RAISE EXCEPTION 'Employee not assigned to target scope'; END IF;
 IF _id IS NOT NULL THEN
  SELECT * INTO previous FROM sales_targets WHERE id=_id AND pharmacy_id=_pharmacy FOR UPDATE;
  IF previous.id IS NULL OR previous.revision<>_revision THEN RAISE EXCEPTION 'Target changed. Reload before saving'; END IF;
  PERFORM require_business_permission(_pharmacy,previous.branch_id,'targets.manage',true);
  UPDATE sales_targets SET branch_id=b,employee_id=u,name=trim(_row->>'name'),amount=(_row->>'amount')::numeric,period=_row->>'period',starts_on=(_row->>'starts_on')::date,ends_on=(_row->>'ends_on')::date,status=coalesce(_row->>'status','active'),revision=revision+1,updated_at=now() WHERE id=_id RETURNING id INTO result;
 ELSE
  INSERT INTO sales_targets(pharmacy_id,branch_id,employee_id,name,amount,period,starts_on,ends_on,status,created_by) VALUES(_pharmacy,b,u,trim(_row->>'name'),(_row->>'amount')::numeric,_row->>'period',(_row->>'starts_on')::date,(_row->>'ends_on')::date,coalesce(_row->>'status','active'),auth.uid()) RETURNING id INTO result;
 END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'sales_target_saved','sales_targets',result::text,_row);
 RETURN result;
END $function$
;
CREATE OR REPLACE FUNCTION public.save_sales_target(_pharmacy uuid, _row jsonb, _id uuid DEFAULT NULL::uuid, _revision integer DEFAULT 0) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_15b9d21cbeaa0702df60($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_85bd7a40181028bb696c(_endpoint text, _p256dh text, _auth text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE result uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Confirmed account required'; END IF;
 IF EXISTS(SELECT 1 FROM public.shift_push_subscriptions WHERE endpoint=_endpoint AND user_id<>auth.uid()) THEN RAISE EXCEPTION 'Subscription belongs to another account; renew browser subscription'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.shift_push_subscriptions WHERE endpoint=_endpoint AND user_id=auth.uid()) AND (SELECT count(*) FROM public.shift_push_subscriptions WHERE user_id=auth.uid() AND active)>=10 THEN RAISE EXCEPTION 'At most ten active push devices are supported'; END IF;
 IF NOT public.valid_shift_push_endpoint(_endpoint) THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'This browser returned an unsupported push service. Open Afyadawa in Chrome, Edge, Firefox or Safari to enable push reminders. Email reminders remain available.'; END IF;
 INSERT INTO public.shift_push_subscriptions(user_id,endpoint,p256dh,auth_secret) VALUES(auth.uid(),_endpoint,_p256dh,_auth)
 ON CONFLICT(endpoint) DO UPDATE SET p256dh=excluded.p256dh,auth_secret=excluded.auth_secret,active=true,updated_at=now() WHERE shift_push_subscriptions.user_id=auth.uid() RETURNING id INTO result;
 RETURN result;
END $function$
;
CREATE OR REPLACE FUNCTION public.save_shift_push_subscription(_endpoint text, _p256dh text, _auth text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_85bd7a40181028bb696c($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_dfd48a63b6a3725b77d5(_pharmacy uuid, _rules jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE r jsonb; item jsonb;
BEGIN
 IF NOT is_pharmacy_owner(_pharmacy) THEN RAISE EXCEPTION 'Only the business owner can configure operating hours'; END IF;
 IF NOT pharmacy_is_current(_pharmacy) THEN RAISE EXCEPTION 'Current subscription required'; END IF;
 IF jsonb_typeof(_rules)<>'object' OR NOT (_rules ?& ARRAY['timezone','overtime_minutes','manager_review_minutes','forgotten_hours','inactivity_minutes','closing_reminder_minutes','days','open','close','always_open','branches']) OR jsonb_typeof(_rules->'branches')<>'object' OR NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=_rules->>'timezone') THEN RAISE EXCEPTION 'Valid business timezone and all shift settings required'; END IF;
 IF (_rules->>'overtime_minutes')::int NOT BETWEEN 1 AND 1440 OR (_rules->>'manager_review_minutes')::int NOT BETWEEN 1 AND 2880
 OR (_rules->>'manager_review_minutes')::int < (_rules->>'overtime_minutes')::int
 OR (_rules->>'forgotten_hours')::int NOT BETWEEN 8 AND 168 OR (_rules->>'inactivity_minutes')::int NOT BETWEEN 1 AND 480
 OR (_rules->>'closing_reminder_minutes')::int NOT BETWEEN 0 AND 240 THEN RAISE EXCEPTION 'Invalid shift reminder thresholds'; END IF;
 FOR r IN SELECT _rules UNION ALL SELECT value FROM jsonb_each(coalesce(_rules->'branches','{}'::jsonb)) LOOP
  IF coalesce(r->>'open','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR coalesce(r->>'close','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  OR jsonb_typeof(r->'days') IS DISTINCT FROM 'array' OR jsonb_array_length(r->'days')>7 OR jsonb_typeof(r->'always_open') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid operating hours'; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(r->'days') LOOP
   IF item::text !~ '^[0-6]$' THEN RAISE EXCEPTION 'Invalid operating day'; END IF;
  END LOOP;
 END LOOP;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(coalesce(_rules->'branches','{}'::jsonb)) k WHERE NOT EXISTS(SELECT 1 FROM branches WHERE id::text=k AND pharmacy_id=_pharmacy)) THEN RAISE EXCEPTION 'Branch override belongs to another business'; END IF;
 UPDATE pharmacies SET settings=jsonb_set(coalesce(settings,'{}'),'{shifts}',_rules),updated_at=now() WHERE id=_pharmacy;
END $function$
;
CREATE OR REPLACE FUNCTION public.save_shift_rules(_pharmacy uuid, _rules jsonb) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_dfd48a63b6a3725b77d5($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_accf04b14f3f60646086(_input jsonb, _expected_revision integer DEFAULT NULL::integer, _idempotency_key text DEFAULT NULL::text)
 RETURNS TABLE(schedule_id uuid, revision integer, occurrence_count integer, server_time timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s public.shift_schedules;
DECLARE prior public.shift_schedules;
DECLARE v_pharmacy uuid;
DECLARE v_branch uuid;
DECLARE v_employee uuid;
DECLARE v_timezone text;
DECLARE v_recurrence text;
DECLARE v_start date;
DECLARE v_end date;
DECLARE v_label text;
DECLARE v_kind text;
DECLARE v_start_time text;
DECLARE v_end_time text;
DECLARE v_weekly jsonb;
DECLARE v_rotation jsonb;
DECLARE v_anchor date;
DECLARE v_notes text;
DECLARE v_fingerprint text;
DECLARE v_id uuid;
DECLARE rule jsonb;
DECLARE rule_count integer;
DECLARE amount integer;
BEGIN
  IF auth.uid() IS NULL OR _input IS NULL OR jsonb_typeof(_input) <> 'object' THEN
    RAISE EXCEPTION 'A signed-in manager and a schedule object are required';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_object_keys(_input) k
    WHERE k NOT IN ('id','pharmacy_id','branch_id','user_id','timezone','recurrence','start_date','end_date','shift_label','occurrence_status','start_time','end_time','weekly_days','rotation','rotation_anchor_date','notes')
  ) THEN RAISE EXCEPTION 'The schedule contains fields that are not allowed'; END IF;
  IF _idempotency_key IS NULL OR length(trim(_idempotency_key)) NOT BETWEEN 8 AND 128 THEN
    RAISE EXCEPTION 'An idempotency key between 8 and 128 characters is required';
  END IF;

  v_id := NULLIF(_input->>'id', '')::uuid;
  v_pharmacy := NULLIF(_input->>'pharmacy_id', '')::uuid;
  v_branch := NULLIF(_input->>'branch_id', '')::uuid;
  v_employee := NULLIF(_input->>'user_id', '')::uuid;
  v_recurrence := _input->>'recurrence';
  v_start := NULLIF(_input->>'start_date', '')::date;
  v_end := NULLIF(_input->>'end_date', '')::date;
  v_kind := coalesce(_input->>'occurrence_status', 'working');
  v_start_time := _input->>'start_time';
  v_end_time := _input->>'end_time';
  v_weekly := coalesce(_input->'weekly_days', '[]'::jsonb);
  v_rotation := coalesce(_input->'rotation', '[]'::jsonb);
  v_anchor := coalesce(NULLIF(_input->>'rotation_anchor_date', '')::date, v_start);
  v_notes := NULLIF(trim(_input->>'notes'), '');
  v_label := NULLIF(_input->>'shift_label', '');
  v_fingerprint := md5(_input::text);

  IF v_pharmacy IS NULL OR v_branch IS NULL OR v_employee IS NULL OR v_start IS NULL OR v_end IS NULL
    OR v_recurrence NOT IN ('once','weekly','rotation') OR v_kind NOT IN ('working','off','leave') THEN
    RAISE EXCEPTION 'Business, branch, employee, dates, recurrence and occurrence status are required';
  END IF;
  IF v_label IS NOT NULL AND v_label NOT IN ('morning','afternoon','evening','night') THEN RAISE EXCEPTION 'Invalid shift label'; END IF;
  IF v_end < v_start OR v_end > v_start + 365 THEN RAISE EXCEPTION 'A schedule range must be between 1 and 366 calendar days'; END IF;
  IF length(v_notes) > 500 THEN RAISE EXCEPTION 'Schedule notes cannot exceed 500 characters'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.branches b WHERE b.id = v_branch AND b.pharmacy_id = v_pharmacy AND b.is_active) THEN
    RAISE EXCEPTION 'The selected branch is not active in this business';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.pharmacy_memberships m
    WHERE m.pharmacy_id = v_pharmacy AND m.user_id = v_employee AND m.is_active
      AND coalesce(m.employment_status, 'active') <> 'inactive'
      AND CASE WHEN coalesce(cardinality(m.branch_ids), 0) > 0 THEN v_branch = ANY(m.branch_ids)
        WHEN m.branch_id IS NOT NULL THEN v_branch = m.branch_id ELSE true END
  ) THEN RAISE EXCEPTION 'The employee must be an active member with access to the selected branch'; END IF;

  v_timezone := coalesce(NULLIF(trim(_input->>'timezone'), ''), public.shift_rules(v_pharmacy)->>'timezone', 'Africa/Dar_es_Salaam');
  PERFORM public.shift_schedule_instant(v_start, '00:00', v_timezone);

  IF v_recurrence = 'once' THEN
    IF v_end <> v_start THEN RAISE EXCEPTION 'A dated working, OFF or leave exception must use the same start and end date'; END IF;
    PERFORM public.shift_schedule_bounds(v_start, v_kind, v_start_time, v_end_time, v_timezone);
    v_weekly := '[]'::jsonb;
    v_rotation := '[]'::jsonb;
    v_anchor := NULL;
  ELSIF v_recurrence = 'weekly' THEN
    IF jsonb_typeof(v_weekly) <> 'array' OR jsonb_array_length(v_weekly) NOT BETWEEN 1 AND 7 THEN
      RAISE EXCEPTION 'Select between one and seven weekly working or OFF days';
    END IF;
    SELECT count(*), count(DISTINCT value->>'weekday') INTO rule_count, amount FROM jsonb_array_elements(v_weekly) value;
    IF rule_count <> amount THEN RAISE EXCEPTION 'Each weekday may appear only once'; END IF;
    FOR rule IN SELECT value FROM jsonb_array_elements(v_weekly) value LOOP
      IF (rule->>'weekday')::integer NOT BETWEEN 0 AND 6 OR rule->>'status' NOT IN ('working','off') THEN
        RAISE EXCEPTION 'Weekly entries require a weekday and working or OFF status';
      END IF;
      IF rule->>'status' = 'working' THEN PERFORM public.shift_schedule_bounds(v_start, 'working', rule->>'start', rule->>'end', v_timezone); END IF;
    END LOOP;
    v_kind := 'working';
    v_start_time := NULL;
    v_end_time := NULL;
    v_rotation := '[]'::jsonb;
    v_anchor := NULL;
  ELSE
    IF jsonb_typeof(v_rotation) <> 'array' OR jsonb_array_length(v_rotation) NOT BETWEEN 1 AND 28 THEN
      RAISE EXCEPTION 'A rotation must contain between 1 and 28 days';
    END IF;
    SELECT count(*), count(DISTINCT value->>'day_offset') INTO rule_count, amount FROM jsonb_array_elements(v_rotation) value;
    IF rule_count <> amount THEN RAISE EXCEPTION 'Each rotation day offset may appear only once'; END IF;
    FOR rule IN SELECT value FROM jsonb_array_elements(v_rotation) value LOOP
      IF (rule->>'day_offset')::integer NOT BETWEEN 0 AND jsonb_array_length(v_rotation) - 1
        OR rule->>'status' NOT IN ('working','off') THEN RAISE EXCEPTION 'Rotation entries require a contiguous day offset and working or OFF status'; END IF;
      IF rule->>'status' = 'working' THEN PERFORM public.shift_schedule_bounds(v_anchor, 'working', rule->>'start', rule->>'end', v_timezone); END IF;
    END LOOP;
    v_kind := 'working';
    v_start_time := NULL;
    v_end_time := NULL;
    v_weekly := '[]'::jsonb;
  END IF;

  PERFORM public.require_business_permission(v_pharmacy, v_branch, 'shifts.manage', true);

  IF v_id IS NOT NULL THEN
    SELECT * INTO prior FROM public.shift_schedules WHERE id = v_id FOR UPDATE;
    IF prior.id IS NULL THEN RAISE EXCEPTION 'Schedule not found'; END IF;
    IF prior.pharmacy_id <> v_pharmacy THEN RAISE EXCEPTION 'A schedule cannot be moved to another business'; END IF;
    PERFORM public.require_business_permission(prior.pharmacy_id, prior.branch_id, 'shifts.manage', true);
    IF prior.idempotency_key = _idempotency_key AND prior.request_fingerprint = v_fingerprint THEN
      RETURN QUERY SELECT prior.id, prior.revision, (SELECT count(*)::integer FROM public.shift_schedule_occurrences o WHERE o.schedule_id = prior.id AND o.status <> 'cancelled'), now();
      RETURN;
    END IF;
    IF _expected_revision IS NULL OR prior.revision <> _expected_revision THEN
      RAISE EXCEPTION 'This schedule changed after you opened it. Reload before saving.' USING ERRCODE = '40001';
    END IF;
    IF prior.status = 'cancelled' THEN RAISE EXCEPTION 'A cancelled schedule cannot be edited'; END IF;
    IF _idempotency_key <> prior.idempotency_key AND EXISTS (
      SELECT 1 FROM public.shift_schedules other WHERE other.pharmacy_id = v_pharmacy AND other.idempotency_key = _idempotency_key AND other.id <> prior.id
    ) THEN RAISE EXCEPTION 'This idempotency key belongs to another schedule'; END IF;
    UPDATE public.shift_schedules SET
      branch_id = v_branch, user_id = v_employee, timezone = v_timezone, recurrence = v_recurrence,
      start_date = v_start, end_date = v_end, shift_label = v_label, occurrence_status = v_kind,
      start_time = v_start_time, end_time = v_end_time, weekly_days = v_weekly, rotation = v_rotation,
      rotation_anchor_date = v_anchor, notes = v_notes, revision = prior.revision + 1,
      idempotency_key = _idempotency_key, request_fingerprint = v_fingerprint
      WHERE id = prior.id RETURNING * INTO s;
    amount := public.materialize_shift_schedule(s.id);
    INSERT INTO public.shift_schedule_events(schedule_id, pharmacy_id, actor_id, action, revision, details)
    VALUES(s.id, s.pharmacy_id, auth.uid(), 'schedule_updated', s.revision, jsonb_build_object('before', to_jsonb(prior), 'after', to_jsonb(s)));
    PERFORM public.notify_user(prior.user_id, s.pharmacy_id, 'info', 'Shift schedule updated', 'Your saved roster was changed. Open My Schedule to review the actual dates and times.', '/pharmacy?id=' || s.pharmacy_id::text || '#shifts/schedule');
    IF prior.user_id <> s.user_id THEN
      PERFORM public.notify_user(s.user_id, s.pharmacy_id, 'info', 'New shift schedule', 'A roster was assigned to you. Open My Schedule to review the actual dates and times.', '/pharmacy?id=' || s.pharmacy_id::text || '#shifts/schedule');
    END IF;
  ELSE
    SELECT * INTO prior FROM public.shift_schedules WHERE pharmacy_id = v_pharmacy AND idempotency_key = _idempotency_key FOR UPDATE;
    IF prior.id IS NOT NULL THEN
      IF prior.request_fingerprint = v_fingerprint THEN
        RETURN QUERY SELECT prior.id, prior.revision, (SELECT count(*)::integer FROM public.shift_schedule_occurrences o WHERE o.schedule_id = prior.id AND o.status <> 'cancelled'), now();
        RETURN;
      END IF;
      RAISE EXCEPTION 'This idempotency key was already used for different schedule data';
    END IF;
    INSERT INTO public.shift_schedules(
      pharmacy_id, branch_id, user_id, timezone, recurrence, start_date, end_date, shift_label,
      occurrence_status, start_time, end_time, weekly_days, rotation, rotation_anchor_date,
      notes, idempotency_key, request_fingerprint, created_by
    ) VALUES (
      v_pharmacy, v_branch, v_employee, v_timezone, v_recurrence, v_start, v_end, v_label,
      v_kind, v_start_time, v_end_time, v_weekly, v_rotation, v_anchor,
      v_notes, _idempotency_key, v_fingerprint, auth.uid()
    ) RETURNING * INTO s;
    amount := public.materialize_shift_schedule(s.id);
    INSERT INTO public.shift_schedule_events(schedule_id, pharmacy_id, actor_id, action, revision, details)
    VALUES(s.id, s.pharmacy_id, auth.uid(), 'schedule_created', 1, jsonb_build_object('after', to_jsonb(s)));
    PERFORM public.notify_user(s.user_id, s.pharmacy_id, 'info', CASE WHEN v_kind = 'leave' THEN 'Leave scheduled' WHEN v_kind = 'off' THEN 'OFF day scheduled' ELSE 'New shift schedule' END,
      'Open My Schedule to review the saved dates, branch and local times.', '/pharmacy?id=' || s.pharmacy_id::text || '#shifts/schedule');
  END IF;

  RETURN QUERY SELECT s.id, s.revision, amount, now();
END;
$function$
;
CREATE OR REPLACE FUNCTION public.save_shift_schedule_internal(_input jsonb, _expected_revision integer DEFAULT NULL::integer, _idempotency_key text DEFAULT NULL::text) RETURNS TABLE(schedule_id uuid, revision integer, occurrence_count integer, server_time timestamp with time zone)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_accf04b14f3f60646086($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_6d820829db16feab1ca0(_pharmacy uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'manager','Branch Manager','manager',ARRAY['dashboard.view','dashboard.branch','dashboard.organization','products.view','products.catalogue','products.create','products.edit','products.delete','products.import','products.export','prices.buying','prices.selling','inventory.view','inventory.organization','inventory.adjust','inventory.receive','inventory.transfer','inventory.approve_transfer','inventory.dispatch','inventory.batches','inventory.valuation','inventory.alerts','sales.pos','sales.create','sales.payments','sales.discount','sales.cancel','sales.history','sales.receipts','prescriptions.view','prescriptions.create','prescriptions.dispense','suppliers.view','suppliers.create','suppliers.edit','procurement.view','procurement.manage','procurement.receive','branches.view','branches.manage','branches.create','branches.all','reports.view','reports.export','reports.finance','reports.organization','expenses.manage','documents.view','documents.manage','deliveries.view','deliveries.manage','ai.use','shifts.view','shifts.manage']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'organization_admin','Organization Administrator','manager',ARRAY['dashboard.view','dashboard.branch','dashboard.organization','products.view','products.catalogue','products.create','products.edit','products.delete','products.import','products.export','prices.buying','prices.selling','inventory.view','inventory.organization','inventory.adjust','inventory.receive','inventory.transfer','inventory.approve_transfer','inventory.dispatch','inventory.batches','inventory.valuation','inventory.alerts','sales.pos','sales.create','sales.payments','sales.discount','sales.cancel','sales.history','sales.receipts','prescriptions.view','prescriptions.create','prescriptions.dispense','suppliers.view','suppliers.create','suppliers.edit','procurement.view','procurement.manage','procurement.receive','branches.view','branches.manage','branches.create','branches.all','staff.view','staff.invite','staff.roles','staff.permissions','staff.suspend','staff.history','reports.view','reports.export','reports.finance','reports.organization','expenses.manage','documents.view','documents.manage','deliveries.view','deliveries.manage','ai.use','shifts.view','shifts.manage','settings.manage']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'pharmacist','Pharmacist','pharmacist',ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view','products.view','products.catalogue','prices.selling','inventory.view','inventory.batches','inventory.alerts','inventory.transfer','sales.pos','sales.create','sales.payments','sales.history','sales.receipts','documents.view','prescriptions.view','prescriptions.create','prescriptions.dispense','reports.view']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'dispenser','Dispenser','pharmacist',ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view','products.view','products.catalogue','prices.selling','inventory.view','inventory.batches','inventory.alerts','inventory.transfer','sales.pos','sales.create','sales.payments','sales.history','sales.receipts','documents.view','prescriptions.view','prescriptions.create','prescriptions.dispense']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'cashier','Cashier','cashier',ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view','products.view','prices.selling','inventory.view','sales.pos','sales.create','sales.payments','sales.history','sales.receipts','documents.view','prescriptions.view','prescriptions.create']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'inventory_manager','Inventory Manager','inventory_manager',ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view','products.view','products.catalogue','prices.selling','inventory.view','inventory.batches','inventory.alerts','inventory.transfer','prices.buying','products.create','products.edit','products.import','products.export','inventory.receive','inventory.adjust','inventory.dispatch','inventory.valuation','suppliers.view','suppliers.create','suppliers.edit','procurement.view','procurement.manage','procurement.receive','reports.view','reports.export']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'procurement_officer','Procurement Officer','manager',ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view','products.view','products.catalogue','prices.buying','prices.selling','inventory.view','inventory.receive','suppliers.view','suppliers.create','suppliers.edit','procurement.view','procurement.manage','procurement.receive','reports.view']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'receptionist','Receptionist','cashier',ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view','products.view','prices.selling','prescriptions.view','prescriptions.create']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'accountant','Accountant','accountant',ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view','products.view','prices.buying','prices.selling','inventory.view','inventory.valuation','sales.history','sales.receipts','procurement.view','reports.view','reports.export','reports.finance','reports.organization','expenses.manage','documents.view','documents.manage']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'auditor','Auditor','accountant',ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view','products.view','prices.buying','prices.selling','inventory.view','inventory.valuation','sales.history','procurement.view','reports.view','reports.export','reports.finance','documents.view']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'delivery_rider','Delivery Rider','delivery_rider',ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view','deliveries.view','deliveries.manage']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 IF EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type='supplier') THEN
 UPDATE pharmacy_access_roles r SET permissions=ARRAY(SELECT p FROM unnest(r.permissions) p WHERE p NOT LIKE 'prescriptions.%'),updated_at=clock_timestamp() WHERE r.pharmacy_id=_pharmacy;
 END IF;
END $function$
;
CREATE OR REPLACE FUNCTION public.seed_business_access(_pharmacy uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_6d820829db16feab1ca0($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_a83fc8317e3bf49ccbc8(_buyer uuid, _supplier uuid, _side text, _body text, _request uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare previous public.wholesale_messages; result uuid; sender text;
begin
 if not afyadawa_private.business_chat_access(_buyer,_supplier,_side,true) then raise exception 'Business-wide procurement permission is required to send messages in this conversation' using errcode='42501'; end if;
 if _request is null or nullif(trim(_body),'') is null or length(_body)>2000 then raise exception 'Enter a message up to 2000 characters'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||_request::text,0));
 select * into previous from public.wholesale_messages where sender_id=auth.uid() and client_request=_request;
 if found then
  if previous.buyer_pharmacy_id<>_buyer or previous.supplier_id<>_supplier or previous.sender_side<>_side or previous.body<>trim(_body) then raise exception 'This message request changed. Start a new message'; end if;
  return previous.id;
 end if;
 select full_name into sender from public.profiles where id=auth.uid();
 insert into public.wholesale_messages(buyer_pharmacy_id,supplier_id,sender_side,sender_id,sender_name,body,client_request)
 values(_buyer,_supplier,_side,auth.uid(),coalesce(nullif(sender,''),'Business staff'),trim(_body),_request) returning id into result;
 return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.send_business_message(_buyer uuid, _supplier uuid, _side text, _body text, _request uuid) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_a83fc8317e3bf49ccbc8($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_64353304c92edff93a7c(_order uuid, _prices jsonb, _note text, _decline boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _o record; _it record; _price numeric;
BEGIN
 PERFORM public.require_business_permission((SELECT supplier_id FROM public.wholesale_orders WHERE id=_order),NULL,'procurement.manage',true);
  SELECT * INTO _o FROM wholesale_orders WHERE id = _order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF NOT public.can_write_pharmacy(_o.supplier_id, ARRAY['manager','inventory_manager']::user_role[]) THEN
    RAISE EXCEPTION 'Only the supplier can answer this request'; END IF;
  IF _o.status NOT IN ('quote_requested','quoted') THEN RAISE EXCEPTION 'This request is no longer open'; END IF;
  IF _decline THEN
    UPDATE wholesale_orders SET status='rejected', supplier_note=_note, reviewed_by=auth.uid(), reviewed_at=now() WHERE id=_order; RETURN;
  END IF;
  FOR _it IN SELECT * FROM wholesale_order_items WHERE order_id = _order LOOP
    _price := coalesce((SELECT (e->>'unit_price')::numeric FROM jsonb_array_elements(coalesce(_prices,'[]')) e WHERE e->>'item_id' = _it.id::text LIMIT 1), _it.unit_price);
    IF _price < 0 THEN RAISE EXCEPTION 'Price cannot be negative'; END IF;
    UPDATE wholesale_order_items SET unit_price = _price, total_price = _price * quantity WHERE id = _it.id;
  END LOOP;
  UPDATE wholesale_orders SET status='quoted', supplier_note=_note, reviewed_by=auth.uid(), reviewed_at=now(),
    total_amount = (SELECT coalesce(sum(total_price),0) FROM wholesale_order_items WHERE order_id=_order) WHERE id=_order;
END $function$
;
CREATE OR REPLACE FUNCTION public.send_wholesale_quote(_order uuid, _prices jsonb, _note text, _decline boolean DEFAULT false) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_64353304c92edff93a7c($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_e72fc124e4db39651a4a(_id uuid, _status text, _note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d public.business_documents;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM public.business_documents WHERE id=_id),(SELECT s.branch_id FROM sales s JOIN business_documents d ON d.source_sale_id=s.id WHERE d.id=_id AND d.pharmacy_id=s.pharmacy_id),'documents.edit',true);
  SELECT * INTO d FROM public.business_documents WHERE id = _id FOR UPDATE;
  IF d.id IS NULL THEN RAISE EXCEPTION 'Document not found'; END IF;
  IF NOT public.can_write_pharmacy(d.pharmacy_id, ARRAY['manager','pharmacist','cashier','accountant','inventory_manager']::public.user_role[]) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF _status NOT IN ('draft','issued','sent','paid','delivered','cancelled') THEN RAISE EXCEPTION 'Unknown status'; END IF;
  UPDATE public.business_documents SET status = _status, updated_at = now() WHERE id = _id;
  INSERT INTO public.business_document_events(document_id, actor_id, action, note) VALUES (_id, auth.uid(), 'status:' || _status, _note);
END $function$
;
CREATE OR REPLACE FUNCTION public.set_document_status(_id uuid, _status text, _note text DEFAULT NULL::text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_e72fc124e4db39651a4a($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_40e8ddffe7943a2351ae(_product uuid, _classification text, _multiplier numeric, _unit text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE p products;
BEGIN
 SELECT * INTO p FROM products WHERE id=_product FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Product not found'; END IF;
 PERFORM require_business_permission(p.pharmacy_id,NULL,'products.edit',true);
 UPDATE products SET report_classification=_classification,report_unit_multiplier=_multiplier,report_base_unit=nullif(trim(_unit),''),updated_at=now() WHERE id=_product;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(p.pharmacy_id,auth.uid(),'product_reporting_attributes_updated','products',p.id::text,jsonb_build_object('classification',_classification,'multiplier',_multiplier,'base_unit',_unit,'historical_rows_changed',false));
END $function$
;
CREATE OR REPLACE FUNCTION public.set_product_reporting_attributes(_product uuid, _classification text, _multiplier numeric, _unit text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_40e8ddffe7943a2351ae($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_122cb33d5b96783950d1(_pharmacy uuid, _membership uuid, _profile uuid, _branches uuid[], _organization boolean, _overrides jsonb, _active boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE m pharmacy_memberships; r pharmacy_access_roles; b uuid; owner boolean;
BEGIN
 owner:=public.is_platform_admin() OR public.is_pharmacy_owner(_pharmacy);
 IF NOT public.has_business_permission(_pharmacy,NULL,'staff.roles',true) THEN RAISE EXCEPTION 'Staff access management denied'; END IF;
 SELECT * INTO m FROM pharmacy_memberships WHERE id=_membership AND pharmacy_id=_pharmacy FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Membership not found'; END IF;
 IF m.user_id=auth.uid() AND NOT owner THEN RAISE EXCEPTION 'You cannot change your own access'; END IF;
 SELECT * INTO r FROM pharmacy_access_roles WHERE id=_profile AND pharmacy_id=_pharmacy;
 IF NOT FOUND THEN RAISE EXCEPTION 'Profile must belong to this business'; END IF;
 IF NOT owner AND EXISTS(SELECT 1 FROM unnest(r.permissions) p WHERE NOT public.has_business_permission(_pharmacy,NULL,p)) THEN RAISE EXCEPTION 'You cannot grant permissions you do not hold'; END IF;
 FOREACH b IN ARRAY coalesce(_branches,'{}') LOOP
  IF NOT coalesce(public.can_access_branch(_pharmacy,b),false) THEN RAISE EXCEPTION 'Branch delegation denied'; END IF;
 END LOOP;
 IF NOT owner THEN
 IF coalesce(cardinality(_branches),0)=0 AND NOT coalesce(public.can_access_branch(_pharmacy,NULL),false) THEN RAISE EXCEPTION 'All-branch delegation denied'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(coalesce(_overrides,'{}')) ov CROSS JOIN LATERAL jsonb_array_elements_text(ov.value) p WHERE NOT public.has_business_permission(_pharmacy,ov.key::uuid,p)) THEN RAISE EXCEPTION 'Cannot grant broader branch permissions'; END IF;
 END IF;
 UPDATE pharmacy_memberships SET access_role_id=_profile,role=r.legacy_role,branch_ids=coalesce(_branches,'{}'),branch_id=CASE WHEN cardinality(_branches)=1 THEN _branches[1] ELSE NULL END,organization_access=coalesce(_organization,false),branch_permissions=coalesce(_overrides,'{}'),is_active=_active,employment_status=CASE WHEN _active THEN 'active' ELSE 'inactive' END WHERE id=m.id;
END $function$
;
CREATE OR REPLACE FUNCTION public.set_staff_access(_pharmacy uuid, _membership uuid, _profile uuid, _branches uuid[], _organization boolean, _overrides jsonb, _active boolean) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_122cb33d5b96783950d1($1,$2,$3,$4,$5,$6,$7);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_ac9e3f9ef34d536962d2(_order uuid, _contact_name text, _contact_phone text, _address text, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare o public.wholesale_orders;
begin
 select * into o from public.wholesale_orders where id=_order for update;
 if not found then raise exception 'Order not found or inaccessible' using errcode='42501'; end if;
 perform public.require_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.manage',true);
 if not public.can_access_branch(o.buyer_pharmacy_id,o.branch_id) or not public.can_write_pharmacy(o.buyer_pharmacy_id,array['manager','inventory_manager']::public.user_role[]) then
  raise exception 'Receiving branch procurement access required' using errcode='42501';
 end if;
 if o.status not in ('quote_requested','payment_submitted') then raise exception 'This order was already reviewed'; end if;
 if nullif(trim(_contact_phone),'') is null or nullif(trim(_address),'') is null then raise exception 'Add a contact phone and delivery address'; end if;
 update public.wholesale_orders set contact_name=left(trim(_contact_name),120),contact_phone=left(trim(_contact_phone),40),delivery_address=left(trim(_address),300),delivery_note=left(nullif(trim(_note),''),500) where id=_order;
end $function$
;
CREATE OR REPLACE FUNCTION public.set_wholesale_order_delivery(_order uuid, _contact_name text, _contact_phone text, _address text, _note text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_ac9e3f9ef34d536962d2($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_c93a0a4a9ba39217fbb6(_source uuid, _buyer uuid, _enabled boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if not (public.is_pharmacy_owner(_source) or public.is_platform_admin()) then raise exception 'Only the source business owner can share its catalogue'; end if;
  perform public.require_business_permission(_source,null,'procurement.manage',true);
  if _source=_buyer or not exists(select 1 from public.pharmacies where id=_buyer and public.pharmacy_is_current(id)) then raise exception 'Choose another active business using its actual database ID'; end if;
  insert into public.business_stock_connections(source_id,buyer_id,granted_by,enabled) values(_source,_buyer,auth.uid(),_enabled)
    on conflict(source_id,buyer_id) do update set granted_by=auth.uid(),enabled=excluded.enabled,updated_at=now();
end $function$
;
CREATE OR REPLACE FUNCTION public.share_business_stock(_source uuid, _buyer uuid, _enabled boolean) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_c93a0a4a9ba39217fbb6($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_44af83f6cbcbdd22c2ee(_pharmacy uuid, _action text, _branch uuid DEFAULT NULL::uuid, _minutes integer DEFAULT NULL::integer, _to_user uuid DEFAULT NULL::uuid, _note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE uid uuid := auth.uid(); s public.employee_shifts; t timestamptz := now(); new_id uuid; mgr boolean;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,coalesce(_branch,(SELECT branch_id FROM employee_shifts WHERE user_id=auth.uid() AND pharmacy_id=_pharmacy AND ended_at IS NULL LIMIT 1),(SELECT id FROM branches WHERE pharmacy_id=_pharmacy AND can_access_branch(_pharmacy,id) ORDER BY is_main DESC,created_at LIMIT 1)),'shifts.view',true);

  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT public.user_belongs_to_pharmacy(_pharmacy) THEN RAISE EXCEPTION 'Not a member of this business'; END IF;
  IF NOT public.pharmacy_is_current(_pharmacy) THEN RAISE EXCEPTION 'Account is read-only until payment is confirmed'; END IF;
  mgr := public.is_pharmacy_owner(_pharmacy) OR public.has_pharmacy_role(_pharmacy, ARRAY['manager']::public.user_role[]);

  IF _action='start' THEN RAISE EXCEPTION 'Automatic start is disabled. Reload and use the manual Start Shift button.'; END IF;
  SELECT * INTO s FROM public.employee_shifts WHERE user_id = uid AND pharmacy_id = _pharmacy AND ended_at IS NULL FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'No open shift'; END IF;

  IF _action = 'break' THEN
    IF s.status = 'on_break' THEN RAISE EXCEPTION 'Already on break'; END IF;
    UPDATE public.employee_shifts SET status = 'on_break', break_started_at = t, updated_at = t WHERE id = s.id;
  ELSIF _action = 'resume' THEN
    IF s.status <> 'on_break' THEN RAISE EXCEPTION 'Not on break'; END IF;
    UPDATE public.employee_shifts SET status = 'active', break_seconds = break_seconds + EXTRACT(EPOCH FROM t - break_started_at)::int, break_started_at = NULL, updated_at = t WHERE id = s.id;
  ELSIF _action = 'extend' THEN
    IF COALESCE(_minutes, 0) <= 0 OR _minutes > 720 THEN RAISE EXCEPTION 'Extension must be 1–720 minutes'; END IF;
    PERFORM require_business_permission(_pharmacy,s.branch_id,'shifts.manage',true);
    UPDATE public.employee_shifts SET extended_minutes = extended_minutes + _minutes, updated_at = t WHERE id = s.id;
  ELSIF _action IN ('end', 'transfer') THEN
 RAISE EXCEPTION 'Use blind shift closing to declare all payment methods';
    IF _action = 'transfer' THEN
      IF _to_user IS NULL OR _to_user = uid THEN RAISE EXCEPTION 'Choose the incoming employee'; END IF;
      IF NOT EXISTS (SELECT 1 FROM public.pharmacy_memberships m WHERE m.pharmacy_id = _pharmacy AND m.user_id = _to_user AND COALESCE(m.is_active, true))
         AND NOT EXISTS (SELECT 1 FROM public.pharmacies p WHERE p.id = _pharmacy AND p.owner_id = _to_user) THEN
        RAISE EXCEPTION 'Incoming employee is not on this team'; END IF;
    END IF;
    UPDATE public.employee_shifts SET
      status = CASE WHEN _action = 'transfer' THEN 'transferred' ELSE 'ended' END,
      ended_at = t,
      break_seconds = break_seconds + CASE WHEN break_started_at IS NOT NULL THEN EXTRACT(EPOCH FROM t - break_started_at)::int ELSE 0 END,
      break_started_at = NULL, handover_to = CASE WHEN _action = 'transfer' THEN _to_user END, note = COALESCE(_note, note), updated_at = t
    WHERE id = s.id;
    IF _action = 'transfer' THEN
      PERFORM public.notify_user(_to_user, _pharmacy, 'info', 'Shift handed over to you', 'Start your shift to accept the handover.', NULL);
    END IF;
  ELSE RAISE EXCEPTION 'Unknown shift action'; END IF;

  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, minutes, target_user, note) VALUES (s.id, _pharmacy, uid, _action, _minutes, _to_user, _note);
  RETURN s.id;
END $function$
;
CREATE OR REPLACE FUNCTION public.shift_action(_pharmacy uuid, _action text, _branch uuid DEFAULT NULL::uuid, _minutes integer DEFAULT NULL::integer, _to_user uuid DEFAULT NULL::uuid, _note text DEFAULT NULL::text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_44af83f6cbcbdd22c2ee($1,$2,$3,$4,$5,$6);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_caf2a2f1239431ebf42d(_shift uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN RETURN shift_summary(_shift); END $function$
;
CREATE OR REPLACE FUNCTION public.shift_close_summary(_shift uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_caf2a2f1239431ebf42d($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_1134acb532a01afb004f(_pharmacy uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF auth.uid() IS NULL OR NOT user_belongs_to_pharmacy(_pharmacy) THEN RAISE EXCEPTION 'Business access denied'; END IF;
 IF NOT pharmacy_is_current(_pharmacy) THEN RETURN; END IF; UPDATE employee_shifts SET last_activity_at=now() WHERE pharmacy_id=_pharmacy AND user_id=auth.uid() AND ended_at IS NULL
 AND (last_activity_at IS NULL OR last_activity_at<now()-interval '1 minute');
END $function$
;
CREATE OR REPLACE FUNCTION public.shift_heartbeat(_pharmacy uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_1134acb532a01afb004f($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_246fe98844316ac70c1f()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 RETURN public.get_shift_start_delivery_config()->>'vapid_public';
END $function$
;
CREATE OR REPLACE FUNCTION public.shift_push_public_key() RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer text;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_246fe98844316ac70c1f();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_ea31419d8a8f13f280c1()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s employee_shifts;
DECLARE rules jsonb;
DECLARE stage text;
DECLARE worked numeric;
DECLARE owner_id uuid;
DECLARE r public.shift_schedule_reminders;
DECLARE o public.shift_schedule_occurrences;
DECLARE delivered uuid;
BEGIN
 FOR s IN SELECT * FROM employee_shifts WHERE ended_at IS NULL FOR UPDATE SKIP LOCKED LOOP
  SELECT p.settings->'shifts',p.owner_id INTO rules,owner_id FROM pharmacies p WHERE p.id=s.pharmacy_id;
  worked:=extract(epoch from(now()-s.started_at))-s.break_seconds-CASE WHEN s.break_started_at IS NULL THEN 0 ELSE extract(epoch from(now()-s.break_started_at)) END;
  stage:=CASE WHEN now()-s.started_at>make_interval(hours=>coalesce((rules->>'forgotten_hours')::int,24)) THEN 'requires_review'
   WHEN worked>=(s.scheduled_minutes+s.extended_minutes+coalesce((rules->>'manager_review_minutes')::int,120))*60 THEN 'manager_review'
   WHEN worked>=(s.scheduled_minutes+s.extended_minutes+coalesce((rules->>'overtime_minutes')::int,60))*60 THEN 'overtime'
   WHEN worked>=(s.scheduled_minutes+s.extended_minutes)*60 THEN 'planned_complete' END;
  IF stage IS NOT NULL AND NOT EXISTS(SELECT 1 FROM shift_events e WHERE e.shift_id=s.id AND e.action='reminder' AND e.note=stage) THEN
   INSERT INTO shift_events(shift_id,pharmacy_id,actor_id,action,note) VALUES(s.id,s.pharmacy_id,s.user_id,'reminder',stage);
   PERFORM notify_user(s.user_id,s.pharmacy_id,'warning','Shift '||replace(stage,'_',' '),'Your shift stays open. End it or request an extension when appropriate.',NULL);
   IF stage IN ('manager_review','requires_review') THEN PERFORM notify_user(owner_id,s.pharmacy_id,'warning','Shift requires review','Review shift '||s.id||'. No recorded hours have been changed.',NULL); END IF;
  END IF;
 END LOOP;

 FOR r IN
  SELECT pending.* FROM public.shift_schedule_reminders pending
  WHERE pending.status = 'pending' AND pending.remind_at <= now()
  ORDER BY pending.remind_at
  FOR UPDATE OF pending SKIP LOCKED
 LOOP
  SELECT * INTO o FROM public.shift_schedule_occurrences WHERE id = r.occurrence_id;
  IF o.id IS NULL OR o.status <> 'working' OR o.starts_at <= now() OR NOT EXISTS (
    SELECT 1 FROM public.pharmacy_memberships m
    WHERE m.pharmacy_id = o.pharmacy_id AND m.user_id = o.user_id AND m.is_active
      AND coalesce(m.employment_status, 'active') <> 'inactive'
      AND CASE WHEN coalesce(cardinality(m.branch_ids), 0) > 0 THEN o.branch_id = ANY(m.branch_ids)
        WHEN m.branch_id IS NOT NULL THEN o.branch_id = m.branch_id ELSE true END
  ) THEN
    UPDATE public.shift_schedule_reminders SET status = 'cancelled', cancelled_at = now() WHERE id = r.id;
  ELSE
    INSERT INTO public.notifications(user_id, pharmacy_id, kind, title, body, link)
    VALUES(o.user_id, o.pharmacy_id, 'info', 'Upcoming shift',
      'Your ' || coalesce(o.shift_label || ' ', '') || 'shift starts at ' || to_char(o.starts_at AT TIME ZONE o.timezone, 'Dy DD Mon YYYY HH24:MI') || ' (' || o.timezone || ').',
      '/pharmacy?id=' || o.pharmacy_id::text || '#shifts/schedule')
    RETURNING id INTO delivered;
    UPDATE public.shift_schedule_reminders SET status = 'sent', sent_at = now(), notification_id = delivered WHERE id = r.id;
  END IF;
 END LOOP;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.shift_reminders() RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_ea31419d8a8f13f280c1();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_1c2f37f94492afe81c5d(_shift uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s employee_shifts; ending timestamptz;
BEGIN
 SELECT * INTO s FROM employee_shifts WHERE id=_shift;
 IF s.id IS NULL OR auth.uid() IS NULL THEN RAISE EXCEPTION 'Shift access denied'; END IF;
 PERFORM shift_summary(_shift); -- Reuse the existing authoritative permission checks.
 ending:=coalesce(s.ended_at,now());
 RETURN jsonb_build_object(
 'sales',(SELECT count(*) FROM sales WHERE shift_id=s.id AND pharmacy_id=s.pharmacy_id),
 'revenue',(SELECT coalesce(sum(total),0) FROM sales WHERE shift_id=s.id AND pharmacy_id=s.pharmacy_id),
 'rx',(SELECT count(*) FROM prescriptions WHERE pharmacy_id=s.pharmacy_id AND dispensed_by=s.user_id AND dispensed_at>=s.started_at AND dispensed_at<=ending AND branch_id IS NOT DISTINCT FROM s.branch_id),
 'stock',(SELECT count(*) FROM stock_movements WHERE pharmacy_id=s.pharmacy_id AND created_by=s.user_id AND created_at>=s.started_at AND created_at<=ending AND (s.branch_id IS NULL OR batch_id IN (SELECT id FROM inventory_batches WHERE branch_id=s.branch_id))),
 'unlinkedSales',EXISTS(SELECT 1 FROM sales WHERE pharmacy_id=s.pharmacy_id AND cashier_id=s.user_id AND branch_id IS NOT DISTINCT FROM s.branch_id AND created_at>=s.started_at AND created_at<=ending AND shift_id IS DISTINCT FROM s.id));
END $function$
;
CREATE OR REPLACE FUNCTION public.shift_report_activity(_shift uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_1c2f37f94492afe81c5d($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_e33b3e60e077e48a99f9(_pharmacy uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT jsonb_build_object('timezone','Africa/Dar_es_Salaam','turnover_time','00:00','overtime_minutes',60,'manager_review_minutes',120,
 'forgotten_hours',24,'inactivity_minutes',30,'closing_reminder_minutes',30,'days',jsonb_build_array(0,1,2,3,4,5,6),
 'open','08:00','close','20:00','always_open',false,'branches','{}'::jsonb)
 || coalesce((SELECT settings->'shifts' FROM pharmacies WHERE id=_pharmacy),'{}'::jsonb)
 || jsonb_build_object('operating_configured',EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND ((settings->'shifts') ? 'weekly' OR (settings->'shifts') ? 'open')))
 || CASE WHEN coalesce((SELECT (settings->'shifts'->>'centralized_hours')::boolean FROM pharmacies WHERE id=_pharmacy),false) THEN jsonb_build_object('branches','{}'::jsonb) ELSE '{}'::jsonb END
 WHERE user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()
$function$
;
CREATE OR REPLACE FUNCTION public.shift_rules(_pharmacy uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_e33b3e60e077e48a99f9($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_b79c60b124a564dbad0a(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE result jsonb; cleaned jsonb; row jsonb;
BEGIN
 result:=afyadawa_private.attendance_snapshot_base(_pharmacy,_branch);
 SELECT coalesce(jsonb_agg(CASE WHEN can_reconcile_shift(_pharmacy,(s->>'branch_id')::uuid) THEN s ELSE
 jsonb_build_object('id',s->'id','pharmacy_id',s->'pharmacy_id','branch_id',s->'branch_id','user_id',s->'user_id',
 'status',s->'status','started_at',s->'started_at','ended_at',s->'ended_at','scheduled_minutes',s->'scheduled_minutes','extended_minutes',s->'extended_minutes',
 'break_seconds',s->'break_seconds','break_started_at',s->'break_started_at','handover_to',s->'handover_to','handover_from_shift',s->'handover_from_shift','accepted_at',s->'accepted_at',
 'shift_number',s->'shift_number','drawer_label',s->'drawer_label','employee_name',s->'employee_name','employee_role',s->'employee_role','branch_name',s->'branch_name','handover_name',s->'handover_name',
 'last_activity_at',s->'last_activity_at','requires_review',false,'daily_sales','[]'::jsonb,'events','[]'::jsonb) END),'[]'::jsonb)
 INTO cleaned FROM jsonb_array_elements(result->'shifts') s;
 RETURN result||jsonb_build_object('shifts',cleaned,'can_reconcile',can_reconcile_shift(_pharmacy,_branch));
END $function$
;
CREATE OR REPLACE FUNCTION public.shift_snapshot(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_b79c60b124a564dbad0a($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_7a2e7b71f96fcbba9669(_id uuid, _token uuid)
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT EXISTS(SELECT 1 FROM public.shift_start_deliveries d JOIN public.shift_schedule_reminders r ON r.id=d.reminder_id
 JOIN public.shift_schedule_occurrences o ON o.id=r.occurrence_id JOIN public.shift_schedules s ON s.id=o.schedule_id JOIN public.branches b ON b.id=o.branch_id
 WHERE d.id=_id AND d.lease_token=_token AND d.status='sending' AND d.lease_until>now() AND r.status<>'cancelled'
 AND o.status='working' AND o.deleted_at IS NULL AND s.status='active' AND b.is_active AND o.starts_at>now()
 AND r.user_id=o.user_id AND r.reminder_key IN ('upcoming-60-v'||o.revision,'upcoming-30-v'||o.revision) AND r.remind_at>now()-interval '5 minutes'
 AND EXISTS(SELECT 1 FROM public.pharmacy_memberships m WHERE m.pharmacy_id=o.pharmacy_id AND m.user_id=o.user_id AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive'
 AND CASE WHEN coalesce(cardinality(m.branch_ids),0)>0 THEN o.branch_id=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN m.branch_id=o.branch_id ELSE true END))
$function$
;
CREATE OR REPLACE FUNCTION public.shift_start_delivery_is_current(_id uuid, _token uuid) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_7a2e7b71f96fcbba9669($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_1a521c7a1456ca777de7(_shift uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s employee_shifts;
BEGIN SELECT * INTO s FROM employee_shifts WHERE id=_shift;
 IF NOT coalesce(can_reconcile_shift(s.pharmacy_id,s.branch_id),false) THEN RAISE EXCEPTION 'Management reconciliation access required'; END IF;
 RETURN afyadawa_private.recorded_shift_summary(_shift); END $function$
;
CREATE OR REPLACE FUNCTION public.shift_summary(_shift uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_1a521c7a1456ca777de7($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_d2b709d845da0ee7ee3b(_shift uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s employee_shifts; rules jsonb; worked numeric; elapsed numeric; approved numeric; overtime numeric; needs_review boolean;
BEGIN
 SELECT * INTO s FROM employee_shifts WHERE id=_shift;
 IF s.id IS NULL THEN RAISE EXCEPTION 'Shift not found'; END IF;
 IF auth.uid() IS NULL OR NOT user_belongs_to_pharmacy(s.pharmacy_id) OR NOT (s.user_id=auth.uid() OR can_reconcile_shift(s.pharmacy_id,s.branch_id)) THEN RAISE EXCEPTION 'Shift access denied'; END IF;
 rules:=shift_rules(s.pharmacy_id);
 elapsed:=greatest(0,extract(epoch from(coalesce(s.ended_at,now())-s.started_at)));
 worked:=greatest(0,floor(elapsed-s.break_seconds-CASE WHEN s.break_started_at IS NULL THEN 0 ELSE extract(epoch from(coalesce(s.ended_at,now())-s.break_started_at)) END));
 approved:=least(greatest(0,worked-s.scheduled_minutes*60),s.extended_minutes*60);
 overtime:=greatest(0,worked-(s.scheduled_minutes+s.extended_minutes)*60);
 needs_review:=NOT EXISTS(SELECT 1 FROM profiles WHERE id=s.user_id AND nullif(trim(full_name),'') IS NOT NULL)
 OR coalesce(s.review_status,'none') IN ('pending','flagged','explanation_requested') OR (coalesce(s.review_status,'none')<>'approved' AND (elapsed>(rules->>'forgotten_hours')::int*3600 OR overtime>=(rules->>'manager_review_minutes')::int*60));
 RETURN jsonb_build_object('server_time',now(),'elapsed_seconds',elapsed,'worked_seconds',worked,'approved_overtime_seconds',approved,'unapproved_overtime_seconds',overtime,
 'requires_review',needs_review,'confirmed_seconds',CASE WHEN s.ended_at IS NOT NULL AND NOT needs_review THEN worked ELSE 0 END,
 'provisional_seconds',CASE WHEN s.ended_at IS NULL AND NOT needs_review THEN worked ELSE 0 END,'review_seconds',CASE WHEN needs_review THEN worked ELSE 0 END);
END $function$
;
CREATE OR REPLACE FUNCTION public.shift_time_metrics(_shift uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_d2b709d845da0ee7ee3b($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_01bbf1121a41621c3595(_pharmacy uuid)
 RETURNS SETOF audit_logs
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF NOT public.has_business_permission(_pharmacy,NULL,'staff.history') THEN RAISE EXCEPTION 'Access history denied'; END IF;
 RETURN QUERY SELECT * FROM audit_logs WHERE pharmacy_id=_pharmacy AND entity IN ('pharmacy_memberships','pharmacy_access_roles') ORDER BY created_at DESC LIMIT 200;
END $function$
;
CREATE OR REPLACE FUNCTION public.staff_access_history(_pharmacy uuid) RETURNS SETOF audit_logs
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_01bbf1121a41621c3595($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_fac207dfa0847536a107(_pharmacy uuid, _branch uuid, _minutes integer, _opening_cash numeric, _drawer text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE policy jsonb;
BEGIN
 PERFORM require_business_permission(_pharmacy,_branch,'shifts.view',true);
 policy:=afyadawa_private.operation_policy(_pharmacy,auth.uid(),_branch);
 IF coalesce((policy->>'require_opening_cash')::boolean,true) AND _opening_cash IS NULL THEN RAISE EXCEPTION 'Count and declare opening cash'; END IF;
 RETURN afyadawa_private.start_shift(_pharmacy,_branch,_minutes,coalesce(_opening_cash,0),_drawer);
END $function$
;
CREATE OR REPLACE FUNCTION public.start_shift(_pharmacy uuid, _branch uuid, _minutes integer, _opening_cash numeric, _drawer text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_fac207dfa0847536a107($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_d4203c4d47ef6dc801f5(_buyer uuid, _branch uuid)
 RETURNS TABLE(product_id uuid, supplier_id uuid, supplier_name text, supplier_city text, name text, generic_name text, dosage_form text, strength text, unit_price numeric, image_url text, is_prescription_required boolean, stock bigint, unit_of_measurement text, packaging text, buyer_stock jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Africa/Dar_es_Salaam'
AS $function$
begin
  perform public.require_business_permission(_buyer,_branch,'procurement.view',false);
  perform public.require_business_permission(_buyer,_branch,'prices.buying',false);
  if not public.can_access_branch(_buyer,_branch) then raise exception 'Receiving branch access required'; end if;
  return query select p.id,s.id,s.name,s.city,p.name,p.generic_name,p.dosage_form,p.strength,p.selling_price,p.image_url,
    coalesce(p.is_prescription_required,false),coalesce((select sum(public.transfer_available_qty(p.id,b.id,null)) from public.branches b where b.pharmacy_id=s.id and b.is_active),0)::bigint,p.unit_of_measurement,p.packaging,
    (select case when count(*)=1 then (jsonb_agg(jsonb_build_object('product_id',bp.id,'available',public.transfer_available_qty(bp.id,_branch,null),'minimum',nullif(bp.min_stock_level,0),
      'incoming',coalesce((select sum(i.quantity) from public.wholesale_order_items i join public.wholesale_orders o on o.id=i.order_id where o.buyer_pharmacy_id=_buyer and o.branch_id=_branch and i.supplier_product_id=p.id and o.status in ('confirmed','preparing','dispatched','in_transit','delivered')),0)+
      coalesce((select sum(case when t.status='approved' then ti.approved_qty else ti.dispatched_qty end) from public.stock_transfer_items ti join public.stock_transfers t on t.id=ti.transfer_id where t.to_branch_id=_branch and t.pharmacy_id=_buyer and ti.product_id=bp.id and t.status in ('approved','in_transit')),0))) -> 0) else null end
      from public.products bp where bp.pharmacy_id=_buyer and bp.is_active and lower(bp.name)=lower(p.name)
        and lower(coalesce(bp.strength,''))=lower(coalesce(p.strength,'')) and lower(coalesce(bp.dosage_form,''))=lower(coalesce(p.dosage_form,''))
        and nullif(trim(p.unit_of_measurement),'') is not null and lower(bp.unit_of_measurement)=lower(p.unit_of_measurement)
        and lower(coalesce(bp.packaging,''))=lower(coalesce(p.packaging,'')))
    from public.products p join public.pharmacies s on s.id=p.pharmacy_id
    where s.id<>_buyer and public.pharmacy_is_current(s.id) and p.is_active
      and (s.business_type='supplier' or exists(select 1 from public.business_stock_connections c where c.source_id=s.id and c.buyer_id=_buyer and c.enabled))
    order by s.name,p.name;
end $function$
;
CREATE OR REPLACE FUNCTION public.stock_order_catalogue(_buyer uuid, _branch uuid) RETURNS TABLE(product_id uuid, supplier_id uuid, supplier_name text, supplier_city text, name text, generic_name text, dosage_form text, strength text, unit_price numeric, image_url text, is_prescription_required boolean, stock bigint, unit_of_measurement text, packaging text, buyer_stock jsonb)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_d4203c4d47ef6dc801f5($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_f13db191d3230df402fc(_pharmacy uuid, _to_branch uuid, _from_branch uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Africa/Dar_es_Salaam'
AS $function$
declare result jsonb;
begin
  perform public.require_business_permission(_pharmacy,_to_branch,'inventory.transfer',false);
  if not public.can_access_branch(_pharmacy,_to_branch)
    or not exists(select 1 from public.branches where id=_to_branch and pharmacy_id=_pharmacy and is_active)
    then raise exception 'An authorized receiving branch is required'; end if;
  if _from_branch is not null and (_from_branch=_to_branch
    or not public.can_access_branch(_pharmacy,_from_branch)
    or not exists(select 1 from public.branches where id=_from_branch and pharmacy_id=_pharmacy and is_active))
    then raise exception 'Select a different authorized source branch in this business'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'product_id',p.id,'name',p.name,'generic_name',coalesce(p.generic_name,''),
    'strength',coalesce(p.strength,''),'dosage_form',coalesce(p.dosage_form,''),
    'sku',coalesce(p.sku,''),'barcode',coalesce(p.barcode,''),
    'unit_of_measurement',coalesce(p.unit_of_measurement,''),'packaging',coalesce(p.packaging,''),
    'on_hand',coalesce((select sum(b.quantity) from public.inventory_batches b where b.product_id=p.id and b.branch_id=_to_branch and b.pharmacy_id=_pharmacy and b.quantity>0 and b.expiry_date>=current_date),0),
    'reserved',greatest(0,coalesce((select sum(b.quantity) from public.inventory_batches b where b.product_id=p.id and b.branch_id=_to_branch and b.pharmacy_id=_pharmacy and b.quantity>0 and b.expiry_date>=current_date),0)-public.transfer_available_qty(p.id,_to_branch,null)),
    'pending_customer_orders',case when public.can_access_branch(_pharmacy,null) then coalesce((select sum(i.quantity) from public.wholesale_order_items i join public.wholesale_orders o on o.id=i.order_id where i.supplier_product_id=p.id and o.supplier_id=_pharmacy and o.status in ('quote_requested','quoted','payment_submitted')),0) end,
    'available',public.transfer_available_qty(p.id,_to_branch,null),
    'minimum',nullif(p.min_stock_level,0),
    'incoming',coalesce((select sum(case when t.status='approved' then i.approved_qty else i.dispatched_qty end)
      from public.stock_transfer_items i join public.stock_transfers t on t.id=i.transfer_id
      where i.product_id=p.id and t.pharmacy_id=_pharmacy and t.to_branch_id=_to_branch
        and t.status in ('approved','in_transit')),0),
    'source_available',case when _from_branch is not null then public.transfer_available_qty(p.id,_from_branch,null) end
  ) order by p.name,p.id),'[]'::jsonb) into result
  from public.products p where p.pharmacy_id=_pharmacy and p.is_active;
  return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.stock_request_catalogue(_pharmacy uuid, _to_branch uuid, _from_branch uuid DEFAULT NULL::uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_f13db191d3230df402fc($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_26e7f8ac52147eda5a62(_shift uuid, _cash numeric, _mobile numeric, _card numeric, _bank numeric, _notes text, _request uuid, _to uuid DEFAULT NULL::uuid, _handover_cash numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s employee_shifts; d shift_declarations; fingerprint jsonb; v numeric; t timestamptz; totals jsonb; exceptions jsonb:='[]';
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 SELECT * INTO s FROM employee_shifts WHERE id=_shift AND user_id=auth.uid() FOR UPDATE;
 IF s.id IS NULL OR NOT user_belongs_to_pharmacy(s.pharmacy_id) OR (s.branch_id IS NOT NULL AND NOT can_access_branch(s.pharmacy_id,s.branch_id)) THEN RAISE EXCEPTION 'Own assigned shift required'; END IF;
 PERFORM require_business_permission(s.pharmacy_id,s.branch_id,'shifts.view',true);
 IF _request IS NULL OR _notes IS NULL OR length(_notes)>5000 THEN RAISE EXCEPTION 'Submission identity and valid notes required'; END IF;
 FOREACH v IN ARRAY ARRAY[_cash,_mobile,_card,_bank] LOOP
 IF v IS NULL OR v::text IN ('NaN','Infinity','-Infinity') OR v<0 OR v>9999999999999999.99 OR v<>round(v,2) THEN RAISE EXCEPTION 'Enter nonnegative amounts with at most two decimal places for every payment method'; END IF;
 END LOOP;
 fingerprint:=jsonb_build_array(_cash,_mobile,_card,_bank,_notes,_to,_handover_cash);
 SELECT * INTO d FROM shift_declarations WHERE shift_id=s.id;
 IF d.id IS NOT NULL THEN
 IF d.request_id IS DISTINCT FROM _request OR d.request IS DISTINCT FROM fingerprint THEN RAISE EXCEPTION 'This shift already has a locked declaration'; END IF;
 RETURN jsonb_build_object('id',d.id,'shift_id',s.id,'submitted_at',d.submitted_at,'status','closed'); END IF;
 IF s.ended_at IS NOT NULL THEN RAISE EXCEPTION 'This shift is already closed'; END IF;
 IF _to IS NOT NULL THEN
 IF _to=auth.uid() OR NOT EXISTS(SELECT 1 FROM pharmacy_memberships m WHERE m.pharmacy_id=s.pharmacy_id AND m.user_id=_to AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive'
 AND CASE WHEN cardinality(m.branch_ids)>0 THEN s.branch_id=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN m.branch_id=s.branch_id ELSE true END) AND NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=s.pharmacy_id AND owner_id=_to) THEN RAISE EXCEPTION 'Choose an assigned incoming employee'; END IF;
 IF _handover_cash IS NULL OR _handover_cash::text IN ('NaN','Infinity','-Infinity') OR _handover_cash<0 OR _handover_cash>_cash OR _handover_cash<>round(_handover_cash,2) THEN RAISE EXCEPTION 'Enter the physical cash handed over, no greater than cash counted'; END IF;
 END IF;
 totals:=afyadawa_private.recorded_shift_summary(s.id);
 IF (totals->>'other')::numeric<>0 THEN exceptions:=exceptions||jsonb_build_array('Unclassified payment method requires review'); END IF;
 IF EXISTS(SELECT 1 FROM sales WHERE pharmacy_id=s.pharmacy_id AND cashier_id=s.user_id AND branch_id IS NOT DISTINCT FROM s.branch_id AND created_at>=s.started_at AND shift_id IS DISTINCT FROM s.id) THEN exceptions:=exceptions||jsonb_build_array('Unlinked sales require review'); END IF;
 t:=clock_timestamp();
 INSERT INTO shift_declarations(shift_id,pharmacy_id,branch_id,user_id,cash,mobile,card,bank,notes,submitted_at,request_id,request)
 VALUES(s.id,s.pharmacy_id,s.branch_id,auth.uid(),_cash,_mobile,_card,_bank,_notes,t,_request,fingerprint) RETURNING * INTO d;
 INSERT INTO shift_reconciliations(shift_id,pharmacy_id,branch_id,recorded,exceptions,closed_at) VALUES(s.id,s.pharmacy_id,s.branch_id,totals,exceptions,t);
 UPDATE employee_shifts SET status=CASE WHEN _to IS NULL THEN 'ended' ELSE 'transferred' END,ended_at=t,
 break_seconds=break_seconds+CASE WHEN break_started_at IS NULL THEN 0 ELSE greatest(0,extract(epoch FROM t-break_started_at))::int END,break_started_at=NULL,
 expected_cash=(totals->>'expected_cash')::numeric,counted_cash=_cash,cash_difference=_cash-(totals->>'expected_cash')::numeric,
 close_note=_notes,sales_summary=totals,handover_to=_to,handover_cash=coalesce(_handover_cash,0),handover_notes=jsonb_build_object('note',_notes),review_status='pending',updated_at=t WHERE id=s.id;
 INSERT INTO shift_reconciliation_audit(shift_id,pharmacy_id,branch_id,actor_id,action,details) VALUES(s.id,s.pharmacy_id,s.branch_id,auth.uid(),'declared',jsonb_build_object('declaration_id',d.id));
 INSERT INTO shift_events(shift_id,pharmacy_id,actor_id,action,note) VALUES(s.id,s.pharmacy_id,auth.uid(),CASE WHEN _to IS NULL THEN 'end' ELSE 'transfer' END,'Blind declaration submitted');
 PERFORM notify_user(p.owner_id,s.pharmacy_id,'info','Shift declaration ready for review','A locked declaration is awaiting management review.','/pharmacy?id='||s.pharmacy_id::text||'#shifts/'||s.id::text) FROM pharmacies p WHERE p.id=s.pharmacy_id;
 IF _to IS NOT NULL THEN PERFORM notify_user(_to,s.pharmacy_id,'info','Pending shift handover','Count the physical cash received to accept your handover.',NULL); END IF;
 RETURN jsonb_build_object('id',d.id,'shift_id',s.id,'submitted_at',d.submitted_at,'status','closed');
END $function$
;
CREATE OR REPLACE FUNCTION public.submit_blind_shift_close(_shift uuid, _cash numeric, _mobile numeric, _card numeric, _bank numeric, _notes text, _request uuid, _to uuid DEFAULT NULL::uuid, _handover_cash numeric DEFAULT NULL::numeric) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_26e7f8ac52147eda5a62($1,$2,$3,$4,$5,$6,$7,$8,$9);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_aeebcf25fc3b2f2579c5(_buyer uuid, _supplier uuid, _branch uuid, _items jsonb, _mode text, _method text, _reference text, _receipt_path text, _contact jsonb, _request uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare result uuid; previous afyadawa_private.marketplace_order_requests; fingerprint text;
begin
 perform public.require_business_permission(_buyer,_branch,'procurement.manage',true);
 if not public.can_access_branch(_buyer,_branch) or not public.can_write_pharmacy(_buyer,array['manager','inventory_manager']::public.user_role[]) then raise exception 'Receiving branch procurement access required' using errcode='42501'; end if;
 if _request is null or _mode is null or _mode not in ('pay','quote') or jsonb_typeof(_contact) is distinct from 'object' then raise exception 'Check the order type and delivery details'; end if;
 if nullif(trim(_contact->>'phone'),'') is null or nullif(trim(_contact->>'address'),'') is null then raise exception 'Add a contact phone and delivery address'; end if;
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(_supplier,_branch,_items,_mode,_method,_reference,_receipt_path,_contact)::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(_buyer::text||auth.uid()::text||_request::text,0));
 select * into previous from afyadawa_private.marketplace_order_requests where buyer_id=_buyer and actor_id=auth.uid() and request_id=_request;
 if found then
  if previous.fingerprint<>fingerprint then raise exception 'This order request changed after submission. Open a new checkout.'; end if;
  return previous.order_id;
 end if;
 if coalesce(_receipt_path,'')<>'' and (split_part(_receipt_path,'/',1)<>auth.uid()::text or not exists(select 1 from storage.objects where bucket_id='payment-receipts' and name=_receipt_path)) then raise exception 'Invalid receipt'; end if;
 if _mode='quote' then result:=public.request_wholesale_quote(_buyer,_supplier,_branch,_items,_contact->>'note');
 else result:=public.place_wholesale_order(_buyer,_supplier,_branch,_items,_method,_reference,nullif(_receipt_path,'')); end if;
 perform public.set_wholesale_order_delivery(result,_contact->>'name',_contact->>'phone',_contact->>'address',_contact->>'note');
 insert into afyadawa_private.marketplace_order_requests(buyer_id,actor_id,request_id,fingerprint,order_id) values(_buyer,auth.uid(),_request,fingerprint,result);
 return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.submit_marketplace_order(_buyer uuid, _supplier uuid, _branch uuid, _items jsonb, _mode text, _method text, _reference text, _receipt_path text, _contact jsonb, _request uuid) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_aeebcf25fc3b2f2579c5($1,$2,$3,$4,$5,$6,$7,$8,$9,$10);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_e8843e1b1b90c845321c(_payload jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_id uuid;
BEGIN
  -- create_registration always writes status 'pending'; allow that write past the guard.
  PERFORM set_config('app.registration_write', 'on', true);
  v_id := public.create_registration(auth.uid(), _payload);
  PERFORM set_config('app.registration_write', 'off', true);
  RETURN v_id;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.submit_registration(_payload jsonb) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_e8843e1b1b90c845321c($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_fc8d9194fe790225163f(_buyer uuid, _supplier uuid, _branch uuid, _items jsonb, _note text, _target uuid, _revision integer, _key uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE o wholesale_orders; prior restock_order_requests; payload jsonb; item jsonb; p products; qty integer; existing wholesale_order_items; order_id uuid; recipient record;
BEGIN
 PERFORM require_business_permission(_buyer,_branch,'procurement.manage',true);
 PERFORM require_business_permission(_buyer,_branch,'procurement.view',false);
 PERFORM require_business_permission(_buyer,_branch,'prices.buying',false);
 IF auth.uid() IS NULL OR _key IS NULL OR _branch IS NULL THEN RAISE EXCEPTION 'Sign in and choose a receiving branch'; END IF;
 IF NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_buyer AND is_active) OR NOT can_access_branch(_buyer,_branch) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
 IF jsonb_typeof(_items) IS DISTINCT FROM 'array' OR jsonb_array_length(_items) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Choose 1 to 500 products'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(_items) i WHERE jsonb_typeof(i)<>'object' OR i-ARRAY['product_id','quantity','unit_price']<>'{}' OR coalesce(i->>'quantity','') !~ '^[1-9][0-9]{0,5}$' OR coalesce(i->>'unit_price','') !~ '^[0-9]+([.][0-9]{1,2})?$' OR try_uuid(i->>'product_id') IS NULL) THEN RAISE EXCEPTION 'Invalid product, quantity or price'; END IF;
 IF (SELECT count(DISTINCT i->>'product_id') FROM jsonb_array_elements(_items) i)<>jsonb_array_length(_items) THEN RAISE EXCEPTION 'Combine repeated products before submitting'; END IF;
 payload:=jsonb_build_object('buyer',_buyer,'supplier',_supplier,'branch',_branch,'items',_items,'note',_note,'target',_target,'revision',_revision);
 PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text||_key::text,0));
 SELECT * INTO prior FROM restock_order_requests WHERE user_id=auth.uid() AND request_key=_key;
 IF FOUND THEN
  IF prior.payload<>payload THEN RAISE EXCEPTION 'Request changed; use a new request key'; END IF;
  RETURN prior.order_id;
 END IF;
 IF _buyer=_supplier OR NOT EXISTS(SELECT 1 FROM pharmacies s WHERE s.id=_supplier AND pharmacy_is_current(s.id) AND (s.business_type='supplier' OR EXISTS(SELECT 1 FROM public.business_stock_connections c WHERE c.source_id=s.id AND c.buyer_id=_buyer AND c.enabled))) THEN RAISE EXCEPTION 'Source unavailable or catalogue access has been revoked'; END IF;
 IF _target IS NOT NULL THEN
  SELECT * INTO o FROM wholesale_orders WHERE id=_target FOR UPDATE;
  IF o.id IS NULL OR o.buyer_pharmacy_id<>_buyer OR o.supplier_id<>_supplier OR o.branch_id IS DISTINCT FROM _branch OR o.status<>'quote_requested' THEN RAISE EXCEPTION 'Only an unquoted order for this supplier and branch can be extended'; END IF;
  IF o.revision IS DISTINCT FROM _revision THEN RAISE EXCEPTION 'Order changed. Reload it before adding quantities'; END IF;
 END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(_items) ORDER BY value->>'product_id' LOOP
  SELECT * INTO p FROM products WHERE id=try_uuid(item->>'product_id') AND pharmacy_id=_supplier AND is_active IS NOT FALSE FOR SHARE;
  IF NOT FOUND OR p.selling_price IS NULL OR p.selling_price<0 OR p.selling_price<>(item->>'unit_price')::numeric THEN RAISE EXCEPTION 'Supplier price or product changed. Refresh the catalogue and review'; END IF;
 END LOOP;
 IF _target IS NULL THEN
  order_id:=request_wholesale_quote(_buyer,_supplier,_branch,_items,left(_note,500));
 ELSE
  order_id:=o.id;
  FOR item IN SELECT value FROM jsonb_array_elements(_items) LOOP
   SELECT * INTO p FROM products WHERE id=try_uuid(item->>'product_id');
   qty:=(item->>'quantity')::integer;
   SELECT * INTO existing FROM wholesale_order_items WHERE wholesale_order_items.order_id=o.id AND supplier_product_id=p.id FOR UPDATE;
   IF FOUND THEN
    IF existing.unit_price<>p.selling_price THEN RAISE EXCEPTION 'Existing order prices differ; request a new order'; END IF;
    UPDATE wholesale_order_items SET quantity=quantity+qty,total_price=(quantity+qty)*unit_price WHERE id=existing.id;
   ELSE
    INSERT INTO wholesale_order_items(order_id,supplier_product_id,product_name,quantity,unit_price,total_price) VALUES(o.id,p.id,p.name,qty,p.selling_price,qty*p.selling_price);
   END IF;
  END LOOP;
  UPDATE wholesale_orders SET total_amount=(SELECT sum(total_price) FROM wholesale_order_items i WHERE i.order_id=o.id) WHERE id=o.id;
  INSERT INTO wholesale_order_events(order_id,status,actor_id,note) VALUES(o.id,o.status,auth.uid(),'Products added to shared order. '||coalesce(left(_note,500),''));
  FOR recipient IN
   SELECT u.user_id,side.pharmacy_id FROM (VALUES(o.buyer_pharmacy_id,o.branch_id,'prices.buying'::text),(o.supplier_id,NULL::uuid,'prices.selling'::text)) side(pharmacy_id,branch_id,price)
   CROSS JOIN LATERAL (SELECT owner_id user_id FROM pharmacies WHERE id=side.pharmacy_id UNION SELECT user_id FROM pharmacy_memberships WHERE pharmacy_id=side.pharmacy_id) u
   WHERE afyadawa_private.order_recipient(u.user_id,side.pharmacy_id,side.branch_id,side.price)
  LOOP
   PERFORM notify_user(recipient.user_id,recipient.pharmacy_id,'info','Order '||o.order_number||' updated','Products and quantities were added. Open the shared order to review.','/pharmacy?id='||recipient.pharmacy_id||'#orders');
  END LOOP;
 END IF;
 INSERT INTO restock_order_requests VALUES(auth.uid(),_key,payload,order_id);
 RETURN order_id;
END $function$
;
CREATE OR REPLACE FUNCTION public.submit_restock_order(_buyer uuid, _supplier uuid, _branch uuid, _items jsonb, _note text, _target uuid, _revision integer, _key uuid) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_fc8d9194fe790225163f($1,$2,$3,$4,$5,$6,$7,$8);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_e43f07d341c1ea45d153(_pharmacy uuid, _to_branch uuid, _from_branch uuid, _items jsonb, _priority text, _reason text, _notes text, _required_by date, _key uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Africa/Dar_es_Salaam'
AS $function$
declare original afyadawa_private.stock_request_keys; payload jsonb; transfer uuid;
begin
  perform public.require_business_permission(_pharmacy,_to_branch,'inventory.transfer',true);
  if _key is null or auth.uid() is null then raise exception 'Sign in and supply a request key'; end if;
  if jsonb_typeof(_items) is distinct from 'array' or jsonb_array_length(_items) not between 1 and 500
    then raise exception 'Choose 1 to 500 products'; end if;
  if exists(select 1 from jsonb_array_elements(_items) e where e-array['product_id','quantity']<>'{}'::jsonb or coalesce(e->>'quantity','') !~ '^[1-9][0-9]{0,5}$')
    or (select count(distinct e->>'product_id') from jsonb_array_elements(_items) e)<>jsonb_array_length(_items)
    then raise exception 'Choose each product once with a whole quantity between 1 and 999999'; end if;
  payload:=jsonb_build_object('pharmacy',_pharmacy,'to',_to_branch,'from',_from_branch,'items',_items,'priority',_priority,'reason',_reason,'notes',_notes,'required_by',_required_by);
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||_key::text,0));
  select * into original from afyadawa_private.stock_request_keys where user_id=auth.uid() and request_key=_key;
  if found then
    if original.payload<>payload then raise exception 'Request changed; use a new request key'; end if;
    return original.transfer_id;
  end if;
  if _required_by is null or _required_by<current_date then raise exception 'Choose a required delivery date today or later'; end if;
  transfer:=public.request_stock_transfer(_pharmacy,_to_branch,_from_branch,_items,_priority,_reason,_notes);
  update public.stock_transfers set required_delivery_date=_required_by where id=transfer;
  insert into afyadawa_private.stock_request_keys values(auth.uid(),_key,payload,transfer);
  return transfer;
end $function$
;
CREATE OR REPLACE FUNCTION public.submit_stock_request(_pharmacy uuid, _to_branch uuid, _from_branch uuid, _items jsonb, _priority text, _reason text, _notes text, _required_by date, _key uuid) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_e43f07d341c1ea45d153($1,$2,$3,$4,$5,$6,$7,$8,$9);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_176d61c3b58b12d88e68(_pharmacy uuid, _plan_slug text, _months integer, _method text, _reference text, _receipt_path text, _expected_amount numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE q jsonb; result uuid; configuration jsonb;
BEGIN
 IF NOT can_manage_business_subscription(_pharmacy) THEN RAISE EXCEPTION 'Business owner required'; END IF;
 PERFORM 1 FROM pharmacies WHERE id=_pharmacy FOR UPDATE;
 q:=subscription_checkout_quote(_pharmacy,_plan_slug,_months);
 IF _expected_amount IS NULL OR _expected_amount<>(q->>'amount')::numeric THEN RAISE EXCEPTION 'Price changed. Refresh the checkout before submitting'; END IF;
 SELECT value INTO configuration FROM platform_settings WHERE key='subscription_checkout';
 IF _method IS NULL OR _method NOT IN ('mpesa','tigopesa','airtel_money','halopesa','bank_transfer') THEN RAISE EXCEPTION 'Choose the payment method you used'; END IF;
 IF length(coalesce(_reference,''))>300 OR length(coalesce(_receipt_path,''))>500 THEN RAISE EXCEPTION 'Payment reference is too long'; END IF;
 IF coalesce(trim(_reference),'')='' AND coalesce(trim(_receipt_path),'')='' THEN RAISE EXCEPTION 'Add a reference or receipt'; END IF;
 IF coalesce(_receipt_path,'')<>'' AND (split_part(_receipt_path,'/',1)<>auth.uid()::text OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='payment-receipts' AND name=_receipt_path)) THEN RAISE EXCEPTION 'Invalid receipt'; END IF;
 IF EXISTS(SELECT 1 FROM subscription_payments WHERE pharmacy_id=_pharmacy AND status='pending') THEN RAISE EXCEPTION 'A payment is already awaiting review'; END IF;
 INSERT INTO subscription_payments(pharmacy_id,plan_id,amount_tzs,period_months,method,reference,receipt_path,submitted_by)
 VALUES(_pharmacy,(q->>'plan_id')::uuid,(q->>'amount')::numeric,_months,_method,nullif(trim(_reference),''),nullif(_receipt_path,''),auth.uid()) RETURNING id INTO result;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'payment_submitted','subscription_payment',result::text,q||jsonb_build_object('receiving_account_configured',EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(configuration->'accounts','[]')) a WHERE a->>'method'=_method AND coalesce(a->>'number','')<>'')));
 RETURN result;
END $function$
;
CREATE OR REPLACE FUNCTION public.submit_subscription_checkout(_pharmacy uuid, _plan_slug text, _months integer, _method text, _reference text, _receipt_path text, _expected_amount numeric) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_176d61c3b58b12d88e68($1,$2,$3,$4,$5,$6,$7);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_ccdfb5d12e8fb832d758(_pharmacy_id uuid, _plan_slug text, _method text, _reference text, _receipt_path text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE q jsonb;
BEGIN
 q:=subscription_checkout_quote(_pharmacy_id,_plan_slug,12);
 RETURN submit_subscription_checkout(_pharmacy_id,_plan_slug,12,_method,_reference,_receipt_path,(q->>'amount')::numeric);
END $function$
;
CREATE OR REPLACE FUNCTION public.submit_subscription_payment(_pharmacy_id uuid, _plan_slug text, _method text, _reference text, _receipt_path text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_ccdfb5d12e8fb832d758($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_9424e33925c245255bac(_pharmacy uuid, _plan_slug text, _months integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE p subscription_plans; first_year boolean; total numeric; renewal numeric;
BEGIN
 IF NOT can_manage_business_subscription(_pharmacy) THEN RAISE EXCEPTION 'Business owner required'; END IF;
 IF _months IS NULL OR _months NOT IN (1,12,24,36,60) THEN RAISE EXCEPTION 'Choose an available billing term'; END IF;
 SELECT * INTO p FROM subscription_plans WHERE slug=_plan_slug AND is_active;
 IF p.id IS NULL OR p.price_tzs_monthly<=0 THEN RAISE EXCEPTION 'Choose an available priced plan'; END IF;
 first_year:=NOT EXISTS(SELECT 1 FROM subscription_payments WHERE pharmacy_id=_pharmacy AND status='confirmed');
 renewal:=p.price_tzs_monthly*12;
 total:=CASE WHEN _months=1 THEN p.price_tzs_monthly ELSE renewal*(_months/12) - CASE WHEN first_year THEN greatest(0,renewal-plan_yearly_price(p.id)) ELSE 0 END END;
 RETURN jsonb_build_object('plan_id',p.id,'plan_name',p.name,'months',_months,'amount',total,'subtotal',p.price_tzs_monthly*_months,'discount',p.price_tzs_monthly*_months-total,'first_year_offer',first_year AND _months>=12,'renewal_annual',renewal);
END $function$
;
CREATE OR REPLACE FUNCTION public.subscription_checkout_quote(_pharmacy uuid, _plan_slug text, _months integer) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_9424e33925c245255bac($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_a2f4992a021a2a2b6480()
 RETURNS TABLE(product_id uuid, supplier_id uuid, supplier_name text, supplier_city text, name text, generic_name text, dosage_form text, strength text, unit_price numeric, image_url text, is_prescription_required boolean, stock bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT p.id, s.id, s.name, s.city, p.name, p.generic_name, p.dosage_form, p.strength, p.selling_price, p.image_url,
    COALESCE(p.is_prescription_required,false),
    COALESCE((SELECT sum(b.quantity) FROM public.inventory_batches b WHERE b.product_id = p.id AND b.quantity > 0 AND b.expiry_date >= current_date),0)
  FROM public.products p JOIN public.pharmacies s ON s.id = p.pharmacy_id
  WHERE s.business_type = 'supplier' AND public.pharmacy_is_current(s.id) AND p.is_active IS NOT FALSE
    AND auth.uid() IS NOT NULL
  ORDER BY s.name, p.name
$function$
;
CREATE OR REPLACE FUNCTION public.supplier_catalog() RETURNS TABLE(product_id uuid, supplier_id uuid, supplier_name text, supplier_city text, name text, generic_name text, dosage_form text, strength text, unit_price numeric, image_url text, is_prescription_required boolean, stock bigint)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_a2f4992a021a2a2b6480();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_eb2e76fd1f04e44b79e4()
 RETURNS TABLE(id uuid, name text, city text, phone text, email text, address text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT s.id, s.name, s.city, s.phone, s.email, s.address FROM pharmacies s
  WHERE s.business_type = 'supplier' AND public.pharmacy_is_current(s.id) AND auth.uid() IS NOT NULL ORDER BY s.name
$function$
;
CREATE OR REPLACE FUNCTION public.supplier_directory() RETURNS TABLE(id uuid, name text, city text, phone text, email text, address text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_eb2e76fd1f04e44b79e4();
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_533779d2c4835f38d123(_pharmacy uuid, _membership uuid, _suspended boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE m pharmacy_memberships;
BEGIN
 PERFORM require_business_permission(_pharmacy,NULL,'staff.suspend',true);
 SELECT * INTO m FROM pharmacy_memberships WHERE id=_membership AND pharmacy_id=_pharmacy FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Membership not found'; END IF;
 IF m.user_id=auth.uid() THEN RAISE EXCEPTION 'You cannot suspend yourself'; END IF;
 UPDATE pharmacy_memberships SET is_active=NOT _suspended,employment_status=CASE WHEN _suspended THEN 'inactive' ELSE 'active' END WHERE id=m.id;
END $function$
;
CREATE OR REPLACE FUNCTION public.suspend_staff_access(_pharmacy uuid, _membership uuid, _suspended boolean) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_533779d2c4835f38d123($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_e98a8e88c1993bec47b7(_id uuid, _pharmacy uuid, _branch uuid, _kind text, _payload jsonb, _captured_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE receipt jsonb;
BEGIN
 receipt:=public.sync_offline_operation_v2(_id,_pharmacy,_branch,_kind,_payload,_captured_at);
 IF receipt->>'status'='rejected' THEN
  RAISE EXCEPTION USING ERRCODE=coalesce(receipt->>'code','P0001'),MESSAGE=coalesce(receipt->>'message','Transaction rejected');
 END IF;
 RETURN receipt;
END $function$
;
CREATE OR REPLACE FUNCTION public.sync_offline_operation(_id uuid, _pharmacy uuid, _branch uuid, _kind text, _payload jsonb, _captured_at timestamp with time zone) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_e98a8e88c1993bec47b7($1,$2,$3,$4,$5,$6);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_5bf70bd85e08432c96f3(_id uuid, _pharmacy uuid, _branch uuid, _kind text, _payload jsonb, _captured_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE previous offline_operations%ROWTYPE; fingerprint text; result_id uuid; result_value jsonb; item jsonb; price numeric; target_branch uuid; clean_items jsonb;
BEGIN
 IF substr(_id::text,15,1)='8' AND coalesce(current_setting('afyadawa.continuity_gateway',true),'')<>'yes' THEN RAISE EXCEPTION 'Use the continuity sales gateway' USING ERRCODE='42501'; END IF;
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in before syncing'; END IF;
 IF _id IS NULL OR _kind IS NULL OR _kind NOT IN ('sale','receive','expense') OR _payload IS NULL OR jsonb_typeof(_payload)<>'object' OR octet_length(_payload::text)>100000 THEN RAISE EXCEPTION 'Invalid offline operation'; END IF;
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(_pharmacy,_branch,_kind,_payload,_captured_at)::text,'UTF8')),'hex');
 
 PERFORM pg_advisory_xact_lock(hashtextextended(_id::text,0));
 IF EXISTS(SELECT 1 FROM afyadawa_private.continuity_source_rejections WHERE id=_id) THEN
  IF NOT EXISTS(SELECT 1 FROM afyadawa_private.continuity_source_rejections WHERE id=_id AND user_id=auth.uid() AND request_hash=fingerprint) THEN RAISE EXCEPTION 'Offline operation identity mismatch' USING ERRCODE='42501'; END IF;
  RETURN (SELECT result FROM afyadawa_private.continuity_source_rejections WHERE id=_id);
 END IF;
 
 SELECT * INTO previous FROM offline_operations WHERE id=_id;
 IF FOUND THEN
  IF previous.user_id<>auth.uid() OR previous.pharmacy_id IS DISTINCT FROM _pharmacy OR previous.request_hash<>fingerprint THEN RAISE EXCEPTION 'Offline operation identity mismatch'; END IF;
  IF (_pharmacy IS NULL AND NOT is_platform_admin()) OR (_pharmacy IS NOT NULL AND NOT user_belongs_to_pharmacy(_pharmacy)) OR (previous.branch_id IS NOT NULL AND NOT can_access_branch(_pharmacy,previous.branch_id)) THEN RAISE EXCEPTION 'Business access changed'; END IF;
  RETURN previous.result;
 END IF;
 IF _captured_at IS NULL OR _captured_at>now()+interval '5 minutes' OR _captured_at<now()-interval '30 days' THEN RAISE EXCEPTION 'Offline capture time requires review (maximum 30 days)'; END IF;
 IF _pharmacy IS NULL AND (_kind<>'expense' OR NOT is_platform_admin()) THEN RAISE EXCEPTION 'A business is required'; END IF;
 IF _branch IS NOT NULL AND NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy AND is_active IS NOT FALSE) THEN RAISE EXCEPTION 'Branch is no longer available'; END IF;
 IF _pharmacy IS NOT NULL AND NOT (user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()) THEN RAISE EXCEPTION 'Reject receipt business access denied'; END IF;
 IF _branch IS NOT NULL AND NOT coalesce(can_access_branch(_pharmacy,_branch),false) THEN RAISE EXCEPTION 'Reject receipt branch access denied'; END IF;
 BEGIN -- confirmed_rejection subtransaction
 IF _kind='sale' THEN
  PERFORM require_business_permission(_pharmacy,_branch,'sales.create',true);
  IF _branch IS NULL OR jsonb_typeof(_payload->'items')<>'array' OR jsonb_array_length(_payload->'items') NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Invalid offline sale'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(_payload->'items') x GROUP BY x->>'product_id' HAVING count(*)>1) THEN RAISE EXCEPTION 'Duplicate sale product'; END IF;
  clean_items:='[]'::jsonb;
  FOR item IN SELECT * FROM jsonb_array_elements(_payload->'items') ORDER BY value->>'product_id' LOOP
   SELECT selling_price INTO price FROM products WHERE id=try_uuid(item->>'product_id') AND pharmacy_id=_pharmacy AND is_active IS NOT FALSE FOR UPDATE;
   IF NOT FOUND OR (item->>'unit_price')::numeric IS DISTINCT FROM price THEN RAISE EXCEPTION 'Price or product changed. Review this offline sale before syncing.'; END IF;
   IF (item->>'quantity')::integer IS NULL OR (item->>'quantity')::integer<=0 THEN RAISE EXCEPTION 'Invalid sale quantity'; END IF;
   clean_items:=clean_items||jsonb_build_array(jsonb_build_object('product_id',item->>'product_id','quantity',(item->>'quantity')::integer));
  END LOOP;
  result_id:=create_sale(_pharmacy,_branch,clean_items,_payload->>'method',coalesce((_payload->>'discount')::numeric,0),_payload->>'reference');
 ELSIF _kind='receive' THEN
  SELECT id INTO target_branch FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(trim(_payload->>'branch_code')) AND is_active IS NOT FALSE;
  IF _branch IS NULL OR target_branch IS DISTINCT FROM _branch THEN RAISE EXCEPTION 'Receiving branch changed. Review this receipt.'; END IF;
  PERFORM require_business_permission(_pharmacy,_branch,'inventory.receive',true);
  result_id:=save_business_entry(_pharmacy,'batches',_payload,NULL);
 ELSE
  IF _branch IS NOT NULL THEN RAISE EXCEPTION 'Expenses require business-wide access'; END IF;
  IF _pharmacy IS NOT NULL THEN PERFORM require_business_permission(_pharmacy,NULL,'expenses.manage',true); END IF;
  IF coalesce((_payload->>'amount')::numeric,0)<=0 OR (_payload->>'amount')::numeric::text IN ('NaN','Infinity','-Infinity') OR length(trim(coalesce(_payload->>'category','')))=0 THEN RAISE EXCEPTION 'Expense amount and category are required'; END IF;
  INSERT INTO expenses(id,pharmacy_id,recorded_by,category,amount,description,expense_date)
  VALUES(_id,_pharmacy,auth.uid(),left(_payload->>'category',120),(_payload->>'amount')::numeric,left(_payload->>'description',5000),(_payload->>'expense_date')::date) RETURNING id INTO result_id;
 END IF;
 EXCEPTION WHEN SQLSTATE 'PST01' OR SQLSTATE 'P0001' THEN
  result_value:=jsonb_build_object('status','rejected','code',SQLSTATE,'message',SQLERRM,'synced_at',now());
  INSERT INTO offline_operations(id,user_id,pharmacy_id,branch_id,kind,request_hash,captured_at,result) VALUES(_id,auth.uid(),_pharmacy,_branch,_kind,fingerprint,_captured_at,result_value);
  INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'offline_rejected',_kind,_id::text,result_value);
  RETURN result_value;
 END;
 result_value:=jsonb_build_object('id',result_id,'kind',_kind,'captured_at',_captured_at,'synced_at',now());
 INSERT INTO offline_operations(id,user_id,pharmacy_id,branch_id,kind,request_hash,captured_at,result) VALUES(_id,auth.uid(),_pharmacy,_branch,_kind,fingerprint,_captured_at,result_value);
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'offline_synced',_kind,result_id::text,jsonb_build_object('operation_id',_id,'captured_at',_captured_at));
 RETURN result_value;
END $function$
;
CREATE OR REPLACE FUNCTION public.sync_offline_operation_v2(_id uuid, _pharmacy uuid, _branch uuid, _kind text, _payload jsonb, _captured_at timestamp with time zone) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_5bf70bd85e08432c96f3($1,$2,$3,$4,$5,$6);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_5861fe9e555f516b90d5(_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 DELETE FROM user_roles r WHERE user_id=_user AND role IN ('pharmacy_owner','supplier') AND NOT EXISTS(
  SELECT 1 FROM pharmacies p WHERE p.owner_id=_user AND p.business_type=CASE WHEN r.role='supplier' THEN 'supplier' ELSE 'pharmacy' END);
 INSERT INTO user_roles(user_id,role) SELECT DISTINCT _user,CASE WHEN business_type='supplier' THEN 'supplier'::user_role ELSE 'pharmacy_owner'::user_role END FROM pharmacies WHERE owner_id=_user ON CONFLICT DO NOTHING;
END $function$
;
CREATE OR REPLACE FUNCTION public.sync_owned_provider_roles(_user uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_5861fe9e555f516b90d5($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_1e4e25b241db054625e8(_occurrence uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE o public.shift_schedule_occurrences; minutes integer; desired_key text;
BEGIN
 SELECT * INTO o FROM public.shift_schedule_occurrences WHERE id=_occurrence;
 IF o.id IS NULL THEN RETURN; END IF;
 UPDATE public.shift_schedule_reminders r SET status='cancelled',cancelled_at=now()
 WHERE r.occurrence_id=o.id AND r.status='pending' AND
 (o.status<>'working' OR o.deleted_at IS NOT NULL OR o.starts_at<=now() OR r.user_id<>o.user_id OR r.reminder_key NOT IN ('upcoming-60-v'||o.revision,'upcoming-30-v'||o.revision));
 UPDATE public.shift_start_deliveries d SET status='cancelled',lease_until=NULL,last_error='Assignment changed or cancelled'
 FROM public.shift_schedule_reminders r WHERE d.reminder_id=r.id AND r.occurrence_id=o.id AND d.status IN ('pending','sending') AND
 (o.status<>'working' OR o.deleted_at IS NOT NULL OR o.starts_at<=now() OR r.user_id<>o.user_id OR r.reminder_key NOT IN ('upcoming-60-v'||o.revision,'upcoming-30-v'||o.revision));
 IF o.status='working' AND o.deleted_at IS NULL AND o.starts_at>now() AND EXISTS(SELECT 1 FROM public.shift_schedules s WHERE s.id=o.schedule_id AND s.status='active') THEN
  FOREACH minutes IN ARRAY ARRAY[60,30] LOOP
   desired_key:='upcoming-'||minutes||'-v'||o.revision;
   INSERT INTO public.shift_schedule_reminders(occurrence_id,pharmacy_id,user_id,reminder_key,remind_at)
   VALUES(o.id,o.pharmacy_id,o.user_id,desired_key,o.starts_at-make_interval(mins=>minutes))
   ON CONFLICT(occurrence_id,user_id,reminder_key) DO NOTHING;
  END LOOP;
 END IF;
END $function$
;
CREATE OR REPLACE FUNCTION public.sync_shift_occurrence_reminder(_occurrence uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_1e4e25b241db054625e8($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_813081648bb8f1c38f95(_product uuid, _branch uuid, _exclude uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET "TimeZone" TO 'Africa/Dar_es_Salaam'
AS $function$
 SELECT greatest(0,afyadawa_private.transfer_available_without_continuity(_product,_branch,_exclude)-coalesce(
 (SELECT sum(quantity)::int FROM afyadawa_private.continuity_reservations WHERE product_id=_product AND branch_id=_branch AND expiry_date>=current_date),0))
$function$
;
CREATE OR REPLACE FUNCTION public.transfer_available_qty(_product uuid, _branch uuid, _exclude uuid DEFAULT NULL::uuid) RETURNS integer
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer integer;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_813081648bb8f1c38f95($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_fb6b10d0f3f2262e32d3(_pharmacy uuid, _membership uuid, _row jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ DECLARE ids uuid[]:='{}'; b uuid; code text; BEGIN PERFORM public.require_business_permission(_pharmacy,NULL,'staff.roles',true); IF NOT has_business_permission(_pharmacy,NULL,'staff.roles',true) THEN RAISE EXCEPTION 'Owner or admin required'; END IF; FOR code IN SELECT trim(x) FROM unnest(string_to_array(nullif(_row->>'branch_codes',''),';')) x LOOP SELECT id INTO b FROM branches WHERE pharmacy_id=_pharmacy AND lower(branches.code)=lower(code); IF b IS NULL THEN RAISE EXCEPTION 'Unknown branch code'; END IF; ids:=array_append(ids,b); END LOOP; UPDATE pharmacy_memberships SET phone=_row->>'phone',staff_id=_row->>'staff_id',job_title=_row->>'job_title',role=(_row->>'role')::user_role,employment_status=_row->>'employment_status',branch_ids=ids,branch_id=CASE WHEN cardinality(ids)=1 THEN ids[1] ELSE NULL END WHERE id=_membership AND pharmacy_id=_pharmacy; IF NOT FOUND THEN RAISE EXCEPTION 'Staff not found'; END IF; END $function$
;
CREATE OR REPLACE FUNCTION public.update_staff_details(_pharmacy uuid, _membership uuid, _row jsonb) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    PERFORM afyadawa_auth_impl.source_fb6b10d0f3f2262e32d3($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_95fff77597cbbf709a3d(pharmacy_uuid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT pharmacy_uuid IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.pharmacy_memberships
            WHERE user_id = auth.uid() AND pharmacy_id = pharmacy_uuid AND is_active = true AND coalesce(employment_status,'active') <> 'inactive')
    OR EXISTS (SELECT 1 FROM public.pharmacies WHERE id = pharmacy_uuid AND owner_id = auth.uid())
  )
$function$
;
CREATE OR REPLACE FUNCTION public.user_belongs_to_pharmacy(pharmacy_uuid uuid) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_95fff77597cbbf709a3d($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_3634c175a34fe0b3c373(_order uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE o wholesale_orders;
BEGIN
 SELECT * INTO o FROM wholesale_orders WHERE id=_order;
 IF o.id IS NULL THEN RAISE EXCEPTION 'Order access denied'; END IF;
 IF has_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.view',false) AND has_business_permission(o.buyer_pharmacy_id,o.branch_id,'prices.buying',false) THEN
  PERFORM require_business_permission(o.buyer_pharmacy_id,o.branch_id,'reports.export',false);
 ELSIF has_business_permission(o.supplier_id,NULL,'procurement.view',false) AND has_business_permission(o.supplier_id,NULL,'prices.selling',false) THEN
  PERFORM require_business_permission(o.supplier_id,NULL,'reports.export',false);
 ELSE RAISE EXCEPTION 'Order access denied'; END IF;
 RETURN jsonb_build_object('buyer',(SELECT name FROM pharmacies WHERE id=o.buyer_pharmacy_id),'supplier',(SELECT name FROM pharmacies WHERE id=o.supplier_id),'branch',(SELECT name FROM branches WHERE id=o.branch_id),'reference',o.order_number,'status',o.status,'note',o.delivery_note,'items',(SELECT coalesce(jsonb_agg(jsonb_build_object('product_id',supplier_product_id,'name',product_name,'quantity',quantity,'unit_price',unit_price) ORDER BY created_at,id),'[]') FROM wholesale_order_items WHERE order_id=o.id));
END $function$
;
CREATE OR REPLACE FUNCTION public.wholesale_order_export(_order uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_3634c175a34fe0b3c373($1);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_86ed004939e98204be89(_order uuid, _mark boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE o wholesale_orders; result jsonb;
BEGIN
 SELECT * INTO o FROM wholesale_orders WHERE id=_order;
 IF o.id IS NULL OR NOT ((has_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.view',false) AND has_business_permission(o.buyer_pharmacy_id,o.branch_id,'prices.buying',false)) OR (has_business_permission(o.supplier_id,NULL,'procurement.view',false) AND has_business_permission(o.supplier_id,NULL,'prices.selling',false))) THEN RAISE EXCEPTION 'Order access denied'; END IF;
 IF _mark THEN
  INSERT INTO wholesale_order_reads(order_id,user_id,revision) VALUES(o.id,auth.uid(),o.revision)
  ON CONFLICT(order_id,user_id) DO UPDATE SET revision=excluded.revision,seen_at=now();
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('name',coalesce(p.full_name,'Team member'),'seenAt',r.seen_at,'revision',r.revision,'current',r.revision=o.revision) ORDER BY r.seen_at DESC),'[]') INTO result
 FROM wholesale_order_reads r LEFT JOIN profiles p ON p.id=r.user_id WHERE r.order_id=o.id
 AND (afyadawa_private.order_recipient(r.user_id,o.buyer_pharmacy_id,o.branch_id,'prices.buying') OR afyadawa_private.order_recipient(r.user_id,o.supplier_id,NULL,'prices.selling') OR r.user_id=auth.uid());
 RETURN result;
END $function$
;
CREATE OR REPLACE FUNCTION public.wholesale_order_readers(_order uuid, _mark boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    answer:= afyadawa_auth_impl.source_86ed004939e98204be89($1,$2);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN answer;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_1c41e797f74759b16ed1(_pharmacy uuid, _starts_at timestamp with time zone, _ends_at timestamp with time zone)
 RETURNS TABLE(item_id uuid, total_cost numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if auth.uid() is null
    or not (public.is_platform_admin() or public.user_belongs_to_pharmacy(_pharmacy))
    or not public.has_business_permission(_pharmacy,null,'procurement.view',false)
    or not public.has_business_permission(_pharmacy,null,'prices.selling',false)
    or not public.has_business_permission(_pharmacy,null,'prices.buying',false)
    or not public.has_business_permission(_pharmacy,null,'reports.finance',false)
    then raise exception 'Supplier profit access denied' using errcode='42501'; end if;
  if _starts_at is null or _ends_at is null or _ends_at<=_starts_at or _ends_at-_starts_at>interval '370 days'
    then raise exception 'Invalid profit reporting window'; end if;
  return query select c.item_id,c.total_cost from afyadawa_private.wholesale_cost_snapshots c
    join public.wholesale_order_items i on i.id=c.item_id join public.wholesale_orders o on o.id=i.order_id
    where o.supplier_id=_pharmacy and o.status in ('confirmed','preparing','dispatched','in_transit','delivered','completed')
      and o.reviewed_at>=_starts_at and o.reviewed_at<_ends_at;
end $function$
;
CREATE OR REPLACE FUNCTION public.wholesale_product_profit_costs(_pharmacy uuid, _starts_at timestamp with time zone, _ends_at timestamp with time zone) RETURNS TABLE(item_id uuid, total_cost numeric)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_1c41e797f74759b16ed1($1,$2,$3);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_a3fe9658e86fe98bd40a(_pharmacy uuid, _branches uuid[] DEFAULT NULL::uuid[], _from integer DEFAULT 0, _to integer DEFAULT 999)
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE b uuid;
BEGIN
 IF auth.uid() IS NULL OR _from<0 OR _to<_from OR _to-_from>999 THEN RAISE EXCEPTION 'Invalid inventory request'; END IF;
 IF _branches IS NULL THEN PERFORM require_business_permission(_pharmacy,NULL,'inventory.organization',false);
 ELSE
  IF cardinality(_branches)=0 THEN RETURN; END IF;
  FOREACH b IN ARRAY _branches LOOP PERFORM require_business_permission(_pharmacy,b,'inventory.view',false); END LOOP;
 END IF;
 RETURN QUERY SELECT to_jsonb(ib)||jsonb_build_object('cost_per_unit',CASE WHEN has_business_permission(_pharmacy,ib.branch_id,'prices.buying') THEN ib.cost_per_unit ELSE NULL END,'products',jsonb_build_object('name',p.name,'strength',p.strength,'dosage_form',p.dosage_form,'min_stock_level',p.min_stock_level,'selling_price',CASE WHEN has_business_permission(_pharmacy,ib.branch_id,'prices.selling') THEN p.selling_price ELSE NULL END),'branches',jsonb_build_object('name',br.name))
 FROM inventory_batches ib JOIN products p ON p.id=ib.product_id AND p.pharmacy_id=ib.pharmacy_id JOIN branches br ON br.id=ib.branch_id AND br.pharmacy_id=ib.pharmacy_id
 WHERE ib.pharmacy_id=_pharmacy AND (_branches IS NULL OR ib.branch_id=ANY(_branches)) AND has_business_permission(_pharmacy,ib.branch_id,'inventory.view')
 ORDER BY ib.expiry_date,ib.id OFFSET _from LIMIT least(_to-_from+1,1000);
END $function$
;
CREATE OR REPLACE FUNCTION public.workspace_batches(_pharmacy uuid, _branches uuid[] DEFAULT NULL::uuid[], _from integer DEFAULT 0, _to integer DEFAULT 999) RETURNS SETOF jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_a3fe9658e86fe98bd40a($1,$2,$3,$4);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_03db37e1dce95b29624c(_pharmacy uuid, _branches uuid[] DEFAULT NULL::uuid[], _catalogue boolean DEFAULT false, _from integer DEFAULT 0, _to integer DEFAULT 999)
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE buying boolean; selling boolean; b uuid;
BEGIN
 IF auth.uid() IS NULL OR _from<0 OR _to<_from OR _to-_from>999 THEN RAISE EXCEPTION 'Invalid inventory request'; END IF;
 IF _catalogue THEN
  IF NOT has_any_business_permission(_pharmacy,'products.catalogue') THEN RAISE EXCEPTION 'Catalogue access denied'; END IF;
  buying:=has_business_permission(_pharmacy,NULL,'prices.buying'); selling:=has_business_permission(_pharmacy,NULL,'prices.selling');
 ELSIF _branches IS NULL THEN
  PERFORM require_business_permission(_pharmacy,NULL,'inventory.organization',false);
  buying:=has_business_permission(_pharmacy,NULL,'prices.buying'); selling:=has_business_permission(_pharmacy,NULL,'prices.selling');
 ELSE
  IF cardinality(_branches)=0 THEN RETURN; END IF;
  buying:=true; selling:=true;
  FOREACH b IN ARRAY _branches LOOP
   PERFORM require_business_permission(_pharmacy,b,'inventory.view',false);
   PERFORM require_business_permission(_pharmacy,b,'products.view',false);
   buying:=buying AND has_business_permission(_pharmacy,b,'prices.buying'); selling:=selling AND has_business_permission(_pharmacy,b,'prices.selling');
  END LOOP;
 END IF;
 RETURN QUERY SELECT to_jsonb(p)||jsonb_build_object('cost_price',CASE WHEN buying THEN p.cost_price ELSE NULL END,'selling_price',CASE WHEN selling THEN p.selling_price ELSE NULL END,'categories',jsonb_build_object('name',c.name))
 FROM products p LEFT JOIN categories c ON c.id=p.category_id AND c.pharmacy_id=p.pharmacy_id
 WHERE p.pharmacy_id=_pharmacy AND (_catalogue OR EXISTS(SELECT 1 FROM inventory_batches ib WHERE ib.product_id=p.id AND ib.pharmacy_id=_pharmacy AND (_branches IS NULL OR ib.branch_id=ANY(_branches)) AND has_business_permission(_pharmacy,ib.branch_id,'inventory.view')))
 ORDER BY p.name,p.id OFFSET _from LIMIT least(_to-_from+1,1000);
END $function$
;
CREATE OR REPLACE FUNCTION public.workspace_products(_pharmacy uuid, _branches uuid[] DEFAULT NULL::uuid[], _catalogue boolean DEFAULT false, _from integer DEFAULT 0, _to integer DEFAULT 999) RETURNS SETOF jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_03db37e1dce95b29624c($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;
CREATE TRIGGER branches_enforce_rules BEFORE INSERT ON branches FOR EACH ROW EXECUTE FUNCTION enforce_branch_rules();
CREATE TRIGGER branches_guard_scope BEFORE INSERT OR UPDATE ON branches FOR EACH ROW EXECUTE FUNCTION guard_business_record_scope();
CREATE TRIGGER branches_refresh_delivery_pickup AFTER UPDATE OF address ON branches FOR EACH ROW WHEN (old.address IS DISTINCT FROM new.address) EXECUTE FUNCTION refresh_delivery_pickup_location();
CREATE TRIGGER branches_validate_entry BEFORE INSERT OR UPDATE ON branches FOR EACH ROW EXECUTE FUNCTION validate_business_entry();
CREATE TRIGGER suppliers_guard_scope BEFORE UPDATE ON suppliers FOR EACH ROW EXECUTE FUNCTION guard_business_record_scope();
CREATE TRIGGER lock_closed_payment_source BEFORE INSERT OR DELETE OR UPDATE ON sale_payments FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_closed_shift_source();
CREATE TRIGGER lock_closed_sale_source BEFORE DELETE OR UPDATE ON sales FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_closed_shift_source();
CREATE TRIGGER reporting_sale_snapshot BEFORE INSERT ON sales FOR EACH ROW EXECUTE FUNCTION snapshot_sale_reporting();
CREATE TRIGGER scope_sale_branch BEFORE INSERT OR UPDATE ON sales FOR EACH ROW EXECUTE FUNCTION guard_branch_mutation();
CREATE TRIGGER trg_link_sale_shift BEFORE INSERT ON sales FOR EACH ROW EXECUTE FUNCTION link_sale_to_shift();
CREATE TRIGGER reporting_sale_item_snapshot BEFORE INSERT ON sale_items FOR EACH ROW EXECUTE FUNCTION snapshot_sale_item_reporting();
CREATE TRIGGER enforce_business_delivery_plan BEFORE INSERT OR UPDATE ON deliveries FOR EACH ROW EXECUTE FUNCTION guard_business_delivery_plan();
CREATE TRIGGER business_hours_attributes BEFORE UPDATE OF settings ON pharmacies FOR EACH ROW WHEN ((old.settings -> 'shifts'::text) IS DISTINCT FROM (new.settings -> 'shifts'::text)) EXECUTE FUNCTION validate_business_hours_attributes();
CREATE TRIGGER notify_pharmacy_status AFTER UPDATE ON pharmacies FOR EACH ROW EXECUTE FUNCTION trg_notify_pharmacy_status();
CREATE TRIGGER notify_registration AFTER INSERT ON pharmacies FOR EACH ROW EXECUTE FUNCTION trg_notify_registration();
CREATE TRIGGER operational_settings_write BEFORE UPDATE OF settings ON pharmacies FOR EACH ROW EXECUTE FUNCTION guard_operational_settings_write();
CREATE TRIGGER pharmacies_guard_billing BEFORE INSERT OR UPDATE ON pharmacies FOR EACH ROW EXECUTE FUNCTION guard_pharmacy_billing_fields();
CREATE TRIGGER pharmacies_refresh_delivery_pickup AFTER UPDATE OF address, city ON pharmacies FOR EACH ROW WHEN (old.address IS DISTINCT FROM new.address OR old.city IS DISTINCT FROM new.city) EXECUTE FUNCTION refresh_delivery_pickup_location();
CREATE TRIGGER preserve_business_time_history BEFORE UPDATE OF settings ON pharmacies FOR EACH ROW WHEN (old.settings IS DISTINCT FROM new.settings) EXECUTE FUNCTION preserve_business_time_history();
CREATE TRIGGER protect_owner_shift_rules BEFORE UPDATE OF settings ON pharmacies FOR EACH ROW EXECUTE FUNCTION protect_owner_shift_rules();
CREATE TRIGGER seed_access_profiles AFTER INSERT ON pharmacies FOR EACH ROW EXECUTE FUNCTION seed_new_business_access();
CREATE TRIGGER validate_business_profile_details BEFORE UPDATE OF settings ON pharmacies FOR EACH ROW WHEN ((old.settings -> 'business_profile'::text) IS DISTINCT FROM (new.settings -> 'business_profile'::text)) EXECUTE FUNCTION validate_business_profile_details();
CREATE TRIGGER validate_owner_shift_durations BEFORE UPDATE OF settings ON pharmacies FOR EACH ROW WHEN (old.settings IS DISTINCT FROM new.settings) EXECUTE FUNCTION validate_owner_shift_durations();
CREATE TRIGGER notify_sub_payment AFTER INSERT OR UPDATE ON subscription_payments FOR EACH ROW EXECUTE FUNCTION trg_notify_sub_payment();
CREATE TRIGGER bump_wholesale_revision BEFORE UPDATE ON wholesale_orders FOR EACH ROW EXECUTE FUNCTION bump_wholesale_revision();
CREATE TRIGGER capture_wholesale_profit_costs AFTER UPDATE OF status ON wholesale_orders FOR EACH ROW EXECUTE FUNCTION capture_wholesale_cost_snapshots();
CREATE TRIGGER enforce_delivery_plan BEFORE UPDATE ON wholesale_orders FOR EACH ROW EXECUTE FUNCTION guard_delivery_plan();
CREATE TRIGGER notify_wholesale AFTER INSERT OR UPDATE ON wholesale_orders FOR EACH ROW EXECUTE FUNCTION trg_notify_wholesale();
CREATE TRIGGER notify_rx AFTER INSERT ON prescriptions FOR EACH ROW EXECUTE FUNCTION trg_notify_rx();
CREATE TRIGGER scope_prescription_branch BEFORE INSERT OR UPDATE ON prescriptions FOR EACH ROW EXECUTE FUNCTION guard_branch_mutation();
CREATE TRIGGER categories_required_entry BEFORE INSERT OR UPDATE ON categories FOR EACH ROW EXECUTE FUNCTION validate_entry_required_fields();
CREATE TRIGGER batches_validate_entry BEFORE INSERT OR UPDATE ON inventory_batches FOR EACH ROW EXECUTE FUNCTION validate_business_entry();
CREATE TRIGGER continuity_protect_reserved_stock BEFORE DELETE OR UPDATE ON inventory_batches FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_continuity_stock();
CREATE TRIGGER scope_stock_branch BEFORE INSERT OR UPDATE ON inventory_batches FOR EACH ROW EXECUTE FUNCTION guard_branch_mutation();
CREATE TRIGGER onboarding_updated BEFORE UPDATE ON account_onboarding FOR EACH ROW EXECUTE FUNCTION touch_report_updated_at();
CREATE TRIGGER datamap_review_changed AFTER INSERT OR UPDATE ON covlo_document_reviews FOR EACH ROW EXECUTE FUNCTION datamap_touch_session();
CREATE TRIGGER audit_staff_access AFTER INSERT OR DELETE OR UPDATE ON pharmacy_memberships FOR EACH ROW EXECUTE FUNCTION audit_staff_access();
CREATE TRIGGER memberships_validate_entry BEFORE INSERT OR UPDATE ON pharmacy_memberships FOR EACH ROW EXECUTE FUNCTION validate_business_entry();
CREATE TRIGGER notify_membership AFTER INSERT OR UPDATE ON pharmacy_memberships FOR EACH ROW EXECUTE FUNCTION trg_notify_membership();
CREATE TRIGGER pharmacy_memberships_enforce_rules BEFORE INSERT OR UPDATE ON pharmacy_memberships FOR EACH ROW EXECUTE FUNCTION enforce_membership_rules();
CREATE TRIGGER zz_validate_staff_access BEFORE INSERT OR UPDATE ON pharmacy_memberships FOR EACH ROW EXECUTE FUNCTION validate_staff_access();
CREATE TRIGGER zzz_guard_membership_delegation BEFORE INSERT OR UPDATE ON pharmacy_memberships FOR EACH ROW EXECUTE FUNCTION guard_access_delegation();
CREATE TRIGGER invites_required_entry BEFORE INSERT ON pharmacy_invites FOR EACH ROW EXECUTE FUNCTION validate_entry_required_fields();
CREATE TRIGGER invites_validate_entry BEFORE INSERT OR UPDATE ON pharmacy_invites FOR EACH ROW EXECUTE FUNCTION validate_business_entry();
CREATE TRIGGER notify_invite AFTER INSERT ON pharmacy_invites FOR EACH ROW EXECUTE FUNCTION trg_notify_invite();
CREATE TRIGGER pharmacy_invites_enforce_limit BEFORE INSERT ON pharmacy_invites FOR EACH ROW EXECUTE FUNCTION enforce_invite_limit();
CREATE TRIGGER require_invitation_password BEFORE UPDATE ON pharmacy_invites FOR EACH ROW EXECUTE FUNCTION require_invitation_password();
CREATE TRIGGER zz_validate_invite_access BEFORE INSERT OR UPDATE ON pharmacy_invites FOR EACH ROW EXECUTE FUNCTION validate_staff_access();
CREATE TRIGGER zzz_guard_invitation_delegation BEFORE INSERT OR UPDATE ON pharmacy_invites FOR EACH ROW EXECUTE FUNCTION guard_access_delegation();
CREATE TRIGGER products_guard_scope BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION guard_business_record_scope();
CREATE TRIGGER products_required_entry BEFORE INSERT OR UPDATE ON products FOR EACH ROW EXECUTE FUNCTION validate_entry_required_fields();
CREATE TRIGGER products_validate_entry BEFORE INSERT OR UPDATE ON products FOR EACH ROW EXECUTE FUNCTION validate_business_entry();
CREATE TRIGGER enforce_report_plan BEFORE INSERT OR UPDATE ON ai_report_preferences FOR EACH ROW EXECUTE FUNCTION guard_report_plan();
CREATE TRIGGER report_preferences_updated BEFORE UPDATE ON ai_report_preferences FOR EACH ROW EXECUTE FUNCTION touch_report_updated_at();
CREATE TRIGGER validate_ai_report_recipients BEFORE INSERT OR UPDATE ON ai_report_preferences FOR EACH ROW EXECUTE FUNCTION validate_report_recipients();
CREATE TRIGGER report_runs_updated BEFORE UPDATE ON ai_report_runs FOR EACH ROW EXECUTE FUNCTION touch_report_updated_at();
CREATE TRIGGER trg_guard_covlo_thread_scope BEFORE INSERT OR UPDATE ON covlo_threads FOR EACH ROW EXECUTE FUNCTION guard_covlo_thread_scope();
CREATE TRIGGER trg_guard_covlo_message_scope BEFORE INSERT OR UPDATE ON covlo_messages FOR EACH ROW EXECUTE FUNCTION guard_covlo_message_scope();
CREATE TRIGGER order_resolution_notify AFTER INSERT ON order_resolution_events FOR EACH ROW EXECUTE FUNCTION afyadawa_private.notify_order_resolution();
CREATE TRIGGER continuity_shift_close_barrier BEFORE UPDATE ON employee_shifts FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_continuity_shift();
CREATE TRIGGER owner_shift_duration BEFORE INSERT OR UPDATE OF scheduled_minutes ON employee_shifts FOR EACH ROW EXECUTE FUNCTION enforce_owner_shift_duration();
CREATE TRIGGER queue_closed_shift_report AFTER UPDATE ON employee_shifts FOR EACH ROW EXECUTE FUNCTION queue_shift_report();
CREATE TRIGGER save_closed_shift_sales_report AFTER UPDATE ON employee_shifts FOR EACH ROW EXECUTE FUNCTION afyadawa_private.save_shift_sales_report();
CREATE TRIGGER lock_closed_cash_source BEFORE INSERT OR DELETE OR UPDATE ON shift_cash_movements FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_closed_shift_source();
CREATE TRIGGER keep_deleted_schedule_closed BEFORE UPDATE ON shift_schedules FOR EACH ROW EXECUTE FUNCTION keep_deleted_roster_closed();
CREATE TRIGGER update_shift_schedules_updated_at BEFORE UPDATE ON shift_schedules FOR EACH ROW EXECUTE FUNCTION update_shift_schedule_updated_at();
CREATE TRIGGER guard_new_delivery_plan BEFORE INSERT ON delivery_jobs FOR EACH ROW EXECUTE FUNCTION guard_new_delivery_plan();
CREATE TRIGGER validate_delivery_job_workflow BEFORE INSERT OR UPDATE ON delivery_jobs FOR EACH ROW EXECUTE FUNCTION validate_delivery_job_workflow();
CREATE TRIGGER guard_shift_schedule_occurrence_scope BEFORE INSERT OR UPDATE ON shift_schedule_occurrences FOR EACH ROW EXECUTE FUNCTION guard_shift_schedule_occurrence();
CREATE TRIGGER keep_deleted_occurrence_closed BEFORE UPDATE ON shift_schedule_occurrences FOR EACH ROW EXECUTE FUNCTION keep_deleted_roster_closed();
CREATE TRIGGER sync_shift_start_channels AFTER INSERT OR UPDATE OF starts_at, user_id, branch_id, status, revision, deleted_at ON shift_schedule_occurrences FOR EACH ROW EXECUTE FUNCTION sync_shift_start_after_occurrence();
CREATE TRIGGER update_shift_schedule_occurrences_updated_at BEFORE UPDATE ON shift_schedule_occurrences FOR EACH ROW EXECUTE FUNCTION update_shift_schedule_updated_at();
CREATE TRIGGER delivery_event_append_only BEFORE DELETE OR UPDATE ON delivery_job_events FOR EACH ROW EXECUTE FUNCTION delivery_event_append_only();
CREATE TRIGGER delivery_event_context BEFORE INSERT ON delivery_job_events FOR EACH ROW EXECUTE FUNCTION delivery_event_context();
CREATE TRIGGER notify_delivery_event AFTER INSERT ON delivery_job_events FOR EACH ROW EXECUTE FUNCTION notify_delivery_event();
CREATE TRIGGER guard_shift_schedule_event_immutable BEFORE DELETE OR UPDATE ON shift_schedule_events FOR EACH ROW EXECUTE FUNCTION guard_shift_schedule_event_immutable();
CREATE TRIGGER process_shift_schedule_request BEFORE INSERT ON shift_schedule_requests FOR EACH ROW EXECUTE FUNCTION process_shift_schedule_request();
CREATE TRIGGER document_profile_defaults BEFORE INSERT ON pharmacy_access_roles FOR EACH ROW EXECUTE FUNCTION afyadawa_private.document_profile_defaults();
CREATE TRIGGER immutable_shift_declaration BEFORE DELETE OR UPDATE ON shift_declarations FOR EACH ROW EXECUTE FUNCTION afyadawa_private.immutable_reconciliation_record();
CREATE TRIGGER immutable_reconciliation_audit BEFORE DELETE OR UPDATE ON shift_reconciliation_audit FOR EACH ROW EXECUTE FUNCTION afyadawa_private.immutable_reconciliation_record();
CREATE TRIGGER calculate_reconciliation_variances BEFORE INSERT ON shift_reconciliations FOR EACH ROW EXECUTE FUNCTION afyadawa_private.reconciliation_variances();
CREATE TABLE afyadawa_primary.source_metadata(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),document jsonb NOT NULL); ALTER TABLE afyadawa_primary.source_metadata ENABLE ROW LEVEL SECURITY; REVOKE ALL ON afyadawa_primary.source_metadata FROM PUBLIC;
 CREATE TABLE afyadawa_primary.operation_keys(user_id uuid NOT NULL,request_id uuid NOT NULL,request_hash text NOT NULL,result jsonb,PRIMARY KEY(user_id,request_id)); ALTER TABLE afyadawa_primary.operation_keys ENABLE ROW LEVEL SECURITY; REVOKE ALL ON afyadawa_primary.operation_keys FROM PUBLIC;
 CREATE TABLE afyadawa_primary.workspace_state(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),operational_ready boolean NOT NULL DEFAULT false); ALTER TABLE afyadawa_primary.workspace_state ENABLE ROW LEVEL SECURITY; REVOKE ALL ON afyadawa_primary.workspace_state FROM PUBLIC; INSERT INTO afyadawa_primary.workspace_state(operational_ready) VALUES(true);