import { UserRole, Permission, ROLE_PERMISSIONS, AuthenticatedRequest } from '../types/auth';

/**
 * Check if a user has a specific permission
 */
export function hasPermission(userRole: UserRole, permission: Permission): boolean {
  const userPermissions = ROLE_PERMISSIONS[userRole] || [];
  return userPermissions.includes(permission);
}

/**
 * Check if a user has any of the specified permissions
 */
export function hasAnyPermission(userRole: UserRole, permissions: Permission[]): boolean {
  return permissions.some(permission => hasPermission(userRole, permission));
}

/**
 * Check if a user has all of the specified permissions
 */
export function hasAllPermissions(userRole: UserRole, permissions: Permission[]): boolean {
  return permissions.every(permission => hasPermission(userRole, permission));
}

/**
 * Check if a user can access a specific team's resources
 */
export function canAccessTeam(user: { role: UserRole; team_id?: string }, targetTeamId: string): boolean {
  // Admins and IT managers can access all teams
  if (user.role === UserRole.ADMIN || user.role === UserRole.IT_MANAGER) {
    return true;
  }

  // Users can only access their own team
  return user.team_id === targetTeamId;
}

/**
 * Check if a user can access another user's resources
 */
export function canAccessUser(currentUser: { role: UserRole; user_id: string; team_id?: string }, targetUserId: string, targetUserTeamId?: string): boolean {
  // Users can always access their own resources
  if (currentUser.user_id === targetUserId) {
    return true;
  }

  // Admins can access all users
  if (currentUser.role === UserRole.ADMIN) {
    return true;
  }

  // IT managers can access users in their team
  if (currentUser.role === UserRole.IT_MANAGER && targetUserTeamId && currentUser.team_id === targetUserTeamId) {
    return true;
  }

  return false;
}

/**
 * Get the maximum role level (higher number = more permissions)
 */
export function getRoleLevel(role: UserRole): number {
  switch (role) {
    case UserRole.ADMIN:
      return 4;
    case UserRole.IT_MANAGER:
      return 3;
    case UserRole.IT_TECHNICIAN:
      return 2;
    case UserRole.EMPLOYEE:
      return 1;
    default:
      return 0;
  }
}

/**
 * Check if one role has higher privileges than another
 */
export function hasHigherRole(role1: UserRole, role2: UserRole): boolean {
  return getRoleLevel(role1) > getRoleLevel(role2);
}

/**
 * Check if a user can manage another user (based on role hierarchy)
 */
export function canManageUser(managerRole: UserRole, targetRole: UserRole): boolean {
  // Admins can manage everyone
  if (managerRole === UserRole.ADMIN) {
    return true;
  }

  // IT managers can manage IT technicians and employees
  if (managerRole === UserRole.IT_MANAGER) {
    return targetRole === UserRole.IT_TECHNICIAN || targetRole === UserRole.EMPLOYEE;
  }

  // IT technicians cannot manage other users
  return false;
}

/**
 * Filter tickets based on user permissions
 */
export function getTicketAccessFilter(user: { role: UserRole; user_id: string; team_id?: string }): {
  canViewAll: boolean;
  canViewTeam: boolean;
  canViewOwn: boolean;
  teamFilter?: string | undefined;
  userFilter?: string | undefined;
} {
  const canViewAll = hasPermission(user.role, Permission.VIEW_ALL_TICKETS);
  const canViewTeam = hasPermission(user.role, Permission.VIEW_TEAM_TICKETS);
  const canViewOwn = hasPermission(user.role, Permission.VIEW_OWN_TICKETS);

  const result: {
    canViewAll: boolean;
    canViewTeam: boolean;
    canViewOwn: boolean;
    teamFilter?: string | undefined;
    userFilter?: string | undefined;
  } = {
    canViewAll,
    canViewTeam,
    canViewOwn,
  };

  if (canViewTeam && !canViewAll && user.team_id) {
    result.teamFilter = user.team_id;
  }

  if (!canViewTeam && !canViewAll) {
    result.userFilter = user.user_id;
  }

  return result;
}

/**
 * Helper function to extract team ID from request parameters
 */
export function getTeamIdFromParams(req: AuthenticatedRequest): string | undefined {
  return req.params?.['team_id'] || req.body?.['team_id'] || req.query?.['team_id'] as string;
}

/**
 * Helper function to extract user ID from request parameters
 */
export function getUserIdFromParams(req: AuthenticatedRequest): string | undefined {
  return req.params?.['user_id'] || req.body?.['user_id'] || req.query?.['user_id'] as string;
}

/**
 * Helper function to extract ticket owner from request
 */
export function getTicketOwnerFromParams(req: AuthenticatedRequest): string | undefined {
  return req.params?.['owner_id'] || req.body?.['user_id'] || req.query?.['owner_id'] as string;
}

/**
 * Create a permission checker function for a specific user
 */
export function createPermissionChecker(userRole: UserRole) {
  return {
    can: (permission: Permission) => hasPermission(userRole, permission),
    canAny: (permissions: Permission[]) => hasAnyPermission(userRole, permissions),
    canAll: (permissions: Permission[]) => hasAllPermissions(userRole, permissions),
    isAdmin: () => userRole === UserRole.ADMIN,
    isITManager: () => userRole === UserRole.IT_MANAGER,
    isITStaff: () => [UserRole.ADMIN, UserRole.IT_MANAGER, UserRole.IT_TECHNICIAN].includes(userRole),
    roleLevel: getRoleLevel(userRole),
  };
}