import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('notification_preferences', (table) => {
    table.uuid('preference_id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('user_id').notNullable();
    table.enum('notification_type', [
      'ticket_created',
      'ticket_updated', 
      'ticket_assigned',
      'ticket_resolved',
      'ticket_closed',
      'high_priority_alert'
    ]).notNullable();
    table.enum('delivery_method', ['email', 'sms', 'both']).notNullable().defaultTo('email');
    table.boolean('enabled').notNullable().defaultTo(true);
    table.string('email_address').nullable();
    table.string('phone_number').nullable();
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());

    // Indexes
    table.index(['user_id']);
    table.index(['notification_type']);
    table.unique(['user_id', 'notification_type']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('notification_preferences');
}