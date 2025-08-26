// src/models/ApprovalConfig.js
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const ApprovalConfig = sequelize.define('ApprovalConfig', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    templateId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'form_templates',
        key: 'id',
      },
    },
    approverMode: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'sequential',
      validate: {
        isIn: [['sequential', 'parallel']],
      },
    },
    approvers: {
      type: DataTypes.TEXT, // JSON string
      allowNull: false,
      defaultValue: '[]',
      validate: {
        isValidJSON(value) {
          try {
            const parsed = JSON.parse(value);
            if (!Array.isArray(parsed)) {
              throw new Error('Approvers must be an array');
            }
          } catch (error) {
            throw new Error('Invalid JSON format for approvers');
          }
        },
      },
    },
  }, {
    tableName: 'approval_configs',
    indexes: [
      { fields: ['templateId'] },
      { fields: ['approverMode'] },
    ],
  });

  // Instance methods
  ApprovalConfig.prototype.getApprovers = function() {
    try {
      return JSON.parse(this.approvers);
    } catch (error) {
      return [];
    }
  };

  ApprovalConfig.prototype.setApprovers = function(approversList) {
    this.approvers = JSON.stringify(approversList);
  };

  ApprovalConfig.prototype.getApproverCount = function() {
    return this.getApprovers().length;
  };

  return ApprovalConfig;
};