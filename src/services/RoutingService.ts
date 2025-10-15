import { logger } from '../config/logger';
import { teamRepository, categoryRepository } from '../repositories';
import { Ticket, CreateTicketRequest, Category } from '../types/database';
import { IntentClassification } from '../types/ai';
import { Knex } from 'knex';

export interface RoutingRule {
  categoryId: string;
  keywords: string[];
  priority: 'low' | 'medium' | 'high' | 'critical';
  teamId: string;
  confidence: number;
}

export interface RoutingResult {
  category: string;
  assignedTeam: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  confidence: number;
  reason: string;
}

export class RoutingServiceError extends Error {
  public code: string;
  public statusCode: number;

  constructor(message: string, code: string, statusCode: number = 500) {
    super(message);
    this.name = 'RoutingServiceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class RoutingService {
  private routingRules: RoutingRule[] = [];
  private fallbackTeamId = 'general-it-support';

  constructor() {
    this.initializeRoutingRules();
  }

  /**
   * Initialize predefined routing rules for category classification
   */
  private initializeRoutingRules(): void {
    this.routingRules = [
      // Hardware Issues
      {
        categoryId: 'hardware-issues',
        keywords: [
          'computer', 'laptop', 'desktop', 'monitor', 'screen', 'keyboard', 'mouse',
          'printer', 'scanner', 'hardware', 'device', 'broken', 'damaged', 'not working',
          'blue screen', 'crash', 'freeze', 'slow', 'overheating', 'fan', 'power',
          'battery', 'charger', 'cable', 'usb', 'port', 'memory', 'ram', 'disk'
        ],
        priority: 'medium',
        teamId: 'infrastructure-team',
        confidence: 0.8
      },
      // Software Support
      {
        categoryId: 'software-support',
        keywords: [
          'software', 'application', 'app', 'program', 'install', 'uninstall', 'update',
          'license', 'activation', 'error', 'bug', 'crash', 'freeze', 'slow',
          'microsoft', 'office', 'excel', 'word', 'powerpoint', 'outlook',
          'adobe', 'antivirus', 'browser', 'chrome', 'firefox', 'edge'
        ],
        priority: 'medium',
        teamId: 'application-team',
        confidence: 0.8
      },
      // Network Connectivity
      {
        categoryId: 'network-connectivity',
        keywords: [
          'network', 'internet', 'wifi', 'ethernet', 'connection', 'connectivity',
          'vpn', 'remote', 'access', 'slow internet', 'no internet', 'disconnected',
          'ip address', 'dns', 'firewall', 'proxy', 'bandwidth', 'latency'
        ],
        priority: 'high',
        teamId: 'network-team',
        confidence: 0.9
      },
      // Access Management - High Priority
      {
        categoryId: 'access-management',
        keywords: [
          'password', 'login', 'account', 'access', 'permission', 'locked out',
          'forgot password', 'reset password', 'unlock account', 'authentication',
          'authorization', 'user account', 'active directory', 'ldap', 'sso',
          'two factor', '2fa', 'mfa', 'security token'
        ],
        priority: 'high',
        teamId: 'it-security-team',
        confidence: 0.9
      },
      // Email/Communication Tools
      {
        categoryId: 'email-communication',
        keywords: [
          'email', 'outlook', 'exchange', 'calendar', 'meeting', 'teams',
          'skype', 'chat', 'communication', 'contacts', 'address book',
          'send', 'receive', 'attachment', 'spam', 'phishing'
        ],
        priority: 'medium',
        teamId: 'communication-team',
        confidence: 0.8
      }
    ];
  }

  /**
   * Classify ticket category based on content analysis
   */
  async classifyTicketCategory(
    ticketData: CreateTicketRequest | Ticket,
    intentClassification?: IntentClassification
  ): Promise<RoutingResult> {
    try {
      logger.info('Classifying ticket category', { 
        ticketId: 'ticket_id' in ticketData ? ticketData.ticket_id : 'new',
        subject: ticketData.subject 
      });

      // Combine subject and description for analysis
      const content = `${ticketData.subject} ${ticketData.description}`.toLowerCase();
      
      // Use AI classification if available
      if (intentClassification) {
        const aiResult = await this.classifyFromAI(intentClassification, ticketData);
        if (aiResult.confidence > 0.7) {
          logger.info('Using AI classification result', aiResult);
          return aiResult;
        }
      }

      // Fallback to keyword-based classification
      const keywordResult = await this.classifyFromKeywords(content, ticketData);
      
      logger.info('Category classification completed', keywordResult);
      return keywordResult;

    } catch (error) {
      logger.error('Error classifying ticket category', { 
        error: (error as Error).message,
        ticketData: { subject: ticketData.subject, category: ticketData.category }
      });

      // Return fallback classification
      return this.getFallbackRouting(ticketData);
    }
  }

  /**
   * Classify using AI intent classification
   */
  private async classifyFromAI(
    intentClassification: IntentClassification,
    ticketData: CreateTicketRequest | Ticket
  ): Promise<RoutingResult> {
    const categoryMapping: Record<string, { teamId: string; priority: 'low' | 'medium' | 'high' | 'critical' }> = {
      'Hardware Issues': { teamId: 'infrastructure-team', priority: 'medium' },
      'Software Support': { teamId: 'application-team', priority: 'medium' },
      'Network Connectivity': { teamId: 'network-team', priority: 'high' },
      'Access Management': { teamId: 'it-security-team', priority: 'high' },
      'Email/Communication Tools': { teamId: 'communication-team', priority: 'medium' }
    };

    const mapping = categoryMapping[intentClassification.category];
    if (!mapping) {
      return this.getFallbackRouting(ticketData);
    }

    // Apply escalation rules for high-priority access management
    let priority = mapping.priority;
    if (intentClassification.category === 'Access Management') {
      priority = this.calculateAccessManagementPriority(ticketData);
    }

    return {
      category: intentClassification.category,
      assignedTeam: mapping.teamId,
      priority,
      confidence: intentClassification.confidence,
      reason: `AI classification: ${intentClassification.intent} (confidence: ${intentClassification.confidence})`
    };
  }

  /**
   * Classify using keyword matching
   */
  private async classifyFromKeywords(
    content: string,
    ticketData: CreateTicketRequest | Ticket
  ): Promise<RoutingResult> {
    let bestMatch: RoutingRule | null = null;
    let bestScore = 0;

    for (const rule of this.routingRules) {
      const score = this.calculateKeywordScore(content, rule.keywords);
      if (score > bestScore) {
        bestScore = score;
        bestMatch = rule;
      }
    }

    if (bestMatch && bestScore > 0.1) {
      // Apply priority calculation
      const priority = this.calculatePriority(content, bestMatch, ticketData);
      
      return {
        category: this.getCategoryName(bestMatch.categoryId),
        assignedTeam: bestMatch.teamId,
        priority,
        confidence: bestScore,
        reason: `Keyword matching: ${bestMatch.categoryId} (score: ${bestScore.toFixed(2)})`
      };
    }

    return this.getFallbackRouting(ticketData);
  }

  /**
   * Calculate keyword matching score
   */
  private calculateKeywordScore(content: string, keywords: string[]): number {
    let matchedKeywords = 0;
    let totalScore = 0;

    for (const keyword of keywords) {
      const regex = new RegExp(`\\b${keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
      const keywordMatches = (content.match(regex) || []).length;
      
      if (keywordMatches > 0) {
        matchedKeywords++;
        // Weight longer keywords higher and multiple matches
        const weight = keyword.length > 5 ? 2 : 1;
        totalScore += keywordMatches * weight;
      }
    }

    // Return score based on percentage of matched keywords and total matches
    if (matchedKeywords === 0) return 0;
    
    const keywordCoverage = matchedKeywords / keywords.length;
    const matchStrength = Math.min(totalScore / 10, 1); // Normalize match strength
    
    return Math.min(keywordCoverage * 0.7 + matchStrength * 0.3, 1);
  }

  /**
   * Calculate priority based on content and urgency indicators
   */
  private calculatePriority(
    content: string,
    rule: RoutingRule,
    ticketData: CreateTicketRequest | Ticket
  ): 'low' | 'medium' | 'high' | 'critical' {
    // Start with rule's default priority
    let priority = rule.priority;

    // Check for urgency indicators
    const urgentKeywords = [
      'urgent', 'emergency', 'critical', 'asap', 'immediately', 'down', 'outage',
      'not working', 'broken', 'crashed', 'frozen', 'stuck', 'blocked'
    ];

    const lowPriorityKeywords = [
      'when possible', 'low priority', 'not urgent', 'whenever', 'eventually'
    ];

    const urgentMatches = urgentKeywords.filter(keyword => 
      content.includes(keyword.toLowerCase())
    ).length;

    const lowPriorityMatches = lowPriorityKeywords.filter(keyword => 
      content.includes(keyword.toLowerCase())
    ).length;

    // Escalate priority based on urgency indicators
    if (urgentMatches > 0) {
      if (priority === 'low') priority = 'medium';
      else if (priority === 'medium') priority = 'high';
      else if (priority === 'high') priority = 'critical';
    }

    // Lower priority if explicitly mentioned and no urgent keywords
    if (lowPriorityMatches > 0 && urgentMatches === 0) {
      if (priority === 'critical') priority = 'high';
      else if (priority === 'high') priority = 'medium';
      else if (priority === 'medium') priority = 'low';
    }

    // Special handling for access management
    if (rule.categoryId === 'access-management') {
      priority = this.calculateAccessManagementPriority(ticketData);
    }

    return priority;
  }

  /**
   * Calculate priority for access management issues with escalation rules
   */
  private calculateAccessManagementPriority(
    ticketData: CreateTicketRequest | Ticket
  ): 'high' | 'critical' {
    const content = `${ticketData.subject} ${ticketData.description}`.toLowerCase();
    
    // Critical priority indicators for access management
    const criticalKeywords = [
      'locked out', 'cannot login', 'account disabled', 'security breach',
      'unauthorized access', 'compromised', 'hacked', 'suspicious activity'
    ];

    const hasCriticalIndicators = criticalKeywords.some(keyword => 
      content.includes(keyword)
    );

    return hasCriticalIndicators ? 'critical' : 'high';
  }

  /**
   * Get fallback routing for unclassified tickets
   */
  private getFallbackRouting(ticketData: CreateTicketRequest | Ticket): RoutingResult {
    return {
      category: 'General IT Support',
      assignedTeam: this.fallbackTeamId,
      priority: ticketData.priority || 'medium',
      confidence: 0.1,
      reason: 'Fallback routing - unable to classify automatically'
    };
  }

  /**
   * Convert category ID to display name
   */
  private getCategoryName(categoryId: string): string {
    const categoryNames: Record<string, string> = {
      'hardware-issues': 'Hardware Issues',
      'software-support': 'Software Support',
      'network-connectivity': 'Network Connectivity',
      'access-management': 'Access Management',
      'email-communication': 'Email/Communication Tools'
    };

    return categoryNames[categoryId] || 'General IT Support';
  }

  /**
   * Route ticket and assign team based on classification
   */
  async routeTicket(
    ticketData: CreateTicketRequest,
    intentClassification?: IntentClassification,
    trx?: Knex.Transaction
  ): Promise<{ category: string; assignedTeam: string; priority: 'low' | 'medium' | 'high' | 'critical' }> {
    try {
      logger.info('Routing ticket', { subject: ticketData.subject });

      // Get routing classification
      const routing = await this.classifyTicketCategory(ticketData, intentClassification);

      // Verify team exists, fallback if not
      const teamExists = await this.verifyTeamExists(routing.assignedTeam, trx);
      const finalTeam = teamExists ? routing.assignedTeam : this.fallbackTeamId;

      // Verify category exists in database
      const finalCategory = await this.ensureCategoryExists(routing.category, finalTeam, trx);

      const result = {
        category: finalCategory,
        assignedTeam: finalTeam,
        priority: routing.priority
      };

      logger.info('Ticket routing completed', { 
        ...result, 
        confidence: routing.confidence,
        reason: routing.reason 
      });

      return result;

    } catch (error) {
      logger.error('Error routing ticket', { 
        error: (error as Error).message,
        subject: ticketData.subject 
      });

      // Return safe fallback
      return {
        category: 'General IT Support',
        assignedTeam: this.fallbackTeamId,
        priority: ticketData.priority || 'medium'
      };
    }
  }

  /**
   * Verify that a team exists in the database
   */
  private async verifyTeamExists(teamId: string, trx?: Knex.Transaction): Promise<boolean> {
    try {
      const team = await teamRepository.findById(teamId, trx);
      return !!team;
    } catch (error) {
      logger.warn('Error verifying team existence', { teamId, error: (error as Error).message });
      return false;
    }
  }

  /**
   * Ensure category exists in database, create if necessary
   */
  private async ensureCategoryExists(
    categoryName: string, 
    defaultTeamId: string, 
    trx?: Knex.Transaction
  ): Promise<string> {
    try {
      // Check if category exists
      const existingCategory = await categoryRepository.findByName(categoryName, trx);
      if (existingCategory) {
        return existingCategory.category_name;
      }

      // Create category if it doesn't exist
      const categoryId = categoryName.toLowerCase().replace(/[^a-z0-9]/g, '-');
      const newCategory: Omit<Category, 'created_at' | 'updated_at'> = {
        category_id: categoryId,
        category_name: categoryName,
        default_team_id: defaultTeamId,
        auto_priority: 'medium',
        self_service_enabled: false
      };

      const created = await categoryRepository.create(newCategory, trx);
      logger.info('Created new category', { categoryName, categoryId });
      
      return created.category_name;

    } catch (error) {
      logger.error('Error ensuring category exists', { 
        categoryName, 
        error: (error as Error).message 
      });
      return 'General IT Support';
    }
  }

  /**
   * Get routing statistics
   */
  async getRoutingStats(): Promise<{
    totalRouted: number;
    byCategory: Record<string, number>;
    byTeam: Record<string, number>;
    byPriority: Record<string, number>;
    fallbackCount: number;
  }> {
    try {
      // This would typically query the database for actual statistics
      // For now, return a basic structure
      return {
        totalRouted: 0,
        byCategory: {},
        byTeam: {},
        byPriority: {},
        fallbackCount: 0
      };
    } catch (error) {
      throw new RoutingServiceError(
        `Failed to get routing statistics: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'ROUTING_STATS_ERROR',
        500
      );
    }
  }

  /**
   * Update routing rules (for future dynamic rule management)
   */
  async updateRoutingRules(rules: RoutingRule[]): Promise<void> {
    try {
      // Validate rules
      for (const rule of rules) {
        if (!rule.categoryId || !rule.teamId || !rule.keywords.length) {
          throw new RoutingServiceError(
            'Invalid routing rule: missing required fields',
            'INVALID_ROUTING_RULE',
            400
          );
        }
      }

      this.routingRules = rules;
      logger.info('Routing rules updated', { ruleCount: rules.length });

    } catch (error) {
      throw new RoutingServiceError(
        `Failed to update routing rules: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'ROUTING_RULES_UPDATE_ERROR',
        500
      );
    }
  }
}