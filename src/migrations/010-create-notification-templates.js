'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('notification_templates', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      key: {
        type: Sequelize.STRING(100),
        allowNull: false,
        unique: true,
      },
      name: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      type: {
        type: Sequelize.STRING(50),
        allowNull: false,
      },
      category: {
        type: Sequelize.STRING(50),
        allowNull: false,
        defaultValue: 'workflow',
      },
      channels: {
        type: Sequelize.TEXT,
        allowNull: false,
        defaultValue: '["in_app"]',
      },
      isActive: {
        type: Sequelize.BOOLEAN,
        defaultValue: true,
        allowNull: false,
      },
      priority: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'normal',
      },
      emailSubject: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },
      emailBody: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      emailBodyText: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      smsBody: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      whatsappBody: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      inAppTitle: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },
      inAppMessage: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      inAppIcon: {
        type: Sequelize.STRING(50),
        allowNull: true,
        defaultValue: 'bell',
      },
      inAppColor: {
        type: Sequelize.STRING(20),
        allowNull: true,
        defaultValue: 'blue',
      },
      inAppActionText: {
        type: Sequelize.STRING(100),
        allowNull: true,
      },
      inAppActionUrl: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },
      variables: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '[]',
      },
      conditions: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '{}',
      },
      scheduling: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '{}',
      },
      createdBy: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      version: {
        type: Sequelize.INTEGER,
        defaultValue: 1,
        allowNull: false,
      },
      metadata: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '{}',
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('GETDATE'),
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('GETDATE'),
      },
    });

    // Add indexes
    await queryInterface.addIndex('notification_templates', ['key'], { unique: true });
    await queryInterface.addIndex('notification_templates', ['type']);
    await queryInterface.addIndex('notification_templates', ['category']);
    await queryInterface.addIndex('notification_templates', ['isActive']);
    await queryInterface.addIndex('notification_templates', ['priority']);
    await queryInterface.addIndex('notification_templates', ['createdBy']);

    // Add constraints
    await queryInterface.addConstraint('notification_templates', {
      fields: ['type'],
      type: 'check',
      where: {
        type: {
          [Sequelize.Op.in]: ['request_submitted', 'approval_required', 'request_approved', 'request_rejected', 
                              'request_delegated', 'request_cancelled', 'request_withdrawn', 'reminder', 
                              'deadline_approaching', 'overdue', 'comment_added', 'system_announcement']
        }
      }
    });

    await queryInterface.addConstraint('notification_templates', {
      fields: ['category'],
      type: 'check',
      where: {
        category: {
          [Sequelize.Op.in]: ['workflow', 'reminder', 'system', 'communication', 'alert']
        }
      }
    });

    await queryInterface.addConstraint('notification_templates', {
      fields: ['priority'],
      type: 'check',
      where: {
        priority: {
          [Sequelize.Op.in]: ['low', 'normal', 'high', 'urgent', 'critical']
        }
      }
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('notification_templates');
  }
};
