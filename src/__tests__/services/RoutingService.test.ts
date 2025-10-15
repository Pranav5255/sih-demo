import { RoutingService, RoutingServiceError } from '../../services/RoutingService';

describe('RoutingService', () => {
  let routingService: RoutingService;

  beforeEach(() => {
    routingService = new RoutingService();
  });

  const mockTicketData = {
    subject: 'Printer not working',
    description: 'The office printer is making loud noises and paper jams frequently',
    category: 'Hardware Issues',
    priority: 'medium' as const,
    source: 'chatbot' as const,
    user_id: 'user-123',
  };

  describe('routeTicket', () => {
    it('should route hardware issues to infrastructure team', async () => {
      const ticketData = {
        ...mockTicketData,
        category: 'Hardware Issues',
      };

      const result = await routingService.routeTicket(ticketData);

      expect(result.assignedTeam).toBe('infrastructure-team');
      expect(result.priority).toBe('medium');
      expect(result.routingReason).toContain('Hardware Issues');
    });

    it('should route software issues to application team', async () => {
      const ticketData = {
        ...mockTicketData,
        category: 'Software Support',
        subject: 'Excel crashes when opening files',
      };

      const result = await routingService.routeTicket(ticketData);

      expect(result.assignedTeam).toBe('application-team');
      expect(result.priority).toBe('medium');
    });

    it('should route network issues to network team', async () => {
      const ticketData = {
        ...mockTicketData,
        category: 'Network Connectivity',
        subject: 'VPN connection keeps dropping',
      };

      const result = await routingService.routeTicket(ticketData);

      expect(result.assignedTeam).toBe('network-team');
      expect(result.priority).toBe('medium');
    });

    it('should route access management to IT security with high priority', async () => {
      const ticketData = {
        ...mockTicketData,
        category: 'Access Management',
        subject: 'Cannot access shared drive',
        description: 'Urgent: Need access to financial reports for board meeting',
      };

      const result = await routingService.routeTicket(ticketData);

      expect(result.assignedTeam).toBe('it-security-team');
      expect(result.priority).toBe('high');
    });

    it('should route email issues to communication team', async () => {
      const ticketData = {
        ...mockTicketData,
        category: 'Email/Communication Tools',
        subject: 'Outlook not syncing emails',
      };

      const result = await routingService.routeTicket(ticketData);

      expect(result.assignedTeam).toBe('communication-team');
      expect(result.priority).toBe('medium');
    });

    it('should route unknown categories to general IT support', async () => {
      const ticketData = {
        ...mockTicketData,
        category: 'Unknown Category',
      };

      const result = await routingService.routeTicket(ticketData);

      expect(result.assignedTeam).toBe('general-it-support');
      expect(result.priority).toBe('medium');
      expect(result.routingReason).toContain('fallback');
    });
  });

  describe('determinePriority', () => {
    it('should set critical priority for system down keywords', async () => {
      const ticketData = {
        ...mockTicketData,
        subject: 'Server is down',
        description: 'Production server crashed and users cannot access the system',
      };

      const result = await routingService.routeTicket(ticketData);

      expect(result.priority).toBe('critical');
    });

    it('should set high priority for urgent keywords', async () => {
      const ticketData = {
        ...mockTicketData,
        subject: 'Urgent: Cannot print invoices',
        description: 'This is blocking our billing process',
      };

      const result = await routingService.routeTicket(ticketData);

      expect(result.priority).toBe('high');
    });

    it('should set low priority for minor issues', async () => {
      const ticketData = {
        ...mockTicketData,
        subject: 'Request for new software',
        description: 'Would like to install a new text editor when convenient',
      };

      const result = await routingService.routeTicket(ticketData);

      expect(result.priority).toBe('low');
    });

    it('should default to medium priority', async () => {
      const ticketData = {
        ...mockTicketData,
        subject: 'Mouse not working properly',
        description: 'Mouse cursor jumps around occasionally',
      };

      const result = await routingService.routeTicket(ticketData);

      expect(result.priority).toBe('medium');
    });
  });

  describe('addRoutingRule', () => {
    it('should add custom routing rule', async () => {
      const customRule = {
        id: 'custom-rule-1',
        name: 'Database Issues',
        conditions: {
          keywords: ['database', 'sql', 'query'],
          categories: ['Software Support'],
        },
        actions: {
          assignToTeam: 'database-team',
          setPriority: 'high' as const,
        },
        priority: 1,
        enabled: true,
      };

      await routingService.addRoutingRule(customRule);

      const ticketData = {
        ...mockTicketData,
        subject: 'Database query timeout',
        description: 'SQL queries are timing out in the production database',
        category: 'Software Support',
      };

      const result = await routingService.routeTicket(ticketData);

      expect(result.assignedTeam).toBe('database-team');
      expect(result.priority).toBe('high');
    });
  });

  describe('updateRoutingRule', () => {
    it('should update existing routing rule', async () => {
      const ruleId = 'hardware-rule';
      const updates = {
        actions: {
          assignToTeam: 'updated-team',
          setPriority: 'high' as const,
        },
      };

      await routingService.updateRoutingRule(ruleId, updates);

      // Verify the rule was updated by checking internal state
      const rules = (routingService as any).routingRules;
      const updatedRule = rules.find((r: any) => r.id === ruleId);
      expect(updatedRule?.actions.assignToTeam).toBe('updated-team');
    });

    it('should throw error for non-existent rule', async () => {
      await expect(routingService.updateRoutingRule('non-existent', {}))
        .rejects.toThrow(RoutingServiceError);
    });
  });

  describe('removeRoutingRule', () => {
    it('should remove routing rule', async () => {
      const ruleId = 'hardware-rule';

      await routingService.removeRoutingRule(ruleId);

      // Verify the rule was removed
      const rules = (routingService as any).routingRules;
      const removedRule = rules.find((r: any) => r.id === ruleId);
      expect(removedRule).toBeUndefined();
    });

    it('should throw error for non-existent rule', async () => {
      await expect(routingService.removeRoutingRule('non-existent'))
        .rejects.toThrow(RoutingServiceError);
    });
  });

  describe('getRoutingRules', () => {
    it('should return all routing rules', async () => {
      const rules = await routingService.getRoutingRules();

      expect(Array.isArray(rules)).toBe(true);
      expect(rules.length).toBeGreaterThan(0);
      expect(rules[0]).toHaveProperty('id');
      expect(rules[0]).toHaveProperty('name');
      expect(rules[0]).toHaveProperty('conditions');
      expect(rules[0]).toHaveProperty('actions');
    });
  });

  describe('getRoutingStats', () => {
    it('should return routing statistics', async () => {
      const stats = await routingService.getRoutingStats(7);

      expect(stats).toHaveProperty('totalTicketsRouted');
      expect(stats).toHaveProperty('routingByTeam');
      expect(stats).toHaveProperty('routingByPriority');
      expect(stats).toHaveProperty('averageRoutingTime');
      expect(stats).toHaveProperty('routingAccuracy');
    });
  });

  describe('validateRoutingRule', () => {
    it('should validate correct routing rule', () => {
      const validRule = {
        id: 'test-rule',
        name: 'Test Rule',
        conditions: {
          keywords: ['test'],
          categories: ['Software Support'],
        },
        actions: {
          assignToTeam: 'test-team',
          setPriority: 'medium' as const,
        },
        priority: 1,
        enabled: true,
      };

      expect(() => (routingService as any).validateRoutingRule(validRule))
        .not.toThrow();
    });

    it('should throw error for invalid routing rule', () => {
      const invalidRule = {
        id: '',
        name: 'Test Rule',
        conditions: {},
        actions: {},
        priority: -1,
        enabled: true,
      };

      expect(() => (routingService as any).validateRoutingRule(invalidRule))
        .toThrow(RoutingServiceError);
    });
  });
});