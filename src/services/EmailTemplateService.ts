import { EmailTemplate, EmailTemplateVariables } from '../types/email';
import { logInfo, logError } from '../config/logger';

export class EmailTemplateService {
  private templates: Map<string, EmailTemplate> = new Map();

  constructor() {
    this.initializeTemplates();
  }

  private initializeTemplates(): void {
    // Ticket Created Template
    this.templates.set('ticket_created', {
      templateId: 'ticket_created',
      name: 'Ticket Created Notification',
      subject: 'Ticket Created: {{ticketSubject}} - #{{ticketId}}',
      notificationType: 'ticket_created',
      variables: ['ticketId', 'ticketSubject', 'ticketDescription', 'ticketPriority', 'ticketCategory', 'userEmail', 'createdAt', 'supportUrl', 'companyName'],
      textBody: `Dear User,

Your IT support ticket has been successfully created and assigned to our support team.

Ticket Details:
- Ticket ID: {{ticketId}}
- Subject: {{ticketSubject}}
- Category: {{ticketCategory}}
- Priority: {{ticketPriority}}
- Status: Open
- Created: {{createdAt}}

Description:
{{ticketDescription}}

Our support team will review your request and respond as soon as possible. You will receive email updates as your ticket progresses.

If you need to provide additional information, please reply to this email with your ticket ID ({{ticketId}}) in the subject line.

You can also track your ticket status at: {{supportUrl}}

Best regards,
{{companyName}} IT Support Team`,
      htmlBody: `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Ticket Created - {{ticketId}}</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #2563eb; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background-color: #f8fafc; padding: 20px; border: 1px solid #e2e8f0; }
        .ticket-details { background-color: white; padding: 15px; border-radius: 6px; margin: 15px 0; border-left: 4px solid #2563eb; }
        .priority-high { border-left-color: #dc2626; }
        .priority-critical { border-left-color: #991b1b; }
        .footer { background-color: #64748b; color: white; padding: 15px; text-align: center; border-radius: 0 0 8px 8px; font-size: 14px; }
        .button { display: inline-block; background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 10px 0; }
        .description { background-color: #f1f5f9; padding: 15px; border-radius: 6px; margin: 10px 0; }
    </style>
</head>
<body>
    <div class="header">
        <h1>Ticket Created Successfully</h1>
        <p>Your IT support request has been received</p>
    </div>
    
    <div class="content">
        <p>Dear User,</p>
        
        <p>Your IT support ticket has been successfully created and assigned to our support team.</p>
        
        <div class="ticket-details {{#if (eq ticketPriority 'high')}}priority-high{{/if}} {{#if (eq ticketPriority 'critical')}}priority-critical{{/if}}">
            <h3>Ticket Details</h3>
            <ul>
                <li><strong>Ticket ID:</strong> {{ticketId}}</li>
                <li><strong>Subject:</strong> {{ticketSubject}}</li>
                <li><strong>Category:</strong> {{ticketCategory}}</li>
                <li><strong>Priority:</strong> {{ticketPriority}}</li>
                <li><strong>Status:</strong> Open</li>
                <li><strong>Created:</strong> {{createdAt}}</li>
            </ul>
        </div>
        
        {{#if ticketDescription}}
        <div class="description">
            <h4>Description:</h4>
            <p>{{ticketDescription}}</p>
        </div>
        {{/if}}
        
        <p>Our support team will review your request and respond as soon as possible. You will receive email updates as your ticket progresses.</p>
        
        <p>If you need to provide additional information, please reply to this email with your ticket ID ({{ticketId}}) in the subject line.</p>
        
        <div style="text-align: center;">
            <a href="{{supportUrl}}" class="button">Track Your Ticket</a>
        </div>
    </div>
    
    <div class="footer">
        <p>Best regards,<br>{{companyName}} IT Support Team</p>
        <p><small>This is an automated message. Please do not reply directly to this email.</small></p>
    </div>
</body>
</html>`
    });

    // Ticket Updated Template
    this.templates.set('ticket_updated', {
      templateId: 'ticket_updated',
      name: 'Ticket Updated Notification',
      subject: 'Ticket Update: {{ticketSubject}} - #{{ticketId}}',
      notificationType: 'ticket_updated',
      variables: ['ticketId', 'ticketSubject', 'oldStatus', 'newStatus', 'updateNotes', 'updatedAt', 'supportUrl', 'companyName'],
      textBody: `Dear User,

Your IT support ticket has been updated.

Ticket Details:
- Ticket ID: {{ticketId}}
- Subject: {{ticketSubject}}
- Status: {{oldStatus}} → {{newStatus}}
- Updated: {{updatedAt}}

{{#if updateNotes}}
Update Notes:
{{updateNotes}}
{{/if}}

If you have any questions about this update, please reply to this email with your ticket ID ({{ticketId}}) in the subject line.

You can track your ticket status at: {{supportUrl}}

Best regards,
{{companyName}} IT Support Team`,
      htmlBody: `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Ticket Updated - {{ticketId}}</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #059669; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background-color: #f8fafc; padding: 20px; border: 1px solid #e2e8f0; }
        .ticket-details { background-color: white; padding: 15px; border-radius: 6px; margin: 15px 0; border-left: 4px solid #059669; }
        .status-change { background-color: #ecfdf5; padding: 15px; border-radius: 6px; margin: 10px 0; text-align: center; }
        .footer { background-color: #64748b; color: white; padding: 15px; text-align: center; border-radius: 0 0 8px 8px; font-size: 14px; }
        .button { display: inline-block; background-color: #059669; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 10px 0; }
        .notes { background-color: #f1f5f9; padding: 15px; border-radius: 6px; margin: 10px 0; }
    </style>
</head>
<body>
    <div class="header">
        <h1>Ticket Updated</h1>
        <p>Your support ticket has been updated</p>
    </div>
    
    <div class="content">
        <p>Dear User,</p>
        
        <p>Your IT support ticket has been updated.</p>
        
        <div class="ticket-details">
            <h3>Ticket Details</h3>
            <ul>
                <li><strong>Ticket ID:</strong> {{ticketId}}</li>
                <li><strong>Subject:</strong> {{ticketSubject}}</li>
                <li><strong>Updated:</strong> {{updatedAt}}</li>
            </ul>
        </div>
        
        <div class="status-change">
            <h3>Status Change</h3>
            <p><strong>{{oldStatus}}</strong> → <strong>{{newStatus}}</strong></p>
        </div>
        
        {{#if updateNotes}}
        <div class="notes">
            <h4>Update Notes:</h4>
            <p>{{updateNotes}}</p>
        </div>
        {{/if}}
        
        <p>If you have any questions about this update, please reply to this email with your ticket ID ({{ticketId}}) in the subject line.</p>
        
        <div style="text-align: center;">
            <a href="{{supportUrl}}" class="button">View Ticket Details</a>
        </div>
    </div>
    
    <div class="footer">
        <p>Best regards,<br>{{companyName}} IT Support Team</p>
        <p><small>This is an automated message. Please do not reply directly to this email.</small></p>
    </div>
</body>
</html>`
    });

    // Ticket Assigned Template
    this.templates.set('ticket_assigned', {
      templateId: 'ticket_assigned',
      name: 'Ticket Assignment Notification',
      subject: 'New Ticket Assignment: {{ticketSubject}} - #{{ticketId}}',
      notificationType: 'ticket_assigned',
      variables: ['ticketId', 'ticketSubject', 'ticketCategory', 'ticketPriority', 'userEmail', 'teamName', 'createdAt', 'supportUrl', 'companyName'],
      textBody: `Dear Support Team,

A new ticket has been assigned to your team.

Ticket Details:
- Ticket ID: {{ticketId}}
- Subject: {{ticketSubject}}
- Category: {{ticketCategory}}
- Priority: {{ticketPriority}}
- User: {{userEmail}}
- Assigned Team: {{teamName}}
- Created: {{createdAt}}

Please review and respond to this ticket according to your team's SLA requirements.

Access the ticket in the support dashboard for full details and to update status: {{supportUrl}}

Best regards,
{{companyName}} Unified Ticketing System`,
      htmlBody: `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>New Ticket Assignment - {{ticketId}}</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #7c3aed; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background-color: #f8fafc; padding: 20px; border: 1px solid #e2e8f0; }
        .ticket-details { background-color: white; padding: 15px; border-radius: 6px; margin: 15px 0; border-left: 4px solid #7c3aed; }
        .priority-high { border-left-color: #dc2626; }
        .priority-critical { border-left-color: #991b1b; }
        .footer { background-color: #64748b; color: white; padding: 15px; text-align: center; border-radius: 0 0 8px 8px; font-size: 14px; }
        .button { display: inline-block; background-color: #7c3aed; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 10px 0; }
        .urgent { background-color: #fef2f2; border: 1px solid #fecaca; padding: 15px; border-radius: 6px; margin: 10px 0; }
    </style>
</head>
<body>
    <div class="header">
        <h1>New Ticket Assignment</h1>
        <p>A ticket has been assigned to your team</p>
    </div>
    
    <div class="content">
        <p>Dear Support Team,</p>
        
        <p>A new ticket has been assigned to your team.</p>
        
        {{#if (or (eq ticketPriority 'high') (eq ticketPriority 'critical'))}}
        <div class="urgent">
            <strong>⚠️ High Priority Ticket</strong> - Please review immediately
        </div>
        {{/if}}
        
        <div class="ticket-details {{#if (eq ticketPriority 'high')}}priority-high{{/if}} {{#if (eq ticketPriority 'critical')}}priority-critical{{/if}}">
            <h3>Ticket Details</h3>
            <ul>
                <li><strong>Ticket ID:</strong> {{ticketId}}</li>
                <li><strong>Subject:</strong> {{ticketSubject}}</li>
                <li><strong>Category:</strong> {{ticketCategory}}</li>
                <li><strong>Priority:</strong> {{ticketPriority}}</li>
                <li><strong>User:</strong> {{userEmail}}</li>
                <li><strong>Assigned Team:</strong> {{teamName}}</li>
                <li><strong>Created:</strong> {{createdAt}}</li>
            </ul>
        </div>
        
        <p>Please review and respond to this ticket according to your team's SLA requirements.</p>
        
        <div style="text-align: center;">
            <a href="{{supportUrl}}" class="button">Access Support Dashboard</a>
        </div>
    </div>
    
    <div class="footer">
        <p>Best regards,<br>{{companyName}} Unified Ticketing System</p>
        <p><small>This is an automated message. Please do not reply directly to this email.</small></p>
    </div>
</body>
</html>`
    });

    // Ticket Resolved Template
    this.templates.set('ticket_resolved', {
      templateId: 'ticket_resolved',
      name: 'Ticket Resolved Notification',
      subject: 'Ticket Resolved: {{ticketSubject}} - #{{ticketId}}',
      notificationType: 'ticket_resolved',
      variables: ['ticketId', 'ticketSubject', 'resolvedAt', 'updateNotes', 'supportUrl', 'companyName'],
      textBody: `Dear User,

Great news! Your IT support ticket has been resolved.

Ticket Details:
- Ticket ID: {{ticketId}}
- Subject: {{ticketSubject}}
- Status: Resolved
- Resolved: {{resolvedAt}}

{{#if updateNotes}}
Resolution Notes:
{{updateNotes}}
{{/if}}

If this resolution doesn't solve your issue or if you have any questions, please reply to this email with your ticket ID ({{ticketId}}) in the subject line, and we'll reopen your ticket.

You can view the complete ticket history at: {{supportUrl}}

Thank you for using our IT support services.

Best regards,
{{companyName}} IT Support Team`,
      htmlBody: `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Ticket Resolved - {{ticketId}}</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #16a34a; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background-color: #f8fafc; padding: 20px; border: 1px solid #e2e8f0; }
        .ticket-details { background-color: white; padding: 15px; border-radius: 6px; margin: 15px 0; border-left: 4px solid #16a34a; }
        .resolution { background-color: #f0fdf4; padding: 15px; border-radius: 6px; margin: 10px 0; border: 1px solid #bbf7d0; }
        .footer { background-color: #64748b; color: white; padding: 15px; text-align: center; border-radius: 0 0 8px 8px; font-size: 14px; }
        .button { display: inline-block; background-color: #16a34a; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 10px 0; }
        .success-icon { font-size: 48px; text-align: center; margin: 20px 0; }
    </style>
</head>
<body>
    <div class="header">
        <div class="success-icon">✅</div>
        <h1>Ticket Resolved</h1>
        <p>Your IT support issue has been resolved</p>
    </div>
    
    <div class="content">
        <p>Dear User,</p>
        
        <p>Great news! Your IT support ticket has been resolved.</p>
        
        <div class="ticket-details">
            <h3>Ticket Details</h3>
            <ul>
                <li><strong>Ticket ID:</strong> {{ticketId}}</li>
                <li><strong>Subject:</strong> {{ticketSubject}}</li>
                <li><strong>Status:</strong> Resolved</li>
                <li><strong>Resolved:</strong> {{resolvedAt}}</li>
            </ul>
        </div>
        
        {{#if updateNotes}}
        <div class="resolution">
            <h4>Resolution Notes:</h4>
            <p>{{updateNotes}}</p>
        </div>
        {{/if}}
        
        <p>If this resolution doesn't solve your issue or if you have any questions, please reply to this email with your ticket ID ({{ticketId}}) in the subject line, and we'll reopen your ticket.</p>
        
        <div style="text-align: center;">
            <a href="{{supportUrl}}" class="button">View Ticket History</a>
        </div>
        
        <p>Thank you for using our IT support services.</p>
    </div>
    
    <div class="footer">
        <p>Best regards,<br>{{companyName}} IT Support Team</p>
        <p><small>This is an automated message. Please do not reply directly to this email.</small></p>
    </div>
</body>
</html>`
    });

    // Ticket Closed Template
    this.templates.set('ticket_closed', {
      templateId: 'ticket_closed',
      name: 'Ticket Closed Notification',
      subject: 'Ticket Closed: {{ticketSubject}} - #{{ticketId}}',
      notificationType: 'ticket_closed',
      variables: ['ticketId', 'ticketSubject', 'closedAt', 'supportUrl', 'companyName'],
      textBody: `Dear User,

Your IT support ticket has been closed.

Ticket Details:
- Ticket ID: {{ticketId}}
- Subject: {{ticketSubject}}
- Status: Closed
- Closed: {{closedAt}}

This ticket is now closed. If you need further assistance with this issue or have a new IT support request, please create a new ticket.

You can view the complete ticket history at: {{supportUrl}}

Thank you for using our IT support services.

Best regards,
{{companyName}} IT Support Team`,
      htmlBody: `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Ticket Closed - {{ticketId}}</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #64748b; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background-color: #f8fafc; padding: 20px; border: 1px solid #e2e8f0; }
        .ticket-details { background-color: white; padding: 15px; border-radius: 6px; margin: 15px 0; border-left: 4px solid #64748b; }
        .footer { background-color: #64748b; color: white; padding: 15px; text-align: center; border-radius: 0 0 8px 8px; font-size: 14px; }
        .button { display: inline-block; background-color: #64748b; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 10px 0; }
    </style>
</head>
<body>
    <div class="header">
        <h1>Ticket Closed</h1>
        <p>Your support ticket has been closed</p>
    </div>
    
    <div class="content">
        <p>Dear User,</p>
        
        <p>Your IT support ticket has been closed.</p>
        
        <div class="ticket-details">
            <h3>Ticket Details</h3>
            <ul>
                <li><strong>Ticket ID:</strong> {{ticketId}}</li>
                <li><strong>Subject:</strong> {{ticketSubject}}</li>
                <li><strong>Status:</strong> Closed</li>
                <li><strong>Closed:</strong> {{closedAt}}</li>
            </ul>
        </div>
        
        <p>This ticket is now closed. If you need further assistance with this issue or have a new IT support request, please create a new ticket.</p>
        
        <div style="text-align: center;">
            <a href="{{supportUrl}}" class="button">View Ticket History</a>
        </div>
        
        <p>Thank you for using our IT support services.</p>
    </div>
    
    <div class="footer">
        <p>Best regards,<br>{{companyName}} IT Support Team</p>
        <p><small>This is an automated message. Please do not reply directly to this email.</small></p>
    </div>
</body>
</html>`
    });

    // High Priority Alert Template
    this.templates.set('high_priority_alert', {
      templateId: 'high_priority_alert',
      name: 'High Priority Alert',
      subject: '🚨 HIGH PRIORITY: {{ticketSubject}} - #{{ticketId}}',
      notificationType: 'high_priority_alert',
      variables: ['ticketId', 'ticketSubject', 'ticketPriority', 'ticketCategory', 'userEmail', 'teamName', 'createdAt', 'supportUrl', 'companyName'],
      textBody: `🚨 HIGH PRIORITY ALERT 🚨

A high priority ticket requires immediate attention.

Ticket Details:
- Ticket ID: {{ticketId}}
- Subject: {{ticketSubject}}
- Priority: {{ticketPriority}}
- Category: {{ticketCategory}}
- User: {{userEmail}}
- Assigned Team: {{teamName}}
- Created: {{createdAt}}

This ticket requires immediate attention according to SLA requirements.

Access the ticket immediately: {{supportUrl}}

Best regards,
{{companyName}} Unified Ticketing System`,
      htmlBody: `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>HIGH PRIORITY ALERT - {{ticketId}}</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #dc2626; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background-color: #fef2f2; padding: 20px; border: 2px solid #dc2626; }
        .ticket-details { background-color: white; padding: 15px; border-radius: 6px; margin: 15px 0; border-left: 4px solid #dc2626; }
        .alert-banner { background-color: #dc2626; color: white; padding: 15px; text-align: center; margin: 15px 0; border-radius: 6px; font-weight: bold; }
        .footer { background-color: #dc2626; color: white; padding: 15px; text-align: center; border-radius: 0 0 8px 8px; font-size: 14px; }
        .button { display: inline-block; background-color: #dc2626; color: white; padding: 15px 30px; text-decoration: none; border-radius: 6px; margin: 15px 0; font-weight: bold; font-size: 16px; }
        .urgent-icon { font-size: 48px; text-align: center; margin: 20px 0; }
    </style>
</head>
<body>
    <div class="header">
        <div class="urgent-icon">🚨</div>
        <h1>HIGH PRIORITY ALERT</h1>
        <p>Immediate attention required</p>
    </div>
    
    <div class="content">
        <div class="alert-banner">
            ⚠️ This ticket requires immediate attention according to SLA requirements ⚠️
        </div>
        
        <p>A high priority ticket has been created and requires immediate attention.</p>
        
        <div class="ticket-details">
            <h3>Ticket Details</h3>
            <ul>
                <li><strong>Ticket ID:</strong> {{ticketId}}</li>
                <li><strong>Subject:</strong> {{ticketSubject}}</li>
                <li><strong>Priority:</strong> {{ticketPriority}}</li>
                <li><strong>Category:</strong> {{ticketCategory}}</li>
                <li><strong>User:</strong> {{userEmail}}</li>
                <li><strong>Assigned Team:</strong> {{teamName}}</li>
                <li><strong>Created:</strong> {{createdAt}}</li>
            </ul>
        </div>
        
        <div style="text-align: center;">
            <a href="{{supportUrl}}" class="button">ACCESS TICKET IMMEDIATELY</a>
        </div>
    </div>
    
    <div class="footer">
        <p>{{companyName}} Unified Ticketing System</p>
        <p><small>This is an automated high priority alert.</small></p>
    </div>
</body>
</html>`
    });

    logInfo('Email templates initialized', { templateCount: this.templates.size });
  }

  /**
   * Get a template by ID
   */
  getTemplate(templateId: string): EmailTemplate | undefined {
    return this.templates.get(templateId);
  }

  /**
   * Get all available templates
   */
  getAllTemplates(): EmailTemplate[] {
    return Array.from(this.templates.values());
  }

  /**
   * Render template with variables
   */
  renderTemplate(templateId: string, variables: EmailTemplateVariables): { subject: string; textBody: string; htmlBody: string } | null {
    const template = this.templates.get(templateId);
    if (!template) {
      logError(new Error(`Template not found: ${templateId}`), { templateId });
      return null;
    }

    try {
      // Simple template variable replacement (using {{variable}} syntax)
      const subject = this.replaceVariables(template.subject, variables);
      const textBody = this.replaceVariables(template.textBody, variables);
      const htmlBody = this.replaceVariables(template.htmlBody, variables);

      return { subject, textBody, htmlBody };
    } catch (error) {
      logError(error as Error, { 
        context: 'Template rendering failed',
        templateId,
        variables: Object.keys(variables)
      });
      return null;
    }
  }

  /**
   * Simple variable replacement function
   */
  private replaceVariables(template: string, variables: EmailTemplateVariables): string {
    let result = template;
    
    // Replace all {{variable}} patterns
    Object.entries(variables).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        const regex = new RegExp(`{{${key}}}`, 'g');
        result = result.replace(regex, String(value));
      }
    });

    // Handle conditional blocks {{#if condition}} and {{/if}}
    // This is a simplified implementation - for production, consider using a proper template engine like Handlebars
    result = result.replace(/{{#if\s+\([^)]+\)}}[\s\S]*?{{\/if}}/g, '');
    
    // Remove any remaining unmatched variables
    result = result.replace(/{{[^}]+}}/g, '');
    
    return result;
  }

  /**
   * Validate template variables
   */
  validateTemplateVariables(templateId: string, variables: EmailTemplateVariables): { valid: boolean; missingVariables: string[] } {
    const template = this.templates.get(templateId);
    if (!template) {
      return { valid: false, missingVariables: [] };
    }

    const missingVariables: string[] = [];
    const providedVariables = Object.keys(variables);

    template.variables.forEach(requiredVar => {
      if (!providedVariables.includes(requiredVar) || variables[requiredVar as keyof EmailTemplateVariables] === undefined) {
        missingVariables.push(requiredVar);
      }
    });

    return {
      valid: missingVariables.length === 0,
      missingVariables
    };
  }
}