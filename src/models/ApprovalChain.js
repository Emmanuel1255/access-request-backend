// src/models/ApprovalChain.js
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const ApprovalChain = sequelize.define('ApprovalChain', {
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
    approverId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    approvalOrder: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        min: 1,
      },
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'pending',
      validate: {
        isIn: [['pending', 'approved', 'rejected', 'skipped', 'delegated']],
      },
    },
    approverName: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    approverRole: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    approverEmail: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    comments: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    signatureData: {
      type: DataTypes.TEXT, // Base64 signature or signature metadata
      allowNull: true,
    },
    signatureApplied: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    actionDate: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    delegatedTo: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    delegationReason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    isParallel: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    estimatedDuration: {
      type: DataTypes.INTEGER, // in hours
      allowNull: true,
    },
    actualDuration: {
      type: DataTypes.INTEGER, // in hours
      allowNull: true,
    },
    remindersSent: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    lastReminderAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    metadata: {
      type: DataTypes.TEXT, // JSON for additional data
      allowNull: true,
      defaultValue: '{}',
    },
  }, {
    tableName: 'approval_chains',
    indexes: [
      { fields: ['requestId'] },
      { fields: ['approverId'] },
      { fields: ['status'] },
      { fields: ['approvalOrder'] },
      { fields: ['actionDate'] },
      { fields: ['delegatedTo'] },
      { fields: ['requestId', 'approvalOrder'] }, // Composite index
      { fields: ['approverId', 'status'] }, // Composite index
    ],
    hooks: {
      beforeSave: (approval) => {
        // Calculate actual duration when approval is completed
        if (['approved', 'rejected'].includes(approval.status) && !approval.actualDuration) {
          const startTime = approval.createdAt;
          const endTime = approval.actionDate || new Date();
          approval.actualDuration = Math.round((endTime - startTime) / (1000 * 60 * 60)); // hours
        }
      },
    },
  });

  // Instance methods
  ApprovalChain.prototype.getMetadata = function() {
    try {
      return JSON.parse(this.metadata || '{}');
    } catch (error) {
      return {};
    }
  };

  ApprovalChain.prototype.setMetadata = function(data) {
    this.metadata = JSON.stringify(data);
  };

  ApprovalChain.prototype.canApprove = function() {
    return this.status === 'pending';
  };

  ApprovalChain.prototype.canDelegate = function() {
    return this.status === 'pending';
  };

  ApprovalChain.prototype.isOverdue = function() {
    if (this.status !== 'pending' || !this.estimatedDuration) {
      return false;
    }
    const now = new Date();
    const expectedEndTime = new Date(this.createdAt.getTime() + (this.estimatedDuration * 60 * 60 * 1000));
    return now > expectedEndTime;
  };

  ApprovalChain.prototype.getTimeRemaining = function() {
    if (this.status !== 'pending' || !this.estimatedDuration) {
      return null;
    }
    const now = new Date();
    const expectedEndTime = new Date(this.createdAt.getTime() + (this.estimatedDuration * 60 * 60 * 1000));
    const diffTime = expectedEndTime - now;
    return Math.ceil(diffTime / (1000 * 60 * 60)); // hours
  };

  return ApprovalChain;
};