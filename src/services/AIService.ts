import { OpenAI } from 'openai';
import { ChatOpenAI } from '@langchain/openai';
import { PromptTemplate } from '@langchain/core/prompts';
import { LLMChain } from 'langchain/chains';
import { 
  IntentClassification, 
  EntityExtraction, 
  AIResponse, 
  ConversationContext,
  CreateTicketRequest
} from '@/types/ai';
import { logInfo, logError, logWarn } from '../config/logger';

export class AIService {
  private openai: OpenAI;
  private chatModel: ChatOpenAI;
  private intentChain!: LLMChain;
  private entityChain!: LLMChain;

  constructor() {
    const apiKey = process.env['OPENAI_API_KEY'];
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }

    this.openai = new OpenAI({
      apiKey: apiKey,
    });

    this.chatModel = new ChatOpenAI({
      openAIApiKey: apiKey,
      modelName: process.env['OPENAI_MODEL'] || 'gpt-4',
      temperature: parseFloat(process.env['OPENAI_TEMPERATURE'] || '0.7'),
      maxTokens: parseInt(process.env['OPENAI_MAX_TOKENS'] || '1000'),
    });

    this.initializeChains();
  }

  private initializeChains(): void {
    // Intent classification chain
    const intentPrompt = PromptTemplate.fromTemplate(`
      You are an AI assistant for POWERGRID's IT support system. Analyze the user message and classify the intent.
      
      Categories:
      - Hardware Issues: Computer problems, printer issues, hardware failures
      - Software Support: Application problems, software installation, licensing
      - Network Connectivity: Internet issues, VPN problems, network access
      - Access Management: Password resets, account access, permissions
      - Email/Communication Tools: Email problems, communication software issues
      
      User message: "{message}"
      
      Respond with a JSON object containing:
      - intent: specific intent (e.g., "password_reset", "vpn_setup", "printer_issue")
      - confidence: confidence score (0-1)
      - category: one of the categories above
      - canSelfResolve: boolean indicating if this can be resolved without human intervention
      
      JSON Response:
    `);

    this.intentChain = new LLMChain({
      llm: this.chatModel,
      prompt: intentPrompt,
    });

    // Entity extraction chain
    const entityPrompt = PromptTemplate.fromTemplate(`
      Extract relevant entities from this IT support message. Look for:
      - User details (employee ID, email, department)
      - Asset IDs (computer names, printer IDs, device identifiers)
      - Error codes or error messages
      - Software names and versions
      - Network information
      
      User message: "{message}"
      
      Respond with a JSON object containing:
      - entities: array of {type, value, confidence}
      - userDetails: {userId, email, department} if found
      - assetIds: array of asset identifiers
      - errorCodes: array of error codes or messages
      
      JSON Response:
    `);

    this.entityChain = new LLMChain({
      llm: this.chatModel,
      prompt: entityPrompt,
    });
  }

  async classifyIntent(message: string): Promise<IntentClassification> {
    try {
      logInfo('Classifying intent for message', { messageLength: message.length });
      
      const result = await this.intentChain.call({ message });
      const response = this.parseJSONResponse(result['text']);
      
      const classification: IntentClassification = {
        intent: response.intent || 'unknown',
        confidence: response.confidence || 0,
        category: response.category || 'General IT Support',
        canSelfResolve: response.canSelfResolve || false,
      };

      logInfo('Intent classified', classification);
      return classification;
    } catch (error) {
      logError(error as Error, { context: 'Error classifying intent', message });
      
      // Fallback classification
      return {
        intent: 'unknown',
        confidence: 0,
        category: 'General IT Support',
        canSelfResolve: false,
      };
    }
  }

  async extractEntities(message: string): Promise<EntityExtraction> {
    try {
      logInfo('Extracting entities from message', { messageLength: message.length });
      
      const result = await this.entityChain.call({ message });
      const response = this.parseJSONResponse(result['text']);
      
      const extraction: EntityExtraction = {
        entities: response.entities || [],
        userDetails: response.userDetails,
        assetIds: response.assetIds || [],
        errorCodes: response.errorCodes || [],
      };

      logInfo('Entities extracted', { entityCount: extraction.entities.length });
      return extraction;
    } catch (error) {
      logError(error as Error, { context: 'Error extracting entities', message });
      
      // Return empty extraction on error
      return {
        entities: [],
        assetIds: [],
        errorCodes: [],
      };
    }
  }

  async generateResponse(
    intent: string, 
    _entities: EntityExtraction, 
    context: ConversationContext
  ): Promise<AIResponse> {
    try {
      logInfo('Generating AI response', { intent, contextId: context.conversationId });

      const prompt = `
        You are POWERGRID's IT support assistant. Generate a helpful response based on:
        
        Intent: ${intent}
        User Context: ${JSON.stringify(context.extractedEntities)}
        Conversation History: ${context.messages.slice(-3).map(m => `${m.sender}: ${m.messageText}`).join('\n')}
        
        Provide a helpful response that either:
        1. Resolves the issue with step-by-step instructions
        2. Gathers more information needed to create a ticket
        3. Explains what will happen next
        
        Respond with JSON containing:
        - message: your response to the user
        - intent: the classified intent
        - confidence: confidence in your response (0-1)
        - shouldCreateTicket: boolean
        - suggestedActions: array of suggested next steps
        - followUpQuestions: array of questions to gather more info
      `;

      const completion = await this.openai.chat.completions.create({
        model: process.env['OPENAI_MODEL'] || 'gpt-4',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.7,
        max_tokens: 1000,
      });

      const responseText = completion.choices[0]?.message?.content || '{}';
      const response = this.parseJSONResponse(responseText);

      const aiResponse: AIResponse = {
        message: response.message || 'I apologize, but I encountered an issue processing your request. Let me create a ticket for you.',
        intent: response.intent || intent,
        confidence: response.confidence || 0.5,
        shouldCreateTicket: response.shouldCreateTicket || false,
        suggestedActions: response.suggestedActions || [],
        followUpQuestions: response.followUpQuestions || [],
      };

      logInfo('AI response generated', { 
        intent: aiResponse.intent, 
        shouldCreateTicket: aiResponse.shouldCreateTicket 
      });

      return aiResponse;
    } catch (error) {
      logError(error as Error, { context: 'Error generating AI response', intent });
      
      // Fallback response
      return {
        message: 'I apologize, but I encountered an issue processing your request. Let me create a ticket for you so our support team can help.',
        intent,
        confidence: 0,
        shouldCreateTicket: true,
        suggestedActions: ['Create support ticket'],
        followUpQuestions: [],
      };
    }
  }

  async shouldCreateTicket(conversation: ConversationContext): Promise<boolean> {
    try {
      const recentMessages = conversation.messages.slice(-5);
      const messageHistory = recentMessages.map(m => `${m.sender}: ${m.messageText}`).join('\n');

      const prompt = `
        Analyze this conversation to determine if a support ticket should be created.
        
        Create a ticket if:
        - The user has a specific technical issue that needs human intervention
        - Self-service solutions haven't resolved the problem
        - The user explicitly requests to create a ticket
        - The issue is complex and requires specialized knowledge
        
        Don't create a ticket if:
        - The issue can be resolved with simple instructions
        - The user is just asking for general information
        - The conversation is still gathering information
        
        Conversation:
        ${messageHistory}
        
        Current Intent: ${conversation.currentIntent || 'unknown'}
        
        Respond with JSON: {"shouldCreate": boolean, "reason": "explanation"}
      `;

      const completion = await this.openai.chat.completions.create({
        model: process.env['OPENAI_MODEL'] || 'gpt-4',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.3,
        max_tokens: 200,
      });

      const responseText = completion.choices[0]?.message?.content || '{}';
      const response = this.parseJSONResponse(responseText);

      logInfo('Ticket creation decision', { 
        shouldCreate: response.shouldCreate, 
        reason: response.reason,
        conversationId: conversation.conversationId 
      });

      return response.shouldCreate || false;
    } catch (error) {
      logError(error as Error, { 
        context: 'Error determining ticket creation',
        conversationId: conversation.conversationId 
      });
      
      // Default to creating ticket on error
      return true;
    }
  }

  async generateTicketFromConversation(conversation: ConversationContext): Promise<CreateTicketRequest> {
    try {
      const messageHistory = conversation.messages.map(m => `${m.sender}: ${m.messageText}`).join('\n');

      const prompt = `
        Create a support ticket from this conversation. Extract the key information and format it properly.
        
        Conversation:
        ${messageHistory}
        
        Extracted Entities: ${JSON.stringify(conversation.extractedEntities)}
        Current Intent: ${conversation.currentIntent || 'unknown'}
        
        Generate a ticket with:
        - subject: Clear, concise subject line
        - description: Detailed description including user's issue, steps taken, error messages
        - category: One of (Hardware Issues, Software Support, Network Connectivity, Access Management, Email/Communication Tools)
        - priority: One of (low, medium, high, critical) based on urgency and impact
        
        Respond with JSON:
        {
          "subject": "ticket subject",
          "description": "detailed description",
          "category": "category name",
          "priority": "priority level"
        }
      `;

      const completion = await this.openai.chat.completions.create({
        model: process.env['OPENAI_MODEL'] || 'gpt-4',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.3,
        max_tokens: 800,
      });

      const responseText = completion.choices[0]?.message?.content || '{}';
      const response = this.parseJSONResponse(responseText);

      const ticketRequest: CreateTicketRequest = {
        user_id: conversation.userId,
        subject: response.subject || 'IT Support Request',
        description: response.description || messageHistory,
        category: response.category || 'General IT Support',
        priority: response.priority || 'medium',
        source: 'chatbot',
      };

      logInfo('Ticket generated from conversation', { 
        subject: ticketRequest.subject,
        category: ticketRequest.category,
        priority: ticketRequest.priority,
        conversationId: conversation.conversationId 
      });

      return ticketRequest;
    } catch (error) {
      logError(error as Error, { 
        context: 'Error generating ticket from conversation',
        conversationId: conversation.conversationId 
      });
      
      // Fallback ticket
      const fallbackDescription = conversation.messages
        .map(m => `${m.sender}: ${m.messageText}`)
        .join('\n');

      return {
        user_id: conversation.userId,
        subject: 'IT Support Request',
        description: fallbackDescription || 'User requested IT support via chatbot',
        category: 'General IT Support',
        priority: 'medium',
        source: 'chatbot',
      };
    }
  }

  private parseJSONResponse(text: string): any {
    try {
      // Clean up the response text - remove markdown code blocks if present
      const cleanText = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      return JSON.parse(cleanText);
    } catch (error) {
      logWarn('Failed to parse JSON response', { text, error: (error as Error).message });
      return {};
    }
  }
}