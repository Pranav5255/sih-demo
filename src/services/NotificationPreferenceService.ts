import { knex } from '../config/database';
import { 
  NotificationPreference, 
  CreateNotificationPreferenceRequest, 
  UpdateNotificationPreferenceRequest,
  TABLE_NAMES 
} from '../types/database';
import { logInfo, logError } from '../config/logger';

export class NotificationPreferenceServiceError extends Error {
  public code: string;
  public statusCode: number;

  constructor(message: string, code: string, statusCode: number = 500) {
    super(message);
    this.name = 'NotificationPreferenceServiceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class NotificationPreferenceService {
  /**
   * Create a new notification preference
   */
  async createPreference(request: CreateNotificationPreferenceRequest): Promise<NotificationPreference> {
    try {
      logInfo('Creating notification preference', {
        userId: request.user_id,
        notificationType: request.notification_type,
        deliveryMethod: request.delivery_method
      });

      const [preference] = await knex(TABLE_NAMES.NOTIFICATION_PREFERENCES)
        .insert({
          user_id: request.user_id,
          notification_type: request.notification_type,
          delivery_method: request.delivery_method,
          enabled: request.enabled ?? true,
          email_address: request.email_address,
          phone_number: request.phone_number,
        })
        .returning('*');

      logInfo('Notification preference created successfully', {
        preferenceId: preference.preference_id,
        userId: request.user_id,
        notificationType: request.notification_type
      });

      return preference;
    } catch (error) {
      if ((error as any).code === '23505') { // Unique constraint violation
        throw new NotificationPreferenceServiceError(
          'Notification preference already exists for this user and type',
          'PREFERENCE_ALREADY_EXISTS',
          409
        );
      }

      logError(error as Error, {
        context: 'Failed to create notification preference',
        userId: request.user_id,
        notificationType: request.notification_type
      });

      throw new NotificationPreferenceServiceError(
        'Failed to create notification preference',
        'CREATE_PREFERENCE_ERROR',
        500
      );
    }
  }

  /**
   * Get notification preferences for a user
   */
  async getUserPreferences(userId: string): Promise<NotificationPreference[]> {
    try {
      const preferences = await knex(TABLE_NAMES.NOTIFICATION_PREFERENCES)
        .where('user_id', userId)
        .orderBy('notification_type');

      logInfo('Retrieved user notification preferences', {
        userId,
        preferenceCount: preferences.length
      });

      return preferences;
    } catch (error) {
      logError(error as Error, {
        context: 'Failed to retrieve user notification preferences',
        userId
      });

      throw new NotificationPreferenceServiceError(
        'Failed to retrieve notification preferences',
        'GET_PREFERENCES_ERROR',
        500
      );
    }
  }

  /**
   * Get a specific notification preference
   */
  async getPreference(userId: string, notificationType: string): Promise<NotificationPreference | null> {
    try {
      const preference = await knex(TABLE_NAMES.NOTIFICATION_PREFERENCES)
        .where({
          user_id: userId,
          notification_type: notificationType
        })
        .first();

      return preference || null;
    } catch (error) {
      logError(error as Error, {
        context: 'Failed to retrieve notification preference',
        userId,
        notificationType
      });

      throw new NotificationPreferenceServiceError(
        'Failed to retrieve notification preference',
        'GET_PREFERENCE_ERROR',
        500
      );
    }
  }

  /**
   * Update a notification preference
   */
  async updatePreference(
    userId: string, 
    notificationType: string, 
    updates: UpdateNotificationPreferenceRequest
  ): Promise<NotificationPreference> {
    try {
      logInfo('Updating notification preference', {
        userId,
        notificationType,
        updates: Object.keys(updates)
      });

      const [updatedPreference] = await knex(TABLE_NAMES.NOTIFICATION_PREFERENCES)
        .where({
          user_id: userId,
          notification_type: notificationType
        })
        .update({
          ...updates,
          updated_at: knex.fn.now()
        })
        .returning('*');

      if (!updatedPreference) {
        throw new NotificationPreferenceServiceError(
          'Notification preference not found',
          'PREFERENCE_NOT_FOUND',
          404
        );
      }

      logInfo('Notification preference updated successfully', {
        preferenceId: updatedPreference.preference_id,
        userId,
        notificationType
      });

      return updatedPreference;
    } catch (error) {
      if (error instanceof NotificationPreferenceServiceError) {
        throw error;
      }

      logError(error as Error, {
        context: 'Failed to update notification preference',
        userId,
        notificationType
      });

      throw new NotificationPreferenceServiceError(
        'Failed to update notification preference',
        'UPDATE_PREFERENCE_ERROR',
        500
      );
    }
  }

  /**
   * Delete a notification preference
   */
  async deletePreference(userId: string, notificationType: string): Promise<void> {
    try {
      logInfo('Deleting notification preference', {
        userId,
        notificationType
      });

      const deletedCount = await knex(TABLE_NAMES.NOTIFICATION_PREFERENCES)
        .where({
          user_id: userId,
          notification_type: notificationType
        })
        .del();

      if (deletedCount === 0) {
        throw new NotificationPreferenceServiceError(
          'Notification preference not found',
          'PREFERENCE_NOT_FOUND',
          404
        );
      }

      logInfo('Notification preference deleted successfully', {
        userId,
        notificationType
      });
    } catch (error) {
      if (error instanceof NotificationPreferenceServiceError) {
        throw error;
      }

      logError(error as Error, {
        context: 'Failed to delete notification preference',
        userId,
        notificationType
      });

      throw new NotificationPreferenceServiceError(
        'Failed to delete notification preference',
        'DELETE_PREFERENCE_ERROR',
        500
      );
    }
  }

  /**
   * Get enabled preferences for a specific notification type
   */
  async getEnabledPreferencesForType(notificationType: string): Promise<NotificationPreference[]> {
    try {
      const preferences = await knex(TABLE_NAMES.NOTIFICATION_PREFERENCES)
        .where({
          notification_type: notificationType,
          enabled: true
        });

      logInfo('Retrieved enabled preferences for notification type', {
        notificationType,
        preferenceCount: preferences.length
      });

      return preferences;
    } catch (error) {
      logError(error as Error, {
        context: 'Failed to retrieve enabled preferences for notification type',
        notificationType
      });

      throw new NotificationPreferenceServiceError(
        'Failed to retrieve enabled preferences',
        'GET_ENABLED_PREFERENCES_ERROR',
        500
      );
    }
  }

  /**
   * Initialize default preferences for a new user
   */
  async initializeDefaultPreferences(userId: string, userEmail: string): Promise<NotificationPreference[]> {
    try {
      logInfo('Initializing default notification preferences for user', { userId, userEmail });

      const defaultPreferences: CreateNotificationPreferenceRequest[] = [
        {
          user_id: userId,
          notification_type: 'ticket_created',
          delivery_method: 'email',
          enabled: true,
          email_address: userEmail
        },
        {
          user_id: userId,
          notification_type: 'ticket_updated',
          delivery_method: 'email',
          enabled: true,
          email_address: userEmail
        },
        {
          user_id: userId,
          notification_type: 'ticket_resolved',
          delivery_method: 'email',
          enabled: true,
          email_address: userEmail
        },
        {
          user_id: userId,
          notification_type: 'ticket_closed',
          delivery_method: 'email',
          enabled: true,
          email_address: userEmail
        },
        {
          user_id: userId,
          notification_type: 'high_priority_alert',
          delivery_method: 'email',
          enabled: true,
          email_address: userEmail
        }
      ];

      const createdPreferences: NotificationPreference[] = [];

      for (const preferenceRequest of defaultPreferences) {
        try {
          const preference = await this.createPreference(preferenceRequest);
          createdPreferences.push(preference);
        } catch (error) {
          // If preference already exists, skip it
          if ((error as NotificationPreferenceServiceError).code === 'PREFERENCE_ALREADY_EXISTS') {
            logInfo('Skipping existing preference', {
              userId,
              notificationType: preferenceRequest.notification_type
            });
            continue;
          }
          throw error;
        }
      }

      logInfo('Default notification preferences initialized', {
        userId,
        createdCount: createdPreferences.length
      });

      return createdPreferences;
    } catch (error) {
      logError(error as Error, {
        context: 'Failed to initialize default notification preferences',
        userId
      });

      throw new NotificationPreferenceServiceError(
        'Failed to initialize default notification preferences',
        'INIT_DEFAULT_PREFERENCES_ERROR',
        500
      );
    }
  }

  /**
   * Get users who should receive notifications for a specific type
   */
  async getUsersForNotification(
    notificationType: string, 
    userIds?: string[]
  ): Promise<{ userId: string; deliveryMethod: string; emailAddress?: string; phoneNumber?: string }[]> {
    try {
      let query = knex(TABLE_NAMES.NOTIFICATION_PREFERENCES)
        .where({
          notification_type: notificationType,
          enabled: true
        });

      if (userIds && userIds.length > 0) {
        query = query.whereIn('user_id', userIds);
      }

      const preferences = await query.select(
        'user_id',
        'delivery_method',
        'email_address',
        'phone_number'
      );

      return preferences.map(pref => ({
        userId: pref.user_id,
        deliveryMethod: pref.delivery_method,
        emailAddress: pref.email_address,
        phoneNumber: pref.phone_number
      }));
    } catch (error) {
      logError(error as Error, {
        context: 'Failed to get users for notification',
        notificationType,
        userIds
      });

      throw new NotificationPreferenceServiceError(
        'Failed to get users for notification',
        'GET_USERS_FOR_NOTIFICATION_ERROR',
        500
      );
    }
  }
}