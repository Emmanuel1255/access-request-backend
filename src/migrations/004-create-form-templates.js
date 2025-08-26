'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('form_templates', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      templateName: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      category: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      formSchema: {
        type: Sequelize.TEXT,
        allowNull: false,
        defaultValue: '{"fields":[]}',
      },
      isActive: {
        type: Sequelize.BOOLEAN,
        defaultValue: true,
        allowNull: false,
      },
      isDefault: {
        type: Sequelize.BOOLEAN,
        defaultValue: false,
        allowNull: false,
      },
      version: {
        type: Sequelize.INTEGER,
        defaultValue: 1,
        allowNull: false,
      },
      createdBy: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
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
    await queryInterface.addIndex('form_templates', ['templateName']);
    await queryInterface.addIndex('form_templates', ['category']);
    await queryInterface.addIndex('form_templates', ['isActive']);
    await queryInterface.addIndex('form_templates', ['isDefault']);
    await queryInterface.addIndex('form_templates', ['createdBy']);

    // Add foreign key constraint
    await queryInterface.addConstraint('form_templates', {
      fields: ['category'],
      type: 'foreign key',
      name: 'fk_form_templates_category',
      references: {
        table: 'template_categories',
        field: 'name',
      },
      onUpdate: 'CASCADE',
      onDelete: 'NO ACTION',
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('form_templates');
  }
};
