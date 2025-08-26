// src/config/database.js
const { Sequelize } = require('sequelize');
const config = require('./environment');

const sequelize = new Sequelize(
  config.db.database,
  config.db.username,
  config.db.password,
  {
    host: config.db.host,
    port: config.db.port,
    dialect: config.db.dialect,
    dialectOptions: {
      options: {
        encrypt: false, // Set to true for Azure
        trustServerCertificate: true, // For self-signed certificates
      },
    },
    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
    logging: config.nodeEnv === 'development' ? console.log : false,
    define: {
      timestamps: true,
      underscored: false, // Use camelCase
      createdAt: 'createdAt',
      updatedAt: 'updatedAt',
    },
  }
);

module.exports = sequelize;