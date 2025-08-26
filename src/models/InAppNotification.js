// src/models/InAppNotification.js
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const InAppNotification = sequelize.define('InAppNotification', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    notificationId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'notifications',
        key: 'id',
      },
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    type: {
      type: DataTypes.STRING(50),
      allowNull: false,
      validate: {
        isIn: [['info', 'success', 'warning', 'error', 'approval_required', 'reminder']],
      },
    },
    icon: {
      type: DataTypes.STRING(50),
      allowNull: true,
      defaultValue: 'bell',
    },
    color: {
      type: DataTypes.STRING(20),
      allowNull: true,
      defaultValue: 'blue',
      validate: {
        isIn: [['blue', 'green', 'yellow', 'red', 'purple', 'gray', 'indigo']],
      },
    },
    actionUrl: {
      type: DataTypes.STRING(500),
      allowNull: true
    },
    actionText: {
      type: DataTypes.STRING(100),
      allowNull: true
    },
    actionData: {
      type: DataTypes.TEXT, // JSON for action-specific data
      allowNull: true,
      defaultValue: '{}',
    },
    isRead: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    readAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    isVisible: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },
    hiddenAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    isPinned: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    pinnedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    groupKey: {
      type: DataTypes.STRING(100),
      allowNull: true
    },
    relatedEntityType: {
      type: DataTypes.STRING(50),
      allowNull: true,
      validate: {
        isIn: [['request', 'approval', 'comment', 'user', 'template', 'system']],
      },
    },
    relatedEntityId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    expiresAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    metadata: {
      type: DataTypes.TEXT, // JSON for additional data
      allowNull: true,
      defaultValue: '{}',
    },
  }, {
    tableName: 'in_app_notifications',
    indexes: [
      { fields: ['userId'] },
      { fields: ['notificationId'] },
      { fields: ['type'] },
      { fields: ['isRead'] },
      { fields: ['isVisible'] },
      { fields: ['isPinned'] },
      { fields: ['groupKey'] },
      { fields: ['relatedEntityType', 'relatedEntityId'] },
      { fields: ['userId', 'isRead', 'createdAt'] }, // For unread count queries
      { fields: ['userId', 'isVisible', 'createdAt'] }, // For notification list
      { fields: ['expiresAt'] }, // For cleanup
    ],
    hooks: {
      beforeSave: (notification) => {
        // Set expiration if not set (30 days default)
        if (!notification.expiresAt) {
          notification.expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        }
      },
    },
  });

  // Instance methods
  InAppNotification.prototype.getActionData = function() {
    try {
      return JSON.parse(this.actionData || '{}');
    } catch (error) {
      return {};
    }
  };

  InAppNotification.prototype.setActionData = function(data) {
    this.actionData = JSON.stringify(data);
  };

  InAppNotification.prototype.getMetadata = function() {
    try {
      return JSON.parse(this.metadata || '{}');
    } catch (error) {
      return {};
    }
  };

  InAppNotification.prototype.setMetadata = function(data) {
    this.metadata = JSON.stringify(data);
  };

  InAppNotification.prototype.markAsRead = async function() {
    if (!this.isRead) {
      this.isRead = true;
      this.readAt = new Date();
      await this.save();
    }
  };

  InAppNotification.prototype.hide = async function() {
    if (this.isVisible) {
      this.isVisible = false;
      this.hiddenAt = new Date();
      await this.save();
    }
  };

  InAppNotification.prototype.pin = async function() {
    if (!this.isPinned) {
      this.isPinned = true;
      this.pinnedAt = new Date();
      await this.save();
    }
  };

  InAppNotification.prototype.unpin = async function() {
    if (this.isPinned) {
      this.isPinned = false;
      this.pinnedAt = null;
      await this.save();
    }
  };

  InAppNotification.prototype.isExpired = function() {
    return this.expiresAt && new Date() > new Date(this.expiresAt);
  };

  InAppNotification.prototype.getTimeAgo = function() {
    const now = new Date();
    const created = new Date(this.createdAt);
    const diffMs = now - created;
    
    const diffSeconds = Math.floor(diffMs / 1000);
    const diffMinutes = Math.floor(diffSeconds / 60);
    const diffHours = Math.floor(diffMinutes / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffDays > 0) {
      return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
    } else if (diffHours > 0) {
      return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
    } else if (diffMinutes > 0) {
      return `${diffMinutes} minute${diffMinutes === 1 ? '' : 's'} ago`;
    } else {
      return 'Just now';
    }
  };

  return InAppNotification;
};