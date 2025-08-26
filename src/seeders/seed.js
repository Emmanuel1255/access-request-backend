// src/seeders/seed.js (update to include form templates)
const { sequelize } = require('../models');
const userSeeder = require('../utils/seeder');
const formTemplateSeeder = require('./formTemplates.seeder');
const requestSeeder = require('./requests.seeder');
const notificationSeeder = require('./notifications.seeder');
const accessControlSeeder = require('./accessControl.seeder');
const logger = require('../utils/logger');

async function runSeeder() {
  try {
    await sequelize.authenticate();
    logger.info('Database connection established for seeding');

    await sequelize.sync();
    logger.info('Database synchronized');

    const args = process.argv.slice(2);
    const clearFirst = args.includes('--clear') || args.includes('-c');
    
    if (clearFirst) {
      logger.warn('WARNING: This will clear all existing data!');
    }

    // // Run user seeding first
    // await userSeeder.seedAll(clearFirst);
    
    // // Run form template seeding
    // await formTemplateSeeder.seedAll();
    
    // // Run request seeding
    // await requestSeeder.seedAll();
    
    // Run notification seeding
    // await notificationSeeder.run();
    
    // Run access control seeding
    await accessControlSeeder.run();
    
    logger.info('All seeding processes completed successfully');
    process.exit(0);
    
  } catch (error) {
    logger.error('Seeding failed:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  runSeeder();
}

module.exports = runSeeder;