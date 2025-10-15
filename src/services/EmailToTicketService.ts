import { EmailMessage, EmailProcessingResult } from '../types/email';
import { CreateTicketRequest } from '../types/database';
import { IntentClassification, EntityExtraction } from '../types/ai';
import { TicketService } from './TicketService';
import { AIService } from './AIService';
import { NotificationService } from './NotificationService';
import { logInfo, logError, logWarn } from '../config/logger';

export class EmailToTicketServiceError extends Error {
  public code: string;
  public statusCode: number;

  constructor(message: string, code: string, statusCode: number = 500) {
    super(message);
    this.name = 'EmailToTicketServiceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class EmailToTicketService {
  private ticketService: TicketService;
  private aiService: AIService;
  private notificationService: NotificationService;

  constructor() {
    this.ticketService = new TicketService();
    this.aiService = new AIService();
    this.notificationService = new NotificationService();
  }

  /**
   * Process an email message and convert it to a ticket
   */
  async processEmailToTicket(emailMessage: EmailMessage): Promise<EmailProcessingResult> {
    const startTime = Date.now();
    
    try {
      logInfo('Processing email to ticket conversion', {
        messageId: emailMessage.messageId,
        from: emailMessage.from,
        subject: emailMessage.subject
      });

      // Extract user ID from email address
      const userId = this.extractUserIdFromEmail(emailMessage.from);
      
      // Combine subject and body for NLP analysis
      const emailContent = `Subject: ${emailMessage.subject}\n\nBody: ${emailMessage.body}`;
      
      // Use AI to classify the email content
      const intentClassification = await this.classifyEmailContent(emailContent);
      const entityExtraction = await this.extractEmailEntities(emailContent, emailMessage);
      
      // Create ticket request from email
      const ticketRequest = await this.createTicketRequestFromEmail(
        emailMessage,
        userId,
        intentClassification,
        entityExtraction
      );

      // Create the ticket
      const ticket = await this.ticketService.createTicket(
        ticketRequest,
        userId,
        intentClassification
      );

      // Send auto-reply confirmation
      await this.sendAutoReply(emailMessage, ticket.ticket_id);

      const processingTime = Date.now() - startTime;
      
      logInfo('Email successfully converted to ticket', {
        messageId: emailMessage.messageId,
        ticketId: ticket.ticket_id,
        category: ticket.category,
        priority: ticket.priority,
        processingTime: `${processingTime}ms`
      });

      return {
        success: true,
        messageId: emailMessage.messageId,
        ticketId: ticket.ticket_id,
        processingTime
      };

    } catch (error) {
      const processingTime = Date.now() - startTime;
      
      logError(error as Error, {
        context: 'Email to ticket conversion failed',
        messageId: emailMessage.messageId,
        from: emailMessage.from,
        subject: emailMessage.subject,
        processingTime: `${processingTime}ms`
      });

      return {
        success: false,
        messageId: emailMessage.messageId,
        error: (error as Error).message,
        processingTime
      };
    }
  }

  /**
   * Extract user ID from email address
   * In a real implementation, this would lookup the user in the database
   */
  private extractUserIdFromEmail(emailAddress: string): string {
    // For now, use the email address as the user ID
    // In production, this should lookup the actual user ID from the database
    return emailAddress;
  }

  /**
   * Use AI to classify email content and determine category/priority
   */
  private async classifyEmailContent(emailContent: string): Promise<IntentClassification> {
    try {
      return await this.aiService.classifyIntent(emailContent);
    } catch (error) {
      logWarn('Failed to classify email content with AI, using fallback', {
        error: (error as Error).message
      });
      
      // Fallback classification based on keywords
      return this.fallbackClassification(emailContent);
    }
  }

  /**
   * Extract entities from email content
   */
  private async extractEmailEntities(
    emailContent: string, 
    emailMessage: EmailMessage
  ): Promise<EntityExtraction> {
    try {
      const extraction = await this.aiService.extractEntities(emailContent);
      
      // Add email-specific entities
      extraction.entities.push({
        type: 'email_sender',
        value: emailMessage.from,
        confidence: 1.0
      });

      if (emailMessage.attachments.length > 0) {
        extraction.entities.push({
          type: 'attachment_count',
          value: emailMessage.attachments.length.toString(),
          confidence: 1.0
        });
      }

      return extraction;
    } catch (error) {
      logWarn('Failed to extract entities from email, using basic extraction', {
        error: (error as Error).message
      });
      
      return {
        entities: [
          {
            type: 'email_sender',
            value: emailMessage.from,
            confidence: 1.0
          }
        ],
        assetIds: [],
        errorCodes: []
      };
    }
  }

  /**
   * Create a ticket request from email data
   */
  private async createTicketRequestFromEmail(
    emailMessage: EmailMessage,
    userId: string,
    intentClassification: IntentClassification,
    entityExtraction: EntityExtraction
  ): Promise<CreateTicketRequest> {
    
    // Build description with email content and metadata
    let description = `Email from: ${emailMessage.from}\n`;
    description += `Received at: ${emailMessage.receivedAt.toISOString()}\n\n`;
    description += `Original Message:\n${emailMessage.body}`;
    
    // Add attachment information if present
    if (emailMessage.attachments.length > 0) {
      description += `\n\nAttachments (${emailMessage.attachments.length}):\n`;
      emailMessage.attachments.forEach((attachment, index) => {
        description += `${index + 1}. ${attachment.filename} (${attachment.contentType}, ${attachment.size} bytes)\n`;
      });
    }

    // Add extracted entities to description
    if (entityExtraction.assetIds && entityExtraction.assetIds.length > 0) {
      description += `\n\nIdentified Assets: ${entityExtraction.assetIds.join(', ')}`;
    }
    
    if (entityExtraction.errorCodes && entityExtraction.errorCodes.length > 0) {
      description += `\n\nError Codes: ${entityExtraction.errorCodes.join(', ')}`;
    }

    return {
      source: 'email',
      user_id: userId,
      subject: emailMessage.subject || 'Email Support Request',
      description,
      category: intentClassification.category,
      priority: this.determinePriorityFromClassification(intentClassification, emailMessage)
    };
  }

  /**
   * Determine priority based on AI classification and email content
   */
  private determinePriorityFromClassification(
    classification: IntentClassification,
    emailMessage: EmailMessage
  ): 'low' | 'medium' | 'high' | 'critical' {
    
    // Check for urgent keywords in subject
    const urgentKeywords = ['urgent', 'critical', 'emergency', 'down', 'outage', 'broken'];
    const subject = emailMessage.subject.toLowerCase();
    const body = emailMessage.body.toLowerCase();
    
    const hasUrgentKeywords = urgentKeywords.some(keyword => 
      subject.includes(keyword) || body.includes(keyword)
    );

    // High priority for access management issues
    if (classification.category === 'Access Management' && hasUrgentKeywords) {
      return 'critical';
    }
    
    if (classification.category === 'Access Management') {
      return 'high';
    }

    // Check for system-wide issues
    if (hasUrgentKeywords) {
      return 'high';
    }

    // Default based on confidence
    if (classification.confidence > 0.8) {
      return 'medium';
    }

    return 'low';
  }

  /**
   * Fallback classification when AI is not available
   */
  private fallbackClassification(emailContent: string): IntentClassification {
    const content = emailContent.toLowerCase();
    
    // Simple keyword-based classification
    if (content.includes('password') || content.includes('login') || content.includes('access')) {
      return {
        intent: 'access_issue',
        confidence: 0.6,
        category: 'Access Management',
        canSelfResolve: false
      };
    }
    
    if (content.includes('network') || content.includes('internet') || content.includes('vpn')) {
      return {
        intent: 'network_issue',
        confidence: 0.6,
        category: 'Network Connectivity',
        canSelfResolve: false
      };
    }
    
    if (content.includes('software') || content.includes('application') || content.includes('install')) {
      return {
        intent: 'software_issue',
        confidence: 0.6,
        category: 'Software Support',
        canSelfResolve: false
      };
    }
    
    if (content.includes('hardware') || content.includes('computer') || content.includes('printer')) {
      return {
        intent: 'hardware_issue',
        confidence: 0.6,
        category: 'Hardware Issues',
        canSelfResolve: false
      };
    }
    
    if (content.includes('email') || content.includes('outlook') || content.includes('teams')) {
      return {
        intent: 'communication_issue',
        confidence: 0.6,
        category: 'Email/Communication Tools',
        canSelfResolve: false
      };
    }

    // Default fallback
    return {
      intent: 'general_support',
      confidence: 0.3,
      category: 'General IT Support',
      canSelfResolve: false
    };
  }

  /**
   * Send auto-reply email with ticket ID confirmation
   */
  private async sendAutoReply(emailMessage: EmailMessage, ticketId: string): Promise<void> {
    try {
      const autoReplySubject = `Re: ${emailMessage.subject} - Ticket #${ticketId} Created`;
      
      const autoReplyBody = `
Dear User,

Thank you for contacting POWERGRID IT Support. Your request has been received and a support ticket has been created.

Ticket Details:
- Ticket ID: ${ticketId}
- Subject: ${emailMessage.subject}
- Created: ${new Date().toLocaleString()}
- Status: Open

Your ticket has been automatically routed to the appropriate support team based on the nature of your request. You will receive updates as our team works on resolving your issue.

If you need to provide additional information or have urgent concerns, please reply to this email and include your ticket ID (${ticketId}) in the subject line.

For immediate assistance with critical issues, please contact our IT helpdesk directly.

Best regards,
POWERGRID IT Support Team

---
This is an automated response. Please do not reply to this email unless you need to provide additional information about your ticket.
      `.trim();

      await this.notificationService.sendEmail({
        to: emailMessage.from,
        subject: autoReplySubject,
        body: autoReplyBody,
        ticketId: ticketId
      });

      logInfo('Auto-reply sent successfully', {
        ticketId,
        recipient: emailMessage.from,
        originalSubject: emailMessage.subject
      });

    } catch (error) {
      logError(error as Error, {
        context: 'Failed to send auto-reply',
        ticketId,
        recipient: emailMessage.from
      });
      
      // Don't throw error - auto-reply failure shouldn't fail ticket creation
    }
  }

  /**
   * Process multiple emails in batch
   */
  async processEmailBatch(emails: EmailMessage[]): Promise<EmailProcessingResult[]> {
    logInfo('Processing email batch', { count: emails.length });
    
    const results: EmailProcessingResult[] = [];
    
    for (const email of emails) {
      try {
        const result = await this.processEmailToTicket(email);
        results.push(result);
      } catch (error) {
        logError(error as Error, {
          context: 'Batch email processing error',
          messageId: email.messageId
        });
        
        results.push({
          success: false,
          messageId: email.messageId,
          error: (error as Error).message,
          processingTime: 0
        });
      }
    }
    
    const successCount = results.filter(r => r.success).length;
    logInfo('Email batch processing completed', {
      total: emails.length,
      successful: successCount,
      failed: emails.length - successCount
    });
    
    return results;
  }

  /**
   * Get processing statistics
   */
  getProcessingStats(): {
    totalProcessed: number;
    successfullyProcessed: number;
    failed: number;
    averageProcessingTime: number;
  } {
    // This would typically be stored in Redis or database
    // For now, return placeholder stats
    return {
      totalProcessed: 0,
      successfullyProcessed: 0,
      failed: 0,
      averageProcessingTime: 0
    };
  }
}