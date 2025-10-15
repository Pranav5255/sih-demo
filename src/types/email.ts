export interface EmailMessage {
  messageId: string;
  from: string;
  to: string[];
  subject: string;
  body: string;
  htmlBody?: string | undefined;
  attachments: EmailAttachment[];
  receivedAt: Date;
  headers: Record<string, string>;
}

export interface EmailAttachment {
  filename: string;
  contentType: string;
  size: number;
  content: Buffer;
  contentId?: string | undefined;
}

export interface ParsedEmail {
  messageId: string;
  from: {
    address: string;
    name?: string;
  };
  to: Array<{
    address: string;
    name?: string;
  }>;
  subject: string;
  text: string;
  html?: string | undefined;
  attachments: EmailAttachment[];
  date: Date;
  headers: Record<string, string>;
}

export interface EmailConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  tls: boolean;
  tlsOptions?: {
    rejectUnauthorized: boolean;
  };
  connTimeout: number;
  authTimeout: number;
  keepalive: boolean;
}

export interface EmailProcessingResult {
  success: boolean;
  messageId: string;
  ticketId?: string;
  error?: string;
  processingTime: number;
}

export interface EmailMonitoringStats {
  totalProcessed: number;
  successfullyProcessed: number;
  failed: number;
  lastProcessedAt?: Date;
  averageProcessingTime: number;
}

export interface EmailTemplate {
  templateId: string;
  name: string;
  subject: string;
  htmlBody: string;
  textBody: string;
  variables: string[];
  notificationType: 'ticket_created' | 'ticket_updated' | 'ticket_assigned' | 'ticket_resolved' | 'ticket_closed' | 'high_priority_alert';
}

export interface EmailTemplateVariables {
  ticketId?: string;
  ticketSubject?: string;
  ticketDescription?: string;
  ticketStatus?: string;
  ticketPriority?: string;
  ticketCategory?: string;
  assignedTeam?: string;
  userEmail?: string;
  userName?: string;
  teamName?: string;
  oldStatus?: string;
  newStatus?: string;
  updateNotes?: string;
  createdAt?: string;
  updatedAt?: string;
  resolvedAt?: string;
  closedAt?: string;
  supportUrl?: string;
  companyName?: string;
}

export interface NotificationEmailRequest {
  to: string | string[];
  templateId: string;
  variables: EmailTemplateVariables;
  ticketId?: string;
  priority?: 'low' | 'medium' | 'high' | 'critical';
  notificationType: 'ticket_created' | 'ticket_updated' | 'ticket_assigned' | 'ticket_resolved' | 'ticket_closed' | 'high_priority_alert';
}

export interface EmailDeliveryResult {
  success: boolean;
  messageId?: string;
  error?: string;
  recipient: string;
  timestamp: Date;
  deliveryId: string;
}