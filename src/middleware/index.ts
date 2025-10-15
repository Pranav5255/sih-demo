// Middleware exports for the POWERGRID Unified Ticketing System

export {
  authenticate,
  optionalAuthenticate,
  authorize,
  requireRole,
  requireSameTeam,
  requireOwnership,
  AuthenticatedRequest,
} from './auth';

// Common middleware combinations for convenience
import { authenticate, authorize, requireRole } from './auth';
import { UserRole, Permission } from '../types/auth';

/**
 * Middleware for admin-only routes
 */
export const requireAdmin = [
  authenticate,
  requireRole(UserRole.ADMIN),
];

/**
 * Middleware for IT management routes (admin or IT manager)
 */
export const requireITManagement = [
  authenticate,
  requireRole([UserRole.ADMIN, UserRole.IT_MANAGER]),
];

/**
 * Middleware for IT staff routes (admin, IT manager, or IT technician)
 */
export const requireITStaff = [
  authenticate,
  requireRole([UserRole.ADMIN, UserRole.IT_MANAGER, UserRole.IT_TECHNICIAN]),
];

/**
 * Middleware for authenticated users (any role)
 */
export const requireAuthentication = [authenticate];

/**
 * Middleware for ticket creation (all authenticated users)
 */
export const canCreateTickets = [
  authenticate,
  authorize(Permission.CREATE_TICKET),
];

/**
 * Middleware for viewing all tickets (admin and IT managers)
 */
export const canViewAllTickets = [
  authenticate,
  authorize(Permission.VIEW_ALL_TICKETS),
];

/**
 * Middleware for managing users (admin only)
 */
export const canManageUsers = [
  authenticate,
  authorize([Permission.CREATE_USERS, Permission.UPDATE_USERS, Permission.DELETE_USERS]),
];

/**
 * Middleware for viewing audit logs (admin and IT managers)
 */
export const canViewAuditLogs = [
  authenticate,
  authorize(Permission.VIEW_AUDIT_LOGS),
];

/**
 * Middleware for system configuration (admin only)
 */
export const canManageSystem = [
  authenticate,
  authorize(Permission.MANAGE_SYSTEM_CONFIG),
];