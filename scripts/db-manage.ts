#!/usr/bin/env ts-node

import { program } from 'commander';
import { db } from '../src/database/connection';
import { resetDatabase, cleanupOldData, getDatabaseStats, optimizeDatabase, checkDatabaseHealth } from '../src/database/utils';

program
  .name('db-manage')
  .description('Database management utilities for POWERGRID Unified Ticketing System')
  .version('1.0.0');

program
  .command('reset')
  .description('Reset database by truncating all tables')
  .option('--confirm', 'Confirm the reset operation')
  .action(async (options) => {
    if (!options.confirm) {
      console.log('⚠️  This will delete ALL data in the database!');
      console.log('Use --confirm flag to proceed: npm run db:reset -- --confirm');
      process.exit(1);
    }
    
    try {
      console.log('🔄 Resetting database...');
      await resetDatabase();
      console.log('✅ Database reset completed successfully');
    } catch (error) {
      console.error('❌ Database reset failed:', error);
      process.exit(1);
    } finally {
      await db.destroy();
    }
  });

program
  .command('cleanup')
  .description('Clean up old data based on retention policies')
  .option('--audit-days <days>', 'Audit log retention days', '90')
  .option('--sync-days <days>', 'Sync log retention days', '30')
  .option('--conversation-days <days>', 'Conversation retention days', '30')
  .action(async (options) => {
    try {
      console.log('🧹 Cleaning up old data...');
      const results = await cleanupOldData({
        auditLogRetentionDays: parseInt(options.auditDays),
        syncLogRetentionDays: parseInt(options.syncDays),
        conversationRetentionDays: parseInt(options.conversationDays),
      });
      
      console.log('✅ Cleanup completed:');
      console.log(`   - Audit logs deleted: ${results.auditLogsDeleted}`);
      console.log(`   - Sync logs deleted: ${results.syncLogsDeleted}`);
      console.log(`   - Conversations deleted: ${results.conversationsDeleted}`);
      console.log(`   - Messages deleted: ${results.messagesDeleted}`);
    } catch (error) {
      console.error('❌ Cleanup failed:', error);
      process.exit(1);
    } finally {
      await db.destroy();
    }
  });

program
  .command('stats')
  .description('Show database statistics')
  .action(async () => {
    try {
      console.log('📊 Getting database statistics...');
      const stats = await getDatabaseStats();
      
      console.log('\n📋 Table Statistics:');
      Object.entries(stats.tables).forEach(([table, info]) => {
        const size = info.size ? ` (${info.size})` : '';
        console.log(`   ${table}: ${info.count.toLocaleString()} rows${size}`);
      });
      
      if (stats.totalSize) {
        console.log(`\n💾 Total Database Size: ${stats.totalSize}`);
      }
    } catch (error) {
      console.error('❌ Failed to get stats:', error);
      process.exit(1);
    } finally {
      await db.destroy();
    }
  });

program
  .command('optimize')
  .description('Optimize database performance (VACUUM ANALYZE)')
  .action(async () => {
    try {
      console.log('⚡ Optimizing database...');
      await optimizeDatabase();
      console.log('✅ Database optimization completed');
    } catch (error) {
      console.error('❌ Optimization failed:', error);
      process.exit(1);
    } finally {
      await db.destroy();
    }
  });

program
  .command('health')
  .description('Check database health')
  .action(async () => {
    try {
      console.log('🏥 Checking database health...');
      const health = await checkDatabaseHealth();
      
      console.log(`\n🔌 Connection: ${health.connected ? '✅ Connected' : '❌ Disconnected'}`);
      
      if (health.version) {
        console.log(`📦 Version: ${health.version.split(' ')[0]} ${health.version.split(' ')[1]}`);
      }
      
      if (health.activeConnections !== undefined && health.maxConnections !== undefined) {
        const usage = ((health.activeConnections / health.maxConnections) * 100).toFixed(1);
        console.log(`🔗 Connections: ${health.activeConnections}/${health.maxConnections} (${usage}%)`);
      }
      
      if (health.errors.length > 0) {
        console.log('\n❌ Errors:');
        health.errors.forEach(error => console.log(`   - ${error}`));
        process.exit(1);
      } else {
        console.log('\n✅ Database is healthy');
      }
    } catch (error) {
      console.error('❌ Health check failed:', error);
      process.exit(1);
    } finally {
      await db.destroy();
    }
  });

// Handle uncaught errors
process.on('uncaughtException', async (error) => {
  console.error('Uncaught Exception:', error);
  await db.destroy();
  process.exit(1);
});

process.on('unhandledRejection', async (reason) => {
  console.error('Unhandled Rejection:', reason);
  await db.destroy();
  process.exit(1);
});

program.parse();