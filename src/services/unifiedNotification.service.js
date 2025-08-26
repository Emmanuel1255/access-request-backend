// src/services/unifiedNotification.service.js (FIXED)
const { Notification, InAppNotification, NotificationTemplate, User } = require('../models');
const EmailService = require('./email.service');
const SMSService = require('./sms.service');
const WhatsAppService = require('./whatsapp.service');
const InAppNotificationService = require('./inAppNotification.service');
const logger = require('../utils/logger');
const { Op } = require('sequelize');

class UnifiedNotificationService {
  constructor() {
    this.channels = {
      email: EmailService,
      sms: SMSService,
      whatsapp: WhatsAppService,
      in_app: InAppNotificationService
    };

    this.retryDelays = [
      5 * 60 * 1000,    // 5 minutes
      15 * 60 * 1000,   // 15 minutes
      60 * 60 * 1000,   // 1 hour
    ];
  }

  /**
   * Send notification via all specified channels simultaneously
   */
  async sendNotification(notificationData) {
    try {
      const {
        userId,
        type,
        templateKey,
        variables = {},
        channels = ['in_app'],
        priority = 'normal',
        relatedEntityType = null,
        relatedEntityId = null,
        scheduledFor = null,
        metadata = {}
      } = notificationData;

      console.log("Notification data",notificationData);

      // Get user details
      const user = await User.findByPk(userId);
      if (!user) {
        throw new Error(`User not found: ${userId}`);
      }

      // Get notification template if specified
      let template = null;
      if (templateKey) {
        template = await NotificationTemplate.findOne({
          where: { key: templateKey, isActive: true }
        });
        if (!template) {
          throw new Error(`Notification template not found: ${templateKey}`);
        }
      }

      // Prepare notification content
      const content = await this.prepareNotificationContent(
        template, 
        type, 
        variables, 
        channels, 
        user
      );

      // Prepare recipient information for each channel
      const recipients = this.prepareRecipients(user, channels);

      // Create notification record
      const notification = await Notification.create({
        userId,
        type,
        category: template?.category || 'workflow',
        priority,
        title: content.title,
        type: 'request_approved',
        message: content.message,
        templateKey: templateKey, // Use templateKey instead of templateId
        channels: JSON.stringify(channels),
        recipients: JSON.stringify(recipients),
        relatedEntityType,
        relatedEntityId,
        scheduledFor,
        metadata: JSON.stringify({
          ...metadata,
          rendered: content.rendered || {}
        }),
        deliveryStatus: JSON.stringify({}),
        totalAttempts: 0
      });

      logger.info(`Notification created: ${notification.id} for user ${userId}`);

      // Send immediately if not scheduled
      if (!scheduledFor || new Date(scheduledFor) <= new Date()) {
        await this.processNotification(notification.id);
      }

      return {
        success: true,
        notificationId: notification.id,
        channels: channels,
        scheduled: !!scheduledFor
      };

    } catch (error) {
      logger.error('Failed to send notification:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Process a notification by sending it through all channels
   */
  async processNotification(notificationId) {
    try {
      const notification = await Notification.findByPk(notificationId);
      if (!notification) {
        throw new Error(`Notification not found: ${notificationId}`);
      }

      if (notification.isSent() || notification.isExpired()) {
        logger.warn(`Notification ${notificationId} already sent or expired`);
        return { success: false, reason: 'Already sent or expired' };
      }

      const channels = notification.getChannels();
      const recipients = notification.getRecipients();
      const deliveryStatus = {};
      const results = {};

      logger.info(`Processing notification ${notificationId} for channels: ${channels.join(', ')}`);

      // Send to all channels simultaneously
      const channelPromises = channels.map(async (channel) => {
        try {
          const result = await this.sendToChannel(
            channel, 
            notification, 
            recipients[channel]
          );
          
          deliveryStatus[channel] = {
            status: result.success ? 'sent' : 'failed',
            timestamp: new Date().toISOString(),
            messageId: result.messageId || null,
            error: result.success ? null : result.error
          };
          
          results[channel] = result;
          
          return { channel, result };
        } catch (error) {
          logger.error(`Channel ${channel} failed:`, error);
          
          deliveryStatus[channel] = {
            status: 'failed',
            timestamp: new Date().toISOString(),
            error: error.message
          };
          
          notification.addError(channel, error);
          
          return { channel, result: { success: false, error: error.message } };
        }
      });

      // Wait for all channels to complete
      const channelResults = await Promise.allSettled(channelPromises);

      // Update notification with delivery status
      await notification.update({
        deliveryStatus: JSON.stringify(deliveryStatus),
        sentAt: new Date(),
        totalAttempts: notification.totalAttempts + 1,
        lastAttemptAt: new Date()
      });

      // Check if any channels failed and need retry
      const failedChannels = channels.filter(channel => 
        deliveryStatus[channel]?.status === 'failed'
      );

      if (failedChannels.length > 0 && notification.canRetry()) {
        await this.scheduleRetry(notification, failedChannels);
      }

      const successCount = channels.length - failedChannels.length;
      logger.info(`Notification ${notificationId} processed: ${successCount}/${channels.length} channels successful`);

      return {
        success: successCount > 0,
        totalChannels: channels.length,
        successfulChannels: successCount,
        failedChannels: failedChannels.length,
        results,
        deliveryStatus
      };

    } catch (error) {
      logger.error(`Failed to process notification ${notificationId}:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Send notification to a specific channel
   */
  async sendToChannel(channel, notification, recipientInfo) {
    const channelService = this.channels[channel];
    if (!channelService) {
      throw new Error(`Unsupported channel: ${channel}`);
    }

    const content = this.getChannelContent(notification, channel);
    
    switch (channel) {
      case 'email':
        return await channelService.sendNotificationEmail(
          recipientInfo.email,
          content.subject || notification.title,
          content.body || notification.message,
          content.bodyText,
          notification
        );

      case 'sms':
        return await channelService.sendNotificationSMS(
          recipientInfo.phoneNumber,
          content.body || notification.message,
          notification
        );

      case 'whatsapp':
        return await channelService.sendNotificationWhatsApp(
          recipientInfo.phoneNumber,
          content.body || notification.message,
          notification
        );

      case 'in_app':
        return await channelService.createInAppNotification({
          notificationId: notification.id,
          userId: notification.userId,
          title: content.title || notification.title,
          message: content.message || notification.message,
          type: this.mapNotificationTypeToInApp(notification.type),
          icon: content.icon || 'bell',
          color: content.color || 'blue',
          actionUrl: content.actionUrl,
          actionText: content.actionText,
          relatedEntityType: notification.relatedEntityType,
          relatedEntityId: notification.relatedEntityId,
          metadata: notification.getMetadata()
        });

      default:
        throw new Error(`Channel handler not implemented: ${channel}`);
    }
  }

  /**
   * Prepare notification content based on template or defaults
   */
  async prepareNotificationContent(template, type, variables, channels, user) {
    let content = {
      title: this.getDefaultTitle(type),
      message: this.getDefaultMessage(type)
    };

    if (template) {
      // Enhance variables with user and system data
      const enhancedVariables = {
        ...variables,
        user_name: user.username,
        user_email: user.email,
        user_phone: user.phoneNumber,
        system_name: 'AfriAccess Request Approval System',
        base_url: process.env.FRONTEND_URL || 'http://localhost:3001',
        current_date: new Date().toLocaleDateString(),
        current_time: new Date().toLocaleTimeString()
      };

      // Validate required variables
      const validation = template.validateVariables(enhancedVariables);
      if (!validation.valid) {
        logger.warn(`Missing required variables for template ${template.key}:`, validation.missing);
      }

      // Render content for each channel
      const renderedContent = {};
      for (const channel of channels) {
        if (template.supportsChannel(channel)) {
          try {
            renderedContent[channel] = template.renderContent(channel, enhancedVariables);
          } catch (error) {
            logger.error(`Failed to render ${channel} content for template ${template.key}:`, error);
          }
        }
      }

      content.rendered = renderedContent;
      content.title = template.inAppTitle ? 
        template.replaceVariables(template.inAppTitle, enhancedVariables) : 
        content.title;
      content.message = template.inAppMessage ? 
        template.replaceVariables(template.inAppMessage, enhancedVariables) : 
        content.message;
    }

    return content;
  }

  /**
   * Prepare recipient information for each channel
   */
  prepareRecipients(user, channels) {
    const recipients = {};

    channels.forEach(channel => {
      switch (channel) {
        case 'email':
          recipients[channel] = {
            email: user.email,
            name: user.username
          };
          break;

        case 'sms':
        case 'whatsapp':
          recipients[channel] = {
            phoneNumber: user.phoneNumber,
            name: user.username
          };
          break;

        case 'in_app':
          recipients[channel] = {
            userId: user.id,
            username: user.username
          };
          break;
      }
    });

    return recipients;
  }

  /**
   * Get channel-specific content from notification
   */
  getChannelContent(notification, channel) {
    const metadata = notification.getMetadata();
    const rendered = metadata.rendered || {};
    
    return rendered[channel] || {
      title: notification.title,
      message: notification.message
    };
  }

  /**
   * Map notification type to in-app notification type
   */
  mapNotificationTypeToInApp(notificationType) {
    const mapping = {
      'request_submitted': 'info',
      'approval_required': 'approval_required',
      'request_approved': 'success',
      'request_rejected': 'error',
      'request_delegated': 'info',
      'request_cancelled': 'warning',
      'request_withdrawn': 'warning',
      'reminder': 'reminder',
      'deadline_approaching': 'warning',
      'overdue': 'error',
      'comment_added': 'info',
      'system_announcement': 'info'
    };

    return mapping[notificationType] || 'info';
  }

  /**
   * Get default title for notification type
   */
  getDefaultTitle(type) {
    const titles = {
      'request_submitted': 'Request Submitted',
      'approval_required': 'Approval Required',
      'request_approved': 'Request Approved',
      'request_rejected': 'Request Rejected',
      'request_delegated': 'Approval Delegated',
      'request_cancelled': 'Request Cancelled',
      'request_withdrawn': 'Request Withdrawn',
      'reminder': 'Reminder',
      'deadline_approaching': 'Deadline Approaching',
      'overdue': 'Overdue Request',
      'comment_added': 'New Comment',
      'system_announcement': 'System Announcement'
    };

    return titles[type] || 'Notification';
  }

  /**
   * Get default message for notification type
   */
  getDefaultMessage(type) {
    const messages = {
      'request_submitted': 'Your request has been submitted for approval.',
      'approval_required': 'A request requires your approval.',
      'request_approved': 'Your request has been approved.',
      'request_rejected': 'Your request has been rejected.',
      'request_delegated': 'An approval has been delegated to you.',
      'request_cancelled': 'A request has been cancelled.',
      'request_withdrawn': 'A request has been withdrawn.',
      'reminder': 'This is a reminder about a pending action.',
      'deadline_approaching': 'A deadline is approaching.',
      'overdue': 'A request is overdue.',
      'comment_added': 'A new comment has been added.',
      'system_announcement': 'System announcement.'
    };

    return messages[type] || 'You have a new notification.';
  }

  // ... (rest of the methods remain the same)
  // I'll include the key methods but truncate for space

  /**
   * Schedule retry for failed channels
   */
  async scheduleRetry(notification, failedChannels) {
    try {
      const attempt = notification.totalAttempts;
      const delay = this.retryDelays[Math.min(attempt, this.retryDelays.length - 1)];
      const retryAt = new Date(Date.now() + delay);

      logger.info(`Scheduling retry for notification ${notification.id} in ${delay / 1000} seconds`);

      setTimeout(async () => {
        try {
          await this.retryFailedChannels(notification.id, failedChannels);
        } catch (error) {
          logger.error(`Retry failed for notification ${notification.id}:`, error);
        }
      }, delay);

    } catch (error) {
      logger.error('Failed to schedule retry:', error);
    }
  }

  /**
   * Process scheduled notifications
   */
  async processScheduledNotifications() {
    try {
      const now = new Date();
      const scheduledNotifications = await Notification.findAll({
        where: {
          scheduledFor: { [Op.lte]: now },
          sentAt: null,
          totalAttempts: { [Op.lt]: 3 } // maxAttempts
        },
        limit: 100 // Process in batches
      });

      logger.info(`Processing ${scheduledNotifications.length} scheduled notifications`);

      for (const notification of scheduledNotifications) {
        await this.processNotification(notification.id);
      }

    } catch (error) {
      logger.error('Failed to process scheduled notifications:', error);
    }
  }

  /**
   * Clean up expired notifications
   */
  async cleanupExpiredNotifications() {
    try {
      const now = new Date();
      
      const deletedCount = await Notification.destroy({
        where: {
          expiresAt: { [Op.lt]: now }
        }
      });

      const deletedInAppCount = await InAppNotification.destroy({
        where: {
          expiresAt: { [Op.lt]: now }
        }
      });

      if (deletedCount > 0 || deletedInAppCount > 0) {
        logger.info(`Cleaned up ${deletedCount} expired notifications and ${deletedInAppCount} in-app notifications`);
      }

    } catch (error) {
      logger.error('Failed to cleanup expired notifications:', error);
    }
  }
}

module.exports = new UnifiedNotificationService();