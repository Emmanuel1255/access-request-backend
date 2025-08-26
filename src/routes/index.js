// src/routes/index.js (Add requests route)
const express = require('express');
const router = express.Router();

const authRoutes = require('./auth.routes');
const userRoutes = require('./users.routes');
const formTemplateRoutes = require('./formTemplates.routes');
const requestRoutes = require('./requests.routes');
const accessRoutes = require('./access.routes');

router.get('/', (req, res) => {
  res.json({
    message: 'Request Approval System API',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    endpoints: {
      health: '/health',
      auth: '/api/auth',
      users: '/api/users',
      formTemplates: '/api/form-templates',
      requests: '/api/requests',
    },
  });
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/form-templates', formTemplateRoutes);
router.use('/requests', requestRoutes);
router.use('/access', accessRoutes);

module.exports = router;