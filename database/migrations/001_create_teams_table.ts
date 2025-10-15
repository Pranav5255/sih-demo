import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  return knex.schema.createTable('teams', (table) => {
    table.string('team_id', 100).primary();
    table.string('team_name', 255).notNullable();
    table.string('email', 255);
    table.string('manager_email', 255);
    table.boolean('sms_notification_enabled').defaultTo(false);
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());
    
    // Indexes
    table.index(['team_name']);
  });
}

export async function down(knex: Knex): Promise<void> {
  return knex.schema.dropTable('teams');
}