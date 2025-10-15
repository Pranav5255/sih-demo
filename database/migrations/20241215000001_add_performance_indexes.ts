import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Add performance indexes for frequently queried columns
  
  // Tickets table indexes
  await knex.schema.alterTable('tickets', (table) => {
    // Composite index for user tickets with status filtering
    table.index(['user_id', 'status'], 'idx_tickets_user_status');
    
    // Composite index for team dashboard queries
    table.index(['assigned_team', 'priority'], 'idx_tickets_team_priority');
    
    // Index for date range queries
    table.index(['created_at'], 'idx_tickets_created_at');
    
    // Index for status and priority filtering
    table.index(['status', 'priority'], 'idx_tickets_status_priority');
    
    // Index for category-based routing
    table.index(['category'], 'idx_tickets_category');
    
    // Composite index for external system synchronization
    table.index(['external_glpi_id'], 'idx_tickets_glpi_id');
    table.index(['external_solman_id'], 'idx_tickets_solman_id');
  });

  // Audit logs table indexes
  await knex.schema.alterTable('audit_logs', (table) => {
    // Composite index for ticket audit trail
    table.index(['ticket_id', 'created_at'], 'idx_audit_logs_ticket_date');
    
    // Index for user activity tracking
    table.index(['user_id', 'created_at'], 'idx_audit_logs_user_date');
    
    // Index for action type filtering
    table.index(['action'], 'idx_audit_logs_action');
  });

  // Conversations table indexes
  await knex.schema.alterTable('conversations', (table) => {
    // Index for user conversation history
    table.index(['user_id', 'started_at'], 'idx_conversations_user_date');
    
    // Index for ticket-related conversations
    table.index(['ticket_id'], 'idx_conversations_ticket');
    
    // Index for AI resolution tracking
    table.index(['resolved_by_ai'], 'idx_conversations_ai_resolved');
  });

  // Conversation messages table indexes
  await knex.schema.alterTable('conversation_messages', (table) => {
    // Index for conversation message retrieval
    table.index(['conversation_id', 'timestamp'], 'idx_messages_conversation_time');
    
    // Index for intent analysis
    table.index(['intent'], 'idx_messages_intent');
    
    // Index for sender type filtering
    table.index(['sender'], 'idx_messages_sender');
  });

  // Teams table indexes (if not already present)
  await knex.schema.alterTable('teams', (table) => {
    // Index for team name lookups
    table.index(['team_name'], 'idx_teams_name');
  });

  // Categories table indexes (if not already present)
  await knex.schema.alterTable('categories', (table) => {
    // Index for category name lookups
    table.index(['category_name'], 'idx_categories_name');
    
    // Index for team-based category filtering
    table.index(['default_team_id'], 'idx_categories_team');
    
    // Index for self-service categories
    table.index(['self_service_enabled'], 'idx_categories_self_service');
  });

  // Add full-text search indexes for PostgreSQL
  await knex.raw(`
    CREATE INDEX IF NOT EXISTS idx_tickets_fulltext_search 
    ON tickets USING gin(to_tsvector('english', subject || ' ' || description))
  `);

  console.log('✅ Performance indexes created successfully');
}

export async function down(knex: Knex): Promise<void> {
  // Remove performance indexes
  
  // Tickets table indexes
  await knex.schema.alterTable('tickets', (table) => {
    table.dropIndex(['user_id', 'status'], 'idx_tickets_user_status');
    table.dropIndex(['assigned_team', 'priority'], 'idx_tickets_team_priority');
    table.dropIndex(['created_at'], 'idx_tickets_created_at');
    table.dropIndex(['status', 'priority'], 'idx_tickets_status_priority');
    table.dropIndex(['category'], 'idx_tickets_category');
    table.dropIndex(['external_glpi_id'], 'idx_tickets_glpi_id');
    table.dropIndex(['external_solman_id'], 'idx_tickets_solman_id');
  });

  // Audit logs table indexes
  await knex.schema.alterTable('audit_logs', (table) => {
    table.dropIndex(['ticket_id', 'created_at'], 'idx_audit_logs_ticket_date');
    table.dropIndex(['user_id', 'created_at'], 'idx_audit_logs_user_date');
    table.dropIndex(['action'], 'idx_audit_logs_action');
  });

  // Conversations table indexes
  await knex.schema.alterTable('conversations', (table) => {
    table.dropIndex(['user_id', 'started_at'], 'idx_conversations_user_date');
    table.dropIndex(['ticket_id'], 'idx_conversations_ticket');
    table.dropIndex(['resolved_by_ai'], 'idx_conversations_ai_resolved');
  });

  // Conversation messages table indexes
  await knex.schema.alterTable('conversation_messages', (table) => {
    table.dropIndex(['conversation_id', 'timestamp'], 'idx_messages_conversation_time');
    table.dropIndex(['intent'], 'idx_messages_intent');
    table.dropIndex(['sender'], 'idx_messages_sender');
  });

  // Teams table indexes
  await knex.schema.alterTable('teams', (table) => {
    table.dropIndex(['team_name'], 'idx_teams_name');
  });

  // Categories table indexes
  await knex.schema.alterTable('categories', (table) => {
    table.dropIndex(['category_name'], 'idx_categories_name');
    table.dropIndex(['default_team_id'], 'idx_categories_team');
    table.dropIndex(['self_service_enabled'], 'idx_categories_self_service');
  });

  // Drop full-text search index
  await knex.raw('DROP INDEX IF EXISTS idx_tickets_fulltext_search');

  console.log('✅ Performance indexes removed successfully');
}