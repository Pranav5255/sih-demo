// WebSocket types for real-time communication

export interface WebSocketMessage {
  id: string;
  type: 'chat' | 'notification' | 'ticket_update' | 'system';
  data: any;
  timestamp: Date;
  userId?: string;
}

export interface ChatMessage {
  messageId: string;
  conversationId: string;
  senderId: string;
  senderType: 'user' | 'bot';
  content: string;
  timestamp: Date;
  deliveryStatus?: 'sent' | 'delivered' | 'read';
}

export interface TicketUpdateNotification {
  ticketId: string;
  type: 'status_change' | 'assignment' | 'priority_change' | 'comment_added';
  oldValue?: string;
  newValue?: string;
  updatedBy: string;
  timestamp: Date;
  message: string;
}

export interface TypingIndicator {
  conversationId: string;
  userId: string;
  userName: string;
  isTyping: boolean;
  timestamp: Date;
}

export interface UserPresence {
  userId: string;
  status: 'online' | 'offline' | 'away';
  lastSeen?: Date;
  socketIds: string[];
}

export interface NotificationDelivery {
  notificationId: string;
  userId: string;
  channel: 'websocket' | 'email' | 'sms';
  status: 'pending' | 'sent' | 'delivered' | 'failed';
  timestamp: Date;
  error?: string;
}

export interface WebSocketRoom {
  name: string;
  type: 'user' | 'team' | 'ticket' | 'conversation' | 'role';
  participants: string[]; // user IDs
}

export interface WebSocketEvent {
  event: string;
  data: any;
  room?: string;
  userId?: string;
  timestamp: Date;
}

// Socket.io event names
export const WEBSOCKET_EVENTS = {
  // Connection events
  CONNECTED: 'connected',
  DISCONNECTED: 'disconnect',
  
  // Chat events
  CHAT_MESSAGE: 'chat:message',
  TYPING_START: 'typing:start',
  TYPING_STOP: 'typing:stop',
  TYPING_UPDATE: 'typing:update',
  
  // Message delivery events
  MESSAGE_DELIVERED: 'message:delivered',
  MESSAGE_READ: 'message:read',
  MESSAGE_STATUS: 'message:status',
  
  // Ticket events
  TICKET_UPDATED: 'ticket:updated',
  TICKET_ASSIGNED: 'ticket:assigned',
  TICKET_SUBSCRIBE: 'ticket:subscribe',
  TICKET_UNSUBSCRIBE: 'ticket:unsubscribe',
  
  // Conversation events
  CONVERSATION_JOIN: 'conversation:join',
  CONVERSATION_LEAVE: 'conversation:leave',
  
  // Notification events
  NOTIFICATION_RECEIVED: 'notification:received',
  NOTIFICATION_DELIVERED: 'notification:delivered',
  
  // System events
  SYSTEM_ANNOUNCEMENT: 'system:announcement',
  ERROR: 'error',
} as const;

export type WebSocketEventName = typeof WEBSOCKET_EVENTS[keyof typeof WEBSOCKET_EVENTS];