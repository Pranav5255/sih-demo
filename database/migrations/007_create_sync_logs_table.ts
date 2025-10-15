import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  return knex.schema.createTable('sync_logs', (table) => {
    table.uuid('sync_id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('ticket_id').references('ticket_id').inTable('tickets').onDelete('CASCADE');
    table.string('external_system', 20).notNullable().checkIn(['glpi', 'solman']);
    table.string('external_id', 100);
    table.string('operation', 20).notNullable(); // 'create', 'update', 'sync'
    table.string('status', 20).notNullable().checkIn(['pending', 'success', 'failed', 'retry']);
    table.text('error_message');
    table.integer('retry_count').defaultTo(0);
    table.timestamp('last_attempt').defaultTo(knex.fn.now());
    table.timestamp('next_retry');
    table.timestamp('created_at').defaultTo(knex.fn.now());
    
    // Indexes
    table.index(['ticket_id']);
    table.index(['external_system']);
    table.index(['status']);
    table.index(['next_retry']);
    table.index(['last_attempt']);
    
    // Composite indexes
    table.index(['external_system', 'external_id']);
    table.index(['status', 'next_retry']);
  });
}

export async function down(knex: Knex): Promise<void> {
  return knex.schema.dropTable('sync_logs');
}