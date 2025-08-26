// src/models/NotificationTemplate.js
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const NotificationTemplate = sequelize.define('NotificationTemplate', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    key: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
      validate: {
        notEmpty: true,
        is: /^[a-z_]+$/i, // Only letters and underscores
      },
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false,
      validate: {
        notEmpty: true,
      },
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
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
    channels: {
      type: DataTypes.TEXT, // JSON array of supported channels
      allowNull: false,
      defaultValue: '["in_app"]',
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },
    priority: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'normal',
      validate: {
        isIn: [['low', 'normal', 'high', 'urgent', 'critical']],
      },
    },
    // Email template content
    emailSubject: {
      type: DataTypes.STRING(255),
      allowNull: true
    },
    emailBody: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    emailBodyText: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    // SMS template content
    smsBody: {
      type: DataTypes.TEXT,
      allowNull: true,
      validate: {
        len: [0, 160], // SMS character limit
      }
    },
    // WhatsApp template content
    whatsappBody: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    // In-app notification content
    inAppTitle: {
      type: DataTypes.STRING(255),
      allowNull: true
    },
    inAppMessage: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    inAppIcon: {
      type: DataTypes.STRING(50),
      allowNull: true,
      defaultValue: 'bell',
    },
    inAppColor: {
      type: DataTypes.STRING(20),
      allowNull: true,
      defaultValue: 'blue',
    },
    inAppActionText: {
      type: DataTypes.STRING(100),
      allowNull: true
    },
    inAppActionUrl: {
      type: DataTypes.STRING(500),
      allowNull: true
    },
    // Template variables and configuration
    variables: {
      type: DataTypes.TEXT, // JSON array of available variables
      allowNull: true,
      defaultValue: '[]'
    },
    conditions: {
      type: DataTypes.TEXT, // JSON object for conditional logic
      allowNull: true,
      defaultValue: '{}'
    },
    scheduling: {
      type: DataTypes.TEXT, // JSON object for scheduling rules
      allowNull: true,
      defaultValue: '{}'
    },
    createdBy: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    version: {
      type: DataTypes.INTEGER,
      defaultValue: 1,
    },
    metadata: {
      type: DataTypes.TEXT, // JSON for additional configuration
      allowNull: true,
      defaultValue: '{}',
    },
  }, {
    tableName: 'notification_templates',
    indexes: [
      { fields: ['key'], unique: true },
      { fields: ['type'] },
      { fields: ['category'] },
      { fields: ['isActive'] },
      { fields: ['priority'] },
      { fields: ['createdBy'] },
    ],
  });

  // Instance methods
  NotificationTemplate.prototype.getChannels = function() {
    try {
      return JSON.parse(this.channels || '[]');
    } catch (error) {
      return [];
    }
  };

  NotificationTemplate.prototype.setChannels = function(channelList) {
    this.channels = JSON.stringify(channelList);
  };

  NotificationTemplate.prototype.getVariables = function() {
    try {
      return JSON.parse(this.variables || '[]');
    } catch (error) {
      return [];
    }
  };

  NotificationTemplate.prototype.setVariables = function(variableList) {
    this.variables = JSON.stringify(variableList);
  };

  NotificationTemplate.prototype.getConditions = function() {
    try {
      return JSON.parse(this.conditions || '{}');
    } catch (error) {
      return {};
    }
  };

  NotificationTemplate.prototype.setConditions = function(conditionData) {
    this.conditions = JSON.stringify(conditionData);
  };

  NotificationTemplate.prototype.getScheduling = function() {
    try {
      return JSON.parse(this.scheduling || '{}');
    } catch (error) {
      return {};
    }
  };

  NotificationTemplate.prototype.setScheduling = function(schedulingData) {
    this.scheduling = JSON.stringify(schedulingData);
  };

  NotificationTemplate.prototype.getMetadata = function() {
    try {
      return JSON.parse(this.metadata || '{}');
    } catch (error) {
      return {};
    }
  };

  NotificationTemplate.prototype.setMetadata = function(data) {
    this.metadata = JSON.stringify(data);
  };

  NotificationTemplate.prototype.renderContent = function(channel, variables = {}) {
    const templates = {
      email: {
        subject: this.emailSubject,
        body: this.emailBody,
        bodyText: this.emailBodyText
      },
      sms: {
        body: this.smsBody
      },
      whatsapp: {
        body: this.whatsappBody
      },
      in_app: {
        title: this.inAppTitle,
        message: this.inAppMessage,
        actionText: this.inAppActionText,
        actionUrl: this.inAppActionUrl
      }
    };

    const template = templates[channel];
    if (!template) {
      throw new Error(`Unsupported channel: ${channel}`);
    }

    // Replace variables in template content
    const rendered = {};
    Object.keys(template).forEach(key => {
      if (template[key]) {
        rendered[key] = this.replaceVariables(template[key], variables);
      }
    });

    return rendered;
  };

  NotificationTemplate.prototype.replaceVariables = function(template, variables) {
    if (!template) return template;
    
    return template.replace(/\{\{(\w+)\}\}/g, (match, variable) => {
      return variables[variable] !== undefined ? variables[variable] : match;
    });
  };

  NotificationTemplate.prototype.validateVariables = function(variables) {
    const requiredVars = this.getVariables().filter(v => v.required);
    const missing = requiredVars.filter(v => 
      variables[v.name] === undefined || variables[v.name] === null
    );
    
    return {
      valid: missing.length === 0,
      missing: missing.map(v => v.name),
      provided: Object.keys(variables)
    };
  };

  NotificationTemplate.prototype.supportsChannel = function(channel) {
    return this.getChannels().includes(channel);
  };

  return NotificationTemplate;
};