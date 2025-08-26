// src/migrations/20240819_notification_tables.js
'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Create notification_templates table first (no dependencies)
    await queryInterface.createTable('notification_templates', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true
      },
      key: {
        type: Sequelize.STRING(100),
        allowNull: false,
        unique: true
      },
      name: {
        type: Sequelize.STRING(255),
        allowNull: false
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      type: {
        type: Sequelize.STRING(50),
        allowNull: false
      },
      category: {
        type: Sequelize.STRING(50),
        allowNull: false,
        defaultValue: 'workflow'
      },
      channels: {
        type: Sequelize.TEXT,
        allowNull: false,
        defaultValue: '["in_app"]'
      },
      isActive: {
        type: Sequelize.BOOLEAN,
        defaultValue: true
      },
      priority: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'normal'
      },
      emailSubject: {
        type: Sequelize.STRING(255),
        allowNull: true
      },
      emailBody: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      emailBodyText: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      smsBody: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      whatsappBody: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      inAppTitle: {
        type: Sequelize.STRING(255),
        allowNull: true
      },
      inAppMessage: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      inAppIcon: {
        type: Sequelize.STRING(50),
        allowNull: true,
        defaultValue: 'bell'
      },
      inAppColor: {
        type: Sequelize.STRING(20),
        allowNull: true,
        defaultValue: 'blue'
      },
      inAppActionText: {
        type: Sequelize.STRING(100),
        allowNull: true
      },
      inAppActionUrl: {
        type: Sequelize.STRING(500),
        allowNull: true
      },
      variables: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '[]'
      },
      conditions: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '{}'
      },
      scheduling: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '{}'
      },
      createdBy: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: 'users',
          key: 'id'
        }
      },
      version: {
        type: Sequelize.INTEGER,
        defaultValue: 1
      },
      metadata: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '{}'
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });

    // Create notifications table
    await queryInterface.createTable('notifications', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true
      },
      userId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id'
        }
      },
      type: {
        type: Sequelize.STRING(50),
        allowNull: false
      },
      category: {
        type: Sequelize.STRING(50),
        allowNull: false,
        defaultValue: 'workflow'
      },
      priority: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'normal'
      },
      title: {
        type: Sequelize.STRING(255),
        allowNull: false
      },
      message: {
        type: Sequelize.TEXT,
        allowNull: false
      },
      templateKey: {
        type: Sequelize.STRING(100),
        allowNull: true
      },
      channels: {
        type: Sequelize.TEXT,
        allowNull: false,
        defaultValue: '["in_app"]'
      },
      deliveryStatus: {
        type: Sequelize.TEXT,
        allowNull: false,
        defaultValue: '{}'
      },
      recipients: {
        type: Sequelize.TEXT,
        allowNull: false,
        defaultValue: '{}'
      },
      relatedEntityType: {
        type: Sequelize.STRING(50),
        allowNull: true
      },
      relatedEntityId: {
        type: Sequelize.INTEGER,
        allowNull: true
      },
      scheduledFor: {
        type: Sequelize.DATE,
        allowNull: true
      },
      sentAt: {
        type: Sequelize.DATE,
        allowNull: true
      },
      totalAttempts: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      maxAttempts: {
        type: Sequelize.INTEGER,
        defaultValue: 3
      },
      lastAttemptAt: {
        type: Sequelize.DATE,
        allowNull: true
      },
      errorLog: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '[]'
      },
      metadata: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '{}'
      },
      expiresAt: {
        type: Sequelize.DATE,
        allowNull: true
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });

    // Create in_app_notifications table
    await queryInterface.createTable('in_app_notifications', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true
      },
      notificationId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'notifications',
          key: 'id'
        }
      },
      userId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id'
        }
      },
      title: {
        type: Sequelize.STRING(255),
        allowNull: false
      },
      message: {
        type: Sequelize.TEXT,
        allowNull: false
      },
      type: {
        type: Sequelize.STRING(50),
        allowNull: false
      },
      icon: {
        type: Sequelize.STRING(50),
        allowNull: true,
        defaultValue: 'bell'
      },
      color: {
        type: Sequelize.STRING(20),
        allowNull: true,
        defaultValue: 'blue'
      },
      actionUrl: {
        type: Sequelize.STRING(500),
        allowNull: true
      },
      actionText: {
        type: Sequelize.STRING(100),
        allowNull: true
      },
      actionData: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '{}'
      },
      isRead: {
        type: Sequelize.BOOLEAN,
        defaultValue: false
      },
      readAt: {
        type: Sequelize.DATE,
        allowNull: true
      },
      isVisible: {
        type: Sequelize.BOOLEAN,
        defaultValue: true
      },
      hiddenAt: {
        type: Sequelize.DATE,
        allowNull: true
      },
      isPinned: {
        type: Sequelize.BOOLEAN,
        defaultValue: false
      },
      pinnedAt: {
        type: Sequelize.DATE,
        allowNull: true
      },
      groupKey: {
        type: Sequelize.STRING(100),
        allowNull: true
      },
      relatedEntityType: {
        type: Sequelize.STRING(50),
        allowNull: true
      },
      relatedEntityId: {
        type: Sequelize.INTEGER,
        allowNull: true
      },
      expiresAt: {
        type: Sequelize.DATE,
        allowNull: true
      },
      metadata: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '{}'
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });

    // Add indexes
    await queryInterface.addIndex('notification_templates', ['key'], { unique: true });
    await queryInterface.addIndex('notification_templates', ['type']);
    await queryInterface.addIndex('notification_templates', ['isActive']);
    await queryInterface.addIndex('notification_templates', ['category']);
    
    await queryInterface.addIndex('notifications', ['userId']);
    await queryInterface.addIndex('notifications', ['type']);
    await queryInterface.addIndex('notifications', ['category']);
    await queryInterface.addIndex('notifications', ['priority']);
    await queryInterface.addIndex('notifications', ['scheduledFor']);
    await queryInterface.addIndex('notifications', ['sentAt']);
    await queryInterface.addIndex('notifications', ['relatedEntityType', 'relatedEntityId']);
    await queryInterface.addIndex('notifications', ['templateKey']);
    await queryInterface.addIndex('notifications', ['expiresAt']);
    
    await queryInterface.addIndex('in_app_notifications', ['userId']);
    await queryInterface.addIndex('in_app_notifications', ['notificationId']);
    await queryInterface.addIndex('in_app_notifications', ['type']);
    await queryInterface.addIndex('in_app_notifications', ['isRead']);
    await queryInterface.addIndex('in_app_notifications', ['isVisible']);
    await queryInterface.addIndex('in_app_notifications', ['isPinned']);
    await queryInterface.addIndex('in_app_notifications', ['groupKey']);
    await queryInterface.addIndex('in_app_notifications', ['relatedEntityType', 'relatedEntityId']);
    await queryInterface.addIndex('in_app_notifications', ['expiresAt']);
  },

  down: async (queryInterface, Sequelize) => {
    // Drop tables in reverse order of creation
    await queryInterface.dropTable('in_app_notifications');
    await queryInterface.dropTable('notifications');
    await queryInterface.dropTable('notification_templates');
  }
};