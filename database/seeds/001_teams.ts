import { Knex } from 'knex';

export async function seed(knex: Knex): Promise<void> {
  // Clear existing entries
  await knex('teams').del();

  // Insert seed entries
  await knex('teams').insert([
    {
      team_id: 'infrastructure',
      team_name: 'Infrastructure Team',
      email: 'infrastructure@powergrid.com',
      manager_email: 'infra-manager@powergrid.com',
      sms_notification_enabled: true,
    },
    {
      team_id: 'application',
      team_name: 'Application Support Team',
      email: 'application@powergrid.com',
      manager_email: 'app-manager@powergrid.com',
      sms_notification_enabled: true,
    },
    {
      team_id: 'network',
      team_name: 'Network Team',
      email: 'network@powergrid.com',
      manager_email: 'network-manager@powergrid.com',
      sms_notification_enabled: true,
    },
    {
      team_id: 'security',
      team_name: 'IT Security Team',
      email: 'security@powergrid.com',
      manager_email: 'security-manager@powergrid.com',
      sms_notification_enabled: true,
    },
    {
      team_id: 'communication',
      team_name: 'Communication Team',
      email: 'communication@powergrid.com',
      manager_email: 'comm-manager@powergrid.com',
      sms_notification_enabled: false,
    },
    {
      team_id: 'general',
      team_name: 'General IT Support',
      email: 'support@powergrid.com',
      manager_email: 'it-manager@powergrid.com',
      sms_notification_enabled: false,
    },
  ]);
}