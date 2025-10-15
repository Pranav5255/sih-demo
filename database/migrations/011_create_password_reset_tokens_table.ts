import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('password_reset_tokens', (table) => {
    // Primary key
    table.uuid('token_id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    
    // User reference
    table.uuid('user_id').notNullable();
    
    // Token hash for security
    table.string('token_hash', 255).notNullable().unique();
    
    // Token metadata
    table.timestamp('expires_at').notNullable();
    table.boolean('used').notNullable().defaultTo(false);
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    
    // Indexes
    table.index(['user_id'], 'idx_password_reset_tokens_user_id');
    table.index(['token_hash'], 'idx_password_reset_tokens_token_hash');
    table.index(['expires_at'], 'idx_password_reset_tokens_expires_at');
    table.index(['used'], 'idx_password_reset_tokens_used');
    table.index(['created_at'], 'idx_password_reset_tokens_created_at');
    
    // Foreign key constraint
    table.foreign('user_id').references('user_id').inTable('users').onDelete('CASCADE');
  });

  console.log('✅ Created password_reset_tokens table');
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('password_reset_tokens');
  console.log('✅ Dropped password_reset_tokens table');
}