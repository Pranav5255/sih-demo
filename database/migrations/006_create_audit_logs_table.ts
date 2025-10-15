import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  return knex.schema.createTable('audit_logs', (table) => {
    table.uuid('audit_id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('ticket_id').references('ticket_id').inTable('tickets').onDelete('CASCADE');
    table.string('user_id', 255).notNullable();
    table.string('action', 50).notNullable(); // 'create', 'update', 'delete', 'assign', 'resolve', 'close'
    table.jsonb('old_values');
    table.jsonb('new_values');
    table.text('notes');
    table.timestamp('timestamp').defaultTo(knex.fn.now());
    
    // Indexes
    table.index(['ticket_id']);
    table.index(['user_id']);
    table.index(['action']);
    table.index(['timestamp']);
    
    // Composite index for common queries
    table.index(['ticket_id', 'timestamp']);
  });
}

export async function down(knex: Knex): Promise<void> {
  return knex.schema.dropTable('audit_logs');
}