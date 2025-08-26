'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Check if template categories already exist
    const existingCategories = await queryInterface.sequelize.query(
      'SELECT COUNT(*) as count FROM template_categories WHERE id IN (1, 2, 3, 4, 5)',
      { type: Sequelize.QueryTypes.SELECT }
    );
    
    if (existingCategories[0].count > 0) {
      console.log('Template categories already exist, skipping template categories seeder');
      return;
    }

    await queryInterface.bulkInsert('template_categories', [
      {
        id: 1,
        name: 'HR',
        description: 'Human Resources related requests',
        color: '#3B82F6',
        isActive: true,
        sortOrder: 1,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 2,
        name: 'IT',
        description: 'Information Technology requests',
        color: '#10B981',
        isActive: true,
        sortOrder: 2,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 3,
        name: 'Finance',
        description: 'Financial and procurement requests',
        color: '#F59E0B',
        isActive: true,
        sortOrder: 3,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 4,
        name: 'Operations',
        description: 'Operational and maintenance requests',
        color: '#EF4444',
        isActive: true,
        sortOrder: 4,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 5,
        name: 'Access',
        description: 'Physical and system access requests',
        color: '#8B5CF6',
        isActive: true,
        sortOrder: 5,
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ]);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.bulkDelete('template_categories', null, {});
  }
};
