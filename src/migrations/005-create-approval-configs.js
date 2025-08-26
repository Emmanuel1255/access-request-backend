'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('approval_configs', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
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
        onDelete: 'CASCADE',
      },
      approverMode: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'sequential',
      },
      approvers: {
        type: Sequelize.TEXT,
        allowNull: false,
        defaultValue: '[]',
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
    await queryInterface.addIndex('approval_configs', ['templateId']);
    await queryInterface.addIndex('approval_configs', ['approverMode']);

    // Add constraints
    await queryInterface.addConstraint('approval_configs', {
      fields: ['approverMode'],
      type: 'check',
      where: {
        approverMode: {
          [Sequelize.Op.in]: ['sequential', 'parallel']
        }
      }
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('approval_configs');
  }
};
