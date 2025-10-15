import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Create the trigger function
  await knex.raw(`
    CREATE OR REPLACE FUNCTION update_updated_at_column()
    RETURNS TRIGGER AS $$
    BEGIN
        NEW.updated_at = CURRENT_TIMESTAMP;
        RETURN NEW;
    END;
    $$ language 'plpgsql';
  `);

  // Create triggers for all tables with updated_at column
  const tables = ['teams', 'categories', 'tickets', 'conversations', 'users'];
  
  for (const tableName of tables) {
    await knex.raw(`
      CREATE TRIGGER update_${tableName}_updated_at 
      BEFORE UPDATE ON ${tableName} 
      FOR EACH ROW 
      EXECUTE FUNCTION update_updated_at_column();
    `);
  }
}

export async function down(knex: Knex): Promise<void> {
  // Drop triggers
  const tables = ['teams', 'categories', 'tickets', 'conversations', 'users'];
  
  for (const tableName of tables) {
    await knex.raw(`DROP TRIGGER IF EXISTS update_${tableName}_updated_at ON ${tableName};`);
  }
  
  // Drop the trigger function
  await knex.raw('DROP FUNCTION IF EXISTS update_updated_at_column();');
}