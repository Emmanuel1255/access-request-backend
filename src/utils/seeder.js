// src/utils/seeder.js
const bcrypt = require('bcryptjs');
const { User } = require('../models');
const logger = require('./logger');

class Seeder {
  async createUsers() {
    const users = [
      {
        username: 'ekamanda',
        email: 'ekamanda@africell.sl',
        authType: 'ad',
        adUsername: 'ekamanda',
        role: 'admin',
        phoneNumber: '+23277928697',
        department: "Technical",
        position: "Developer",
        isActive: true,
        emailVerified: true,
      },
    ];

    logger.info('Creating users...');
    
    for (const userData of users) {
      try {
        const [user, created] = await User.findOrCreate({
          where: { email: userData.email },
          defaults: userData,
        });
        
        if (created) {
          logger.info(`Created user: ${user.username} (${user.email})`);
        } else {
          logger.info(`User already exists: ${user.username} (${user.email})`);
        }
      } catch (error) {
        logger.error(`Failed to create user ${userData.username}:`, error.message);
      }
    }
    
    logger.info('User seeding completed');
  }

  async clearDatabase() {
    logger.info('Clearing database...');
    
    try {
      await User.destroy({ where: {}, force: true });
      logger.info('Database cleared successfully');
    } catch (error) {
      logger.error('Failed to clear database:', error);
    }
  }

  async seedAll(clearFirst = false) {
    try {
      if (clearFirst) {
        await this.clearDatabase();
      }
      
      await this.createUsers();
      
      logger.info('Database seeding completed successfully!');
    } catch (error) {
      logger.error('Database seeding failed:', error);
      throw error;
    }
  }
}

module.exports = new Seeder();