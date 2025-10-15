import { Knex } from 'knex';
import { BaseRepository } from './BaseRepository';
import { Team, TABLE_NAMES } from '../types/database';

export class TeamRepository extends BaseRepository<Team> {
  constructor() {
    super(TABLE_NAMES.TEAMS);
  }

  protected getIdColumn(): string {
    return 'team_id';
  }

  /**
   * Find team by name
   */
  async findByName(teamName: string, trx?: Knex.Transaction): Promise<Team | null> {
    const result = await this.query(trx).where('team_name', teamName).first();
    return result || null;
  }

  /**
   * Get all teams with their ticket counts
   */
  async getTeamsWithTicketCounts(trx?: Knex.Transaction): Promise<Array<Team & { ticket_count: number }>> {
    const query = this.query(trx)
      .leftJoin('tickets', 'teams.team_id', 'tickets.assigned_team')
      .select('teams.*')
      .count('tickets.ticket_id as ticket_count')
      .groupBy('teams.team_id')
      .orderBy('teams.team_name');
    
    return query;
  }

  /**
   * Get teams that have SMS notifications enabled
   */
  async getTeamsWithSmsEnabled(trx?: Knex.Transaction): Promise<Team[]> {
    return this.query(trx).where('sms_notification_enabled', true);
  }

  /**
   * Update team notification settings
   */
  async updateNotificationSettings(
    teamId: string,
    settings: {
      email?: string;
      manager_email?: string;
      sms_notification_enabled?: boolean;
    },
    trx?: Knex.Transaction
  ): Promise<Team | null> {
    return this.update(teamId, settings, trx);
  }
}