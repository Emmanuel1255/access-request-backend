// src/seeders/accessControl.seeder.js
const { Request, AccessLog, User } = require('../models');
const QRService = require('../services/qr.service');
const logger = require('../utils/logger');

class AccessControlSeeder {
  async createSampleAccessLogs() {
    try {
      // Get some approved requests and users for sample data
      const approvedRequests = await Request.findAll({
        where: { status: 'approved' },
        limit: 3,
        include: [
          {
            model: User,
            as: 'requester',
            attributes: ['id', 'username']
          }
        ]
      });

      const guards = await User.findAll({
        where: { role: ['admin', 'manager'] },
        limit: 2
      });

      if (approvedRequests.length === 0 || guards.length === 0) {
        logger.warn('No approved requests or guards found for access log seeding');
        return;
      }

      // Safe selections with fallbacks
      const req0 = approvedRequests[0];
      const req1 = approvedRequests[1] || req0;
      const req2 = approvedRequests[2] || req0;
      const guard0 = guards[0];
      const guard1 = guards[1] || guard0;

      const sampleAccessLogs = [
        // Successful access entries
        {
          requestId: req0.id,
          userId: req0.requesterId,
          accessCode: 'ABC123XYZ456',
          accessType: 'physical_entry',
          accessPoint: 'Main Building Entrance',
          accessResult: 'granted',
          accessMethod: 'qr_scan',
          guardId: guard0.id,
          guardName: guard0.username,
          facilityId: 'main_building',
          gateId: 'main_entrance',
          entryTime: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
          exitTime: new Date(Date.now() - 30 * 60 * 1000), // 30 minutes ago
          accessDuration: 90, // 1.5 hours
          isActive: false,
          notes: 'Normal business access',
          deviceInfo: JSON.stringify({
            deviceType: 'tablet',
            deviceId: 'GUARD-TAB-001',
            appVersion: '1.0.0'
          }),
          location: JSON.stringify({
            latitude: 8.4657,
            longitude: -11.7794,
            accuracy: 10
          })
        },
        {
          requestId: req1.id,
          userId: req1.requesterId,
          accessCode: 'DEF789GHI012',
          accessType: 'facility_access',
          accessPoint: 'Data Center',
          accessResult: 'granted',
          accessMethod: 'manual_entry',
          guardId: guard1.id,
          guardName: guard1.username,
          facilityId: 'data_center',
          gateId: 'dc_entrance',
          entryTime: new Date(Date.now() - 4 * 60 * 60 * 1000), // 4 hours ago
          exitTime: new Date(Date.now() - 3 * 60 * 60 * 1000), // 3 hours ago
          accessDuration: 60, // 1 hour
          isActive: false,
          notes: 'Maintenance access - server room',
          accessFlags: JSON.stringify(['high_security_area', 'maintenance_access']),
          deviceInfo: JSON.stringify({
            deviceType: 'desktop',
            deviceId: 'GUARD-PC-002',
            appVersion: '1.0.0'
          })
        },
        // Current active session
        {
          requestId: req2.id,
          userId: req2.requesterId,
          accessCode: 'JKL345MNO678',
          accessType: 'building_access',
          accessPoint: 'Warehouse Building',
          accessResult: 'granted',
          accessMethod: 'qr_scan',
          guardId: guard0.id,
          guardName: guard0.username,
          facilityId: 'warehouse',
          gateId: 'loading_dock',
          entryTime: new Date(Date.now() - 30 * 60 * 1000), // 30 minutes ago
          exitTime: null, // Still active
          isActive: true,
          notes: 'Inventory inspection access',
          deviceInfo: JSON.stringify({
            deviceType: 'mobile',
            deviceId: 'GUARD-MOB-003',
            appVersion: '1.0.0'
          }),
          location: JSON.stringify({
            latitude: 8.4700,
            longitude: -11.7800,
            accuracy: 15
          })
        },
        // Denied access attempts
        {
          requestId: req0.id,
          userId: req0.requesterId,
          accessCode: 'INVALID001',
          accessType: 'physical_entry',
          accessPoint: 'Main Building Entrance',
          accessResult: 'denied',
          accessMethod: 'manual_entry',
          guardId: guard1.id,
          guardName: guard1.username,
          facilityId: 'main_building',
          gateId: 'main_entrance',
          entryTime: new Date(Date.now() - 6 * 60 * 60 * 1000), // 6 hours ago
          denialReason: 'Invalid access code',
          notes: 'Code not found in system',
          deviceInfo: JSON.stringify({
            deviceType: 'tablet',
            deviceId: 'GUARD-TAB-001',
            appVersion: '1.0.0'
          })
        },
        {
          requestId: req0.id,
          userId: req0.requesterId,
          accessCode: 'EXPIRED123',
          accessType: 'facility_access',
          accessPoint: 'Data Center',
          accessResult: 'expired',
          accessMethod: 'qr_scan',
          guardId: guard0.id,
          guardName: guard0.username,
          facilityId: 'data_center',
          gateId: 'dc_entrance',
          entryTime: new Date(Date.now() - 12 * 60 * 60 * 1000), // 12 hours ago
          denialReason: 'Access code expired',
          notes: 'QR code expired, advised to request new access',
          deviceInfo: JSON.stringify({
            deviceType: 'tablet',
            deviceId: 'GUARD-TAB-004',
            appVersion: '1.0.0'
          })
        }
      ];

      for (const accessLogData of sampleAccessLogs) {
        await AccessLog.create(accessLogData);
      }

      logger.info(`Created ${sampleAccessLogs.length} sample access logs`);

    } catch (error) {
      logger.error('Failed to create sample access logs:', error);
    }
  }

  async generateSampleQRCodes() {
    try {
      // Generate QR codes for approved requests
      const approvedRequests = await Request.findAll({
        where: { 
          status: 'approved',
          qrCodeData: null // Only for requests without existing QR codes
        },
        limit: 3
      });

      for (const request of approvedRequests) {
        try {
          const result = await QRService.generateRequestQR(request.id);
          if (result.success) {
            logger.info(`Generated QR code for request ${request.requestNumber}`);
          } else {
            logger.warn(`Failed to generate QR code for request ${request.requestNumber}: ${result.error}`);
          }
        } catch (error) {
          logger.error(`Error generating QR code for request ${request.id}:`, error);
        }
      }

      logger.info(`QR code generation completed for ${approvedRequests.length} requests`);

    } catch (error) {
      logger.error('Failed to generate sample QR codes:', error);
    }
  }

  async createFacilityTestData() {
    try {
      // Create sample verification QR codes for different access points
      const accessPoints = [
        {
          accessPoint: 'Main Building Security Desk',
          accessType: 'physical_entry',
          facilityId: 'main_building',
          gateId: 'security_desk'
        },
        {
          accessPoint: 'Data Center Main Entrance',
          accessType: 'facility_access',
          facilityId: 'data_center',
          gateId: 'dc_entrance'
        },
        {
          accessPoint: 'Warehouse Loading Bay',
          accessType: 'building_access',
          facilityId: 'warehouse',
          gateId: 'loading_dock'
        }
      ];

      for (const accessPoint of accessPoints) {
        try {
          const result = await QRService.generateVerificationQR({
            ...accessPoint,
            validFor: 168 // 1 week
          });

          if (result.success) {
            logger.info(`Generated verification QR for ${accessPoint.accessPoint}`);
          }
        } catch (error) {
          logger.error(`Failed to generate verification QR for ${accessPoint.accessPoint}:`, error);
        }
      }

      logger.info('Facility test data creation completed');

    } catch (error) {
      logger.error('Failed to create facility test data:', error);
    }
  }

  async createAccessStatisticsTestData() {
    try {
      // Create additional access logs spread over the last 30 days for statistics
      const users = await User.findAll({ limit: 5 });
      const requestsPool = await Request.findAll({ limit: 5 });
      const guards = await User.findAll({ 
        where: { role: ['admin', 'manager'] }, 
        limit: 2 
      });

      if (users.length === 0 || guards.length === 0 || requestsPool.length === 0) {
        logger.warn('Insufficient users for statistics test data');
        return;
      }

      const facilities = ['main_building', 'data_center', 'warehouse'];
      const accessTypes = ['physical_entry', 'facility_access', 'building_access'];
      const accessResults = ['granted', 'denied', 'expired'];

      const statisticsLogs = [];

      // Generate logs for the last 30 days
      for (let day = 0; day < 30; day++) {
        const logsPerDay = Math.floor(Math.random() * 10) + 2; // 2-12 logs per day
        
        for (let i = 0; i < logsPerDay; i++) {
          const entryTime = new Date(Date.now() - (day * 24 * 60 * 60 * 1000) - (Math.random() * 24 * 60 * 60 * 1000));
          const user = users[Math.floor(Math.random() * users.length)];
          const guard = guards[Math.floor(Math.random() * guards.length)];
          const facility = facilities[Math.floor(Math.random() * facilities.length)];
          const accessType = accessTypes[Math.floor(Math.random() * accessTypes.length)];
          const accessResult = Math.random() > 0.15 ? 'granted' : accessResults[Math.floor(Math.random() * accessResults.length)]; // 85% success rate

          const exitTime = accessResult === 'granted' && Math.random() > 0.3 ? 
            new Date(entryTime.getTime() + (Math.random() * 8 * 60 * 60 * 1000)) : // 0-8 hours later
            null;

          const accessDuration = exitTime ? 
            Math.round((exitTime - entryTime) / (1000 * 60)) : // minutes
            null;

          statisticsLogs.push({
            requestId: requestsPool[Math.floor(Math.random() * requestsPool.length)].id,
            userId: user.id,
            accessCode: `STATS${String(day).padStart(2, '0')}${String(i).padStart(3, '0')}`,
            accessType,
            accessPoint: `${facility.replace('_', ' ').toUpperCase()} - Gate ${i + 1}`,
            accessResult,
            accessMethod: Math.random() > 0.7 ? 'manual_entry' : 'qr_scan',
            guardId: guard.id,
            guardName: guard.username,
            facilityId: facility,
            gateId: `gate_${i + 1}`,
            entryTime,
            exitTime,
            accessDuration,
            isActive: exitTime === null && accessResult === 'granted',
            denialReason: accessResult !== 'granted' ? 
              ['Invalid code', 'Expired access', 'Insufficient permissions'][Math.floor(Math.random() * 3)] : 
              null,
            notes: `Automated test data - ${accessResult}`,
            deviceInfo: JSON.stringify({
              deviceType: ['tablet', 'mobile', 'desktop'][Math.floor(Math.random() * 3)],
              deviceId: `TEST-DEVICE-${Math.floor(Math.random() * 100)}`,
              appVersion: '1.0.0'
            })
          });
        }
      }

      // Insert in batches to avoid overwhelming the database
      const batchSize = 50;
      for (let i = 0; i < statisticsLogs.length; i += batchSize) {
        const batch = statisticsLogs.slice(i, i + batchSize);
        await AccessLog.bulkCreate(batch);
      }

      logger.info(`Created ${statisticsLogs.length} statistical access logs over 30 days`);

    } catch (error) {
      logger.error('Failed to create access statistics test data:', error);
    }
  }

  async run() {
    try {
      logger.info('Starting access control seeding...');
      
      await this.createSampleAccessLogs();
      await this.generateSampleQRCodes();
      await this.createFacilityTestData();
      await this.createAccessStatisticsTestData();
      
      logger.info('Access control seeding completed successfully');
    } catch (error) {
      logger.error('Access control seeding failed:', error);
      throw error;
    }
  }
}

module.exports = new AccessControlSeeder();