// Service exports for the POWERGRID Unified Ticketing System

export { TicketService, TicketServiceError } from './TicketService';
export { AuditService, AuditServiceError } from './AuditService';
export { AuthService } from './AuthService';
export { AIService } from './AIService';
export { ConversationService } from './ConversationService';
export { SelfServiceService } from './SelfServiceService';
export { RoutingService, RoutingServiceError } from './RoutingService';
export { EscalationService, EscalationServiceError } from './EscalationService';
export { EmailConnector } from './EmailConnector';
export { EmailToTicketService, EmailToTicketServiceError } from './EmailToTicketService';
export { NotificationService, NotificationServiceError } from './NotificationService';
export { EmailTemplateService } from './EmailTemplateService';
export { NotificationPreferenceService, NotificationPreferenceServiceError } from './NotificationPreferenceService';
export { NotificationDeliveryService, NotificationDeliveryServiceError } from './NotificationDeliveryService';
export { EmailProcessor } from './EmailProcessor';
export { EmailIntegrationService, emailIntegrationService } from './EmailIntegrationService';
export { WebSocketService } from './WebSocketService';
export { MultiChannelNotificationService } from './MultiChannelNotificationService';
export { CacheService, cacheService } from './CacheService';
export { CacheWarmupService, cacheWarmupService } from './CacheWarmupService';
export { CacheMonitoringService, cacheMonitoringService } from './CacheMonitoringService';
export { DatabaseOptimizationService, databaseOptimizationService } from './DatabaseOptimizationService';
export { TeamService, TeamServiceError } from './TeamService';
export { CategoryService, CategoryServiceError } from './CategoryService';

// Service instances (singletons)
import { TicketService } from './TicketService';
import { AuditService } from './AuditService';
import { AuthService } from './AuthService';
import { AIService } from './AIService';
import { ConversationService } from './ConversationService';
import { SelfServiceService } from './SelfServiceService';
import { RoutingService } from './RoutingService';
import { EscalationService } from './EscalationService';
import { EmailConnector } from './EmailConnector';
import { EmailToTicketService } from './EmailToTicketService';
import { NotificationService } from './NotificationService';
import { EmailTemplateService } from './EmailTemplateService';
import { NotificationPreferenceService } from './NotificationPreferenceService';
import { NotificationDeliveryService } from './NotificationDeliveryService';
import { EmailProcessor } from './EmailProcessor';

export const ticketService = new TicketService();
export const auditService = new AuditService();
export const authService = new AuthService();
export const aiService = new AIService();
export const conversationService = new ConversationService();
export const selfServiceService = new SelfServiceService();
export const routingService = new RoutingService();
export const escalationService = new EscalationService();
export const emailToTicketService = new EmailToTicketService();
export const notificationService = new NotificationService();
export const emailTemplateService = new EmailTemplateService();
export const notificationPreferenceService = new NotificationPreferenceService();
export const notificationDeliveryService = new NotificationDeliveryService();