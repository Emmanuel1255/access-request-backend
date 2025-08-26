'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('request_attachments', {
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
      fileName: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      originalName: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      filePath: {
        type: Sequelize.STRING(500),
        allowNull: false,
      },
      fileSize: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      mimeType: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      uploadedBy: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      uploadedByName: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      attachmentType: {
        type: Sequelize.STRING(50),
        defaultValue: 'document',
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      isPublic: {
        type: Sequelize.BOOLEAN,
        defaultValue: true,
        allowNull: false,
      },
      checksum: {
        type: Sequelize.STRING(64),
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
    await queryInterface.addIndex('request_attachments', ['requestId']);
    await queryInterface.addIndex('request_attachments', ['uploadedBy']);
    await queryInterface.addIndex('request_attachments', ['attachmentType']);
    await queryInterface.addIndex('request_attachments', ['mimeType']);
    await queryInterface.addIndex('request_attachments', ['fileName']);
    await queryInterface.addIndex('request_attachments', ['checksum']);

    // Add constraints
    await queryInterface.addConstraint('request_attachments', {
      fields: ['attachmentType'],
      type: 'check',
      where: {
        attachmentType: {
          [Sequelize.Op.in]: ['document', 'image', 'signature', 'supporting_doc', 'evidence']
        }
      }
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('request_attachments');
  }
};
