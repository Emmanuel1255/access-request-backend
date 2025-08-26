// src/models/OTPCode.js
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const OTPCode = sequelize.define('OTPCode', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    code: {
      type: DataTypes.STRING(10),
      allowNull: false,
    },
    type: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'login',
      validate: {
        isIn: [['login', 'reset', 'verification']],
      },
    },
    contactInfo: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    isUsed: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    attempts: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    expiresAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },
  }, {
    tableName: 'otp_codes',
    indexes: [
      { fields: ['userId'] },
      { fields: ['code'] },
      { fields: ['type'] },
      { fields: ['isUsed'] },
      { fields: ['expiresAt'] },
    ],
  });

  return OTPCode;
};