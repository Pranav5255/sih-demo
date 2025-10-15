import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('user_sessions', (table) => {
    // Primary key
    table.uuid('session_id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    
    // User reference
    table.uuid('user_id').notNullable();
    
    // Token hashes for security
    table.string('token_hash', 255).notNullable().unique();
    table.string('refresh_token_hash', 255).notNullable().unique();
    
    // Session metadata
    table.timestamp('expires_at').notNullable();
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('last_activity').notNullable().defaultTo(knex.fn.now());
    
    // Optional tracking data
    table.string('ip_address', 45).nullable(); // IPv6 compatible
    table.text('user_agent').nullable();
    
    // Indexes
    table.index(['user_id'], 'idx_user_sessions_user_id');
    table.index(['token_hash'], 'idx_user_sessions_token_hash');
    table.index(['refresh_token_hash'], 'idx_user_sessions_refresh_token_hash');
    table.index(['expires_at'], 'idx_user_sessions_expires_at');
    table.index(['created_at'], 'idx_user_sessions_created_at');
    
    // Foreign key constraint
    table.foreign('user_id').references('user_id').inTable('users').onDelete('CASCADE');
  });

  console.log('✅ Created user_sessions table');
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('user_sessions');
  console.log('✅ Dropped user_sessions table');
}