'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);

    await queryInterface.bulkInsert('access_logs', [
      {
        id: 1,
        requestId: 1, // REQ-00001 (approved leave request with QR code)
        userId: 5,
        accessCode: 'ABC123',
        accessType: 'building_access',
        accessPoint: 'Main Office - Front Gate',
        accessResult: 'granted',
        accessMethod: 'qr_scan',
        ipAddress: '192.168.1.100',
        userAgent: 'QR Scanner App v1.2.3',
        guardId: 1,
        guardName: 'Security Guard',
        facilityId: 'MAIN-OFFICE',
        gateId: 'GATE-01',
        accessDuration: 480, // 8 hours
        entryTime: twoDaysAgo,
        exitTime: new Date(twoDaysAgo.getTime() + 8 * 60 * 60 * 1000),
        denialReason: null,
        notes: 'Employee returning from approved vacation - normal access',
        metadata: '{}',
        deviceInfo: '{"scanner_id": "QR-001", "firmware": "v2.1.0", "location": "Front Gate"}',
        location: '{"latitude": 40.7128, "longitude": -74.0060, "accuracy": 5}',
        accessFlags: '["vacation_return", "standard_access"]',
        isActive: false,
        sessionId: 'session_' + twoDaysAgo.getTime() + '_abc123',
        createdAt: twoDaysAgo,
        updatedAt: new Date(twoDaysAgo.getTime() + 8 * 60 * 60 * 1000)
      },
      {
        id: 2,
        requestId: 1,
        userId: 5,
        accessCode: 'ABC123',
        accessType: 'facility_access',
        accessPoint: 'Main Office - Parking Garage',
        accessResult: 'granted',
        accessMethod: 'qr_scan',
        ipAddress: '192.168.1.101',
        userAgent: 'Mobile Access App v2.0.1',
        guardId: null,
        guardName: null,
        facilityId: 'MAIN-OFFICE',
        gateId: 'PARKING-01',
        accessDuration: 600, // 10 hours
        entryTime: yesterday,
        exitTime: new Date(yesterday.getTime() + 10 * 60 * 60 * 1000),
        denialReason: null,
        notes: 'Standard parking access',
        metadata: '{}',
        deviceInfo: '{"scanner_id": "PARKING-QR-001", "firmware": "v1.5.2"}',
        location: '{"latitude": 40.7130, "longitude": -74.0058, "accuracy": 3}',
        accessFlags: '["parking_access"]',
        isActive: false,
        sessionId: 'session_' + yesterday.getTime() + '_parking',
        createdAt: yesterday,
        updatedAt: new Date(yesterday.getTime() + 10 * 60 * 60 * 1000)
      },
      {
        id: 3,
        requestId: 1,
        userId: 5,
        accessCode: 'INVALID123',
        accessType: 'building_access',
        accessPoint: 'Main Office - Side Entrance',
        accessResult: 'denied',
        accessMethod: 'qr_scan',
        ipAddress: '192.168.1.102',
        userAgent: 'QR Scanner App v1.2.3',
        guardId: 1,
        guardName: 'Security Guard',
        facilityId: 'MAIN-OFFICE',
        gateId: 'GATE-02',
        accessDuration: null,
        entryTime: now,
        exitTime: null,
        denialReason: 'Invalid QR code - code not found in system',
        notes: 'Employee attempted access with invalid code, directed to main entrance',
        metadata: '{}',
        deviceInfo: '{"scanner_id": "QR-002", "firmware": "v2.1.0", "location": "Side Entrance"}',
        location: '{"latitude": 40.7125, "longitude": -74.0065, "accuracy": 8}',
        accessFlags: '["invalid_code", "security_alert"]',
        isActive: false,
        sessionId: 'session_' + now.getTime() + '_denied',
        createdAt: now,
        updatedAt: now
      }
    ]);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.bulkDelete('access_logs', null, {});
  }
};
