// src/services/inAppNotification.service.js
const { InAppNotification, Notification, User } = require('../models');
const { Op } = require('sequelize');
const logger = require('../utils/logger');

class InAppNotificationService {
  /**
   * Create in-app notification
   */
  async createInAppNotification(notificationData) {
    try {
      const {
        notificationId,
        userId,
        title,
        message,
        type = 'info',
        icon = 'bell',
        color = 'blue',
        actionUrl = null,
        actionText = null,
        relatedEntityType = null,
        relatedEntityId = null,
        groupKey = null,
        metadata = {}
      } = notificationData;

      const inAppNotification = await InAppNotification.create({
        notificationId,
        userId,
        title,
        message,
        type,
        icon,
        color,
        actionUrl,
        actionText,
        relatedEntityType,
        relatedEntityId,
        groupKey,
        metadata: JSON.stringify(metadata)
      });

      logger.info(`In-app notification created: ${inAppNotification.id} for user ${userId}`);

      return {
        success: true,
        notification: inAppNotification,
        messageId: `in-app-${inAppNotification.id}`
      };

    } catch (error) {
      logger.error('Failed to create in-app notification:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get user notifications with pagination and filtering
   */
  async getUserNotifications(userId, options = {}) {
    try {
      const {
        page = 1,
        limit = 20,
        unreadOnly = false,
        type = null,
        includeHidden = false,
        sortBy = 'createdAt',
        sortOrder = 'DESC'
      } = options;

      const offset = (page - 1) * limit;
      const whereClause = { userId };

      if (unreadOnly) {
        whereClause.isRead = false;
      }

      if (type) {
        whereClause.type = type;
      }

      if (!includeHidden) {
        whereClause.isVisible = true;
      }

      // Don't show expired notifications
      whereClause[Op.or] = [
        { expiresAt: null },
        { expiresAt: { [Op.gt]: new Date() } }
      ];

      const { count, rows } = await InAppNotification.findAndCountAll({
        where: whereClause,
        limit: parseInt(limit),
        offset,
        order: [
          ['isPinned', 'DESC'], // Pinned notifications first
          [sortBy, sortOrder.toUpperCase()]
        ],
        include: [
          {
            model: Notification,
            as: 'notification',
            attributes: ['priority', 'category'],
            required: false
          }
        ]
      });

      const notifications = rows.map(notification => ({
        ...notification.toJSON(),
        actionData: notification.getActionData(),
        metadata: notification.getMetadata(),
        timeAgo: notification.getTimeAgo(),
        isExpired: notification.isExpired()
      }));

      return {
        success: true,
        notifications,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: count,
          pages: Math.ceil(count / limit)
        }
      };

    } catch (error) {
      logger.error('Failed to get user notifications:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get unread notification count for user
   */
  async getUnreadCount(userId) {
    try {
      const count = await InAppNotification.count({
        where: {
          userId,
          isRead: false,
          isVisible: true,
          [Op.or]: [
            { expiresAt: null },
            { expiresAt: { [Op.gt]: new Date() } }
          ]
        }
      });

      return {
        success: true,
        count
      };

    } catch (error) {
      logger.error('Failed to get unread count:', error);
      return {
        success: false,
        error: error.message,
        count: 0
      };
    }
  }

  /**
   * Mark notification as read
   */
  async markAsRead(notificationId, userId) {
    try {
      const notification = await InAppNotification.findOne({
        where: { id: notificationId, userId }
      });

      if (!notification) {
        return { success: false, error: 'Notification not found' };
      }

      await notification.markAsRead();

      return {
        success: true,
        notification: {
          id: notification.id,
          isRead: true,
          readAt: notification.readAt
        }
      };

    } catch (error) {
      logger.error('Failed to mark notification as read:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Mark all notifications as read for user
   */
  async markAllAsRead(userId) {
    try {
      const updated = await InAppNotification.update(
        {
          isRead: true,
          readAt: new Date()
        },
        {
          where: {
            userId,
            isRead: false,
            isVisible: true
          }
        }
      );

      logger.info(`Marked ${updated[0]} notifications as read for user ${userId}`);

      return {
        success: true,
        updatedCount: updated[0]
      };

    } catch (error) {
      logger.error('Failed to mark all notifications as read:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Hide notification
   */
  async hideNotification(notificationId, userId) {
    try {
      const notification = await InAppNotification.findOne({
        where: { id: notificationId, userId }
      });

      if (!notification) {
        return { success: false, error: 'Notification not found' };
      }

      await notification.hide();

      return {
        success: true,
        notification: {
          id: notification.id,
          isVisible: false,
          hiddenAt: notification.hiddenAt
        }
      };

    } catch (error) {
      logger.error('Failed to hide notification:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Pin/unpin notification
   */
  async togglePin(notificationId, userId) {
    try {
      const notification = await InAppNotification.findOne({
        where: { id: notificationId, userId }
      });

      if (!notification) {
        return { success: false, error: 'Notification not found' };
      }

      if (notification.isPinned) {
        await notification.unpin();
      } else {
        await notification.pin();
      }

      return {
        success: true,
        notification: {
          id: notification.id,
          isPinned: notification.isPinned,
          pinnedAt: notification.pinnedAt
        }
      };

    } catch (error) {
      logger.error('Failed to toggle pin status:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Delete notification
   */
  async deleteNotification(notificationId, userId) {
    try {
      const deleted = await InAppNotification.destroy({
        where: { id: notificationId, userId }
      });

      if (deleted === 0) {
        return { success: false, error: 'Notification not found' };
      }

      return { success: true };

    } catch (error) {
      logger.error('Failed to delete notification:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get notifications by group
   */
  async getNotificationsByGroup(userId, groupKey) {
    try {
      const notifications = await InAppNotification.findAll({
        where: {
          userId,
          groupKey,
          isVisible: true
        },
        order: [['createdAt', 'DESC']]
      });

      return {
        success: true,
        notifications: notifications.map(notification => ({
          ...notification.toJSON(),
          timeAgo: notification.getTimeAgo()
        }))
      };

    } catch (error) {
      logger.error('Failed to get notifications by group:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Bulk operations on notifications
   */
  async bulkOperation(userId, operation, notificationIds) {
    try {
      const whereClause = {
        userId,
        id: { [Op.in]: notificationIds }
      };

      let updateData = {};
      let result;

      switch (operation) {
        case 'mark_read':
          updateData = {
            isRead: true,
            readAt: new Date()
          };
          result = await InAppNotification.update(updateData, { where: whereClause });
          break;

        case 'hide':
          updateData = {
            isVisible: false,
            hiddenAt: new Date()
          };
          result = await InAppNotification.update(updateData, { where: whereClause });
          break;

        case 'delete':
          result = await InAppNotification.destroy({ where: whereClause });
          break;

        case 'pin':
          updateData = {
            isPinned: true,
            pinnedAt: new Date()
          };
          result = await InAppNotification.update(updateData, { where: whereClause });
          break;

        case 'unpin':
          updateData = {
            isPinned: false,
            pinnedAt: null
          };
          result = await InAppNotification.update(updateData, { where: whereClause });
          break;

        default:
          return { success: false, error: 'Invalid operation' };
      }

      const affectedCount = Array.isArray(result) ? result[0] : result;

      return {
        success: true,
        operation,
        affectedCount,
        requestedCount: notificationIds.length
      };

    } catch (error) {
      logger.error('Failed to perform bulk operation:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Clean up expired notifications
   */
  async cleanupExpiredNotifications() {
    try {
      const now = new Date();
      
      const deletedCount = await InAppNotification.destroy({
        where: {
          expiresAt: { [Op.lt]: now }
        }
      });

      if (deletedCount > 0) {
        logger.info(`Cleaned up ${deletedCount} expired in-app notifications`);
      }

      return {
        success: true,
        deletedCount
      };

    } catch (error) {
      logger.error('Failed to cleanup expired notifications:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get notification preferences for user
   */
  async getUserPreferences(userId) {
    try {
      // This would typically be stored in a separate UserNotificationPreferences model
      // For now, return default preferences
      const defaultPreferences = {
        userId,
        channels: {
          email: true,
          sms: true,
          whatsapp: true,
          inApp: true
        },
        types: {
          request_submitted: true,
          approval_required: true,
          request_approved: true,
          request_rejected: true,
          request_delegated: true,
          reminder: true,
          deadline_approaching: true,
          overdue: true,
          comment_added: true,
          system_announcement: false
        },
        settings: {
          quietHours: {
            enabled: false,
            start: '22:00',
            end: '08:00'
          },
          groupSimilar: true,
          digestMode: false,
          digestFrequency: 'daily'
        }
      };

      return {
        success: true,
        preferences: defaultPreferences
      };

    } catch (error) {
      logger.error('Failed to get user preferences:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Update notification preferences
   */
  async updateUserPreferences(userId, preferences) {
    try {
      // This would typically update a UserNotificationPreferences model
      // For now, just log the update
      logger.info(`Updated notification preferences for user ${userId}`, preferences);

      return {
        success: true,
        preferences
      };

    } catch (error) {
      logger.error('Failed to update user preferences:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get notification statistics for user
   */
  async getUserNotificationStats(userId, timeframe = '30d') {
    try {
      const timeframeMs = {
        '1d': 24 * 60 * 60 * 1000,
        '7d': 7 * 24 * 60 * 60 * 1000,
        '30d': 30 * 24 * 60 * 60 * 1000
      };

      const since = new Date(Date.now() - (timeframeMs[timeframe] || timeframeMs['30d']));

      const [
        totalNotifications,
        unreadNotifications,
        readNotifications,
        pinnedNotifications,
        hiddenNotifications,
        notificationsByType
      ] = await Promise.all([
        InAppNotification.count({
          where: { userId, createdAt: { [Op.gte]: since } }
        }),
        
        InAppNotification.count({
          where: { userId, isRead: false, createdAt: { [Op.gte]: since } }
        }),
        
        InAppNotification.count({
          where: { userId, isRead: true, createdAt: { [Op.gte]: since } }
        }),
        
        InAppNotification.count({
          where: { userId, isPinned: true, createdAt: { [Op.gte]: since } }
        }),
        
        InAppNotification.count({
          where: { userId, isVisible: false, createdAt: { [Op.gte]: since } }
        }),
        
        InAppNotification.findAll({
          where: { userId, createdAt: { [Op.gte]: since } },
          attributes: [
            'type',
            [InAppNotification.sequelize.fn('COUNT', '*'), 'count']
          ],
          group: ['type'],
          raw: true
        })
      ]);

      const byType = notificationsByType.reduce((acc, item) => {
        acc[item.type] = parseInt(item.count);
        return acc;
      }, {});

      return {
        success: true,
        timeframe,
        stats: {
          total: totalNotifications,
          unread: unreadNotifications,
          read: readNotifications,
          pinned: pinnedNotifications,
          hidden: hiddenNotifications,
          readRate: totalNotifications > 0 ? Math.round((readNotifications / totalNotifications) * 100) : 0,
          byType
        }
      };

    } catch (error) {
      logger.error('Failed to get notification stats:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }
}

module.exports = new InAppNotificationService();