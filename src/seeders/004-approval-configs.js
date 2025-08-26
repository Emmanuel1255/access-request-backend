'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.bulkInsert('approval_configs', [
      {
        id: 1,
        templateId: 1, // Leave Request
        approverMode: 'sequential',
        approvers: JSON.stringify([
          {
            level: 1,
            userId: 2, // manager1
            name: 'Operations Manager',
            email: 'manager1@africell.sl',
            role: 'manager',
            required: true
          },
          {
            level: 2,
            userId: 4, // approver2 (HR Director)
            name: 'HR Director',
            email: 'approver2@africell.sl',
            role: 'approver',
            required: true
          }
        ]),
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 2,
        templateId: 2, // IT Equipment Request
        approverMode: 'sequential',
        approvers: JSON.stringify([
          {
            level: 1,
            userId: 2, // manager1
            name: 'Operations Manager',
            email: 'manager1@africell.sl',
            role: 'manager',
            required: true
          },
          {
            level: 2,
            userId: 3, // approver1 (Finance Director)
            name: 'Finance Director',
            email: 'approver1@africell.sl',
            role: 'approver',
            required: true
          }
        ]),
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 3,
        templateId: 3, // Purchase Order Request
        approverMode: 'sequential',
        approvers: JSON.stringify([
          {
            level: 1,
            userId: 2, // manager1
            name: 'Operations Manager',
            email: 'manager1@africell.sl',
            role: 'manager',
            required: true
          },
          {
            level: 2,
            userId: 3, // approver1 (Finance Director)
            name: 'Finance Director',
            email: 'approver1@africell.sl',
            role: 'approver',
            required: true
          }
        ]),
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 4,
        templateId: 4, // Facility Access Request
        approverMode: 'parallel',
        approvers: JSON.stringify([
          {
            level: 1,
            userId: 2, // manager1
            name: 'Operations Manager',
            email: 'manager1@africell.sl',
            role: 'manager',
            required: true
          },
          {
            level: 1,
            userId: 1, // admin (Security)
            name: 'System Administrator',
            email: 'ekamanda@africell.sl',
            role: 'admin',
            required: true
          }
        ]),
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 5,
        templateId: 5, // Maintenance Request
        approverMode: 'sequential',
        approvers: JSON.stringify([
          {
            level: 1,
            userId: 2, // manager1
            name: 'Operations Manager',
            email: 'manager1@africell.sl',
            role: 'manager',
            required: true
          }
        ]),
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ]);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.bulkDelete('approval_configs', null, {});
  }
};
