// migrations/013-create-access-logs.js
'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('access_logs', {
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
      accessCode: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      accessType: {
        type: Sequelize.STRING(50),
        allowNull: false,
      },
      accessPoint: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      accessResult: {
        type: Sequelize.STRING(20),
        allowNull: false,
      },
      accessMethod: {
        type: Sequelize.STRING(50),
        allowNull: false,
        defaultValue: 'qr_scan',
      },
      ipAddress: {
        type: Sequelize.STRING(45),
        allowNull: true,
      },
      userAgent: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },
      guardId: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      guardName: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },
      facilityId: {
        type: Sequelize.STRING(50),
        allowNull: true,
      },
      gateId: {
        type: Sequelize.STRING(50),
        allowNull: true,
      },
      accessDuration: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      entryTime: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('GETDATE'),
      },
      exitTime: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      denialReason: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },
      notes: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      metadata: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '{}',
      },
      deviceInfo: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '{}',
      },
      location: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '{}',
      },
      accessFlags: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '[]',
      },
      isActive: {
        type: Sequelize.BOOLEAN,
        defaultValue: true,
        allowNull: false,
      },
      sessionId: {
        type: Sequelize.STRING(100),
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
    await queryInterface.addIndex('access_logs', ['requestId']);
    await queryInterface.addIndex('access_logs', ['userId']);
    await queryInterface.addIndex('access_logs', ['accessCode']);
    await queryInterface.addIndex('access_logs', ['accessType']);
    await queryInterface.addIndex('access_logs', ['accessResult']);
    await queryInterface.addIndex('access_logs', ['accessPoint']);
    await queryInterface.addIndex('access_logs', ['guardId']);
    await queryInterface.addIndex('access_logs', ['facilityId']);
    await queryInterface.addIndex('access_logs', ['gateId']);
    await queryInterface.addIndex('access_logs', ['entryTime']);
    await queryInterface.addIndex('access_logs', ['exitTime']);
    await queryInterface.addIndex('access_logs', ['isActive']);
    await queryInterface.addIndex('access_logs', ['sessionId']);
    await queryInterface.addIndex('access_logs', ['entryTime', 'accessResult']);
    await queryInterface.addIndex('access_logs', ['userId', 'entryTime']);
    await queryInterface.addIndex('access_logs', ['accessPoint', 'entryTime']);

    // Add constraints
    await queryInterface.addConstraint('access_logs', {
      fields: ['accessType'],
      type: 'check',
      where: {
        accessType: {
          [Sequelize.Op.in]: ['physical_entry', 'system_access', 'facility_access', 'gate_access', 'building_access']
        }
      }
    });

    await queryInterface.addConstraint('access_logs', {
      fields: ['accessResult'],
      type: 'check',
      where: {
        accessResult: {
          [Sequelize.Op.in]: ['granted', 'denied', 'expired', 'invalid', 'revoked']
        }
      }
    });

    await queryInterface.addConstraint('access_logs', {
      fields: ['accessMethod'],
      type: 'check',
      where: {
        accessMethod: {
          [Sequelize.Op.in]: ['qr_scan', 'manual_entry', 'card_scan', 'biometric', 'api_call']
        }
      }
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('access_logs');
  }
};