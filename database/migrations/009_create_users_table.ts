import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('users', (table) => {
    // Primary key
    table.uuid('user_id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    
    // User credentials and basic info
    table.string('email', 255).notNullable().unique();
    table.string('password_hash', 255).notNullable();
    table.string('first_name', 100).notNullable();
    table.string('last_name', 100).notNullable();
    
    // Role and team assignment
    table.enum('role', ['admin', 'it_manager', 'it_technician', 'employee']).notNullable();
    table.string('team_id', 100).nullable();
    
    // Account status
    table.boolean('is_active').notNullable().defaultTo(true);
    table.timestamp('last_login').nullable();
    
    // Timestamps
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at').notNullable().defaultTo(knex.fn.now());
    
    // Indexes
    table.index(['email'], 'idx_users_email');
    table.index(['role'], 'idx_users_role');
    table.index(['team_id'], 'idx_users_team_id');
    table.index(['is_active'], 'idx_users_is_active');
    table.index(['created_at'], 'idx_users_created_at');
    
    // Foreign key constraint
    table.foreign('team_id').references('team_id').inTable('teams').onDelete('SET NULL');
  });

  console.log('✅ Created users table');
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('users');
  console.log('✅ Dropped users table');
}