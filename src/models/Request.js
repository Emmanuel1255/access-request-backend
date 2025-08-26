// src/models/Request.js (Modified with QR Code Support)
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Request = sequelize.define('Request', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    requestNumber: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
      validate: {
        notEmpty: true,
        is: /^REQ-\d{5}$/i, // Format: REQ-00001
      },
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
      validate: {
        notEmpty: true,
        len: [3, 255],
      },
    },
    templateId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'form_templates',
        key: 'id',
      },
    },
    requesterId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    status: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'draft',
      validate: {
        isIn: [['draft', 'pending', 'in_review', 'approved', 'rejected', 'cancelled', 'withdrawn']],
      },
    },
    priority: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'normal',
      validate: {
        isIn: [['low', 'normal', 'high', 'urgent', 'critical']],
      },
    },
    formData: {
      type: DataTypes.TEXT, // JSON string
      allowNull: false,
      defaultValue: '{}',
      validate: {
        isValidJSON(value) {
          try {
            JSON.parse(value);
          } catch (error) {
            throw new Error('Invalid JSON format for form data');
          }
        },
      },
    },
    currentApprovalLevel: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    totalApprovalLevels: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    assignedTo: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    dueDate: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    estimatedApprovalTime: {
      type: DataTypes.INTEGER, // in hours
      allowNull: true,
    },
    actualApprovalTime: {
      type: DataTypes.INTEGER, // in hours
      allowNull: true,
    },
    submittedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    completedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    cancelledAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    cancellationReason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    attachments: {
      type: DataTypes.TEXT, // JSON array of file paths
      allowNull: true,
      defaultValue: '[]',
    },
    tags: {
      type: DataTypes.TEXT, // JSON array of tags
      allowNull: true,
      defaultValue: '[]',
    },
    metadata: {
      type: DataTypes.TEXT, // JSON for additional data
      allowNull: true,
      defaultValue: '{}',
    },
    // NEW: QR Code support field
    qrCodeData: {
      type: DataTypes.TEXT, // JSON object containing QR code information
      allowNull: true,
      defaultValue: null,
      validate: {
        isValidJSON(value) {
          if (value !== null) {
            try {
              JSON.parse(value);
            } catch (error) {
              throw new Error('Invalid JSON format for QR code data');
            }
          }
        },
      },
    },
  }, {
    tableName: 'requests',
    indexes: [
      { fields: ['requestNumber'] },
      { fields: ['templateId'] },
      { fields: ['requesterId'] },
      { fields: ['status'] },
      { fields: ['priority'] },
      { fields: ['assignedTo'] },
      { fields: ['submittedAt'] },
      { fields: ['dueDate'] },
      { fields: ['currentApprovalLevel'] },
      { fields: ['status', 'priority'] }, // Composite index
      { fields: ['requesterId', 'status'] }, // Composite index
      // NOTE: Do not index qrCodeData on MSSQL because TEXT/NVARCHAR(MAX) cannot be indexed directly
    ],
    hooks: {
      beforeCreate: async (request) => {
        // Auto-generate request number
        if (!request.requestNumber) {
          try {
            request.requestNumber = await Request.generateRequestNumber();
          } catch (error) {
            console.error('Error generating request number:', error);
            throw new Error('Failed to generate request number');
          }
        }
      },
      beforeSave: (request) => {
        // Calculate actual approval time when request is completed
        if (request.status === 'approved' && request.submittedAt && !request.actualApprovalTime) {
          const submittedTime = new Date(request.submittedAt);
          const completedTime = request.completedAt || new Date();
          request.actualApprovalTime = Math.round((completedTime - submittedTime) / (1000 * 60 * 60)); // hours
        }
      },
    },
  });

  // Static methods
  Request.generateRequestNumber = async function() {
    const lastRequest = await this.findOne({
      order: [['id', 'DESC']],
      attributes: ['requestNumber']
    });

    let nextNumber = 1;
    if (lastRequest && lastRequest.requestNumber) {
      const lastNumber = parseInt(lastRequest.requestNumber.split('-')[1]);
      nextNumber = lastNumber + 1;
    }

    return `REQ-${nextNumber.toString().padStart(5, '0')}`;
  };

  // Existing instance methods
  Request.prototype.getFormData = function() {
    try {
      return JSON.parse(this.formData);
    } catch (error) {
      return {};
    }
  };

  Request.prototype.setFormData = function(data) {
    this.formData = JSON.stringify(data);
  };

  Request.prototype.getAttachments = function() {
    try {
      return JSON.parse(this.attachments || '[]');
    } catch (error) {
      return [];
    }
  };

  Request.prototype.setAttachments = function(attachmentList) {
    this.attachments = JSON.stringify(attachmentList);
  };

  Request.prototype.getTags = function() {
    try {
      return JSON.parse(this.tags || '[]');
    } catch (error) {
      return [];
    }
  };

  Request.prototype.setTags = function(tagList) {
    this.tags = JSON.stringify(tagList);
  };

  Request.prototype.getMetadata = function() {
    try {
      return JSON.parse(this.metadata || '{}');
    } catch (error) {
      return {};
    }
  };

  Request.prototype.setMetadata = function(data) {
    this.metadata = JSON.stringify(data);
  };

  Request.prototype.isEditable = function() {
    return ['draft'].includes(this.status);
  };

  Request.prototype.isWithdrawable = function() {
    return ['pending', 'in_review'].includes(this.status);
  };

  Request.prototype.isDeletable = function() {
    return ['draft', 'cancelled', 'withdrawn'].includes(this.status);
  };

  Request.prototype.calculateProgress = function() {
    if (this.totalApprovalLevels === 0) return 100;
    return Math.round((this.currentApprovalLevel / this.totalApprovalLevels) * 100);
  };

  Request.prototype.isOverdue = function() {
    if (!this.dueDate || this.status === 'approved' || this.status === 'rejected') {
      return false;
    }
    return new Date() > new Date(this.dueDate);
  };

  Request.prototype.getDaysUntilDue = function() {
    if (!this.dueDate) return null;
    const now = new Date();
    const due = new Date(this.dueDate);
    const diffTime = due - now;
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  // NEW: QR Code related methods
  Request.prototype.getQRCodeInfo = function() {
    try {
      return this.qrCodeData ? JSON.parse(this.qrCodeData) : null;
    } catch (error) {
      return null;
    }
  };

  Request.prototype.setQRCodeInfo = function(qrInfo) {
    this.qrCodeData = JSON.stringify(qrInfo);
  };

  Request.prototype.hasActiveQRCode = function() {
    const qrInfo = this.getQRCodeInfo();
    if (!qrInfo || !qrInfo.isActive) return false;
    
    // Check if expired
    if (qrInfo.expiresAt && new Date() > new Date(qrInfo.expiresAt)) {
      return false;
    }
    
    return true;
  };

  Request.prototype.getQRCodeUrl = function() {
    const qrInfo = this.getQRCodeInfo();
    return qrInfo && qrInfo.isActive ? qrInfo.qrCodeUrl : null;
  };

  Request.prototype.getAccessCode = function() {
    const qrInfo = this.getQRCodeInfo();
    return qrInfo && qrInfo.isActive ? qrInfo.accessCode : null;
  };

  Request.prototype.revokeQRCode = async function(reason = 'Revoked') {
    const qrInfo = this.getQRCodeInfo();
    if (qrInfo) {
      qrInfo.isActive = false;
      qrInfo.revokedAt = new Date();
      qrInfo.revocationReason = reason;
      this.setQRCodeInfo(qrInfo);
      await this.save();
    }
  };

  Request.prototype.canGenerateQR = function() {
    return this.status === 'approved' && !this.hasActiveQRCode();
  };

  Request.prototype.getAccessPermissions = function() {
    const qrInfo = this.getQRCodeInfo();
    
    return {
      canGenerateQR: this.canGenerateQR(),
      canRevokeQR: this.hasActiveQRCode(),
      hasActiveQR: this.hasActiveQRCode(),
      qrExpiry: qrInfo ? qrInfo.expiresAt : null,
      accessCode: this.getAccessCode(),
      qrUrl: this.getQRCodeUrl(),
      qrGeneratedAt: qrInfo ? qrInfo.generatedAt : null,
      qrIsActive: qrInfo ? qrInfo.isActive : false
    };
  };

  return Request;
};