export interface IntentClassification {
  intent: string;
  confidence: number;
  category: string;
  canSelfResolve: boolean;
}

export interface EntityExtraction {
  entities: Array<{
    type: string;
    value: string;
    confidence: number;
  }>;
  userDetails?: {
    userId?: string;
    email?: string;
    department?: string;
  };
  assetIds?: string[];
  errorCodes?: string[];
}

export interface AIResponse {
  message: string;
  intent: string;
  confidence: number;
  shouldCreateTicket: boolean;
  suggestedActions?: string[];
  followUpQuestions?: string[];
}

export interface ConversationContext {
  conversationId: string;
  userId: string;
  messages: ConversationMessage[];
  currentIntent?: string;
  extractedEntities: EntityExtraction;
  ticketDraft?: {
    subject: string;
    description: string;
    category: string;
    priority: string;
  };
  startedAt: Date;
  lastActivity: Date;
}

export interface ConversationMessage {
  messageId: string;
  sender: 'user' | 'bot';
  messageText: string;
  intent?: string;
  entities?: EntityExtraction;
  timestamp: Date;
}

export interface CreateTicketRequest {
  user_id: string;
  subject: string;
  description: string;
  category: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  source: 'chatbot' | 'email' | 'glpi' | 'solman';
}

export interface SelfServiceResponse {
  canResolve: boolean;
  confidence: number;
  solution: string;
  steps?: string[];
  relatedLinks?: Array<{
    title: string;
    url: string;
  }>;
}

export interface KnowledgeBaseEntry {
  id: string;
  category: string;
  keywords: string[];
  problem: string;
  solution: string;
  steps: string[];
  confidence: number;
}