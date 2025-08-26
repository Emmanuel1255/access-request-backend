// src/migrations/001-drop-recreate-all-tables.js
const { sequelize } = require('../models');
const logger = require('../utils/logger');

async function dropAndRecreateAllTables() {
  try {
    await sequelize.authenticate();
    logger.info('Database connection established for drop and recreate migration');

    const queryInterface = sequelize.getQueryInterface();
    
    // Get all table names in the database
    const tableNames = await queryInterface.showAllTables();
    logger.info(`Found ${tableNames.length} existing tables`);

    // Drop all existing tables in correct order (reverse dependency order)
    const tablesToDrop = [
      'access_logs',
      'in_app_notifications', 
      'notifications',
      'notification_templates',
      'request_attachments',
      'request_comments',
      'approval_chains',
      'requests',
      'approval_configs',
      'form_templates',
      'template_categories',
      'otp_codes',
      'users'
    ];

    // Drop tables if they exist
    for (const tableName of tablesToDrop) {
      if (tableNames.includes(tableName)) {
        try {
          logger.info(`Dropping table: ${tableName}`);
          await queryInterface.dropTable(tableName);
        } catch (error) {
          logger.warn(`Failed to drop table ${tableName}:`, error.message);
        }
      }
    }

    // Drop any remaining tables that weren't in our list
    const remainingTables = await queryInterface.showAllTables();
    for (const tableInfo of remainingTables) {
        const tableName = typeof tableInfo === 'object' ? tableInfo.tableName : tableInfo;
        if (!tableName.startsWith('sys') && !tableName.startsWith('INFORMATION_SCHEMA')) {
          try {
            logger.info(`Dropping remaining table: ${tableName}`);
            await queryInterface.dropTable(tableName);
          } catch (error) {
            logger.warn(`Failed to drop remaining table ${tableName}:`, error.message);
          }
        }
      }

    logger.info('All tables dropped successfully');

    // Recreate all tables from models with proper relationships
    logger.info('Creating all tables from models...');
    
    // Force sync will drop and recreate all tables
    await sequelize.sync({ force: true });
    
    logger.info('All tables created successfully from models');

    // Add custom indexes for performance
    await addCustomIndexes(queryInterface);

    logger.info('Drop and recreate migration completed successfully');

  } catch (error) {
    logger.error('Drop and recreate migration failed:', error);
    throw error;
  }
}

async function addCustomIndexes(queryInterface) {
  try {
    logger.info('Adding custom performance indexes...');

    const indexes = [
      // User table indexes
      {
        tableName: 'users',
        indexName: 'idx_users_username_unique',
        fields: ['username'],
        options: { unique: true }
      },
      {
        tableName: 'users',
        indexName: 'idx_users_email',
        fields: ['email']
      },
      {
        tableName: 'users',
        indexName: 'idx_users_role_active',
        fields: ['role', 'isActive']
      },

      // Request table indexes
      {
        tableName: 'requests',
        indexName: 'idx_requests_status_priority',
        fields: ['status', 'priority']
      },
      {
        tableName: 'requests',
        indexName: 'idx_requests_requester_status',
        fields: ['requesterId', 'status']
      },
      {
        tableName: 'requests',
        indexName: 'idx_requests_assigned_status',
        fields: ['assignedTo', 'status']
      },
      {
        tableName: 'requests',
        indexName: 'idx_requests_due_date',
        fields: ['dueDate']
      },
      {
        tableName: 'requests',
        indexName: 'idx_requests_template_status',
        fields: ['templateId', 'status']
      },
      {
        tableName: 'requests',
        indexName: 'idx_requests_qr_code',
        fields: ['qrCodeData']
      },

      // Approval chain indexes
      {
        tableName: 'approval_chains',
        indexName: 'idx_approval_request_order',
        fields: ['requestId', 'approvalOrder']
      },
      {
        tableName: 'approval_chains',
        indexName: 'idx_approval_approver_status',
        fields: ['approverId', 'status']
      },
      {
        tableName: 'approval_chains',
        indexName: 'idx_approval_status_date',
        fields: ['status', 'actionDate']
      },

      // Form template indexes
      {
        tableName: 'form_templates',
        indexName: 'idx_templates_active_category',
        fields: ['isActive', 'category']
      },
      {
        tableName: 'form_templates',
        indexName: 'idx_templates_created_by',
        fields: ['createdBy']
      },

      // OTP codes indexes
      {
        tableName: 'otp_codes',
        indexName: 'idx_otp_user_type',
        fields: ['userId', 'type']
      },
      {
        tableName: 'otp_codes',
        indexName: 'idx_otp_expires_used',
        fields: ['expiresAt', 'isUsed']
      },

      // Notification indexes
      {
        tableName: 'notifications',
        indexName: 'idx_notifications_user_sent',
        fields: ['userId', 'sentAt']
      },
      {
        tableName: 'notifications',
        indexName: 'idx_notifications_scheduled',
        fields: ['scheduledFor']
      },
      {
        tableName: 'notifications',
        indexName: 'idx_notifications_type_priority',
        fields: ['type', 'priority']
      },
      {
        tableName: 'notifications',
        indexName: 'idx_notifications_expires',
        fields: ['expiresAt']
      },

      // In-app notification indexes
      {
        tableName: 'in_app_notifications',
        indexName: 'idx_in_app_user_read_visible',
        fields: ['userId', 'isRead', 'isVisible']
      },
      {
        tableName: 'in_app_notifications',
        indexName: 'idx_in_app_notification_id',
        fields: ['notificationId']
      },
      {
        tableName: 'in_app_notifications',
        indexName: 'idx_in_app_pinned',
        fields: ['isPinned']
      },
      {
        tableName: 'in_app_notifications',
        indexName: 'idx_in_app_group_key',
        fields: ['groupKey']
      },

      // Notification template indexes
      {
        tableName: 'notification_templates',
        indexName: 'idx_templates_key_unique',
        fields: ['key'],
        options: { unique: true }
      },
      {
        tableName: 'notification_templates',
        indexName: 'idx_templates_active_type',
        fields: ['isActive', 'type']
      },

      // Access log indexes
      {
        tableName: 'access_logs',
        indexName: 'idx_access_request_user',
        fields: ['requestId', 'userId']
      },
      {
        tableName: 'access_logs',
        indexName: 'idx_access_code',
        fields: ['accessCode']
      },
      {
        tableName: 'access_logs',
        indexName: 'idx_access_point_time',
        fields: ['accessPoint', 'entryTime']
      },
      {
        tableName: 'access_logs',
        indexName: 'idx_access_result_time',
        fields: ['accessResult', 'entryTime']
      },
      {
        tableName: 'access_logs',
        indexName: 'idx_access_facility_gate',
        fields: ['facilityId', 'gateId']
      },
      {
        tableName: 'access_logs',
        indexName: 'idx_access_active_session',
        fields: ['isActive', 'sessionId']
      },
      {
        tableName: 'access_logs',
        indexName: 'idx_access_guard_time',
        fields: ['guardId', 'entryTime']
      },

      // Request comments indexes
      {
        tableName: 'request_comments',
        indexName: 'idx_comments_request_created',
        fields: ['requestId', 'createdAt']
      },
      {
        tableName: 'request_comments',
        indexName: 'idx_comments_user_type',
        fields: ['userId', 'commentType']
      },

      // Request attachments indexes
      {
        tableName: 'request_attachments',
        indexName: 'idx_attachments_request_type',
        fields: ['requestId', 'attachmentType']
      },
      {
        tableName: 'request_attachments',
        indexName: 'idx_attachments_uploader',
        fields: ['uploadedBy']
      }
    ];

    for (const index of indexes) {
      try {
        await queryInterface.addIndex(
          index.tableName, 
          index.fields, 
          {
            name: index.indexName,
            ...(index.options || {})
          }
        );
        logger.info(`Added index: ${index.indexName} on ${index.tableName}`);
      } catch (error) {
        if (error.message.includes('already exists') || error.message.includes('duplicate')) {
          logger.info(`Index ${index.indexName} already exists, skipping`);
        } else {
          logger.error(`Failed to create index ${index.indexName}:`, error.message);
        }
      }
    }

    logger.info('Custom indexes added successfully');

  } catch (error) {
    logger.error('Failed to add custom indexes:', error);
    // Don't throw here as this is not critical for functionality
  }
}

if (require.main === module) {
  dropAndRecreateAllTables()
    .then(() => {
      logger.info('Migration completed successfully');
      process.exit(0);
    })
    .catch((error) => {
      logger.error('Migration failed:', error);
      process.exit(1);
    });
}

module.exports = dropAndRecreateAllTables;