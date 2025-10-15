// Repository exports for the POWERGRID Unified Ticketing System

export { BaseRepository } from './BaseRepository';
export { TicketRepository } from './TicketRepository';
export { TeamRepository } from './TeamRepository';
export { CategoryRepository } from './CategoryRepository';
export { ConversationRepository, ConversationMessageRepository } from './ConversationRepository';
export { AuditLogRepository } from './AuditLogRepository';
export { SyncLogRepository } from './SyncLogRepository';
export { UserRepository } from './UserRepository';

// Import repository classes
import { TicketRepository } from './TicketRepository';
import { TeamRepository } from './TeamRepository';
import { CategoryRepository } from './CategoryRepository';
import { ConversationRepository, ConversationMessageRepository } from './ConversationRepository';
import { AuditLogRepository } from './AuditLogRepository';
import { SyncLogRepository } from './SyncLogRepository';
import { UserRepository } from './UserRepository';

// Repository instances (singletons)
export const ticketRepository = new TicketRepository();
export const teamRepository = new TeamRepository();
export const categoryRepository = new CategoryRepository();
export const conversationRepository = new ConversationRepository();
export const conversationMessageRepository = new ConversationMessageRepository();
export const auditLogRepository = new AuditLogRepository();
export const syncLogRepository = new SyncLogRepository();
export const userRepository = new UserRepository();