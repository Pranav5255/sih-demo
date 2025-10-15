import { SelfServiceService } from '../SelfServiceService';
import { EntityExtraction } from '@/types/ai';

describe('SelfServiceService', () => {
  let selfServiceService: SelfServiceService;

  beforeEach(() => {
    selfServiceService = new SelfServiceService();
  });

  describe('canSelfResolve', () => {
    it('should provide self-service solution for password reset', async () => {
      const entities: EntityExtraction = {
        entities: [
          { type: 'issue_type', value: 'password', confidence: 0.9 }
        ],
        assetIds: [],
        errorCodes: [],
      };

      const result = await selfServiceService.canSelfResolve(
        'password_reset',
        entities,
        'I forgot my password and cannot login'
      );

      expect(result.canResolve).toBe(true);
      expect(result.confidence).toBeGreaterThan(0.7);
      expect(result.solution).toContain('password reset');
      expect(result.steps).toBeDefined();
      expect(result.steps!.length).toBeGreaterThan(0);
    });

    it('should provide self-service solution for VPN setup', async () => {
      const entities: EntityExtraction = {
        entities: [
          { type: 'service_type', value: 'vpn', confidence: 0.85 }
        ],
        assetIds: [],
        errorCodes: [],
      };

      const result = await selfServiceService.canSelfResolve(
        'vpn_setup',
        entities,
        'How do I set up VPN on my laptop for remote work?'
      );

      expect(result.canResolve).toBe(true);
      expect(result.confidence).toBeGreaterThan(0.7);
      expect(result.solution).toContain('VPN');
      expect(result.steps).toBeDefined();
      expect(result.relatedLinks).toBeDefined();
    });

    it('should provide self-service solution for email configuration', async () => {
      const entities: EntityExtraction = {
        entities: [
          { type: 'service_type', value: 'email', confidence: 0.8 }
        ],
        assetIds: [],
        errorCodes: [],
      };

      const result = await selfServiceService.canSelfResolve(
        'email_setup',
        entities,
        'I need to configure my email on my phone'
      );

      expect(result.canResolve).toBe(true);
      expect(result.confidence).toBeGreaterThan(0.7);
      expect(result.solution).toContain('email');
      expect(result.steps).toBeDefined();
    });

    it('should not provide self-service for complex hardware issues', async () => {
      const entities: EntityExtraction = {
        entities: [
          { type: 'hardware_type', value: 'server', confidence: 0.9 }
        ],
        assetIds: ['SERVER-001'],
        errorCodes: ['CRITICAL_FAILURE'],
      };

      const result = await selfServiceService.canSelfResolve(
        'server_failure',
        entities,
        'The main server is down and showing critical failure errors'
      );

      expect(result.canResolve).toBe(false);
      expect(result.confidence).toBeLessThan(0.7);
      expect(result.solution).toContain('support ticket');
    });

    it('should not provide self-service for unknown issues', async () => {
      const entities: EntityExtraction = {
        entities: [],
        assetIds: [],
        errorCodes: [],
      };

      const result = await selfServiceService.canSelfResolve(
        'unknown_issue',
        entities,
        'Something weird is happening with my computer'
      );

      expect(result.canResolve).toBe(false);
      expect(result.confidence).toBe(0);
      expect(result.solution).toContain('cannot provide a self-service solution');
    });

    it('should handle low confidence matches appropriately', async () => {
      const entities: EntityExtraction = {
        entities: [
          { type: 'vague_issue', value: 'problem', confidence: 0.3 }
        ],
        assetIds: [],
        errorCodes: [],
      };

      const result = await selfServiceService.canSelfResolve(
        'general_issue',
        entities,
        'I have some kind of problem'
      );

      expect(result.canResolve).toBe(false);
      expect(result.solution).toContain('personalized assistance');
    });
  });

  describe('getPasswordResetInstructions', () => {
    it('should return detailed password reset instructions', async () => {
      const result = await selfServiceService.getPasswordResetInstructions();

      expect(result.canResolve).toBe(true);
      expect(result.confidence).toBe(0.95);
      expect(result.solution).toContain('password reset');
      expect(result.steps).toHaveLength(8);
      expect(result.steps![0]).toContain('password reset portal');
      expect(result.relatedLinks).toBeDefined();
      expect(result.relatedLinks!.length).toBeGreaterThan(0);
    });
  });

  describe('getVPNSetupInstructions', () => {
    it('should return detailed VPN setup instructions', async () => {
      const result = await selfServiceService.getVPNSetupInstructions();

      expect(result.canResolve).toBe(true);
      expect(result.confidence).toBe(0.9);
      expect(result.solution).toContain('VPN access');
      expect(result.steps).toHaveLength(9);
      expect(result.steps![0]).toContain('Cisco AnyConnect');
      expect(result.relatedLinks).toBeDefined();
      expect(result.relatedLinks!.some(link => link.title.includes('VPN'))).toBe(true);
    });
  });

  describe('getEmailSetupInstructions', () => {
    it('should return detailed email setup instructions', async () => {
      const result = await selfServiceService.getEmailSetupInstructions();

      expect(result.canResolve).toBe(true);
      expect(result.confidence).toBe(0.85);
      expect(result.solution).toContain('email');
      expect(result.steps).toHaveLength(8);
      expect(result.steps![0]).toContain('email application');
      expect(result.relatedLinks).toBeDefined();
    });
  });

  describe('knowledge base management', () => {
    it('should return all knowledge base entries', () => {
      const entries = selfServiceService.getKnowledgeBaseEntries();

      expect(entries.length).toBeGreaterThan(0);
      expect(entries[0]).toHaveProperty('id');
      expect(entries[0]).toHaveProperty('category');
      expect(entries[0]).toHaveProperty('keywords');
      expect(entries[0]).toHaveProperty('solution');
    });

    it('should add new knowledge base entry', () => {
      const newEntry = {
        id: 'kb-test',
        category: 'Test Category',
        keywords: ['test', 'example'],
        problem: 'Test problem',
        solution: 'Test solution',
        steps: ['Step 1', 'Step 2'],
        confidence: 0.8,
      };

      selfServiceService.addKnowledgeBaseEntry(newEntry);
      const entries = selfServiceService.getKnowledgeBaseEntries();
      
      expect(entries.some(entry => entry.id === 'kb-test')).toBe(true);
    });

    it('should update existing knowledge base entry', () => {
      const entries = selfServiceService.getKnowledgeBaseEntries();
      const firstEntryId = entries[0].id;

      const updated = selfServiceService.updateKnowledgeBaseEntry(firstEntryId, {
        solution: 'Updated solution',
        confidence: 0.99,
      });

      expect(updated).toBe(true);
      
      const updatedEntries = selfServiceService.getKnowledgeBaseEntries();
      const updatedEntry = updatedEntries.find(entry => entry.id === firstEntryId);
      
      expect(updatedEntry?.solution).toBe('Updated solution');
      expect(updatedEntry?.confidence).toBe(0.99);
    });

    it('should return false when updating non-existent entry', () => {
      const updated = selfServiceService.updateKnowledgeBaseEntry('non-existent', {
        solution: 'Updated solution',
      });

      expect(updated).toBe(false);
    });

    it('should remove knowledge base entry', () => {
      const entries = selfServiceService.getKnowledgeBaseEntries();
      const initialCount = entries.length;
      const firstEntryId = entries[0].id;

      const removed = selfServiceService.removeKnowledgeBaseEntry(firstEntryId);

      expect(removed).toBe(true);
      
      const updatedEntries = selfServiceService.getKnowledgeBaseEntries();
      expect(updatedEntries.length).toBe(initialCount - 1);
      expect(updatedEntries.some(entry => entry.id === firstEntryId)).toBe(false);
    });

    it('should return false when removing non-existent entry', () => {
      const removed = selfServiceService.removeKnowledgeBaseEntry('non-existent');

      expect(removed).toBe(false);
    });
  });

  describe('keyword matching', () => {
    it('should match printer-related issues', async () => {
      const entities: EntityExtraction = {
        entities: [
          { type: 'hardware_type', value: 'printer', confidence: 0.9 }
        ],
        assetIds: [],
        errorCodes: [],
      };

      const result = await selfServiceService.canSelfResolve(
        'printer_issue',
        entities,
        'My printer has a paper jam and won\'t print'
      );

      expect(result.canResolve).toBe(true);
      expect(result.solution).toContain('printer');
      expect(result.steps).toBeDefined();
    });

    it('should match network connectivity issues', async () => {
      const entities: EntityExtraction = {
        entities: [
          { type: 'issue_type', value: 'network', confidence: 0.8 }
        ],
        assetIds: [],
        errorCodes: [],
      };

      const result = await selfServiceService.canSelfResolve(
        'network_issue',
        entities,
        'My internet connection is very slow and keeps disconnecting'
      );

      expect(result.canResolve).toBe(true);
      expect(result.solution).toContain('network');
      expect(result.steps).toBeDefined();
    });

    it('should match software installation requests', async () => {
      const entities: EntityExtraction = {
        entities: [
          { type: 'request_type', value: 'software', confidence: 0.85 }
        ],
        assetIds: [],
        errorCodes: [],
      };

      const result = await selfServiceService.canSelfResolve(
        'software_install',
        entities,
        'I need to install new software for my project'
      );

      expect(result.canResolve).toBe(true);
      expect(result.solution).toContain('software');
      expect(result.steps).toBeDefined();
    });
  });

  describe('confidence scoring', () => {
    it('should have high confidence for exact matches', async () => {
      const entities: EntityExtraction = {
        entities: [
          { type: 'issue_type', value: 'password', confidence: 0.95 }
        ],
        assetIds: [],
        errorCodes: [],
      };

      const result = await selfServiceService.canSelfResolve(
        'password_reset',
        entities,
        'I forgot my password and need to reset it'
      );

      expect(result.confidence).toBeGreaterThan(0.9);
    });

    it('should have lower confidence for partial matches', async () => {
      const entities: EntityExtraction = {
        entities: [
          { type: 'vague_issue', value: 'computer', confidence: 0.5 }
        ],
        assetIds: [],
        errorCodes: [],
      };

      const result = await selfServiceService.canSelfResolve(
        'general_issue',
        entities,
        'My computer is acting strange'
      );

      expect(result.confidence).toBeLessThan(0.7);
    });
  });
});