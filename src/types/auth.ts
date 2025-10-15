// Authentication and authorization types for the POWERGRID Unified Ticketing System

export interface User {
  user_id: string;
  email: string;
  password_hash: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  team_id?: string;
  is_active: boolean;
  last_login?: Date;
  created_at: Date;
  updated_at: Date;
}

export interface CreateUserRequest {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  team_id?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  user: PublicUser;
  token: string;
  refreshToken: string;
  expiresIn: string;
}

export interface PublicUser {
  user_id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  team_id?: string | undefined;
  is_active: boolean;
  last_login?: Date | undefined;
}

export interface JWTPayload {
  user_id: string;
  email: string;
  role: UserRole;
  team_id?: string | undefined;
  iat?: number;
  exp?: number;
}

export interface RefreshTokenPayload {
  user_id: string;
  token_version: number;
  iat?: number;
  exp?: number;
}

import { Request } from 'express';

export interface AuthenticatedRequest extends Request {
  user?: JWTPayload;
}

// User roles with hierarchical permissions
export enum UserRole {
  ADMIN = 'admin',
  IT_MANAGER = 'it_manager',
  IT_TECHNICIAN = 'it_technician',
  EMPLOYEE = 'employee',
}

// Permission levels for different operations
export enum Permission {
  // Ticket permissions
  CREATE_TICKET = 'create_ticket',
  VIEW_OWN_TICKETS = 'view_own_tickets',
  VIEW_TEAM_TICKETS = 'view_team_tickets',
  VIEW_ALL_TICKETS = 'view_all_tickets',
  UPDATE_OWN_TICKETS = 'update_own_tickets',
  UPDATE_TEAM_TICKETS = 'update_team_tickets',
  UPDATE_ALL_TICKETS = 'update_all_tickets',
  DELETE_TICKETS = 'delete_tickets',
  ASSIGN_TICKETS = 'assign_tickets',
  
  // User management permissions
  CREATE_USERS = 'create_users',
  VIEW_USERS = 'view_users',
  UPDATE_USERS = 'update_users',
  DELETE_USERS = 'delete_users',
  
  // System administration
  MANAGE_TEAMS = 'manage_teams',
  MANAGE_CATEGORIES = 'manage_categories',
  VIEW_AUDIT_LOGS = 'view_audit_logs',
  MANAGE_SYSTEM_CONFIG = 'manage_system_config',
  
  // AI and automation
  MANAGE_AI_CONFIG = 'manage_ai_config',
  VIEW_AI_LOGS = 'view_ai_logs',
}

// Role-based permission mapping
export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  [UserRole.ADMIN]: [
    // All permissions for admin
    Permission.CREATE_TICKET,
    Permission.VIEW_OWN_TICKETS,
    Permission.VIEW_TEAM_TICKETS,
    Permission.VIEW_ALL_TICKETS,
    Permission.UPDATE_OWN_TICKETS,
    Permission.UPDATE_TEAM_TICKETS,
    Permission.UPDATE_ALL_TICKETS,
    Permission.DELETE_TICKETS,
    Permission.ASSIGN_TICKETS,
    Permission.CREATE_USERS,
    Permission.VIEW_USERS,
    Permission.UPDATE_USERS,
    Permission.DELETE_USERS,
    Permission.MANAGE_TEAMS,
    Permission.MANAGE_CATEGORIES,
    Permission.VIEW_AUDIT_LOGS,
    Permission.MANAGE_SYSTEM_CONFIG,
    Permission.MANAGE_AI_CONFIG,
    Permission.VIEW_AI_LOGS,
  ],
  [UserRole.IT_MANAGER]: [
    Permission.CREATE_TICKET,
    Permission.VIEW_OWN_TICKETS,
    Permission.VIEW_TEAM_TICKETS,
    Permission.VIEW_ALL_TICKETS,
    Permission.UPDATE_OWN_TICKETS,
    Permission.UPDATE_TEAM_TICKETS,
    Permission.UPDATE_ALL_TICKETS,
    Permission.ASSIGN_TICKETS,
    Permission.VIEW_USERS,
    Permission.MANAGE_TEAMS,
    Permission.MANAGE_CATEGORIES,
    Permission.VIEW_AUDIT_LOGS,
  ],
  [UserRole.IT_TECHNICIAN]: [
    Permission.CREATE_TICKET,
    Permission.VIEW_OWN_TICKETS,
    Permission.VIEW_TEAM_TICKETS,
    Permission.UPDATE_OWN_TICKETS,
    Permission.UPDATE_TEAM_TICKETS,
    Permission.ASSIGN_TICKETS,
  ],
  [UserRole.EMPLOYEE]: [
    Permission.CREATE_TICKET,
    Permission.VIEW_OWN_TICKETS,
    Permission.UPDATE_OWN_TICKETS,
  ],
};

// Session management
export interface UserSession {
  session_id: string;
  user_id: string;
  token_hash: string;
  refresh_token_hash: string;
  expires_at: Date;
  created_at: Date;
  last_activity: Date;
  ip_address?: string | undefined;
  user_agent?: string | undefined;
}

// Password reset
export interface PasswordResetToken {
  token_id: string;
  user_id: string;
  token_hash: string;
  expires_at: Date;
  used: boolean;
  created_at: Date;
}

export interface PasswordResetRequest {
  email: string;
}

export interface PasswordResetConfirm {
  token: string;
  new_password: string;
}

// API Error types
export interface AuthError {
  code: string;
  message: string;
  statusCode: number;
}

export const AUTH_ERRORS = {
  INVALID_CREDENTIALS: {
    code: 'INVALID_CREDENTIALS',
    message: 'Invalid email or password',
    statusCode: 401,
  },
  TOKEN_EXPIRED: {
    code: 'TOKEN_EXPIRED',
    message: 'Token has expired',
    statusCode: 401,
  },
  TOKEN_INVALID: {
    code: 'TOKEN_INVALID',
    message: 'Invalid token',
    statusCode: 401,
  },
  ACCESS_DENIED: {
    code: 'ACCESS_DENIED',
    message: 'Access denied',
    statusCode: 403,
  },
  USER_NOT_FOUND: {
    code: 'USER_NOT_FOUND',
    message: 'User not found',
    statusCode: 404,
  },
  USER_INACTIVE: {
    code: 'USER_INACTIVE',
    message: 'User account is inactive',
    statusCode: 403,
  },
  EMAIL_ALREADY_EXISTS: {
    code: 'EMAIL_ALREADY_EXISTS',
    message: 'Email address already exists',
    statusCode: 409,
  },
  WEAK_PASSWORD: {
    code: 'WEAK_PASSWORD',
    message: 'Password does not meet security requirements',
    statusCode: 400,
  },
  RATE_LIMIT_EXCEEDED: {
    code: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many requests, please try again later',
    statusCode: 429,
  },
} as const;