import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  return knex.schema.createTable('conversations', (table) => {
    table.uuid('conversation_id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('user_id', 255).notNullable();
    table.uuid('ticket_id').references('ticket_id').inTable('tickets').onDelete('SET NULL');
    table.timestamp('started_at').defaultTo(knex.fn.now());
    table.timestamp('ended_at');
    table.jsonb('context');
    table.boolean('resolved_by_ai').defaultTo(false);
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());
    
    // Indexes
    table.index(['user_id']);
    table.index(['ticket_id']);
    table.index(['started_at']);
    table.index(['resolved_by_ai']);
  });
}

export async function down(knex: Knex): Promise<void> {
  return knex.schema.dropTable('conversations');
}