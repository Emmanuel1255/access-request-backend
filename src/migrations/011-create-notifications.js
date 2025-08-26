'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('notifications', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      userId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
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
      priority: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'normal',
      },
      title: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      message: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      templateKey: {
        type: Sequelize.STRING(100),
        allowNull: true,
      },
      channels: {
        type: Sequelize.TEXT,
        allowNull: false,
        defaultValue: '["in_app"]',
      },
      deliveryStatus: {
        type: Sequelize.TEXT,
        allowNull: false,
        defaultValue: '{}',
      },
      recipients: {
        type: Sequelize.TEXT,
        allowNull: false,
        defaultValue: '{}',
      },
      relatedEntityType: {
        type: Sequelize.STRING(50),
        allowNull: true,
      },
      relatedEntityId: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      scheduledFor: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      sentAt: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      totalAttempts: {
        type: Sequelize.INTEGER,
        defaultValue: 0,
        allowNull: false,
      },
      maxAttempts: {
        type: Sequelize.INTEGER,
        defaultValue: 3,
        allowNull: false,
      },
      lastAttemptAt: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      errorLog: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '[]',
      },
      metadata: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '{}',
      },
      expiresAt: {
        type: Sequelize.DATE,
        allowNull: true,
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
    await queryInterface.addIndex('notifications', ['userId']);
    await queryInterface.addIndex('notifications', ['type']);
    await queryInterface.addIndex('notifications', ['category']);
    await queryInterface.addIndex('notifications', ['priority']);
    await queryInterface.addIndex('notifications', ['scheduledFor']);
    await queryInterface.addIndex('notifications', ['sentAt']);
    await queryInterface.addIndex('notifications', ['relatedEntityType', 'relatedEntityId']);
    await queryInterface.addIndex('notifications', ['userId', 'sentAt']);
    await queryInterface.addIndex('notifications', ['scheduledFor', 'sentAt']);
    await queryInterface.addIndex('notifications', ['expiresAt']);
    await queryInterface.addIndex('notifications', ['templateKey']);

    // Add constraints
    await queryInterface.addConstraint('notifications', {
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

    await queryInterface.addConstraint('notifications', {
      fields: ['category'],
      type: 'check',
      where: {
        category: {
          [Sequelize.Op.in]: ['workflow', 'reminder', 'system', 'communication', 'alert']
        }
      }
    });

    await queryInterface.addConstraint('notifications', {
      fields: ['priority'],
      type: 'check',
      where: {
        priority: {
          [Sequelize.Op.in]: ['low', 'normal', 'high', 'urgent', 'critical']
        }
      }
    });

    await queryInterface.addConstraint('notifications', {
      fields: ['relatedEntityType'],
      type: 'check',
      where: {
        relatedEntityType: {
          [Sequelize.Op.in]: ['request', 'approval', 'comment', 'user', 'template', 'system', null]
        }
      }
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('notifications');
  }
};
