import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('notification_delivery_log', (table) => {
    table.uuid('delivery_id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('ticket_id').nullable().references('ticket_id').inTable('tickets').onDelete('CASCADE');
    table.string('user_id').notNullable();
    table.enum('notification_type', [
      'ticket_created',
      'ticket_updated', 
      'ticket_assigned',
      'ticket_resolved',
      'ticket_closed',
      'high_priority_alert'
    ]).notNullable();
    table.enum('delivery_method', ['email', 'sms']).notNullable();
    table.string('recipient').notNullable(); // email address or phone number
    table.enum('status', ['pending', 'sent', 'delivered', 'failed', 'bounced']).notNullable().defaultTo('pending');
    table.string('external_message_id').nullable(); // from email provider or SMS service
    table.text('error_message').nullable();
    table.integer('retry_count').notNullable().defaultTo(0);
    table.timestamp('sent_at').nullable();
    table.timestamp('delivered_at').nullable();
    table.timestamp('failed_at').nullable();
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());

    // Indexes
    table.index(['ticket_id']);
    table.index(['user_id']);
    table.index(['status']);
    table.index(['notification_type']);
    table.index(['created_at']);
    table.index(['external_message_id']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('notification_delivery_log');
}