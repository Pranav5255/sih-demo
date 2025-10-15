# Email-to-Ticket Conversion Implementation

This document describes the implementation of task 8.2: "Build email-to-ticket conversion pipeline" for the POWERGRID Unified IT Ticketing System.

## Overview

The email-to-ticket conversion pipeline automatically processes incoming emails and converts them into support tickets using AI-powered classification and intelligent routing.

## Architecture

```
Email Server (IMAP) → EmailConnector → EmailProcessor → EmailToTicketService
                                                              ↓
                                                         TicketService
                                                              ↓
                                                      NotificationService
```

## Components

### 1. EmailToTicketService

**Location**: `src/services/EmailToTicketService.ts`

**Responsibilities**:
- Process email messages and convert them to tickets
- Use AI for content classification and entity extraction
- Apply intelligent priority assignment
- Generate auto-reply confirmations
- Handle batch processing

**Key Methods**:
- `processEmailToTicket(emailMessage)` - Convert single email to ticket
- `processEmailBatch(emails)` - Process multiple emails
- `classifyEmailContent(content)` - AI-powered classification
- `extractEmailEntities(content)` - Extract relevant entities
- `determinePriorityFromClassification()` - Assign priority levels

### 2. NotificationService

**Location**: `src/services/NotificationService.ts`

**Responsibilities**:
- Send email notifications using SMTP
- Generate auto-reply messages with ticket IDs
- Support bulk email sending
- Handle different priority levels
- Provide delivery tracking

**Key Methods**:
- `sendEmail(notification)` - Send single email
- `sendBulkEmails(notifications)` - Send multiple emails
- `sendTicketCreatedNotification()` - Ticket creation confirmation
- `sendTicketStatusUpdateNotification()` - Status change notifications
- `sendTeamAssignmentNotification()` - Team assignment alerts

### 3. EmailProcessor

**Location**: `src/services/EmailProcessor.ts`

**Responsibilities**:
- Coordinate email processing workflow
- Filter out auto-replies and system messages
- Track processing statistics
- Handle errors gracefully
- Provide health monitoring

**Key Methods**:
- `start(mailbox)` - Start email processing
- `stop()` - Stop email processing
- `processEmailManually(email)` - Manual processing for testing
- `isAutoReply(email)` - Detect auto-reply messages
- `getStats()` - Get processing statistics

### 4. EmailIntegrationService

**Location**: `src/services/EmailIntegrationService.ts`

**Responsibilities**:
- Manage the complete email integration lifecycle
- Coordinate EmailConnector and EmailProcessor
- Provide health monitoring and statistics
- Handle service restarts and recovery
- Event forwarding and logging

**Key Methods**:
- `initialize()` - Initialize all components
- `start(mailbox)` - Start the integration service
- `stop()` - Stop the integration service
- `restart()` - Restart the service
- `getHealthStatus()` - Comprehensive health check

## Features Implemented

### ✅ Automatic Ticket Creation from Email Content

- Parses email subject, body, and attachments
- Extracts sender information and metadata
- Creates structured ticket descriptions
- Preserves original email content and context

### ✅ NLP Classification for Category and Priority

- **AI-Powered Classification**: Uses OpenAI GPT-4 for intent classification
- **Fallback Classification**: Keyword-based classification when AI is unavailable
- **Category Detection**: Automatically assigns to appropriate categories:
  - Hardware Issues
  - Software Support
  - Network Connectivity
  - Access Management
  - Email/Communication Tools
  - General IT Support

### ✅ Priority Assignment Logic

- **Critical**: Access Management issues with urgent keywords
- **High**: Access Management issues, urgent system problems
- **Medium**: Standard issues with good AI confidence
- **Low**: Low confidence classifications, general questions

### ✅ Auto-Reply System with Ticket ID Confirmation

- Sends immediate confirmation emails to users
- Includes ticket ID and creation details
- Provides next steps and contact information
- Handles auto-reply failures gracefully

### ✅ Auto-Reply Detection and Filtering

Automatically skips processing for:
- **Subject-based**: "Auto-reply", "Out of office", "Vacation"
- **Header-based**: `auto-submitted: auto-replied`, `precedence: bulk`
- **Sender-based**: noreply, no-reply, mailer-daemon, postmaster
- **Content-based**: Delivery failures, system notifications

### ✅ Entity Extraction

- **User Details**: Email addresses, employee IDs, departments
- **Asset IDs**: Computer names, printer IDs, device identifiers
- **Error Codes**: System error messages and codes
- **Attachment Information**: File names, types, and sizes

### ✅ Error Handling and Resilience

- Graceful degradation when AI services are unavailable
- Retry logic for failed operations
- Comprehensive error logging
- Fallback mechanisms for all critical operations

### ✅ Batch Processing Support

- Process multiple emails efficiently
- Maintain processing statistics
- Handle partial failures in batches
- Provide detailed processing reports

## Configuration

### Environment Variables

```bash
# SMTP Configuration for outbound emails
EMAIL_HOST=smtp.powergrid.com
EMAIL_PORT=587
EMAIL_USER=support@powergrid.com
EMAIL_PASSWORD=your_smtp_password
EMAIL_FROM=support@powergrid.com
EMAIL_SECURE=false

# IMAP Configuration for inbound emails
IMAP_HOST=imap.powergrid.com
IMAP_PORT=993
IMAP_USER=support@powergrid.com
IMAP_PASSWORD=your_imap_password
IMAP_TLS=true

# OpenAI Configuration for AI classification
OPENAI_API_KEY=your_openai_api_key
OPENAI_MODEL=gpt-4
OPENAI_TEMPERATURE=0.7
OPENAI_MAX_TOKENS=1000
```

## Usage Examples

### Basic Email Processing

```typescript
import { EmailToTicketService } from './services/EmailToTicketService';

const emailToTicketService = new EmailToTicketService();

const result = await emailToTicketService.processEmailToTicket(emailMessage);

if (result.success) {
  console.log(`Ticket created: ${result.ticketId}`);
} else {
  console.error(`Processing failed: ${result.error}`);
}
```

### Integration Service Management

```typescript
import { emailIntegrationService } from './services/EmailIntegrationService';

// Start the service
await emailIntegrationService.start('INBOX');

// Monitor events
emailIntegrationService.on('ticketCreated', (data) => {
  console.log(`New ticket: ${data.ticketId} from ${data.emailMessage.from}`);
});

// Check health
const health = await emailIntegrationService.getHealthStatus();
console.log('Service health:', health);
```

### Manual Email Processing (Testing)

```typescript
const testEmail = {
  messageId: 'test-123',
  from: 'user@powergrid.com',
  to: ['support@powergrid.com'],
  subject: 'Test email',
  body: 'This is a test email',
  attachments: [],
  receivedAt: new Date(),
  headers: {}
};

const result = await emailIntegrationService.processEmailManually(testEmail);
```

## Testing

### Unit Tests

- **EmailToTicketService**: Complete email processing workflow
- **NotificationService**: Email sending and template generation
- **EmailProcessor**: Email filtering and batch processing

### Integration Tests

- **End-to-End Flow**: Complete email-to-ticket conversion
- **AI Classification**: Intent and entity extraction
- **Error Scenarios**: Handling of various failure modes
- **Auto-Reply Detection**: Filtering logic validation

### Demo Script

Run the demonstration script to see the system in action:

```bash
npx ts-node src/demo/email-to-ticket-demo.ts
```

## Performance Metrics

The system tracks comprehensive metrics:

- **Processing Statistics**: Total processed, success rate, average processing time
- **Classification Accuracy**: AI confidence scores and fallback usage
- **Email Filtering**: Auto-reply detection effectiveness
- **Notification Delivery**: Email sending success rates

## Security Considerations

- **Email Content Sanitization**: Prevents XSS and injection attacks
- **Attachment Handling**: Secure storage and virus scanning integration points
- **Authentication**: Secure SMTP and IMAP authentication
- **Data Privacy**: PII handling and data retention policies

## Monitoring and Alerting

- **Health Checks**: Continuous monitoring of all components
- **Error Tracking**: Comprehensive error logging and alerting
- **Performance Monitoring**: Processing time and throughput metrics
- **Service Recovery**: Automatic restart and recovery mechanisms

## Requirements Fulfilled

This implementation fulfills the following requirements from the specification:

- **Requirement 4.2**: Automatic ticket creation from parsed email content ✅
- **Requirement 4.3**: Auto-classification using NLP ✅
- **Requirement 4.4**: Auto-reply system with ticket ID confirmation ✅

## Future Enhancements

- **Machine Learning**: Custom ML models for improved classification
- **Advanced Routing**: Dynamic team assignment based on workload
- **Sentiment Analysis**: Priority adjustment based on user sentiment
- **Multi-language Support**: Classification in multiple languages
- **Attachment Processing**: OCR and document analysis capabilities

## Troubleshooting

### Common Issues

1. **AI Classification Failures**: Check OpenAI API key and quota
2. **Email Sending Failures**: Verify SMTP configuration and credentials
3. **IMAP Connection Issues**: Check firewall and authentication settings
4. **High Processing Times**: Monitor AI API response times and database performance

### Debug Mode

Enable detailed logging by setting:

```bash
LOG_LEVEL=debug
```

### Health Check Endpoints

The system provides health check endpoints for monitoring:

- Service status and uptime
- Processing statistics
- Error rates and recent failures
- External service connectivity

## Conclusion

The email-to-ticket conversion pipeline provides a robust, AI-powered solution for automatically processing support emails. The implementation includes comprehensive error handling, monitoring, and testing to ensure reliable operation in production environments.