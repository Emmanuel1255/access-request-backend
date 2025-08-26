// src/models/Notification.js (FIXED)
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Notification = sequelize.define('Notification', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    type: {
      type: DataTypes.STRING(50),
      allowNull: false,
      validate: {
        isIn: [['request_submitted', 'approval_required', 'request_approved', 'request_rejected', 
               'request_delegated', 'request_cancelled', 'request_withdrawn', 'reminder', 
               'deadline_approaching', 'overdue', 'comment_added', 'system_announcement']],
      },
    },
    category: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'workflow',
      validate: {
        isIn: [['workflow', 'reminder', 'system', 'communication', 'alert']],
      },
    },
    priority: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'normal',
      validate: {
        isIn: [['low', 'normal', 'high', 'urgent', 'critical']],
      },
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
      validate: {
        notEmpty: true,
        len: [1, 255],
      },
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: false,
      validate: {
        notEmpty: true,
        len: [1, 2000],
      },
    },
    templateKey: {
      type: DataTypes.STRING(100),
      allowNull: true
    },
    channels: {
      type: DataTypes.TEXT, // JSON array of channels: ['email', 'sms', 'whatsapp', 'in_app']
      allowNull: false,
      defaultValue: '["in_app"]',
      validate: {
        isValidJSON(value) {
          try {
            const channels = JSON.parse(value);
            if (!Array.isArray(channels)) {
              throw new Error('Channels must be an array');
            }
            const validChannels = ['email', 'sms', 'whatsapp', 'in_app'];
            const invalidChannels = channels.filter(ch => !validChannels.includes(ch));
            if (invalidChannels.length > 0) {
              throw new Error(`Invalid channels: ${invalidChannels.join(', ')}`);
            }
          } catch (error) {
            throw new Error('Invalid JSON format for channels');
          }
        },
      },
    },
    deliveryStatus: {
      type: DataTypes.TEXT, // JSON object with status for each channel
      allowNull: false,
      defaultValue: '{}',
      validate: {
        isValidJSON(value) {
          try {
            JSON.parse(value);
          } catch (error) {
            throw new Error('Invalid JSON format for delivery status');
          }
        },
      },
    },
    recipients: {
      type: DataTypes.TEXT, // JSON object with recipient info for each channel
      allowNull: false,
      defaultValue: '{}',
      validate: {
        isValidJSON(value) {
          try {
            JSON.parse(value);
          } catch (error) {
            throw new Error('Invalid JSON format for recipients');
          }
        },
      },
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
    scheduledFor: {
      type: DataTypes.DATE,
      allowNull: true
    },
    sentAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    totalAttempts: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    maxAttempts: {
      type: DataTypes.INTEGER,
      defaultValue: 3,
    },
    lastAttemptAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    errorLog: {
      type: DataTypes.TEXT, // JSON array of error messages
      allowNull: true,
      defaultValue: '[]',
    },
    metadata: {
      type: DataTypes.TEXT, // JSON for additional notification data
      allowNull: true,
      defaultValue: '{}',
    },
    expiresAt: {
      type: DataTypes.DATE,
      allowNull: true
    },
  }, {
    tableName: 'notifications',
    indexes: [
      { fields: ['userId'] },
      { fields: ['type'] },
      { fields: ['category'] },
      { fields: ['priority'] },
      { fields: ['scheduledFor'] },
      { fields: ['sentAt'] },
      { fields: ['relatedEntityType', 'relatedEntityId'] },
      { fields: ['userId', 'sentAt'] }, // Composite index for user notifications
      { fields: ['scheduledFor', 'sentAt'] }, // For scheduled notification processing
      { fields: ['expiresAt'] }, // For cleanup
      { fields: ['templateKey'] }, // For template lookup
    ],
    hooks: {
      beforeSave: (notification) => {
        // Set expiration date if not set
        if (!notification.expiresAt) {
          const expiryDays = {
            'low': 30,
            'normal': 14,
            'high': 7,
            'urgent': 3,
            'critical': 1
          };
          const days = expiryDays[notification.priority] || 14;
          notification.expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
        }
      },
    },
  });

  // Instance methods
  Notification.prototype.getChannels = function() {
    try {
      return JSON.parse(this.channels || '[]');
    } catch (error) {
      return [];
    }
  };

  Notification.prototype.setChannels = function(channelList) {
    this.channels = JSON.stringify(channelList);
  };

  Notification.prototype.getDeliveryStatus = function() {
    try {
      return JSON.parse(this.deliveryStatus || '{}');
    } catch (error) {
      return {};
    }
  };

  Notification.prototype.setDeliveryStatus = function(status) {
    this.deliveryStatus = JSON.stringify(status);
  };

  Notification.prototype.updateChannelStatus = function(channel, status, error = null) {
    const deliveryStatus = this.getDeliveryStatus();
    deliveryStatus[channel] = {
      status, // 'pending', 'sent', 'failed', 'delivered'
      timestamp: new Date().toISOString(),
      error: error
    };
    this.setDeliveryStatus(deliveryStatus);
  };

  Notification.prototype.getRecipients = function() {
    try {
      return JSON.parse(this.recipients || '{}');
    } catch (error) {
      return {};
    }
  };

  Notification.prototype.setRecipients = function(recipientData) {
    this.recipients = JSON.stringify(recipientData);
  };

  Notification.prototype.getMetadata = function() {
    try {
      return JSON.parse(this.metadata || '{}');
    } catch (error) {
      return {};
    }
  };

  Notification.prototype.setMetadata = function(data) {
    this.metadata = JSON.stringify(data);
  };

  Notification.prototype.getErrorLog = function() {
    try {
      return JSON.parse(this.errorLog || '[]');
    } catch (error) {
      return [];
    }
  };

  Notification.prototype.addError = function(channel, error) {
    const errors = this.getErrorLog();
    errors.push({
      channel,
      error: error.message || error,
      timestamp: new Date().toISOString(),
      attempt: this.totalAttempts + 1
    });
    this.errorLog = JSON.stringify(errors);
  };

  Notification.prototype.isScheduled = function() {
    return this.scheduledFor && new Date(this.scheduledFor) > new Date();
  };

  Notification.prototype.isSent = function() {
    return this.sentAt !== null;
  };

  Notification.prototype.isExpired = function() {
    return this.expiresAt && new Date() > new Date(this.expiresAt);
  };

  Notification.prototype.hasFailedChannel = function() {
    const status = this.getDeliveryStatus();
    return Object.values(status).some(channelStatus => channelStatus.status === 'failed');
  };

  Notification.prototype.allChannelsDelivered = function() {
    const status = this.getDeliveryStatus();
    const channels = this.getChannels();
    return channels.every(channel => 
      status[channel] && ['sent', 'delivered'].includes(status[channel].status)
    );
  };

  Notification.prototype.canRetry = function() {
    return this.totalAttempts < this.maxAttempts && !this.isExpired();
  };

  return Notification;
};