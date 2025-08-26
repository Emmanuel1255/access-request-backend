// src/migrations/migrate.js
const { sequelize } = require('../models');
const logger = require('../utils/logger');
const fs = require('fs');
const path = require('path');

async function migrate() {
  try {
    logger.info('Starting database migration...');
    
    // Test connection
    await sequelize.authenticate();
    logger.info('Database connection established successfully.');
    
    // Get all migration files in order
    const migrationsDir = __dirname;
    const migrationFiles = fs.readdirSync(migrationsDir)
      .filter(file => file.endsWith('.js') && /^\d{3}-/.test(file))
      .sort(); // This will sort them numerically
    
    logger.info(`Found ${migrationFiles.length} migration files to run`);
    
    // Run each migration file
    for (const file of migrationFiles) {
      try {
        logger.info(`Running migration: ${file}`);
        const migration = require(path.join(migrationsDir, file));
        
        if (migration.up) {
          await migration.up(sequelize.getQueryInterface(), sequelize.Sequelize);
          logger.info(`✓ Completed migration: ${file}`);
        } else {
          logger.warn(`⚠ Migration ${file} has no 'up' function`);
        }
      } catch (error) {
        logger.error(`✗ Failed to run migration ${file}:`, error.message);
        throw error;
      }
    }
    
    logger.info('All migrations completed successfully!');
  } catch (error) {
    logger.error('Migration failed:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  migrate();
}

module.exports = migrate;