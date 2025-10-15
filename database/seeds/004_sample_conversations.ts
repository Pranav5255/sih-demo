import { Knex } from 'knex';

export async function seed(knex: Knex): Promise<void> {
  // Clear existing entries
  await knex('conversation_messages').del();
  await knex('conversations').del();

  // Get some ticket IDs for linking conversations
  const tickets = await knex('tickets').select('ticket_id', 'user_id').limit(3);

  // Insert sample conversations
  const conversations = await knex('conversations').insert([
    {
      conversation_id: knex.raw('gen_random_uuid()'),
      user_id: 'john.doe@powergrid.com',
      ticket_id: tickets[0]?.ticket_id,
      started_at: knex.raw("NOW() - INTERVAL '2 hours'"),
      ended_at: knex.raw("NOW() - INTERVAL '1 hour'"),
      context: JSON.stringify({
        intent: 'vpn_issue',
        entities: { location: 'home_office', error_type: 'connection_timeout' },
        resolved: true,
      }),
      resolved_by_ai: false,
    },
    {
      conversation_id: knex.raw('gen_random_uuid()'),
      user_id: 'jane.smith@powergrid.com',
      ticket_id: tickets[1]?.ticket_id,
      started_at: knex.raw("NOW() - INTERVAL '3 days'"),
      ended_at: knex.raw("NOW() - INTERVAL '2 days'"),
      context: JSON.stringify({
        intent: 'password_reset',
        entities: { account_type: 'domain_account' },
        resolved: true,
      }),
      resolved_by_ai: true,
    },
    {
      conversation_id: knex.raw('gen_random_uuid()'),
      user_id: 'mike.johnson@powergrid.com',
      started_at: knex.raw("NOW() - INTERVAL '30 minutes'"),
      context: JSON.stringify({
        intent: 'general_inquiry',
        entities: {},
        resolved: false,
      }),
      resolved_by_ai: false,
    },
  ]).returning('*');

  // Insert sample conversation messages
  if (conversations.length > 0) {
    await knex('conversation_messages').insert([
      // Conversation 1 - VPN Issue
      {
        conversation_id: conversations[0].conversation_id,
        sender: 'user',
        message_text: 'Hi, I cannot connect to the company VPN from home',
        intent: 'vpn_issue',
        entities: JSON.stringify({ issue_type: 'connection_failure' }),
        timestamp: knex.raw("NOW() - INTERVAL '2 hours'"),
      },
      {
        conversation_id: conversations[0].conversation_id,
        sender: 'bot',
        message_text: 'I understand you are having trouble connecting to the VPN. Can you tell me what error message you are seeing?',
        intent: 'information_gathering',
        timestamp: knex.raw("NOW() - INTERVAL '2 hours' + INTERVAL '1 minute'"),
      },
      {
        conversation_id: conversations[0].conversation_id,
        sender: 'user',
        message_text: 'It says connection timeout after trying to connect',
        intent: 'error_description',
        entities: JSON.stringify({ error_type: 'timeout' }),
        timestamp: knex.raw("NOW() - INTERVAL '2 hours' + INTERVAL '2 minutes'"),
      },
      {
        conversation_id: conversations[0].conversation_id,
        sender: 'bot',
        message_text: 'I have created a ticket for you with the Network team. They will help resolve this VPN connection issue. Your ticket ID is available in the dashboard.',
        intent: 'ticket_creation',
        timestamp: knex.raw("NOW() - INTERVAL '2 hours' + INTERVAL '3 minutes'"),
      },

      // Conversation 2 - Password Reset (AI Resolved)
      {
        conversation_id: conversations[1].conversation_id,
        sender: 'user',
        message_text: 'I forgot my password and need to reset it',
        intent: 'password_reset',
        entities: JSON.stringify({ account_type: 'domain' }),
        timestamp: knex.raw("NOW() - INTERVAL '3 days'"),
      },
      {
        conversation_id: conversations[1].conversation_id,
        sender: 'bot',
        message_text: 'I can help you reset your password. Please visit the self-service portal at https://password.powergrid.com and follow the instructions. You will need your employee ID and registered mobile number.',
        intent: 'self_service_guidance',
        timestamp: knex.raw("NOW() - INTERVAL '3 days' + INTERVAL '30 seconds'"),
      },
      {
        conversation_id: conversations[1].conversation_id,
        sender: 'user',
        message_text: 'Thank you, that worked perfectly!',
        intent: 'confirmation',
        timestamp: knex.raw("NOW() - INTERVAL '2 days' + INTERVAL '10 minutes'"),
      },

      // Conversation 3 - Ongoing conversation
      {
        conversation_id: conversations[2].conversation_id,
        sender: 'user',
        message_text: 'Hello, I need help with my computer',
        intent: 'general_inquiry',
        timestamp: knex.raw("NOW() - INTERVAL '30 minutes'"),
      },
      {
        conversation_id: conversations[2].conversation_id,
        sender: 'bot',
        message_text: 'Hello! I am here to help. Can you please describe what specific issue you are experiencing with your computer?',
        intent: 'information_gathering',
        timestamp: knex.raw("NOW() - INTERVAL '29 minutes'"),
      },
    ]);
  }
}