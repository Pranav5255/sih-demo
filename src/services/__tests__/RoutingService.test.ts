import { RoutingService, RoutingServiceError } from '../RoutingService';
import { CreateTicketRequest } from '../../types/database';
import { IntentClassification } from '../../types/ai';
import { teamRepository, categoryRepository } from '../../repositories';

// Mock repositories
jest.mock('../../repositories', () => ({
  teamRepository: {
    findById: jest.fn(),
  },
  categoryRepository: {
    findByName: jest.fn(),
    create: jest.fn(),
  },
}));

// Mock logger
jest.mock('../../config/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe('RoutingService', () => {
  let routingService: RoutingService;
  const mockTeamRepository = teamRepository as jest.Mocked<typeof teamRepository>;
  const mockCategoryRepository = categoryRepository as jest.Mocked<typeof categoryRepository>;

  beforeEach(() => {
    routingService = new RoutingService();
    jest.clearAllMocks();
  });

  describe('classifyTicketCategory', () => {
    it('should classify hardware issues correctly', async () => {
      const ticketData: CreateTicketRequest = {
        source: 'chatbot',
        user_id: 'user123',
        subject: 'Computer not starting',
        description: 'My laptop won\'t turn on and the power button is not responding',
        category: 'Hardware Issues'
      };

      const result = await routingService.classifyTicketCategory(ticketData);

      expect(result.category).toBe('Hardware Issues');
      expect(result.assignedTeam).toBe('infrastructure-team');
      expect(result.priority).toBe('medium');
      expect(result.confidence).toBeGreaterThan(0.1);
    });

    it('should classify software issues correctly', async () => {
      const ticketData: CreateTicketRequest = {
        source: 'email',
        user_id: 'user456',
        subject: 'Microsoft Office installation problem',
        description: 'I cannot install Microsoft Office on my computer, getting error during installation',
        category: 'Software Support'
      };

      const result = await routingService.classifyTicketCategory(ticketData);

      expect(result.category).toBe('Software Support');
      expect(result.assignedTeam).toBe('application-team');
      expect(result.priority).toBe('medium');
      expect(result.confidence).toBeGreaterThan(0.3);
    });

    it('should classify network issues with high priority', async () => {
      const ticketData: CreateTicketRequest = {
        source: 'chatbot',
        user_id: 'user789',
        subject: 'VPN connection not working',
        description: 'Cannot connect to VPN, getting timeout errors when trying to access company network',
        category: 'Network Connectivity'
      };

      const result = await routingService.classifyTicketCategory(ticketData);

      expect(result.category).toBe('Network Connectivity');
      expect(result.assignedTeam).toBe('network-team');
      expect(result.priority).toBe('critical'); // VPN issues with "not working" escalate to critical
      expect(result.confidence).toBeGreaterThan(0.1);
    });

    it('should classify access management issues with high priority', async () => {
      const ticketData: CreateTicketRequest = {
        source: 'email',
        user_id: 'user101',
        subject: 'Password reset request',
        description: 'I forgot my password and cannot login to my account',
        category: 'Access Management'
      };

      const result = await routingService.classifyTicketCategory(ticketData);

      expect(result.category).toBe('Access Management');
      expect(result.assignedTeam).toBe('it-security-team');
      expect(result.priority).toBe('critical'); // "cannot login" escalates to critical
      expect(result.confidence).toBeGreaterThan(0.1);
    });

    it('should escalate access management issues to critical when locked out', async () => {
      const ticketData: CreateTicketRequest = {
        source: 'chatbot',
        user_id: 'user102',
        subject: 'Account locked out',
        description: 'My account is locked out and I cannot login to access critical systems',
        category: 'Access Management'
      };

      const result = await routingService.classifyTicketCategory(ticketData);

      expect(result.category).toBe('Access Management');
      expect(result.assignedTeam).toBe('it-security-team');
      expect(result.priority).toBe('critical');
    });

    it('should classify email issues correctly', async () => {
      const ticketData: CreateTicketRequest = {
        source: 'email',
        user_id: 'user103',
        subject: 'Outlook not receiving emails',
        description: 'My Outlook is not receiving new emails since yesterday',
        category: 'Email/Communication Tools'
      };

      const result = await routingService.classifyTicketCategory(ticketData);

      expect(result.category).toBe('Email/Communication Tools');
      expect(result.assignedTeam).toBe('communication-team');
      expect(result.priority).toBe('medium');
    });

    it('should use AI classification when available and confident', async () => {
      const ticketData: CreateTicketRequest = {
        source: 'chatbot',
        user_id: 'user104',
        subject: 'Need help with printer',
        description: 'Printer is making strange noises',
        category: 'Hardware Issues'
      };

      const intentClassification: IntentClassification = {
        intent: 'printer_issue',
        confidence: 0.9,
        category: 'Hardware Issues',
        canSelfResolve: false
      };

      const result = await routingService.classifyTicketCategory(ticketData, intentClassification);

      expect(result.category).toBe('Hardware Issues');
      expect(result.assignedTeam).toBe('infrastructure-team');
      expect(result.confidence).toBe(0.9);
      expect(result.reason).toContain('AI classification');
    });

    it('should fallback to keyword matching when AI confidence is low', async () => {
      const ticketData: CreateTicketRequest = {
        source: 'chatbot',
        user_id: 'user105',
        subject: 'Computer problem',
        description: 'My computer is running very slow',
        category: 'Hardware Issues'
      };

      const intentClassification: IntentClassification = {
        intent: 'unknown',
        confidence: 0.3,
        category: 'General IT Support',
        canSelfResolve: false
      };

      const result = await routingService.classifyTicketCategory(ticketData, intentClassification);

      expect(result.category).toBe('Hardware Issues');
      expect(result.assignedTeam).toBe('infrastructure-team');
      expect(result.reason).toContain('Keyword matching');
    });

    it('should return fallback routing for unclassifiable tickets', async () => {
      const ticketData: CreateTicketRequest = {
        source: 'email',
        user_id: 'user106',
        subject: 'General question',
        description: 'I have a question about company policies',
        category: 'General IT Support'
      };

      const result = await routingService.classifyTicketCategory(ticketData);

      expect(result.category).toBe('General IT Support');
      expect(result.assignedTeam).toBe('general-it-support');
      expect(result.confidence).toBe(0.1);
      expect(result.reason).toContain('Fallback routing');
    });

    it('should escalate priority based on urgency keywords', async () => {
      const ticketData: CreateTicketRequest = {
        source: 'email',
        user_id: 'user107',
        subject: 'URGENT: Software not working',
        description: 'Critical application crashed and I need it fixed immediately',
        category: 'Software Support'
      };

      const result = await routingService.classifyTicketCategory(ticketData);

      expect(result.category).toBe('Software Support');
      expect(result.priority).toBe('high'); // Escalated from medium to high
    });

    it('should lower priority for explicitly low priority requests', async () => {
      const ticketData: CreateTicketRequest = {
        source: 'email',
        user_id: 'user108',
        subject: 'Software update when possible',
        description: 'Please update my software application when you have time, not urgent',
        category: 'Software Support'
      };

      const result = await routingService.classifyTicketCategory(ticketData);

      expect(result.category).toBe('Software Support');
      expect(result.priority).toBe('low'); // Lowered from medium to low
    });
  });

  describe('routeTicket', () => {
    beforeEach(() => {
      mockTeamRepository.findById.mockResolvedValue({
        team_id: 'infrastructure-team',
        team_name: 'Infrastructure Team',
        email: 'infra@powergrid.com',
        sms_notification_enabled: false,
        created_at: new Date(),
        updated_at: new Date()
      });

      mockCategoryRepository.findByName.mockResolvedValue({
        category_id: 'hardware-issues',
        category_name: 'Hardware Issues',
        default_team_id: 'infrastructure-team',
        auto_priority: 'medium',
        self_service_enabled: false,
        created_at: new Date(),
        updated_at: new Date()
      });
    });

    it('should route ticket with valid team and category', async () => {
      const ticketData: CreateTicketRequest = {
        source: 'chatbot',
        user_id: 'user123',
        subject: 'Computer not starting',
        description: 'My laptop won\'t turn on',
        category: 'Hardware Issues'
      };

      const result = await routingService.routeTicket(ticketData);

      expect(result.category).toBe('Hardware Issues');
      expect(result.assignedTeam).toBe('infrastructure-team');
      expect(result.priority).toBe('medium');
    });

    it('should fallback to general team when assigned team does not exist', async () => {
      mockTeamRepository.findById.mockResolvedValue(null);

      const ticketData: CreateTicketRequest = {
        source: 'chatbot',
        user_id: 'user123',
        subject: 'Computer not starting',
        description: 'My laptop won\'t turn on',
        category: 'Hardware Issues'
      };

      const result = await routingService.routeTicket(ticketData);

      expect(result.assignedTeam).toBe('general-it-support');
    });

    it('should create category if it does not exist', async () => {
      mockCategoryRepository.findByName.mockResolvedValue(null);
      mockCategoryRepository.create.mockResolvedValue({
        category_id: 'hardware-issues',
        category_name: 'Hardware Issues',
        default_team_id: 'infrastructure-team',
        auto_priority: 'medium',
        self_service_enabled: false,
        created_at: new Date(),
        updated_at: new Date()
      });

      const ticketData: CreateTicketRequest = {
        source: 'chatbot',
        user_id: 'user123',
        subject: 'Computer not starting',
        description: 'My laptop won\'t turn on',
        category: 'Hardware Issues'
      };

      const result = await routingService.routeTicket(ticketData);

      expect(mockCategoryRepository.create).toHaveBeenCalled();
      expect(result.category).toBe('Hardware Issues');
    });

    it('should handle routing errors gracefully', async () => {
      mockTeamRepository.findById.mockRejectedValue(new Error('Database error'));

      const ticketData: CreateTicketRequest = {
        source: 'chatbot',
        user_id: 'user123',
        subject: 'Computer not starting',
        description: 'My laptop won\'t turn on',
        category: 'Hardware Issues'
      };

      const result = await routingService.routeTicket(ticketData);

      expect(result.category).toBe('General IT Support');
      expect(result.assignedTeam).toBe('general-it-support');
    });
  });

  describe('updateRoutingRules', () => {
    it('should update routing rules successfully', async () => {
      const newRules = [
        {
          categoryId: 'test-category',
          keywords: ['test', 'example'],
          priority: 'medium' as const,
          teamId: 'test-team',
          confidence: 0.8
        }
      ];

      await expect(routingService.updateRoutingRules(newRules)).resolves.not.toThrow();
    });

    it('should throw error for invalid routing rules', async () => {
      const invalidRules = [
        {
          categoryId: '',
          keywords: [],
          priority: 'medium' as const,
          teamId: 'test-team',
          confidence: 0.8
        }
      ];

      await expect(routingService.updateRoutingRules(invalidRules))
        .rejects.toThrow(RoutingServiceError);
    });
  });

  describe('getRoutingStats', () => {
    it('should return routing statistics', async () => {
      const stats = await routingService.getRoutingStats();

      expect(stats).toHaveProperty('totalRouted');
      expect(stats).toHaveProperty('byCategory');
      expect(stats).toHaveProperty('byTeam');
      expect(stats).toHaveProperty('byPriority');
      expect(stats).toHaveProperty('fallbackCount');
    });
  });

  describe('edge cases and error handling', () => {
    it('should handle empty ticket content', async () => {
      const ticketData: CreateTicketRequest = {
        source: 'email',
        user_id: 'user123',
        subject: '',
        description: '',
        category: 'General IT Support'
      };

      const result = await routingService.classifyTicketCategory(ticketData);

      expect(result.category).toBe('General IT Support');
      expect(result.assignedTeam).toBe('general-it-support');
    });

    it('should handle special characters in ticket content', async () => {
      const ticketData: CreateTicketRequest = {
        source: 'email',
        user_id: 'user123',
        subject: 'Computer @#$%^&*() not working!!!',
        description: 'My computer has [ERROR] and won\'t start (urgent)',
        category: 'Hardware Issues'
      };

      const result = await routingService.classifyTicketCategory(ticketData);

      expect(result.category).toBe('Hardware Issues');
      expect(result.assignedTeam).toBe('infrastructure-team');
    });

    it('should handle very long ticket content', async () => {
      const longDescription = 'computer '.repeat(1000) + 'not working';
      const ticketData: CreateTicketRequest = {
        source: 'email',
        user_id: 'user123',
        subject: 'Computer issue',
        description: longDescription,
        category: 'Hardware Issues'
      };

      const result = await routingService.classifyTicketCategory(ticketData);

      expect(result.category).toBe('Hardware Issues');
      expect(result.assignedTeam).toBe('infrastructure-team');
    });

    it('should handle mixed case keywords', async () => {
      const ticketData: CreateTicketRequest = {
        source: 'email',
        user_id: 'user123',
        subject: 'COMPUTER Not Working',
        description: 'My LAPTOP won\'t START and the POWER button is broken',
        category: 'Hardware Issues'
      };

      const result = await routingService.classifyTicketCategory(ticketData);

      expect(result.category).toBe('Hardware Issues');
      expect(result.assignedTeam).toBe('infrastructure-team');
    });
  });
});