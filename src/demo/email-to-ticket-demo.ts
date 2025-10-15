#!/usr/bin/env ts-node

/**
 * Email-to-Ticket Conversion Demo
 * 
 * This script demonstrates the complete email-to-ticket conversion pipeline
 * including AI classification, ticket creation, and auto-reply functionality.
 */

import { EmailMessage } from '../types/email';
import { EmailToTicketService } from '../services/EmailToTicketService';

// Sample email messages for testing
const sampleEmails: EmailMessage[] = [
  {
    messageId: 'demo-email-001',
    from: 'john.doe@powergrid.com',
    to: ['support@powergrid.com'],
    subject: 'Password Reset Request',
    body: 'Hi, I forgot my password and cannot access my email account. Please help me reset it.',
    attachments: [],
    receivedAt: new Date('2024-01-15T10:00:00Z'),
    headers: {
      'message-id': 'demo-email-001',
      'date': 'Mon, 15 Jan 2024 10:00:00 +0000'
    }
  },
  {
    messageId: 'demo-email-002',
    from: 'jane.smith@powergrid.com',
    to: ['support@powergrid.com'],
    subject: 'URGENT: VPN Connection Issues',
    body: 'I cannot connect to the VPN and this is blocking my work. The error message says "Connection timeout". Please help urgently.',
    attachments: [],
    receivedAt: new Date('2024-01-15T11:30:00Z'),
    headers: {
      'message-id': 'demo-email-002',
      'date': 'Mon, 15 Jan 2024 11:30:00 +0000'
    }
  },
  {
    messageId: 'demo-email-003',
    from: 'mike.wilson@powergrid.com',
    to: ['support@powergrid.com'],
    subject: 'Printer Not Working',
    body: 'The printer on the 3rd floor is not working. It shows a paper jam error but I cannot find any jammed paper.',
    attachments: [
      {
        filename: 'printer-error.jpg',
        contentType: 'image/jpeg',
        size: 2048,
        content: Buffer.from('fake image data')
      }
    ],
    receivedAt: new Date('2024-01-15T14:15:00Z'),
    headers: {
      'message-id': 'demo-email-003',
      'date': 'Mon, 15 Jan 2024 14:15:00 +0000'
    }
  },
  {
    messageId: 'demo-email-004',
    from: 'noreply@system.com',
    to: ['support@powergrid.com'],
    subject: 'Auto-reply: Out of office',
    body: 'This is an automatic reply. I am currently out of office.',
    attachments: [],
    receivedAt: new Date('2024-01-15T15:00:00Z'),
    headers: {
      'auto-submitted': 'auto-replied'
    }
  }
];

async function demonstrateEmailToTicketConversion() {
  console.log('🚀 Email-to-Ticket Conversion Demo');
  console.log('=====================================\n');

  const emailToTicketService = new EmailToTicketService();

  for (const email of sampleEmails) {
    console.log(`📧 Processing Email: ${email.messageId}`);
    console.log(`   From: ${email.from}`);
    console.log(`   Subject: ${email.subject}`);
    console.log(`   Attachments: ${email.attachments.length}`);
    
    try {
      const result = await emailToTicketService.processEmailToTicket(email);
      
      if (result.success) {
        console.log(`   ✅ Success: Ticket ${result.ticketId} created`);
        console.log(`   ⏱️  Processing time: ${result.processingTime}ms`);
      } else {
        console.log(`   ❌ Failed: ${result.error}`);
      }
    } catch (error) {
      console.log(`   💥 Error: ${(error as Error).message}`);
    }
    
    console.log('');
  }

  // Demonstrate batch processing
  console.log('📦 Batch Processing Demo');
  console.log('========================\n');

  try {
    const batchResults = await emailToTicketService.processEmailBatch(sampleEmails);
    
    console.log(`Processed ${batchResults.length} emails:`);
    batchResults.forEach((result, index) => {
      const email = sampleEmails[index];
      if (result.success) {
        console.log(`   ✅ ${email?.messageId}: Ticket ${result.ticketId}`);
      } else {
        console.log(`   ❌ ${email?.messageId}: ${result.error}`);
      }
    });
    
    const successCount = batchResults.filter(r => r.success).length;
    console.log(`\n📊 Results: ${successCount}/${batchResults.length} successful`);
    
  } catch (error) {
    console.log(`💥 Batch processing error: ${(error as Error).message}`);
  }
}

// Classification examples
function demonstrateClassificationExamples() {
  console.log('\n🧠 AI Classification Examples');
  console.log('==============================\n');

  const classificationExamples = [
    {
      content: 'I forgot my password and need help resetting it',
      expectedCategory: 'Access Management',
      expectedPriority: 'high'
    },
    {
      content: 'VPN connection keeps dropping every few minutes',
      expectedCategory: 'Network Connectivity', 
      expectedPriority: 'medium'
    },
    {
      content: 'URGENT: Server is down and users cannot access applications',
      expectedCategory: 'Hardware Issues',
      expectedPriority: 'critical'
    },
    {
      content: 'Microsoft Office installation failed with error code 0x80070005',
      expectedCategory: 'Software Support',
      expectedPriority: 'medium'
    },
    {
      content: 'Cannot send emails from Outlook, getting authentication errors',
      expectedCategory: 'Email/Communication Tools',
      expectedPriority: 'medium'
    }
  ];

  classificationExamples.forEach((example, index) => {
    console.log(`Example ${index + 1}:`);
    console.log(`   Content: "${example.content}"`);
    console.log(`   Expected Category: ${example.expectedCategory}`);
    console.log(`   Expected Priority: ${example.expectedPriority}`);
    console.log('');
  });
}

// Priority determination examples
function demonstratePriorityLogic() {
  console.log('🎯 Priority Determination Logic');
  console.log('===============================\n');

  const priorityExamples = [
    {
      scenario: 'Access Management + Urgent Keywords',
      subject: 'URGENT: Cannot access system',
      category: 'Access Management',
      expectedPriority: 'critical'
    },
    {
      scenario: 'Access Management (Normal)',
      subject: 'Password reset needed',
      category: 'Access Management', 
      expectedPriority: 'high'
    },
    {
      scenario: 'Network Issue + Urgent Keywords',
      subject: 'CRITICAL: Network outage',
      category: 'Network Connectivity',
      expectedPriority: 'high'
    },
    {
      scenario: 'General Software Issue',
      subject: 'Excel not opening properly',
      category: 'Software Support',
      expectedPriority: 'medium'
    },
    {
      scenario: 'Low Confidence Classification',
      subject: 'General question',
      category: 'General IT Support',
      expectedPriority: 'low'
    }
  ];

  priorityExamples.forEach((example, index) => {
    console.log(`${index + 1}. ${example.scenario}:`);
    console.log(`   Subject: "${example.subject}"`);
    console.log(`   Category: ${example.category}`);
    console.log(`   Expected Priority: ${example.expectedPriority}`);
    console.log('');
  });
}

// Auto-reply examples
function demonstrateAutoReplyLogic() {
  console.log('📬 Auto-Reply Detection Logic');
  console.log('=============================\n');

  const autoReplyExamples = [
    {
      type: 'Subject-based',
      email: { subject: 'Auto-reply: Out of office', from: 'user@powergrid.com' },
      shouldSkip: true
    },
    {
      type: 'Header-based',
      email: { subject: 'Normal subject', from: 'user@powergrid.com', headers: { 'auto-submitted': 'auto-replied' } },
      shouldSkip: true
    },
    {
      type: 'Sender-based',
      email: { subject: 'System notification', from: 'noreply@system.com' },
      shouldSkip: true
    },
    {
      type: 'Normal email',
      email: { subject: 'Help needed', from: 'user@powergrid.com' },
      shouldSkip: false
    }
  ];

  autoReplyExamples.forEach((example, index) => {
    console.log(`${index + 1}. ${example.type}:`);
    console.log(`   Subject: "${example.email.subject}"`);
    console.log(`   From: ${example.email.from}`);
    if ('headers' in example.email) {
      console.log(`   Headers: ${JSON.stringify(example.email.headers)}`);
    }
    console.log(`   Should Skip: ${example.shouldSkip ? '✅ Yes' : '❌ No'}`);
    console.log('');
  });
}

// Main execution
async function main() {
  try {
    await demonstrateEmailToTicketConversion();
    demonstrateClassificationExamples();
    demonstratePriorityLogic();
    demonstrateAutoReplyLogic();
    
    console.log('✨ Demo completed successfully!');
    console.log('\nKey Features Demonstrated:');
    console.log('• Email parsing and content extraction');
    console.log('• AI-powered intent classification');
    console.log('• Automatic category and priority assignment');
    console.log('• Ticket creation with audit logging');
    console.log('• Auto-reply email generation');
    console.log('• Auto-reply detection and filtering');
    console.log('• Batch email processing');
    console.log('• Error handling and fallback mechanisms');
    
  } catch (error) {
    console.error('Demo failed:', error);
    process.exit(1);
  }
}

// Run the demo if this file is executed directly
if (require.main === module) {
  main().catch(console.error);
}

export {
  demonstrateEmailToTicketConversion,
  demonstrateClassificationExamples,
  demonstratePriorityLogic,
  demonstrateAutoReplyLogic
};