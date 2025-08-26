'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('requests', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      requestNumber: {
        type: Sequelize.STRING(50),
        allowNull: false,
        unique: true,
      },
      title: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      templateId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'form_templates',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'NO ACTION',
      },
      requesterId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'NO ACTION',
      },
      status: {
        type: Sequelize.STRING(50),
        allowNull: false,
        defaultValue: 'draft',
      },
      priority: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'normal',
      },
      formData: {
        type: Sequelize.TEXT,
        allowNull: false,
        defaultValue: '{}',
      },
      currentApprovalLevel: {
        type: Sequelize.INTEGER,
        defaultValue: 0,
      },
      totalApprovalLevels: {
        type: Sequelize.INTEGER,
        defaultValue: 0,
      },
      assignedTo: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      dueDate: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      estimatedApprovalTime: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      actualApprovalTime: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      submittedAt: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      completedAt: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      cancelledAt: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      cancellationReason: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      attachments: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '[]',
      },
      tags: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '[]',
      },
      metadata: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '{}',
      },
      qrCodeData: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: null,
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
    await queryInterface.addIndex('requests', ['requestNumber']);
    await queryInterface.addIndex('requests', ['templateId']);
    await queryInterface.addIndex('requests', ['requesterId']);
    await queryInterface.addIndex('requests', ['status']);
    await queryInterface.addIndex('requests', ['priority']);
    await queryInterface.addIndex('requests', ['assignedTo']);
    await queryInterface.addIndex('requests', ['submittedAt']);
    await queryInterface.addIndex('requests', ['dueDate']);
    await queryInterface.addIndex('requests', ['currentApprovalLevel']);
    await queryInterface.addIndex('requests', ['status', 'priority']);
    await queryInterface.addIndex('requests', ['requesterId', 'status']);

    // Add constraints
    await queryInterface.addConstraint('requests', {
      fields: ['status'],
      type: 'check',
      where: {
        status: {
          [Sequelize.Op.in]: ['draft', 'pending', 'in_review', 'approved', 'rejected', 'cancelled', 'withdrawn']
        }
      }
    });

    await queryInterface.addConstraint('requests', {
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
    await queryInterface.dropTable('requests');
  }
};
