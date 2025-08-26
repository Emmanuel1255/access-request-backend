// src/models/RequestAttachment.js
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const RequestAttachment = sequelize.define('RequestAttachment', {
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
    fileName: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    originalName: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    filePath: {
      type: DataTypes.STRING(500),
      allowNull: false,
    },
    fileSize: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    mimeType: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    uploadedBy: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    uploadedByName: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    attachmentType: {
      type: DataTypes.STRING(50),
      defaultValue: 'document',
      validate: {
        isIn: [['document', 'image', 'signature', 'supporting_doc', 'evidence']],
      },
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    isPublic: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },
    checksum: {
      type: DataTypes.STRING(64),
      allowNull: true,
    },
    metadata: {
      type: DataTypes.TEXT, // JSON for additional data (dimensions, etc.)
      allowNull: true,
      defaultValue: '{}',
    },
  }, {
    tableName: 'request_attachments',
    indexes: [
      { fields: ['requestId'] },
      { fields: ['uploadedBy'] },
      { fields: ['attachmentType'] },
      { fields: ['mimeType'] },
      { fields: ['fileName'] },
      { fields: ['checksum'] },
    ],
  });

  // Instance methods
  RequestAttachment.prototype.getMetadata = function() {
    try {
      return JSON.parse(this.metadata || '{}');
    } catch (error) {
      return {};
    }
  };

  RequestAttachment.prototype.setMetadata = function(data) {
    this.metadata = JSON.stringify(data);
  };

  RequestAttachment.prototype.getFileExtension = function() {
    return this.fileName.split('.').pop().toLowerCase();
  };

  RequestAttachment.prototype.isImage = function() {
    const imageTypes = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'];
    return imageTypes.includes(this.getFileExtension());
  };

  RequestAttachment.prototype.isDocument = function() {
    const docTypes = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt'];
    return docTypes.includes(this.getFileExtension());
  };

  RequestAttachment.prototype.getFileSizeFormatted = function() {
    const size = this.fileSize;
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    if (size < 1024 * 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
    return `${(size / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  };

  return RequestAttachment;
};