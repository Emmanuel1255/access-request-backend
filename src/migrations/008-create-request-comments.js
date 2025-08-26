'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('request_comments', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      requestId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'requests',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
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
      userName: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      userRole: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      comment: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      commentType: {
        type: Sequelize.STRING(50),
        defaultValue: 'general',
        allowNull: false,
      },
      isInternal: {
        type: Sequelize.BOOLEAN,
        defaultValue: false,
        allowNull: false,
      },
      attachments: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '[]',
      },
      parentCommentId: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      isEdited: {
        type: Sequelize.BOOLEAN,
        defaultValue: false,
        allowNull: false,
      },
      editedAt: {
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
    await queryInterface.addIndex('request_comments', ['requestId']);
    await queryInterface.addIndex('request_comments', ['userId']);
    await queryInterface.addIndex('request_comments', ['commentType']);
    await queryInterface.addIndex('request_comments', ['isInternal']);
    await queryInterface.addIndex('request_comments', ['parentCommentId']);
    await queryInterface.addIndex('request_comments', ['requestId', 'createdAt']);

    // Add constraints
    await queryInterface.addConstraint('request_comments', {
      fields: ['commentType'],
      type: 'check',
      where: {
        commentType: {
          [Sequelize.Op.in]: ['general', 'approval', 'rejection', 'clarification', 'system', 'escalation']
        }
      }
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('request_comments');
  }
};
