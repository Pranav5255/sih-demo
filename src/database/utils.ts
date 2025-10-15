import { db } from './connection';
import { TABLE_NAMES } from '../types/database';

/**
 * Reset database by truncating all tables
 */
export async function resetDatabase(): Promise<void> {
  try {
    // Disable foreign key checks temporarily
    await db.raw('SET session_replication_role = replica;');
    
    // Truncate all tables in reverse dependency order
    const tables = [
      TABLE_NAMES.CONVERSATION_MESSAGES,
      TABLE_NAMES.CONVERSATIONS,
      TABLE_NAMES.AUDIT_LOGS,
      TABLE_NAMES.SYNC_LOGS,
      TABLE_NAMES.TICKETS,
      TABLE_NAMES.CATEGORIES,
      TABLE_NAMES.TEAMS,
    ];
    
    for (const table of tables) {
      await db(table).truncate();
    }
    
    // Re-enable foreign key checks
    await db.raw('SET session_replication_role = DEFAULT;');
    
    console.log('Database reset completed successfully');
  } catch (error) {
    console.error('Error resetting database:', error);
    throw error;
  }
}

/**
 * Clean up old data based on retention policies
 */
export async function cleanupOldData(options: {
  auditLogRetentionDays?: number;
  syncLogRetentionDays?: number;
  closedTicketRetentionDays?: number;
  conversationRetentionDays?: number;
} = {}): Promise<{
  auditLogsDeleted: number;
  syncLogsDeleted: number;
  conversationsDeleted: number;
  messagesDeleted: number;
}> {
  const {
    auditLogRetentionDays = 90,
    syncLogRetentionDays = 30,
    closedTicketRetentionDays = 365,
    conversationRetentionDays = 30,
  } = options;

  try {
    const results = {
      auditLogsDeleted: 0,
      syncLogsDeleted: 0,
      conversationsDeleted: 0,
      messagesDeleted: 0,
    };

    // Clean up old audit logs
    const auditCutoff = new Date(Date.now() - auditLogRetentionDays * 24 * 60 * 60 * 1000);
    results.auditLogsDeleted = await db(TABLE_NAMES.AUDIT_LOGS)
      .where('timestamp', '<', auditCutoff)
      .del();

    // Clean up old sync logs (keep failed ones)
    const syncCutoff = new Date(Date.now() - syncLogRetentionDays * 24 * 60 * 60 * 1000);
    results.syncLogsDeleted = await db(TABLE_NAMES.SYNC_LOGS)
      .where('created_at', '<', syncCutoff)
      .where('status', '!=', 'failed')
      .del();

    // Clean up old conversations
    const conversationCutoff = new Date(Date.now() - conversationRetentionDays * 24 * 60 * 60 * 1000);
    
    // First get conversation IDs to delete
    const oldConversations = await db(TABLE_NAMES.CONVERSATIONS)
      .where('started_at', '<', conversationCutoff)
      .whereNotNull('ended_at')
      .select('conversation_id');

    if (oldConversations.length > 0) {
      const conversationIds = oldConversations.map(c => c.conversation_id);
      
      // Delete messages first
      results.messagesDeleted = await db(TABLE_NAMES.CONVERSATION_MESSAGES)
        .whereIn('conversation_id', conversationIds)
        .del();
      
      // Then delete conversations
      results.conversationsDeleted = await db(TABLE_NAMES.CONVERSATIONS)
        .whereIn('conversation_id', conversationIds)
        .del();
    }

    console.log('Database cleanup completed:', results);
    return results;
  } catch (error) {
    console.error('Error during database cleanup:', error);
    throw error;
  }
}

/**
 * Get database statistics
 */
export async function getDatabaseStats(): Promise<{
  tables: Record<string, { count: number; size?: string }>;
  totalSize?: string;
}> {
  try {
    const stats: Record<string, { count: number; size?: string }> = {};
    
    // Get row counts for all tables
    const tables = Object.values(TABLE_NAMES);
    
    for (const table of tables) {
      const result = await db(table).count('* as count').first();
      stats[table] = {
        count: parseInt(result?.count as string) || 0,
      };
    }
    
    // Try to get table sizes (PostgreSQL specific)
    try {
      const sizeQuery = `
        SELECT 
          schemaname,
          tablename,
          pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as size
        FROM pg_tables 
        WHERE schemaname = 'public'
        AND tablename IN (${tables.map(() => '?').join(',')})
      `;
      
      const sizeResults = await db.raw(sizeQuery, tables);
      
      sizeResults.rows.forEach((row: any) => {
        if (stats[row.tablename]) {
          stats[row.tablename].size = row.size;
        }
      });
      
      // Get total database size
      const totalSizeResult = await db.raw(`
        SELECT pg_size_pretty(pg_database_size(current_database())) as total_size
      `);
      
      return {
        tables: stats,
        totalSize: totalSizeResult.rows[0]?.total_size,
      };
    } catch (sizeError) {
      // Size queries failed, return without size info
      return { tables: stats };
    }
  } catch (error) {
    console.error('Error getting database stats:', error);
    throw error;
  }
}

/**
 * Vacuum and analyze database for performance
 */
export async function optimizeDatabase(): Promise<void> {
  try {
    const tables = Object.values(TABLE_NAMES);
    
    for (const table of tables) {
      await db.raw(`VACUUM ANALYZE ${table}`);
    }
    
    console.log('Database optimization completed');
  } catch (error) {
    console.error('Error optimizing database:', error);
    throw error;
  }
}

/**
 * Check database health
 */
export async function checkDatabaseHealth(): Promise<{
  connected: boolean;
  version?: string;
  activeConnections?: number;
  maxConnections?: number;
  errors: string[];
}> {
  const health = {
    connected: false,
    errors: [] as string[],
  };
  
  try {
    // Test basic connectivity
    await db.raw('SELECT 1');
    health.connected = true;
    
    // Get PostgreSQL version
    const versionResult = await db.raw('SELECT version()');
    health.version = versionResult.rows[0]?.version;
    
    // Get connection info
    const connectionResult = await db.raw(`
      SELECT 
        count(*) as active_connections,
        setting as max_connections
      FROM pg_stat_activity, pg_settings 
      WHERE pg_settings.name = 'max_connections'
      GROUP BY setting
    `);
    
    if (connectionResult.rows[0]) {
      health.activeConnections = parseInt(connectionResult.rows[0].active_connections);
      health.maxConnections = parseInt(connectionResult.rows[0].max_connections);
    }
    
  } catch (error) {
    health.errors.push(`Database connection failed: ${error.message}`);
  }
  
  return health;
}