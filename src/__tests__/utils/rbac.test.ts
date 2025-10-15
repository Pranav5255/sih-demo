import {
  hasPermission,
  hasAnyPermission,
  hasAllPermissions,
  canAccessTeam,
  canAccessUser,
  getRoleLevel,
  hasHigherRole,
  canManageUser,
  getTicketAccessFilter,
  createPermissionChecker,
} from '../../utils/rbac';
import { UserRole, Permission } from '../../types/auth';

describe('RBAC Utilities', () => {
  describe('hasPermission', () => {
    it('should return true for admin with any permission', () => {
      expect(hasPermission(UserRole.ADMIN, Permission.CREATE_TICKET)).toBe(true);
      expect(hasPermission(UserRole.ADMIN, Permission.DELETE_TICKETS)).toBe(true);
      expect(hasPermission(UserRole.ADMIN, Permission.MANAGE_SYSTEM_CONFIG)).toBe(true);
    });

    it('should return correct permissions for IT manager', () => {
      expect(hasPermission(UserRole.IT_MANAGER, Permission.VIEW_ALL_TICKETS)).toBe(true);
      expect(hasPermission(UserRole.IT_MANAGER, Permission.DELETE_TICKETS)).toBe(false);
      expect(hasPermission(UserRole.IT_MANAGER, Permission.MANAGE_SYSTEM_CONFIG)).toBe(false);
    });

    it('should return correct permissions for IT technician', () => {
      expect(hasPermission(UserRole.IT_TECHNICIAN, Permission.VIEW_TEAM_TICKETS)).toBe(true);
      expect(hasPermission(UserRole.IT_TECHNICIAN, Permission.VIEW_ALL_TICKETS)).toBe(false);
      expect(hasPermission(UserRole.IT_TECHNICIAN, Permission.DELETE_TICKETS)).toBe(false);
    });

    it('should return correct permissions for employee', () => {
      expect(hasPermission(UserRole.EMPLOYEE, Permission.CREATE_TICKET)).toBe(true);
      expect(hasPermission(UserRole.EMPLOYEE, Permission.VIEW_OWN_TICKETS)).toBe(true);
      expect(hasPermission(UserRole.EMPLOYEE, Permission.VIEW_TEAM_TICKETS)).toBe(false);
    });
  });

  describe('hasAnyPermission', () => {
    it('should return true if user has any of the specified permissions', () => {
      expect(hasAnyPermission(UserRole.IT_TECHNICIAN, [
        Permission.VIEW_TEAM_TICKETS,
        Permission.DELETE_TICKETS,
      ])).toBe(true);

      expect(hasAnyPermission(UserRole.EMPLOYEE, [
        Permission.DELETE_TICKETS,
        Permission.VIEW_ALL_TICKETS,
      ])).toBe(false);
    });
  });

  describe('hasAllPermissions', () => {
    it('should return true if user has all specified permissions', () => {
      expect(hasAllPermissions(UserRole.ADMIN, [
        Permission.CREATE_TICKET,
        Permission.DELETE_TICKETS,
        Permission.MANAGE_SYSTEM_CONFIG,
      ])).toBe(true);

      expect(hasAllPermissions(UserRole.IT_TECHNICIAN, [
        Permission.VIEW_TEAM_TICKETS,
        Permission.DELETE_TICKETS,
      ])).toBe(false);
    });
  });

  describe('canAccessTeam', () => {
    it('should allow admin to access any team', () => {
      const admin = { role: UserRole.ADMIN, team_id: 'team1' };
      expect(canAccessTeam(admin, 'team2')).toBe(true);
      expect(canAccessTeam(admin, 'team3')).toBe(true);
    });

    it('should allow IT manager to access any team', () => {
      const manager = { role: UserRole.IT_MANAGER, team_id: 'team1' };
      expect(canAccessTeam(manager, 'team2')).toBe(true);
      expect(canAccessTeam(manager, 'team3')).toBe(true);
    });

    it('should only allow IT technician to access their own team', () => {
      const technician = { role: UserRole.IT_TECHNICIAN, team_id: 'team1' };
      expect(canAccessTeam(technician, 'team1')).toBe(true);
      expect(canAccessTeam(technician, 'team2')).toBe(false);
    });

    it('should only allow employee to access their own team', () => {
      const employee = { role: UserRole.EMPLOYEE, team_id: 'team1' };
      expect(canAccessTeam(employee, 'team1')).toBe(true);
      expect(canAccessTeam(employee, 'team2')).toBe(false);
    });
  });

  describe('canAccessUser', () => {
    it('should allow users to access their own resources', () => {
      const user = { role: UserRole.EMPLOYEE, user_id: 'user1', team_id: 'team1' };
      expect(canAccessUser(user, 'user1')).toBe(true);
    });

    it('should allow admin to access any user', () => {
      const admin = { role: UserRole.ADMIN, user_id: 'admin1', team_id: 'team1' };
      expect(canAccessUser(admin, 'user2', 'team2')).toBe(true);
    });

    it('should allow IT manager to access users in their team', () => {
      const manager = { role: UserRole.IT_MANAGER, user_id: 'manager1', team_id: 'team1' };
      expect(canAccessUser(manager, 'user2', 'team1')).toBe(true);
      expect(canAccessUser(manager, 'user3', 'team2')).toBe(false);
    });

    it('should not allow IT technician to access other users', () => {
      const technician = { role: UserRole.IT_TECHNICIAN, user_id: 'tech1', team_id: 'team1' };
      expect(canAccessUser(technician, 'user2', 'team1')).toBe(false);
    });
  });

  describe('getRoleLevel', () => {
    it('should return correct role levels', () => {
      expect(getRoleLevel(UserRole.ADMIN)).toBe(4);
      expect(getRoleLevel(UserRole.IT_MANAGER)).toBe(3);
      expect(getRoleLevel(UserRole.IT_TECHNICIAN)).toBe(2);
      expect(getRoleLevel(UserRole.EMPLOYEE)).toBe(1);
    });
  });

  describe('hasHigherRole', () => {
    it('should correctly compare role levels', () => {
      expect(hasHigherRole(UserRole.ADMIN, UserRole.IT_MANAGER)).toBe(true);
      expect(hasHigherRole(UserRole.IT_MANAGER, UserRole.IT_TECHNICIAN)).toBe(true);
      expect(hasHigherRole(UserRole.IT_TECHNICIAN, UserRole.EMPLOYEE)).toBe(true);
      expect(hasHigherRole(UserRole.EMPLOYEE, UserRole.ADMIN)).toBe(false);
    });
  });

  describe('canManageUser', () => {
    it('should allow admin to manage everyone', () => {
      expect(canManageUser(UserRole.ADMIN, UserRole.IT_MANAGER)).toBe(true);
      expect(canManageUser(UserRole.ADMIN, UserRole.IT_TECHNICIAN)).toBe(true);
      expect(canManageUser(UserRole.ADMIN, UserRole.EMPLOYEE)).toBe(true);
    });

    it('should allow IT manager to manage IT technicians and employees', () => {
      expect(canManageUser(UserRole.IT_MANAGER, UserRole.IT_TECHNICIAN)).toBe(true);
      expect(canManageUser(UserRole.IT_MANAGER, UserRole.EMPLOYEE)).toBe(true);
      expect(canManageUser(UserRole.IT_MANAGER, UserRole.ADMIN)).toBe(false);
    });

    it('should not allow IT technician to manage other users', () => {
      expect(canManageUser(UserRole.IT_TECHNICIAN, UserRole.EMPLOYEE)).toBe(false);
      expect(canManageUser(UserRole.IT_TECHNICIAN, UserRole.IT_MANAGER)).toBe(false);
    });
  });

  describe('getTicketAccessFilter', () => {
    it('should return correct access filter for admin', () => {
      const admin = { role: UserRole.ADMIN, user_id: 'admin1', team_id: 'team1' };
      const filter = getTicketAccessFilter(admin);
      
      expect(filter.canViewAll).toBe(true);
      expect(filter.canViewTeam).toBe(true);
      expect(filter.canViewOwn).toBe(true);
      expect(filter.teamFilter).toBeUndefined();
      expect(filter.userFilter).toBeUndefined();
    });

    it('should return correct access filter for IT manager', () => {
      const manager = { role: UserRole.IT_MANAGER, user_id: 'manager1', team_id: 'team1' };
      const filter = getTicketAccessFilter(manager);
      
      expect(filter.canViewAll).toBe(true);
      expect(filter.canViewTeam).toBe(true);
      expect(filter.canViewOwn).toBe(true);
      expect(filter.teamFilter).toBeUndefined();
      expect(filter.userFilter).toBeUndefined();
    });

    it('should return correct access filter for IT technician', () => {
      const technician = { role: UserRole.IT_TECHNICIAN, user_id: 'tech1', team_id: 'team1' };
      const filter = getTicketAccessFilter(technician);
      
      expect(filter.canViewAll).toBe(false);
      expect(filter.canViewTeam).toBe(true);
      expect(filter.canViewOwn).toBe(true);
      expect(filter.teamFilter).toBe('team1');
      expect(filter.userFilter).toBeUndefined();
    });

    it('should return correct access filter for employee', () => {
      const employee = { role: UserRole.EMPLOYEE, user_id: 'emp1', team_id: 'team1' };
      const filter = getTicketAccessFilter(employee);
      
      expect(filter.canViewAll).toBe(false);
      expect(filter.canViewTeam).toBe(false);
      expect(filter.canViewOwn).toBe(true);
      expect(filter.teamFilter).toBeUndefined();
      expect(filter.userFilter).toBe('emp1');
    });
  });

  describe('createPermissionChecker', () => {
    it('should create a permission checker with correct methods', () => {
      const adminChecker = createPermissionChecker(UserRole.ADMIN);
      
      expect(adminChecker.can(Permission.DELETE_TICKETS)).toBe(true);
      expect(adminChecker.canAny([Permission.DELETE_TICKETS, Permission.CREATE_TICKET])).toBe(true);
      expect(adminChecker.canAll([Permission.DELETE_TICKETS, Permission.CREATE_TICKET])).toBe(true);
      expect(adminChecker.isAdmin()).toBe(true);
      expect(adminChecker.isITManager()).toBe(false);
      expect(adminChecker.isITStaff()).toBe(true);
      expect(adminChecker.roleLevel).toBe(4);
    });

    it('should create a permission checker for employee', () => {
      const employeeChecker = createPermissionChecker(UserRole.EMPLOYEE);
      
      expect(employeeChecker.can(Permission.DELETE_TICKETS)).toBe(false);
      expect(employeeChecker.can(Permission.CREATE_TICKET)).toBe(true);
      expect(employeeChecker.isAdmin()).toBe(false);
      expect(employeeChecker.isITManager()).toBe(false);
      expect(employeeChecker.isITStaff()).toBe(false);
      expect(employeeChecker.roleLevel).toBe(1);
    });
  });
});