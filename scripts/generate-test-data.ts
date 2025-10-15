#!/usr/bin/env ts-node

import { db } from '../src/database/connection';
import { TicketRepository, TeamRepository, CategoryRepository } from '../src/repositories';

interface TestDataOptions {
  tickets: number;
  conversations: number;
  users: string[];
}

const defaultOptions: TestDataOptions = {
  tickets: 50,
  conversations: 20,
  users: [
    'john.doe@powergrid.com',
    'jane.smith@powergrid.com',
    'mike.johnson@powergrid.com',
    'sarah.wilson@powergrid.com',
    'david.brown@powergrid.com',
    'lisa.garcia@powergrid.com',
    'robert.taylor@powergrid.com',
    'emily.davis@powergrid.com',
    'chris.martinez@powergrid.com',
    'amanda.rodriguez@powergrid.com',
  ],
};

const ticketSubjects = [
  'Cannot access company VPN',
  'Password reset request',
  'Printer not working',
  'Email not syncing',
  'Software installation request',
  'Network drive access issue',
  'Laptop hardware failure',
  'Unable to connect to WiFi',
  'Slow computer performance',
  'Application crash error',
  'File server down',
  'Phone system issues',
  'Monitor display problems',
  'Keyboard not responding',
  'Mouse not working',
  'Internet connection slow',
  'Outlook not opening',
  'Excel file corrupted',
  'PowerPoint presentation issues',
  'Teams meeting problems',
];

const ticketDescriptions = [
  'Getting connection timeout errors when trying to connect.',
  'I forgot my password and need to reset it urgently.',
  'The printer is showing error codes and not printing.',
  'My email has not synced for the past few days.',
  'I need this software installed for my project work.',
  'Cannot access the shared drive with my credentials.',
  'The hardware seems to be failing and needs replacement.',
  'WiFi network is not visible on my device.',
  'Computer is running very slowly and freezing.',
  'The application crashes every time I try to open it.',
  'Cannot connect to the file server this morning.',
  'Phone system is not working properly.',
  'Monitor is flickering and sometimes goes black.',
  'Keyboard keys are not responding when pressed.',
  'Mouse cursor is not moving smoothly.',
  'Internet speed is very slow compared to usual.',
  'Outlook application will not start up.',
  'Excel file shows corruption error when opening.',
  'PowerPoint slides are not displaying correctly.',
  'Cannot join Teams meetings due to audio issues.',
];

const categories = ['hardware', 'software', 'network', 'access', 'email', 'general'];
const priorities = ['low', 'medium', 'high', 'critical'];
const statuses = ['open', 'assigned', 'resolved', 'closed'];
const sources = ['chatbot', 'email', 'glpi', 'solman'];

function getRandomItem<T>(array: T[]): T {
  return array[Math.floor(Math.random() * array.length)];
}

function getRandomDate(daysBack: number): Date {
  const now = new Date();
  const randomDays = Math.floor(Math.random() * daysBack);
  return new Date(now.getTime() - randomDays * 24 * 60 * 60 * 1000);
}

async function generateTestTickets(count: number, users: string[]): Promise<void> {
  const ticketRepo = new TicketRepository();
  const teams = await new TeamRepository().findAll();
  
  console.log(`🎫 Generating ${count} test tickets...`);
  
  for (let i = 0; i < count; i++) {
    const createdAt = getRandomDate(30); // Within last 30 days
    const status = getRandomItem(statuses) as any;
    
    let resolvedAt: Date | undefined;
    let closedAt: Date | undefined;
    
    if (status === 'resolved' || status === 'closed') {
      resolvedAt = new Date(createdAt.getTime() + Math.random() * 7 * 24 * 60 * 60 * 1000);
      if (status === 'closed') {
        closedAt = new Date(resolvedAt.getTime() + Math.random() * 2 * 24 * 60 * 60 * 1000);
      }
    }
    
    const ticketData = {
      source: getRandomItem(sources) as any,
      user_id: getRandomItem(users),
      subject: getRandomItem(ticketSubjects),
      description: getRandomItem(ticketDescriptions),
      status,
      priority: getRandomItem(priorities) as any,
      category: getRandomItem(categories),
      assigned_team: status !== 'open' ? getRandomItem(teams).team_id : undefined,
      created_at: createdAt,
      updated_at: new Date(createdAt.getTime() + Math.random() * 24 * 60 * 60 * 1000),
      resolved_at: resolvedAt,
      closed_at: closedAt,
    };
    
    await db('tickets').insert(ticketData);
    
    if ((i + 1) % 10 === 0) {
      console.log(`   Created ${i + 1}/${count} tickets`);
    }
  }
  
  console.log('✅ Test tickets generated successfully');
}

async function generateTestConversations(count: number, users: string[]): Promise<void> {
  console.log(`💬 Generating ${count} test conversations...`);
  
  // Get some tickets to link conversations to
  const tickets = await db('tickets').select('ticket_id', 'user_id').limit(count);
  
  for (let i = 0; i < count; i++) {
    const startedAt = getRandomDate(7); // Within last 7 days
    const endedAt = Math.random() > 0.3 ? new Date(startedAt.getTime() + Math.random() * 2 * 60 * 60 * 1000) : null;
    
    const conversationData = {
      user_id: getRandomItem(users),
      ticket_id: tickets[i]?.ticket_id,
      started_at: startedAt,
      ended_at: endedAt,
      context: JSON.stringify({
        intent: getRandomItem(['password_reset', 'vpn_issue', 'software_help', 'hardware_problem']),
        entities: { category: getRandomItem(categories) },
        resolved: !!endedAt,
      }),
      resolved_by_ai: Math.random() > 0.7,
    };
    
    const [conversation] = await db('conversations').insert(conversationData).returning('*');
    
    // Generate 2-5 messages per conversation
    const messageCount = Math.floor(Math.random() * 4) + 2;
    for (let j = 0; j < messageCount; j++) {
      const messageData = {
        conversation_id: conversation.conversation_id,
        sender: j % 2 === 0 ? 'user' : 'bot',
        message_text: j % 2 === 0 
          ? 'I need help with my computer issue'
          : 'I understand your concern. Let me help you with that.',
        intent: j % 2 === 0 ? 'help_request' : 'assistance_offer',
        timestamp: new Date(startedAt.getTime() + j * 2 * 60 * 1000), // 2 minutes apart
      };
      
      await db('conversation_messages').insert(messageData);
    }
    
    if ((i + 1) % 5 === 0) {
      console.log(`   Created ${i + 1}/${count} conversations`);
    }
  }
  
  console.log('✅ Test conversations generated successfully');
}

async function main(): Promise<void> {
  try {
    const options = { ...defaultOptions };
    
    // Parse command line arguments
    const args = process.argv.slice(2);
    for (let i = 0; i < args.length; i += 2) {
      const key = args[i]?.replace('--', '');
      const value = args[i + 1];
      
      if (key === 'tickets' && value) {
        options.tickets = parseInt(value);
      } else if (key === 'conversations' && value) {
        options.conversations = parseInt(value);
      }
    }
    
    console.log('🚀 Starting test data generation...');
    console.log(`   Tickets: ${options.tickets}`);
    console.log(`   Conversations: ${options.conversations}`);
    console.log(`   Users: ${options.users.length}`);
    
    await generateTestTickets(options.tickets, options.users);
    await generateTestConversations(options.conversations, options.users);
    
    console.log('\n🎉 Test data generation completed successfully!');
  } catch (error) {
    console.error('❌ Test data generation failed:', error);
    process.exit(1);
  } finally {
    await db.destroy();
  }
}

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

main();