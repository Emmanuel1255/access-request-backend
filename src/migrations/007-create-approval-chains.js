'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('approval_chains', {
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
      approverId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      approvalOrder: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      status: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'pending',
      },
      approverName: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      approverRole: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      approverEmail: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      comments: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      signatureData: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      signatureApplied: {
        type: Sequelize.BOOLEAN,
        defaultValue: false,
        allowNull: false,
      },
      actionDate: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      delegatedTo: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      delegationReason: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      isParallel: {
        type: Sequelize.BOOLEAN,
        defaultValue: false,
        allowNull: false,
      },
      estimatedDuration: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      actualDuration: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      remindersSent: {
        type: Sequelize.INTEGER,
        defaultValue: 0,
        allowNull: false,
      },
      lastReminderAt: {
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
    await queryInterface.addIndex('approval_chains', ['requestId']);
    await queryInterface.addIndex('approval_chains', ['approverId']);
    await queryInterface.addIndex('approval_chains', ['status']);
    await queryInterface.addIndex('approval_chains', ['approvalOrder']);
    await queryInterface.addIndex('approval_chains', ['actionDate']);
    await queryInterface.addIndex('approval_chains', ['delegatedTo']);
    await queryInterface.addIndex('approval_chains', ['requestId', 'approvalOrder']);
    await queryInterface.addIndex('approval_chains', ['approverId', 'status']);

    // Add constraints
    await queryInterface.addConstraint('approval_chains', {
      fields: ['status'],
      type: 'check',
      where: {
        status: {
          [Sequelize.Op.in]: ['pending', 'approved', 'rejected', 'skipped', 'delegated']
        }
      }
    });

    await queryInterface.addConstraint('approval_chains', {
      fields: ['approvalOrder'],
      type: 'check',
      where: {
        approvalOrder: {
          [Sequelize.Op.gte]: 1
        }
      }
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('approval_chains');
  }
};
