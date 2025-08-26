// src/models/AccessLog.js
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const AccessLog = sequelize.define('AccessLog', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    requestId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'requests',
        key: 'id',
      },
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    accessCode: {
      type: DataTypes.STRING(100),
      allowNull: false
    },
    accessType: {
      type: DataTypes.STRING(50),
      allowNull: false,
      validate: {
        isIn: [['physical_entry', 'system_access', 'facility_access', 'gate_access', 'building_access']],
      },
    },
    accessPoint: {
      type: DataTypes.STRING(100),
      allowNull: false
    },
    accessResult: {
      type: DataTypes.STRING(20),
      allowNull: false,
      validate: {
        isIn: [['granted', 'denied', 'expired', 'invalid', 'revoked']],
      },
    },
    accessMethod: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'qr_scan',
      validate: {
        isIn: [['qr_scan', 'manual_entry', 'card_scan', 'biometric', 'api_call']],
      },
    },
    ipAddress: {
      type: DataTypes.STRING(45), // IPv6 support
      allowNull: true,
    },
    userAgent: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    guardId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      }
    },
    guardName: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    facilityId: {
      type: DataTypes.STRING(50),
      allowNull: true
    },
    gateId: {
      type: DataTypes.STRING(50),
      allowNull: true
    },
    accessDuration: {
      type: DataTypes.INTEGER,
      allowNull: true
    },
    entryTime: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    exitTime: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    denialReason: {
      type: DataTypes.STRING(500),
      allowNull: true
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    metadata: {
      type: DataTypes.TEXT, // JSON for additional data
      allowNull: true,
      defaultValue: '{}',
    },
    deviceInfo: {
      type: DataTypes.TEXT, // JSON for scanner device info
      allowNull: true,
      defaultValue: '{}'
    },
    location: {
      type: DataTypes.TEXT, // JSON for GPS coordinates
      allowNull: true,
      defaultValue: '{}'
    },
    accessFlags: {
      type: DataTypes.TEXT, // JSON array of flags
      allowNull: true,
      defaultValue: '[]'
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    },
    sessionId: {
      type: DataTypes.STRING(100),
      allowNull: true
    },
  }, {
    tableName: 'access_logs',
    indexes: [
      { fields: ['requestId'] },
      { fields: ['userId'] },
      { fields: ['accessCode'] },
      { fields: ['accessType'] },
      { fields: ['accessResult'] },
      { fields: ['accessPoint'] },
      { fields: ['guardId'] },
      { fields: ['facilityId'] },
      { fields: ['gateId'] },
      { fields: ['entryTime'] },
      { fields: ['exitTime'] },
      { fields: ['isActive'] },
      { fields: ['sessionId'] },
      { fields: ['entryTime', 'accessResult'] }, // For reporting
      { fields: ['userId', 'entryTime'] }, // User activity tracking
      { fields: ['accessPoint', 'entryTime'] }, // Location-based reports
    ],
    hooks: {
      beforeCreate: (accessLog) => {
        // Generate session ID if not provided
        if (!accessLog.sessionId) {
          accessLog.sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        }
      },
    },
  });

  // Instance methods
  AccessLog.prototype.getMetadata = function() {
    try {
      return JSON.parse(this.metadata || '{}');
    } catch (error) {
      return {};
    }
  };

  AccessLog.prototype.setMetadata = function(data) {
    this.metadata = JSON.stringify(data);
  };

  AccessLog.prototype.getDeviceInfo = function() {
    try {
      return JSON.parse(this.deviceInfo || '{}');
    } catch (error) {
      return {};
    }
  };

  AccessLog.prototype.setDeviceInfo = function(data) {
    this.deviceInfo = JSON.stringify(data);
  };

  AccessLog.prototype.getLocation = function() {
    try {
      return JSON.parse(this.location || '{}');
    } catch (error) {
      return {};
    }
  };

  AccessLog.prototype.setLocation = function(data) {
    this.location = JSON.stringify(data);
  };

  AccessLog.prototype.getAccessFlags = function() {
    try {
      return JSON.parse(this.accessFlags || '[]');
    } catch (error) {
      return [];
    }
  };

  AccessLog.prototype.setAccessFlags = function(flags) {
    this.accessFlags = JSON.stringify(flags);
  };

  AccessLog.prototype.addAccessFlag = function(flag) {
    const flags = this.getAccessFlags();
    if (!flags.includes(flag)) {
      flags.push(flag);
      this.setAccessFlags(flags);
    }
  };

  AccessLog.prototype.recordExit = async function() {
    this.exitTime = new Date();
    this.isActive = false;
    
    if (this.entryTime) {
      const durationMs = new Date(this.exitTime) - new Date(this.entryTime);
      this.accessDuration = Math.round(durationMs / (1000 * 60)); // minutes
    }
    
    await this.save();
  };

  AccessLog.prototype.getDurationFormatted = function() {
    if (!this.accessDuration) return 'N/A';
    
    const hours = Math.floor(this.accessDuration / 60);
    const minutes = this.accessDuration % 60;
    
    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
  };

  AccessLog.prototype.isCurrentlyActive = function() {
    return this.isActive && !this.exitTime;
  };

  AccessLog.prototype.getAccessSummary = function() {
    return {
      id: this.id,
      accessCode: this.accessCode,
      accessPoint: this.accessPoint,
      accessResult: this.accessResult,
      entryTime: this.entryTime,
      exitTime: this.exitTime,
      duration: this.getDurationFormatted(),
      isActive: this.isCurrentlyActive(),
      guardName: this.guardName,
      denialReason: this.denialReason
    };
  };

  return AccessLog;
};