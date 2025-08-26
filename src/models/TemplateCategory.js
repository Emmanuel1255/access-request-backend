// src/models/TemplateCategory.js
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const TemplateCategory = sequelize.define('TemplateCategory', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
      validate: {
        notEmpty: true,
        len: [2, 100],
      },
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    color: {
      type: DataTypes.STRING(7), // Hex color code
      allowNull: true,
      validate: {
        is: /^#[0-9A-F]{6}$/i,
      },
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },
    sortOrder: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
  }, {
    tableName: 'template_categories',
    indexes: [
      { fields: ['name'] },
      { fields: ['isActive'] },
      { fields: ['sortOrder'] },
    ],
  });

  return TemplateCategory;
};