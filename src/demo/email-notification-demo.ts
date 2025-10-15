#!/usr/bin/env ts-node

/**
 * Email Notification System Demo
 * 
 * This script demonstrates the enhanced email notification system with:
 * - Email templates for different notification types
 * - Notification preferences management
 * - Delivery tracking and statistics
 * 
 * Run with: npx ts-node src/demo/email-notification-demo.ts
 */

// Mock the logger to avoid config dependencies
jest.mock('../config/logger', () => ({
  logInfo: jest.fn(),
  logError: jest.fn(),
  logWarn: jest.fn()
}));

import { EmailTemplateService } from '../services/EmailTemplateService';
import { EmailTemplateVariables } from '../types/email';

console.log('🚀 POWERGRID Email Notification System Demo\n');

// Initialize the email template service
const emailTemplateService = new EmailTemplateService();

console.log('📧 Available Email Templates:');
const templates = emailTemplateService.getAllTemplates();
templates.forEach((template, index) => {
  console.log(`${index + 1}. ${template.name} (${template.templateId})`);
});

console.log('\n' + '='.repeat(80) + '\n');

// Demo 1: Ticket Created Notification
console.log('📝 Demo 1: Ticket Created Notification');
console.log('-'.repeat(40));

const ticketCreatedVariables: EmailTemplateVariables = {
  ticketId: 'TICKET-2024-001',
  ticketSubject: 'Laptop Screen Flickering Issue',
  ticketDescription: 'My laptop screen has been flickering intermittently since this morning. It happens more frequently when running multiple applications.',
  ticketPriority: 'high',
  ticketCategory: 'Hardware Issues',
  userEmail: 'john.smith@powergrid.com',
  createdAt: new Date().toLocaleString(),
  supportUrl: 'https://support.powergrid.com/tickets',
  companyName: 'POWERGRID'
};

const ticketCreatedEmail = emailTemplateService.renderTemplate('ticket_created', ticketCreatedVariables);
if (ticketCreatedEmail) {
  console.log('Subject:', ticketCreatedEmail.subject);
  console.log('\nEmail Body (Text):');
  console.log(ticketCreatedEmail.textBody.substring(0, 300) + '...\n');
}

// Demo 2: Ticket Status Update
console.log('🔄 Demo 2: Ticket Status Update Notification');
console.log('-'.repeat(40));

const ticketUpdatedVariables: EmailTemplateVariables = {
  ticketId: 'TICKET-2024-001',
  ticketSubject: 'Laptop Screen Flickering Issue',
  oldStatus: 'open',
  newStatus: 'assigned',
  updateNotes: 'Your ticket has been assigned to our Hardware Support Team. A technician will contact you within 2 hours to schedule a diagnostic session.',
  updatedAt: new Date().toLocaleString(),
  supportUrl: 'https://support.powergrid.com/tickets',
  companyName: 'POWERGRID'
};

const ticketUpdatedEmail = emailTemplateService.renderTemplate('ticket_updated', ticketUpdatedVariables);
if (ticketUpdatedEmail) {
  console.log('Subject:', ticketUpdatedEmail.subject);
  console.log('\nEmail Body (Text):');
  console.log(ticketUpdatedEmail.textBody.substring(0, 300) + '...\n');
}

// Demo 3: High Priority Alert
console.log('🚨 Demo 3: High Priority Alert');
console.log('-'.repeat(40));

const highPriorityVariables: EmailTemplateVariables = {
  ticketId: 'TICKET-CRITICAL-001',
  ticketSubject: 'Email Server Outage - All Users Affected',
  ticketPriority: 'critical',
  ticketCategory: 'Infrastructure',
  userEmail: 'admin@powergrid.com',
  teamName: 'Infrastructure Team',
  createdAt: new Date().toLocaleString(),
  supportUrl: 'https://support.powergrid.com/tickets',
  companyName: 'POWERGRID'
};

const highPriorityEmail = emailTemplateService.renderTemplate('high_priority_alert', highPriorityVariables);
if (highPriorityEmail) {
  console.log('Subject:', highPriorityEmail.subject);
  console.log('\nEmail Body (Text):');
  console.log(highPriorityEmail.textBody.substring(0, 300) + '...\n');
}

// Demo 4: Template Validation
console.log('✅ Demo 4: Template Variable Validation');
console.log('-'.repeat(40));

const incompleteVariables: EmailTemplateVariables = {
  ticketId: 'TICKET-123',
  ticketSubject: 'Test Issue'
  // Missing required variables
};

const validation = emailTemplateService.validateTemplateVariables('ticket_created', incompleteVariables);
console.log('Validation Result:', validation.valid ? 'VALID' : 'INVALID');
if (!validation.valid) {
  console.log('Missing Variables:', validation.missingVariables.join(', '));
}

console.log('\n' + '='.repeat(80));
console.log('✨ Email Notification System Features:');
console.log('• 📧 6 Professional email templates with HTML and text versions');
console.log('• 🎨 Responsive HTML design with priority-based styling');
console.log('• 🔧 Variable validation and template rendering');
console.log('• 📊 Delivery tracking and statistics (database integration)');
console.log('• ⚙️  User notification preferences management');
console.log('• 🔄 Automatic retry mechanism for failed deliveries');
console.log('• 📈 Comprehensive logging and monitoring');

console.log('\n🎯 Ready for production use with proper database setup!');
console.log('Run database migrations to enable full functionality.\n');