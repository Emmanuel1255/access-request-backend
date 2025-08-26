'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('otp_codes', {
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
      code: {
        type: Sequelize.STRING(10),
        allowNull: false,
      },
      type: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'login',
      },
      contactInfo: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      isUsed: {
        type: Sequelize.BOOLEAN,
        defaultValue: false,
        allowNull: false,
      },
      attempts: {
        type: Sequelize.INTEGER,
        defaultValue: 0,
        allowNull: false,
      },
      expiresAt: {
        type: Sequelize.DATE,
        allowNull: false,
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
    await queryInterface.addIndex('otp_codes', ['userId']);
    await queryInterface.addIndex('otp_codes', ['code']);
    await queryInterface.addIndex('otp_codes', ['type']);
    await queryInterface.addIndex('otp_codes', ['isUsed']);
    await queryInterface.addIndex('otp_codes', ['expiresAt']);

    // Add constraints
    await queryInterface.addConstraint('otp_codes', {
      fields: ['type'],
      type: 'check',
      where: {
        type: {
          [Sequelize.Op.in]: ['login', 'reset', 'verification']
        }
      }
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('otp_codes');
  }
};
