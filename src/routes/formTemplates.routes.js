// src/routes/formTemplates.routes.js
const express = require('express');
const { 
  FormTemplatesController, 
  templateIdValidation, 
  createTemplateValidation, 
  updateTemplateValidation,
  duplicateTemplateValidation,
  validateFormDataValidation,
  createCategoryValidation
} = require('../controllers/formTemplates.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { requireAdmin, requireManager } = require('../middleware/rbac.middleware');

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);

// Template routes
router.get('/', FormTemplatesController.getTemplates);
router.get('/stats', requireManager, FormTemplatesController.getTemplateStats);
router.get('/:templateId', templateIdValidation, FormTemplatesController.getTemplateById);
router.post('/', requireManager, createTemplateValidation, FormTemplatesController.createTemplate);
router.put('/:templateId', requireManager, updateTemplateValidation, FormTemplatesController.updateTemplate);
router.post('/:templateId/duplicate', requireManager, duplicateTemplateValidation, FormTemplatesController.duplicateTemplate);
router.delete('/:templateId', requireAdmin, templateIdValidation, FormTemplatesController.deleteTemplate);

// Validation routes
router.post('/:templateId/validate', validateFormDataValidation, FormTemplatesController.validateFormData);

// Category routes
router.get('/categories/list', FormTemplatesController.getCategories);
router.post('/categories', requireAdmin, createCategoryValidation, FormTemplatesController.createCategory);

module.exports = router;