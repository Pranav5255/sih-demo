import Joi from 'joi';

// Ticket validation schemas
export const createTicketSchema = Joi.object({
  source: Joi.string().valid('chatbot', 'email', 'glpi', 'solman').required(),
  user_id: Joi.string().max(255).required(),
  subject: Joi.string().min(1).max(500).required(),
  description: Joi.string().min(1).required(),
  priority: Joi.string().valid('low', 'medium', 'high', 'critical').default('medium'),
  category: Joi.string().max(255).required(),
  assigned_team: Joi.string().max(255).optional(),
});

export const updateTicketSchema = Joi.object({
  subject: Joi.string().min(1).max(500).optional(),
  description: Joi.string().min(1).optional(),
  status: Joi.string().valid('open', 'assigned', 'resolved', 'closed').optional(),
  priority: Joi.string().valid('low', 'medium', 'high', 'critical').optional(),
  category: Joi.string().max(255).optional(),
  assigned_team: Joi.string().max(255).optional(),
  external_glpi_id: Joi.string().max(100).optional(),
  external_solman_id: Joi.string().max(100).optional(),
}).min(1); // At least one field must be provided

export const ticketFiltersSchema = Joi.object({
  status: Joi.string().valid('open', 'assigned', 'resolved', 'closed').optional(),
  priority: Joi.string().valid('low', 'medium', 'high', 'critical').optional(),
  category: Joi.string().max(255).optional(),
  assigned_team: Joi.string().max(255).optional(),
  created_after: Joi.date().optional(),
  created_before: Joi.date().optional(),
  limit: Joi.number().integer().min(1).max(100).default(20),
  offset: Joi.number().integer().min(0).default(0),
});

// Team validation schemas
export const createTeamSchema = Joi.object({
  team_id: Joi.string().max(100).required(),
  team_name: Joi.string().max(255).required(),
  email: Joi.string().email().max(255).optional(),
  manager_email: Joi.string().email().max(255).optional(),
  sms_notification_enabled: Joi.boolean().default(false),
});

export const updateTeamSchema = Joi.object({
  team_name: Joi.string().max(255).optional(),
  email: Joi.string().email().max(255).optional(),
  manager_email: Joi.string().email().max(255).optional(),
  sms_notification_enabled: Joi.boolean().optional(),
}).min(1);

// Category validation schemas
export const createCategorySchema = Joi.object({
  category_id: Joi.string().max(100).required(),
  category_name: Joi.string().max(255).required(),
  default_team_id: Joi.string().max(100).optional(),
  auto_priority: Joi.string().valid('low', 'medium', 'high', 'critical').default('medium'),
  self_service_enabled: Joi.boolean().default(false),
});

export const updateCategorySchema = Joi.object({
  category_name: Joi.string().max(255).optional(),
  default_team_id: Joi.string().max(100).optional(),
  auto_priority: Joi.string().valid('low', 'medium', 'high', 'critical').optional(),
  self_service_enabled: Joi.boolean().optional(),
}).min(1);

// Conversation validation schemas
export const createConversationSchema = Joi.object({
  user_id: Joi.string().max(255).required(),
  ticket_id: Joi.string().uuid().optional(),
  context: Joi.object().optional(),
});

export const createConversationMessageSchema = Joi.object({
  conversation_id: Joi.string().uuid().required(),
  sender: Joi.string().valid('user', 'bot').required(),
  message_text: Joi.string().min(1).required(),
  intent: Joi.string().max(100).optional(),
  entities: Joi.object().optional(),
});

// Audit log validation schema
export const createAuditLogSchema = Joi.object({
  ticket_id: Joi.string().uuid().required(),
  user_id: Joi.string().max(255).required(),
  action: Joi.string().max(50).required(),
  old_values: Joi.object().optional(),
  new_values: Joi.object().optional(),
  notes: Joi.string().optional(),
});

// Sync log validation schema
export const createSyncLogSchema = Joi.object({
  ticket_id: Joi.string().uuid().required(),
  external_system: Joi.string().valid('glpi', 'solman').required(),
  external_id: Joi.string().max(100).optional(),
  operation: Joi.string().valid('create', 'update', 'sync').required(),
  status: Joi.string().valid('pending', 'success', 'failed', 'retry').default('pending'),
  error_message: Joi.string().optional(),
  retry_count: Joi.number().integer().min(0).default(0),
  next_retry: Joi.date().optional(),
});

// Authentication validation schemas
export const loginSchema = Joi.object({
  email: Joi.string().email().max(255).required(),
  password: Joi.string().min(1).max(128).required(),
});

export const registerSchema = Joi.object({
  email: Joi.string().email().max(255).required(),
  password: Joi.string().min(8).max(128).required(),
  first_name: Joi.string().min(1).max(100).required(),
  last_name: Joi.string().min(1).max(100).required(),
  role: Joi.string().valid('admin', 'it_manager', 'it_technician', 'employee').required(),
  team_id: Joi.string().max(100).optional(),
});

export const passwordResetRequestSchema = Joi.object({
  email: Joi.string().email().max(255).required(),
});

export const passwordResetConfirmSchema = Joi.object({
  token: Joi.string().min(1).required(),
  new_password: Joi.string().min(8).max(128).required(),
});

export const updateUserSchema = Joi.object({
  first_name: Joi.string().min(1).max(100).optional(),
  last_name: Joi.string().min(1).max(100).optional(),
  role: Joi.string().valid('admin', 'it_manager', 'it_technician', 'employee').optional(),
  team_id: Joi.string().max(100).optional(),
  is_active: Joi.boolean().optional(),
}).min(1);

export const changePasswordSchema = Joi.object({
  current_password: Joi.string().min(1).max(128).required(),
  new_password: Joi.string().min(8).max(128).required(),
});

// Common validation helpers
export const uuidSchema = Joi.string().uuid();
export const paginationSchema = Joi.object({
  limit: Joi.number().integer().min(1).max(100).default(20),
  offset: Joi.number().integer().min(0).default(0),
});