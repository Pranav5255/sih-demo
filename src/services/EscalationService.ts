import { logger } from '../config/logger';
import { ticketRepository } from '../repositories';
import { Ticket } from '../types/database';
import { withTransaction } from '../database/connection';
import { Knex } from 'knex';

export interface EscalationRule {
  category: string;
  currentPriority: 'low' | 'medium' | 'high' | 'critical';
  escalateToPriority: 'medium' | 'high' | 'critical';
  timeThresholdHours: number;
  conditions?: {
    status?: ('open' | 'assigned')[];
    keywords?: string[];
  };
}

export interface EscalationResult {
  ticketId: string;
  oldPriority: 'low' | 'medium' | 'high' | 'critical';
  newPriority: 'medium' | 'high' | 'critical';
  reason: string;
  escalatedAt: Date;
}

export class EscalationServiceError extends Error {
  public code: string;
  public statusCode: number;

  constructor(message: string, code: string, statusCode: number = 500) {
    super(message);
    this.name = 'EscalationServiceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class EscalationService {
  private escalationRules: EscalationRule[] = [];

  constructor() {
    this.initializeEscalationRules();
  }

  /**
   * Initialize predefined escalation rules
   */
  private initializeEscalationRules(): void {
    this.escalationRules = [
      // Access Management - Critical escalation (30 minutes)
      {
        category: 'Access Management',
        currentPriority: 'high',
        escalateToPriority: 'critical',
        timeThresholdHours: 0.5, // 30 minutes
        conditions: {
          status: ['open', 'assigned'],
          keywords: ['locked out', 'cannot login', 'account disabled', 'urgent']
        }
      },
      // Access Management - High escalation (2 hours)
      {
        category: 'Access Management',
        currentPriority: 'medium',
        escalateToPriority: 'high',
        timeThresholdHours: 2,
        conditions: {
          status: ['open', 'assigned']
        }
      },
      // Network Connectivity - Critical escalation (1 hour)
      {
        category: 'Network Connectivity',
        currentPriority: 'high',
        escalateToPriority: 'critical',
        timeThresholdHours: 1,
        conditions: {
          status: ['open', 'assigned'],
          keywords: ['outage', 'down', 'not working', 'disconnected']
        }
      },
      // Network Connectivity - High escalation (4 hours)
      {
        category: 'Network Connectivity',
        currentPriority: 'medium',
        escalateToPriority: 'high',
        timeThresholdHours: 4,
        conditions: {
          status: ['open', 'assigned']
        }
      },
      // Hardware Issues - High escalation (8 hours)
      {
        category: 'Hardware Issues',
        currentPriority: 'medium',
        escalateToPriority: 'high',
        timeThresholdHours: 8,
        conditions: {
          status: ['open', 'assigned'],
          keywords: ['not working', 'broken', 'crashed', 'failed']
        }
      },
      // Software Support - High escalation (12 hours)
      {
        category: 'Software Support',
        currentPriority: 'medium',
        escalateToPriority: 'high',
        timeThresholdHours: 12,
        conditions: {
          status: ['open', 'assigned'],
          keywords: ['critical', 'urgent', 'production', 'business critical']
        }
      },
      // General escalation rules (24 hours for medium, 48 hours for low)
      {
        category: '*', // Applies to all categories
        currentPriority: 'low',
        escalateToPriority: 'medium',
        timeThresholdHours: 48,
        conditions: {
          status: ['open', 'assigned']
        }
      },
      {
        category: '*', // Applies to all categories
        currentPriority: 'medium',
        escalateToPriority: 'high',
        timeThresholdHours: 24,
        conditions: {
          status: ['open', 'assigned']
        }
      }
    ];
  }

  /**
   * Check and escalate tickets based on time-based rules
   */
  async processEscalations(): Promise<EscalationResult[]> {
    try {
      logger.info('Starting escalation processing');

      const escalationResults: EscalationResult[] = [];

      // Get all open and assigned tickets that might need escalation
      const candidateTickets = await this.getCandidateTickets();
      
      logger.info('Found candidate tickets for escalation', { count: candidateTickets.length });

      for (const ticket of candidateTickets) {
        const escalationResult = await this.evaluateTicketForEscalation(ticket);
        if (escalationResult) {
          escalationResults.push(escalationResult);
        }
      }

      logger.info('Escalation processing completed', { 
        totalProcessed: candidateTickets.length,
        escalated: escalationResults.length 
      });

      return escalationResults;

    } catch (error) {
      logger.error('Error processing escalations', { error: (error as Error).message });
      throw new EscalationServiceError(
        `Failed to process escalations: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'ESCALATION_PROCESSING_ERROR',
        500
      );
    }
  }

  /**
   * Get tickets that are candidates for escalation
   */
  private async getCandidateTickets(): Promise<Ticket[]> {
    try {
      // Get tickets that are open or assigned and not already at critical priority
      const tickets = await ticketRepository.findPaginated(
        {
          status: 'open',
          priority: 'low'
        },
        1000, // Process up to 1000 tickets at a time
        0,
        'created_at',
        'asc'
      );

      const assignedTickets = await ticketRepository.findPaginated(
        {
          status: 'assigned',
          priority: 'medium'
        },
        1000,
        0,
        'created_at',
        'asc'
      );

      const highPriorityTickets = await ticketRepository.findPaginated(
        {
          status: 'open',
          priority: 'high'
        },
        1000,
        0,
        'created_at',
        'asc'
      );

      const assignedHighTickets = await ticketRepository.findPaginated(
        {
          status: 'assigned',
          priority: 'high'
        },
        1000,
        0,
        'created_at',
        'asc'
      );

      // Combine all candidate tickets
      return [
        ...tickets.data,
        ...assignedTickets.data,
        ...highPriorityTickets.data,
        ...assignedHighTickets.data
      ];

    } catch (error) {
      throw new EscalationServiceError(
        `Failed to get candidate tickets: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'CANDIDATE_TICKETS_ERROR',
        500
      );
    }
  }

  /**
   * Evaluate a single ticket for escalation
   */
  private async evaluateTicketForEscalation(ticket: Ticket): Promise<EscalationResult | null> {
    try {
      // Skip if already at critical priority
      if (ticket.priority === 'critical') {
        return null;
      }

      // Find applicable escalation rules
      const applicableRules = this.getApplicableRules(ticket);

      for (const rule of applicableRules) {
        if (await this.shouldEscalate(ticket, rule)) {
          // Perform escalation
          const escalationResult = await this.escalateTicket(ticket, rule);
          return escalationResult;
        }
      }

      return null;

    } catch (error) {
      logger.error('Error evaluating ticket for escalation', { 
        ticketId: ticket.ticket_id,
        error: (error as Error).message 
      });
      return null;
    }
  }

  /**
   * Get escalation rules applicable to a ticket
   */
  private getApplicableRules(ticket: Ticket): EscalationRule[] {
    return this.escalationRules.filter(rule => {
      // Check if rule applies to this category or is universal
      if (rule.category !== '*' && rule.category !== ticket.category) {
        return false;
      }

      // Check if current priority matches
      if (rule.currentPriority !== ticket.priority) {
        return false;
      }

      // Check status conditions
      if (rule.conditions?.status && !rule.conditions.status.includes(ticket.status)) {
        return false;
      }

      return true;
    });
  }

  /**
   * Check if a ticket should be escalated based on a rule
   */
  private async shouldEscalate(ticket: Ticket, rule: EscalationRule): Promise<boolean> {
    try {
      // Check time threshold
      const now = new Date();
      const ticketAge = now.getTime() - ticket.created_at.getTime();
      const thresholdMs = rule.timeThresholdHours * 60 * 60 * 1000;

      if (ticketAge < thresholdMs) {
        return false;
      }

      // Check keyword conditions if specified
      if (rule.conditions?.keywords) {
        const content = `${ticket.subject} ${ticket.description}`.toLowerCase();
        const hasKeywords = rule.conditions.keywords.some(keyword => 
          content.includes(keyword.toLowerCase())
        );

        // For keyword-based rules, require keywords to be present
        if (!hasKeywords) {
          return false;
        }
      }

      return true;

    } catch (error) {
      logger.error('Error checking escalation conditions', { 
        ticketId: ticket.ticket_id,
        rule: rule.category,
        error: (error as Error).message 
      });
      return false;
    }
  }

  /**
   * Escalate a ticket's priority
   */
  private async escalateTicket(ticket: Ticket, rule: EscalationRule): Promise<EscalationResult> {
    try {
      const oldPriority = ticket.priority;
      const newPriority = rule.escalateToPriority;
      const escalatedAt = new Date();

      // Update ticket priority
      await withTransaction(async (trx) => {
        await ticketRepository.update(
          ticket.ticket_id,
          { priority: newPriority },
          trx
        );
      });

      const reason = this.generateEscalationReason(rule, ticket);

      logger.info('Ticket escalated', {
        ticketId: ticket.ticket_id,
        oldPriority,
        newPriority,
        category: ticket.category,
        reason
      });

      return {
        ticketId: ticket.ticket_id,
        oldPriority,
        newPriority,
        reason,
        escalatedAt
      };

    } catch (error) {
      throw new EscalationServiceError(
        `Failed to escalate ticket ${ticket.ticket_id}: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TICKET_ESCALATION_ERROR',
        500
      );
    }
  }

  /**
   * Generate human-readable escalation reason
   */
  private generateEscalationReason(rule: EscalationRule, ticket: Ticket): string {
    const timeThreshold = rule.timeThresholdHours < 1 
      ? `${rule.timeThresholdHours * 60} minutes`
      : `${rule.timeThresholdHours} hours`;

    let reason = `Escalated from ${rule.currentPriority} to ${rule.escalateToPriority} priority after ${timeThreshold}`;

    if (rule.category !== '*') {
      reason += ` (${rule.category} category)`;
    }

    if (rule.conditions?.keywords) {
      reason += ` due to critical keywords`;
    }

    return reason;
  }

  /**
   * Get escalation statistics
   */
  async getEscalationStats(timeRangeHours: number = 24): Promise<{
    totalEscalated: number;
    byCategory: Record<string, number>;
    byPriority: Record<string, number>;
    averageEscalationTime: number;
  }> {
    try {
      // This would typically query audit logs or escalation history
      // For now, return a basic structure
      return {
        totalEscalated: 0,
        byCategory: {},
        byPriority: {},
        averageEscalationTime: 0
      };
    } catch (error) {
      throw new EscalationServiceError(
        `Failed to get escalation statistics: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'ESCALATION_STATS_ERROR',
        500
      );
    }
  }

  /**
   * Update escalation rules (for dynamic rule management)
   */
  async updateEscalationRules(rules: EscalationRule[]): Promise<void> {
    try {
      // Validate rules
      for (const rule of rules) {
        if (!rule.category || !rule.currentPriority || !rule.escalateToPriority || !rule.timeThresholdHours) {
          throw new EscalationServiceError(
            'Invalid escalation rule: missing required fields',
            'INVALID_ESCALATION_RULE',
            400
          );
        }

        if (rule.timeThresholdHours <= 0) {
          throw new EscalationServiceError(
            'Invalid escalation rule: time threshold must be positive',
            'INVALID_TIME_THRESHOLD',
            400
          );
        }
      }

      this.escalationRules = rules;
      logger.info('Escalation rules updated', { ruleCount: rules.length });

    } catch (error) {
      throw new EscalationServiceError(
        `Failed to update escalation rules: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'ESCALATION_RULES_UPDATE_ERROR',
        500
      );
    }
  }

  /**
   * Check if a specific ticket needs immediate escalation
   */
  async checkTicketEscalation(ticketId: string): Promise<EscalationResult | null> {
    try {
      const ticket = await ticketRepository.findById(ticketId);
      if (!ticket) {
        throw new EscalationServiceError(
          `Ticket ${ticketId} not found`,
          'TICKET_NOT_FOUND',
          404
        );
      }

      return await this.evaluateTicketForEscalation(ticket);

    } catch (error) {
      if (error instanceof EscalationServiceError) {
        throw error;
      }
      
      throw new EscalationServiceError(
        `Failed to check ticket escalation: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TICKET_ESCALATION_CHECK_ERROR',
        500
      );
    }
  }
}