import { 
  SelfServiceResponse, 
  KnowledgeBaseEntry, 
  IntentClassification,
  EntityExtraction 
} from '@/types/ai';
import { logger } from '@/config/logger';

export class SelfServiceService {
  private knowledgeBase: KnowledgeBaseEntry[];

  constructor() {
    this.knowledgeBase = this.initializeKnowledgeBase();
  }

  async canSelfResolve(
    intent: string, 
    entities: EntityExtraction, 
    messageText: string
  ): Promise<SelfServiceResponse> {
    try {
      logger.info('Evaluating self-service capability', { intent, messageText });

      // Find matching knowledge base entries
      const matches = this.findMatches(intent, entities, messageText);
      
      if (matches.length === 0) {
        return {
          canResolve: false,
          confidence: 0,
          solution: 'I apologize, but I cannot provide a self-service solution for this issue. Let me create a support ticket for you.',
        };
      }

      // Get the best match
      const bestMatch = matches[0];
      
      // Calculate confidence based on intent match and keyword overlap
      const confidence = this.calculateConfidence(intent, messageText, bestMatch);

      // Only provide self-service if confidence is high enough
      if (confidence < 0.7) {
        return {
          canResolve: false,
          confidence,
          solution: 'This issue might require personalized assistance. Let me create a support ticket for you.',
        };
      }

      const response: SelfServiceResponse = {
        canResolve: true,
        confidence,
        solution: bestMatch.solution,
        steps: bestMatch.steps,
        relatedLinks: this.getRelatedLinks(bestMatch.category),
      };

      logger.info('Self-service solution provided', { 
        intent, 
        confidence, 
        category: bestMatch.category 
      });

      return response;
    } catch (error) {
      logger.error('Error evaluating self-service capability', { 
        error: (error as Error).message, 
        intent 
      });
      
      return {
        canResolve: false,
        confidence: 0,
        solution: 'I encountered an error while trying to help. Let me create a support ticket for you.',
      };
    }
  }

  async getPasswordResetInstructions(): Promise<SelfServiceResponse> {
    return {
      canResolve: true,
      confidence: 0.95,
      solution: 'I can help you reset your password. Please follow these step-by-step instructions.',
      steps: [
        'Go to the POWERGRID password reset portal: https://password.powergrid.com',
        'Enter your employee ID or email address',
        'Click "Send Reset Link"',
        'Check your email for the password reset link (including spam folder)',
        'Click the link in the email and follow the instructions',
        'Create a new password that meets the security requirements',
        'Confirm your new password and save changes',
        'Try logging in with your new password'
      ],
      relatedLinks: [
        {
          title: 'Password Policy Guidelines',
          url: 'https://intranet.powergrid.com/it/password-policy'
        },
        {
          title: 'Account Security Best Practices',
          url: 'https://intranet.powergrid.com/it/security-guidelines'
        }
      ]
    };
  }

  async getVPNSetupInstructions(): Promise<SelfServiceResponse> {
    return {
      canResolve: true,
      confidence: 0.9,
      solution: 'I can guide you through setting up VPN access on your device.',
      steps: [
        'Download the Cisco AnyConnect client from the IT portal',
        'Install the application with administrator privileges',
        'Open Cisco AnyConnect',
        'Enter the VPN server address: vpn.powergrid.com',
        'Click "Connect"',
        'Enter your POWERGRID username and password',
        'If prompted, enter the 6-digit code from your authenticator app',
        'Wait for the connection to establish (green checkmark)',
        'Test your connection by accessing internal resources'
      ],
      relatedLinks: [
        {
          title: 'VPN Troubleshooting Guide',
          url: 'https://intranet.powergrid.com/it/vpn-troubleshooting'
        },
        {
          title: 'Download VPN Client',
          url: 'https://software.powergrid.com/vpn'
        }
      ]
    };
  }

  async getEmailSetupInstructions(): Promise<SelfServiceResponse> {
    return {
      canResolve: true,
      confidence: 0.85,
      solution: 'I can help you configure your email on various devices.',
      steps: [
        'Open your email application (Outlook, Mail app, etc.)',
        'Select "Add Account" or "Account Settings"',
        'Choose "Exchange" or "Office 365"',
        'Enter your full POWERGRID email address',
        'Enter your network password',
        'Server settings will be configured automatically',
        'If manual setup is needed, use: mail.powergrid.com',
        'Test by sending a test email to yourself'
      ],
      relatedLinks: [
        {
          title: 'Email Configuration Guide',
          url: 'https://intranet.powergrid.com/it/email-setup'
        },
        {
          title: 'Mobile Email Setup',
          url: 'https://intranet.powergrid.com/it/mobile-email'
        }
      ]
    };
  }

  private initializeKnowledgeBase(): KnowledgeBaseEntry[] {
    return [
      {
        id: 'kb-001',
        category: 'Access Management',
        keywords: ['password', 'reset', 'forgot', 'login', 'access', 'account', 'locked'],
        problem: 'Password reset or account access issues',
        solution: 'Follow the self-service password reset process to regain access to your account.',
        steps: [
          'Visit the password reset portal',
          'Enter your employee ID or email',
          'Check your email for reset instructions',
          'Create a new secure password',
          'Test login with new credentials'
        ],
        confidence: 0.95
      },
      {
        id: 'kb-002',
        category: 'Network Connectivity',
        keywords: ['vpn', 'remote', 'connection', 'cisco', 'anyconnect', 'home', 'work'],
        problem: 'VPN setup and connection issues',
        solution: 'Configure VPN access using Cisco AnyConnect for secure remote connectivity.',
        steps: [
          'Download and install Cisco AnyConnect',
          'Connect to vpn.powergrid.com',
          'Enter your credentials',
          'Use two-factor authentication if prompted',
          'Verify connection status'
        ],
        confidence: 0.9
      },
      {
        id: 'kb-003',
        category: 'Email/Communication Tools',
        keywords: ['email', 'outlook', 'mail', 'setup', 'configure', 'exchange', 'office365'],
        problem: 'Email configuration on devices',
        solution: 'Set up your POWERGRID email account on your device using Exchange settings.',
        steps: [
          'Open email application',
          'Add new Exchange account',
          'Enter your POWERGRID email address',
          'Use automatic configuration',
          'Test email functionality'
        ],
        confidence: 0.85
      },
      {
        id: 'kb-004',
        category: 'Software Support',
        keywords: ['software', 'install', 'update', 'license', 'application', 'program'],
        problem: 'Software installation and licensing',
        solution: 'Access approved software through the IT portal or request installation assistance.',
        steps: [
          'Visit the IT software portal',
          'Search for required software',
          'Check license availability',
          'Download or request installation',
          'Follow installation instructions'
        ],
        confidence: 0.75
      },
      {
        id: 'kb-005',
        category: 'Hardware Issues',
        keywords: ['printer', 'print', 'paper', 'jam', 'toner', 'cartridge', 'queue'],
        problem: 'Basic printer troubleshooting',
        solution: 'Resolve common printer issues with these troubleshooting steps.',
        steps: [
          'Check printer power and connections',
          'Clear any paper jams carefully',
          'Check toner/ink levels',
          'Restart the print spooler service',
          'Test with a simple document'
        ],
        confidence: 0.8
      },
      {
        id: 'kb-006',
        category: 'Network Connectivity',
        keywords: ['internet', 'network', 'wifi', 'ethernet', 'connection', 'slow', 'disconnected'],
        problem: 'Network connectivity troubleshooting',
        solution: 'Diagnose and resolve network connectivity issues.',
        steps: [
          'Check physical network connections',
          'Restart network adapter',
          'Run network diagnostics',
          'Check with other devices on same network',
          'Contact network team if issue persists'
        ],
        confidence: 0.7
      },
      {
        id: 'kb-007',
        category: 'Access Management',
        keywords: ['permissions', 'access', 'folder', 'file', 'share', 'drive', 'denied'],
        problem: 'File and folder access permissions',
        solution: 'Request appropriate permissions for file and folder access.',
        steps: [
          'Identify the specific resource you need access to',
          'Contact your supervisor for approval',
          'Submit access request through IT portal',
          'Wait for approval and provisioning',
          'Test access after notification'
        ],
        confidence: 0.6
      }
    ];
  }

  private findMatches(
    intent: string, 
    entities: EntityExtraction, 
    messageText: string
  ): KnowledgeBaseEntry[] {
    const matches: Array<{ entry: KnowledgeBaseEntry; score: number }> = [];

    for (const entry of this.knowledgeBase) {
      let score = 0;

      // Check intent match
      if (this.intentMatches(intent, entry)) {
        score += 0.4;
      }

      // Check keyword matches in message
      const keywordScore = this.calculateKeywordScore(messageText.toLowerCase(), entry.keywords);
      score += keywordScore * 0.4;

      // Check entity matches
      const entityScore = this.calculateEntityScore(entities, entry);
      score += entityScore * 0.2;

      if (score > 0.3) {
        matches.push({ entry, score });
      }
    }

    // Sort by score descending
    return matches
      .sort((a, b) => b.score - a.score)
      .map(match => match.entry);
  }

  private intentMatches(intent: string, entry: KnowledgeBaseEntry): boolean {
    const intentKeywords = intent.toLowerCase().split('_');
    return intentKeywords.some(keyword => 
      entry.keywords.some(entryKeyword => 
        entryKeyword.includes(keyword) || keyword.includes(entryKeyword)
      )
    );
  }

  private calculateKeywordScore(messageText: string, keywords: string[]): number {
    const words = messageText.split(/\s+/);
    let matches = 0;

    for (const keyword of keywords) {
      if (words.some(word => word.includes(keyword) || keyword.includes(word))) {
        matches++;
      }
    }

    return keywords.length > 0 ? matches / keywords.length : 0;
  }

  private calculateEntityScore(entities: EntityExtraction, entry: KnowledgeBaseEntry): number {
    let score = 0;
    
    // Check if extracted entities relate to the knowledge base entry
    for (const entity of entities.entities) {
      if (entry.keywords.some(keyword => 
        entity.value.toLowerCase().includes(keyword) || 
        keyword.includes(entity.value.toLowerCase())
      )) {
        score += entity.confidence;
      }
    }

    return entities.entities.length > 0 ? score / entities.entities.length : 0;
  }

  private calculateConfidence(
    intent: string, 
    messageText: string, 
    entry: KnowledgeBaseEntry
  ): number {
    let confidence = entry.confidence;

    // Boost confidence for exact intent matches
    if (this.intentMatches(intent, entry)) {
      confidence += 0.1;
    }

    // Boost confidence for multiple keyword matches
    const keywordScore = this.calculateKeywordScore(messageText.toLowerCase(), entry.keywords);
    confidence += keywordScore * 0.1;

    // Cap at 1.0
    return Math.min(confidence, 1.0);
  }

  private getRelatedLinks(category: string): Array<{ title: string; url: string }> {
    const linkMap: Record<string, Array<{ title: string; url: string }>> = {
      'Access Management': [
        {
          title: 'Account Management Portal',
          url: 'https://accounts.powergrid.com'
        },
        {
          title: 'Security Guidelines',
          url: 'https://intranet.powergrid.com/security'
        }
      ],
      'Network Connectivity': [
        {
          title: 'Network Status Dashboard',
          url: 'https://status.powergrid.com'
        },
        {
          title: 'Remote Access Guide',
          url: 'https://intranet.powergrid.com/remote-access'
        }
      ],
      'Email/Communication Tools': [
        {
          title: 'Email Support Center',
          url: 'https://intranet.powergrid.com/email-support'
        },
        {
          title: 'Communication Tools Guide',
          url: 'https://intranet.powergrid.com/communication'
        }
      ],
      'Software Support': [
        {
          title: 'Software Catalog',
          url: 'https://software.powergrid.com'
        },
        {
          title: 'License Management',
          url: 'https://licenses.powergrid.com'
        }
      ],
      'Hardware Issues': [
        {
          title: 'Hardware Support Portal',
          url: 'https://hardware.powergrid.com'
        },
        {
          title: 'Equipment Troubleshooting',
          url: 'https://intranet.powergrid.com/hardware-help'
        }
      ]
    };

    return linkMap[category] || [];
  }

  getKnowledgeBaseEntries(): KnowledgeBaseEntry[] {
    return [...this.knowledgeBase];
  }

  addKnowledgeBaseEntry(entry: KnowledgeBaseEntry): void {
    this.knowledgeBase.push(entry);
    logger.info('Knowledge base entry added', { id: entry.id, category: entry.category });
  }

  updateKnowledgeBaseEntry(id: string, updates: Partial<KnowledgeBaseEntry>): boolean {
    const index = this.knowledgeBase.findIndex(entry => entry.id === id);
    if (index === -1) {
      return false;
    }

    this.knowledgeBase[index] = { ...this.knowledgeBase[index], ...updates };
    logger.info('Knowledge base entry updated', { id, updates: Object.keys(updates) });
    return true;
  }

  removeKnowledgeBaseEntry(id: string): boolean {
    const index = this.knowledgeBase.findIndex(entry => entry.id === id);
    if (index === -1) {
      return false;
    }

    this.knowledgeBase.splice(index, 1);
    logger.info('Knowledge base entry removed', { id });
    return true;
  }
}