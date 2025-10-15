// Core database interfaces for the POWERGRID Unified Ticketing System

export interface Ticket {
  ticket_id: string;
  source: 'chatbot' | 'email' | 'glpi' | 'solman';
  user_id: string;
  subject: string;
  description: string;
  status: 'open' | 'assigned' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high' | 'critical';
  category: string;
  assigned_team?: string;
  external_glpi_id?: string;
  external_solman_id?: string;
  created_at: Date;
  updated_at: Date;
  resolved_at?: Date;
  closed_at?: Date;
}

export interface CreateTicketRequest {
  source: 'chatbot' | 'email' | 'glpi' | 'solman';
  user_id: string;
  subject: string;
  description: string;
  priority?: 'low' | 'medium' | 'high' | 'critical';
  category: string;
  assigned_team?: string;
}

export interface UpdateTicketRequest {
  subject?: string;
  description?: string;
  status?: 'open' | 'assigned' | 'resolved' | 'closed';
  priority?: 'low' | 'medium' | 'high' | 'critical';
  category?: string;
  assigned_team?: string;
  external_glpi_id?: string;
  external_solman_id?: string;
}

export interface TicketFilters {
  status?: 'open' | 'assigned' | 'resolved' | 'closed';
  priority?: 'low' | 'medium' | 'high' | 'critical';
  category?: string;
  assigned_team?: string;
  created_after?: Date;
  created_before?: Date;
  limit?: number;
  offset?: number;
  search?: string;
  user_id?: string;
  sort_by?: 'created_at' | 'updated_at' | 'priority' | 'status' | 'subject';
  sort_order?: 'asc' | 'desc';
}

export interface Team {
  team_id: string;
  team_name: string;
  email?: string;
  manager_email?: string;
  sms_notification_enabled: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface Category {
  category_id: string;
  category_name: string;
  default_team_id?: string;
  auto_priority: 'low' | 'medium' | 'high' | 'critical';
  self_service_enabled: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface Conversation {
  conversation_id: string;
  user_id: string;
  ticket_id?: string;
  started_at: Date;
  ended_at?: Date;
  context?: Record<string, any>;
  resolved_by_ai: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface ConversationMessage {
  message_id: string;
  conversation_id: string;
  sender: 'user' | 'bot';
  message_text: string;
  intent?: string;
  entities?: Record<string, any>;
  timestamp: Date;
}

export interface AuditLog {
  audit_id: string;
  ticket_id: string;
  user_id: string;
  action: string;
  old_values?: Record<string, any>;
  new_values?: Record<string, any>;
  notes?: string;
  timestamp: Date;
}

export interface SyncLog {
  sync_id: string;
  ticket_id: string;
  external_system: 'glpi' | 'solman';
  external_id?: string;
  operation: 'create' | 'update' | 'sync';
  status: 'pending' | 'success' | 'failed' | 'retry';
  error_message?: string;
  retry_count: number;
  last_attempt: Date;
  next_retry?: Date;
  created_at: Date;
}

export interface NotificationPreference {
  preference_id: string;
  user_id: string;
  notification_type: 'ticket_created' | 'ticket_updated' | 'ticket_assigned' | 'ticket_resolved' | 'ticket_closed' | 'high_priority_alert';
  delivery_method: 'email' | 'sms' | 'both';
  enabled: boolean;
  email_address?: string;
  phone_number?: string;
  created_at: Date;
  updated_at: Date;
}

export interface NotificationDeliveryLog {
  delivery_id: string;
  ticket_id?: string;
  user_id: string;
  notification_type: 'ticket_created' | 'ticket_updated' | 'ticket_assigned' | 'ticket_resolved' | 'ticket_closed' | 'high_priority_alert';
  delivery_method: 'email' | 'sms';
  recipient: string;
  status: 'pending' | 'sent' | 'delivered' | 'failed' | 'bounced';
  external_message_id?: string;
  error_message?: string;
  retry_count: number;
  sent_at?: Date;
  delivered_at?: Date;
  failed_at?: Date;
  created_at: Date;
  updated_at: Date;
}

export interface CreateNotificationPreferenceRequest {
  user_id: string;
  notification_type: 'ticket_created' | 'ticket_updated' | 'ticket_assigned' | 'ticket_resolved' | 'ticket_closed' | 'high_priority_alert';
  delivery_method: 'email' | 'sms' | 'both';
  enabled?: boolean;
  email_address?: string;
  phone_number?: string;
}

export interface UpdateNotificationPreferenceRequest {
  delivery_method?: 'email' | 'sms' | 'both';
  enabled?: boolean;
  email_address?: string;
  phone_number?: string;
}

// Database table names as constants
export const TABLE_NAMES = {
  TICKETS: 'tickets',
  TEAMS: 'teams',
  CATEGORIES: 'categories',
  CONVERSATIONS: 'conversations',
  CONVERSATION_MESSAGES: 'conversation_messages',
  AUDIT_LOGS: 'audit_logs',
  SYNC_LOGS: 'sync_logs',
  NOTIFICATION_PREFERENCES: 'notification_preferences',
  NOTIFICATION_DELIVERY_LOG: 'notification_delivery_log',
} as const;