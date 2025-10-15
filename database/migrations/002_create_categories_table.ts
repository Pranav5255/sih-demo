import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  return knex.schema.createTable('categories', (table) => {
    table.string('category_id', 100).primary();
    table.string('category_name', 255).notNullable();
    table.string('default_team_id', 100).references('team_id').inTable('teams');
    table.string('auto_priority', 20).defaultTo('medium').checkIn(['low', 'medium', 'high', 'critical']);
    table.boolean('self_service_enabled').defaultTo(false);
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());
    
    // Indexes
    table.index(['category_name']);
    table.index(['default_team_id']);
  });
}

export async function down(knex: Knex): Promise<void> {
  return knex.schema.dropTable('categories');
}