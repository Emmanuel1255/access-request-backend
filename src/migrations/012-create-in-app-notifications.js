'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('in_app_notifications', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      notificationId: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      userId: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      title: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      message: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      type: {
        type: Sequelize.STRING(50),
        allowNull: false,
      },
      icon: {
        type: Sequelize.STRING(50),
        allowNull: true,
        defaultValue: 'bell',
      },
      color: {
        type: Sequelize.STRING(20),
        allowNull: true,
        defaultValue: 'blue',
      },
      actionUrl: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },
      actionText: {
        type: Sequelize.STRING(100),
        allowNull: true,
      },
      actionData: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '{}',
      },
      isRead: {
        type: Sequelize.BOOLEAN,
        defaultValue: false,
        allowNull: false,
      },
      readAt: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      isVisible: {
        type: Sequelize.BOOLEAN,
        defaultValue: true,
        allowNull: false,
      },
      hiddenAt: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      isPinned: {
        type: Sequelize.BOOLEAN,
        defaultValue: false,
        allowNull: false,
      },
      pinnedAt: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      groupKey: {
        type: Sequelize.STRING(100),
        allowNull: true,
      },
      relatedEntityType: {
        type: Sequelize.STRING(50),
        allowNull: true,
      },
      relatedEntityId: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      expiresAt: {
        type: Sequelize.DATE,
        allowNull: true,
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
    await queryInterface.addIndex('in_app_notifications', ['userId']);
    await queryInterface.addIndex('in_app_notifications', ['notificationId']);
    await queryInterface.addIndex('in_app_notifications', ['type']);
    await queryInterface.addIndex('in_app_notifications', ['isRead']);
    await queryInterface.addIndex('in_app_notifications', ['isVisible']);
    await queryInterface.addIndex('in_app_notifications', ['isPinned']);
    await queryInterface.addIndex('in_app_notifications', ['groupKey']);
    await queryInterface.addIndex('in_app_notifications', ['relatedEntityType', 'relatedEntityId']);
    await queryInterface.addIndex('in_app_notifications', ['userId', 'isRead', 'createdAt']);
    await queryInterface.addIndex('in_app_notifications', ['userId', 'isVisible', 'createdAt']);
    await queryInterface.addIndex('in_app_notifications', ['expiresAt']);

    // Add constraints
    await queryInterface.addConstraint('in_app_notifications', {
      fields: ['type'],
      type: 'check',
      where: {
        type: {
          [Sequelize.Op.in]: ['info', 'success', 'warning', 'error', 'approval_required', 'reminder']
        }
      }
    });

    await queryInterface.addConstraint('in_app_notifications', {
      fields: ['color'],
      type: 'check',
      where: {
        color: {
          [Sequelize.Op.in]: ['blue', 'green', 'yellow', 'red', 'purple', 'gray', 'indigo']
        }
      }
    });

    await queryInterface.addConstraint('in_app_notifications', {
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
    await queryInterface.dropTable('in_app_notifications');
  }
};
