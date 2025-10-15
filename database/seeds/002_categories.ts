import { Knex } from 'knex';

export async function seed(knex: Knex): Promise<void> {
  // Clear existing entries
  await knex('categories').del();

  // Insert seed entries
  await knex('categories').insert([
    {
      category_id: 'hardware',
      category_name: 'Hardware Issues',
      default_team_id: 'infrastructure',
      auto_priority: 'medium',
      self_service_enabled: false,
    },
    {
      category_id: 'software',
      category_name: 'Software Support',
      default_team_id: 'application',
      auto_priority: 'medium',
      self_service_enabled: true,
    },
    {
      category_id: 'network',
      category_name: 'Network Connectivity',
      default_team_id: 'network',
      auto_priority: 'high',
      self_service_enabled: false,
    },
    {
      category_id: 'access',
      category_name: 'Access Management',
      default_team_id: 'security',
      auto_priority: 'high',
      self_service_enabled: true,
    },
    {
      category_id: 'email',
      category_name: 'Email/Communication Tools',
      default_team_id: 'communication',
      auto_priority: 'medium',
      self_service_enabled: true,
    },
    {
      category_id: 'password',
      category_name: 'Password Reset',
      default_team_id: 'security',
      auto_priority: 'low',
      self_service_enabled: true,
    },
    {
      category_id: 'vpn',
      category_name: 'VPN Setup',
      default_team_id: 'network',
      auto_priority: 'medium',
      self_service_enabled: true,
    },
    {
      category_id: 'printer',
      category_name: 'Printer Issues',
      default_team_id: 'infrastructure',
      auto_priority: 'low',
      self_service_enabled: true,
    },
    {
      category_id: 'general',
      category_name: 'General IT Support',
      default_team_id: 'general',
      auto_priority: 'medium',
      self_service_enabled: false,
    },
  ]);
}