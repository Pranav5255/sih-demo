import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  return knex.schema.createTable('tickets', (table) => {
    table.uuid('ticket_id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('source', 20).notNullable().checkIn(['chatbot', 'email', 'glpi', 'solman']);
    table.string('user_id', 255).notNullable();
    table.text('subject').notNullable();
    table.text('description').notNullable();
    table.string('status', 20).notNullable().checkIn(['open', 'assigned', 'resolved', 'closed']).defaultTo('open');
    table.string('priority', 20).notNullable().checkIn(['low', 'medium', 'high', 'critical']).defaultTo('medium');
    table.string('category', 255).notNullable();
    table.string('assigned_team', 255).references('team_id').inTable('teams');
    table.string('external_glpi_id', 100);
    table.string('external_solman_id', 100);
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());
    table.timestamp('resolved_at');
    table.timestamp('closed_at');
    
    // Indexes for performance
    table.index(['user_id']);
    table.index(['status']);
    table.index(['assigned_team']);
    table.index(['created_at']);
    table.index(['external_glpi_id', 'external_solman_id']);
    table.index(['priority']);
    table.index(['category']);
    
    // Composite indexes for common queries
    table.index(['user_id', 'status']);
    table.index(['assigned_team', 'status']);
  });
}

export async function down(knex: Knex): Promise<void> {
  return knex.schema.dropTable('tickets');
}