import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  return knex.schema.createTable('conversation_messages', (table) => {
    table.uuid('message_id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('conversation_id').references('conversation_id').inTable('conversations').onDelete('CASCADE');
    table.string('sender', 20).notNullable().checkIn(['user', 'bot']);
    table.text('message_text').notNullable();
    table.string('intent', 100);
    table.jsonb('entities');
    table.timestamp('timestamp').defaultTo(knex.fn.now());
    
    // Indexes
    table.index(['conversation_id']);
    table.index(['timestamp']);
    table.index(['sender']);
    table.index(['intent']);
  });
}

export async function down(knex: Knex): Promise<void> {
  return knex.schema.dropTable('conversation_messages');
}