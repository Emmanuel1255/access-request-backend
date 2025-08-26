'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Check if users already exist
    const existingUsers = await queryInterface.sequelize.query(
      'SELECT COUNT(*) as count FROM users WHERE id IN (1, 2, 3, 4, 5, 6)',
      { type: Sequelize.QueryTypes.SELECT }
    );
    
    if (existingUsers[0].count > 0) {
      console.log('Users already exist, skipping user seeder');
      return;
    }

    await queryInterface.bulkInsert('users', [
      {
        id: 1,
        username: 'admin',
        email: 'ekamanda@africell.sl',
        authType: 'ad',
        adUsername: 'ekamanda',
        role: 'admin',
        phoneNumber: '+23277928697',
        department: 'IT',
        position: 'System Administrator',
        code: 'ADM001',
        isActive: true,
        emailVerified: true,
        loginAttempts: 0,
        lockedUntil: null,
        signatureUrl: null,
        avatarUrl: null,
        lastLogin: new Date(),
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 2,
        username: 'manager1',
        email: 'manager1@africell.sl',
        authType: 'ad',
        adUsername: 'manager1',
        role: 'manager',
        phoneNumber: '+1234567891',
        department: 'Operations',
        position: 'Operations Manager',
        code: 'MGR001',
        isActive: true,
        emailVerified: true,
        loginAttempts: 0,
        lockedUntil: null,
        signatureUrl: null,
        avatarUrl: null,
        lastLogin: new Date(),
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 3,
        username: 'approver1',
        email: 'approver1@africell.sl',
        authType: 'ad',
        adUsername: 'approver1',
        role: 'approver',
        phoneNumber: '+1234567892',
        department: 'Finance',
        position: 'Finance Director',
        code: 'APR001',
        isActive: true,
        emailVerified: true,
        loginAttempts: 0,
        lockedUntil: null,
        signatureUrl: null,
        avatarUrl: null,
        lastLogin: new Date(),
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 4,
        username: 'approver2',
        email: 'approver2@africell.sl',
        authType: 'ad',
        adUsername: 'approver2',
        role: 'approver',
        phoneNumber: '+1234567893',
        department: 'HR',
        position: 'HR Director',
        code: 'APR002',
        isActive: true,
        emailVerified: true,
        loginAttempts: 0,
        lockedUntil: null,
        signatureUrl: null,
        avatarUrl: null,
        lastLogin: new Date(),
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 5,
        username: 'user1',
        email: 'user1@africell.sl',
        authType: 'ad',
        adUsername: 'user1',
        role: 'user',
        phoneNumber: '+1234567894',
        department: 'Marketing',
        position: 'Marketing Specialist',
        code: 'USR001',
        isActive: true,
        emailVerified: true,
        loginAttempts: 0,
        lockedUntil: null,
        signatureUrl: null,
        avatarUrl: null,
        lastLogin: new Date(),
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 6,
        username: 'user2',
        email: 'user2@africell.sl',
        authType: 'ad',
        adUsername: 'user2',
        role: 'user',
        phoneNumber: '+1234567895',
        department: 'Sales',
        position: 'Sales Representative',
        code: 'USR002',
        isActive: true,
        emailVerified: true,
        loginAttempts: 0,
        lockedUntil: null,
        signatureUrl: null,
        avatarUrl: null,
        lastLogin: new Date(),
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ]);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.bulkDelete('users', null, {});
  }
};
