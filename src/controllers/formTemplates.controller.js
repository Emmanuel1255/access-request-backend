// src/controllers/formTemplates.controller.js
const { FormTemplate, ApprovalConfig, User, TemplateCategory } = require('../models');
const FormValidationService = require('../services/formValidation.service');
const { ResponseHelper, asyncHandler } = require('../utils/helpers');
const { body, validationResult, param, query } = require('express-validator');
const { Op } = require('sequelize');
const logger = require('../utils/logger');

class FormTemplatesController {
  /**
   * Get all form templates with filtering and pagination
   */
  getTemplates = asyncHandler(async (req, res) => {
    const {
      page = 1,
      limit = 10,
      search = '',
      category = '',
      isActive = '',
      createdBy = '',
      sortBy = 'createdAt',
      sortOrder = 'DESC'
    } = req.query;

    const offset = (parseInt(page) - 1) * parseInt(limit);
    const whereClause = {};

    // Apply filters
    if (search) {
      whereClause[Op.or] = [
        { templateName: { [Op.like]: `%${search}%` } },
        { description: { [Op.like]: `%${search}%` } }
      ];
    }

    if (category) whereClause.category = category;
    if (isActive !== '') whereClause.isActive = isActive === 'true';
    if (createdBy) whereClause.createdBy = createdBy;

    const { count, rows } = await FormTemplate.findAndCountAll({
      where: whereClause,
      include: [
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'username', 'email']
        },
        {
          model: ApprovalConfig,
          as: 'approvalConfig',
          required: false
        }
      ],
      limit: parseInt(limit),
      offset,
      order: [[sortBy, sortOrder.toUpperCase()]],
    });

    const templates = rows.map(template => {
      const templateData = template.toJSON();
      return {
        ...templateData,
        formSchema: template.getFormSchema(),
        fieldCount: template.getFieldCount(),
        requiredFieldCount: template.getRequiredFieldCount(),
        approvers: templateData.approvalConfig ? 
          JSON.parse(templateData.approvalConfig.approvers) : [],
        approverMode: templateData.approvalConfig?.approverMode || 'sequential'
      };
    });

    return ResponseHelper.success(res, {
      templates,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count,
        pages: Math.ceil(count / parseInt(limit))
      }
    }, 'Templates retrieved successfully');
  });

  /**
   * Get template by ID with full details
   */
  getTemplateById = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { templateId } = req.params;
    
    const template = await FormTemplate.findOne({
      where: { id: templateId },
      include: [
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'username', 'email']
        },
        {
          model: ApprovalConfig,
          as: 'approvalConfig',
          required: false
        }
      ]
    });

    if (!template) {
      return ResponseHelper.notFound(res, 'Template not found');
    }

    const templateData = {
      ...template.toJSON(),
      formSchema: template.getFormSchema(),
      fieldCount: template.getFieldCount(),
      requiredFieldCount: template.getRequiredFieldCount(),
      approvers: template.approvalConfig ? 
        JSON.parse(template.approvalConfig.approvers) : [],
      approverMode: template.approvalConfig?.approverMode || 'sequential'
    };

    return ResponseHelper.success(res, templateData, 'Template retrieved successfully');
  });

  /**
   * Create new template
   */
  createTemplate = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { templateName, description, category, formSchema, approvers } = req.body;

    // Validate form schema
    const schemaValidation = FormValidationService.validateFormSchema(formSchema);
    if (!schemaValidation.valid) {
      return ResponseHelper.validationError(res, schemaValidation.errors.map(error => ({
        field: 'formSchema',
        message: error
      })));
    }

    // Check if template name already exists
    const existingTemplate = await FormTemplate.findOne({
      where: { templateName }
    });

    if (existingTemplate) {
      return ResponseHelper.error(res, 'Template name already exists', 409);
    }

    // Create template
    const template = await FormTemplate.create({
      templateName,
      description,
      category,
      formSchema: JSON.stringify(formSchema),
      createdBy: req.user.id,
    });

    // Create approval configuration if provided
    if (approvers && Array.isArray(approvers.approvers) && approvers.approvers.length > 0) {
      await ApprovalConfig.create({
        templateId: template.id,
        approverMode: approvers.mode || 'sequential',
        approvers: JSON.stringify(approvers.approvers),
      });
    }

    // Fetch complete template data
    const completeTemplate = await FormTemplate.findOne({
      where: { id: template.id },
      include: [
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'username', 'email']
        },
        {
          model: ApprovalConfig,
          as: 'approvalConfig',
          required: false
        }
      ]
    });

    const responseTemplate = {
      ...completeTemplate.toJSON(),
      formSchema: completeTemplate.getFormSchema(),
      fieldCount: completeTemplate.getFieldCount(),
      requiredFieldCount: completeTemplate.getRequiredFieldCount(),
    };

    logger.info(`Template created: ${templateName} by ${req.user.username}`);

    return ResponseHelper.success(res, responseTemplate, 'Template created successfully', 201);
  });

  /**
   * Update template
   */
  updateTemplate = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { templateId } = req.params;
    const { templateName, description, category, formSchema, approvers } = req.body;

    const template = await FormTemplate.findByPk(templateId, {
      include: [{ model: ApprovalConfig, as: 'approvalConfig' }]
    });

    if (!template) {
      return ResponseHelper.notFound(res, 'Template not found');
    }

    // Validate form schema if provided
    if (formSchema) {
      const schemaValidation = FormValidationService.validateFormSchema(formSchema);
      if (!schemaValidation.valid) {
        return ResponseHelper.validationError(res, schemaValidation.errors.map(error => ({
          field: 'formSchema',
          message: error
        })));
      }
    }

    // Check template name conflict
    if (templateName && templateName !== template.templateName) {
      const existingTemplate = await FormTemplate.findOne({
        where: { 
          templateName,
          id: { [Op.ne]: templateId }
        }
      });

      if (existingTemplate) {
        return ResponseHelper.error(res, 'Template name already exists', 409);
      }
    }

    // Update template
    const updateData = {};
    if (templateName) updateData.templateName = templateName;
    if (description !== undefined) updateData.description = description;
    if (category) updateData.category = category;
    if (formSchema) updateData.formSchema = JSON.stringify(formSchema);

    await template.update(updateData);

    // Update approval configuration
    if (approvers) {
      if (template.approvalConfig) {
        await template.approvalConfig.update({
          approverMode: approvers.mode || 'sequential',
          approvers: JSON.stringify(approvers.approvers || []),
        });
      } else if (Array.isArray(approvers.approvers) && approvers.approvers.length > 0) {
        await ApprovalConfig.create({
          templateId: template.id,
          approverMode: approvers.mode || 'sequential',
          approvers: JSON.stringify(approvers.approvers),
        });
      }
    }

    // Fetch updated template
    const updatedTemplate = await FormTemplate.findOne({
      where: { id: templateId },
      include: [
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'username', 'email']
        },
        {
          model: ApprovalConfig,
          as: 'approvalConfig',
          required: false
        }
      ]
    });

    const responseTemplate = {
      ...updatedTemplate.toJSON(),
      formSchema: updatedTemplate.getFormSchema(),
      fieldCount: updatedTemplate.getFieldCount(),
      requiredFieldCount: updatedTemplate.getRequiredFieldCount(),
    };

    logger.info(`Template updated: ${template.templateName} by ${req.user.username}`);

    return ResponseHelper.success(res, responseTemplate, 'Template updated successfully');
  });

  /**
   * Duplicate template
   */
  duplicateTemplate = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { templateId } = req.params;
    const { templateName } = req.body;

    const originalTemplate = await FormTemplate.findOne({
      where: { id: templateId },
      include: [{ model: ApprovalConfig, as: 'approvalConfig' }]
    });

    if (!originalTemplate) {
      return ResponseHelper.notFound(res, 'Template not found');
    }

    // Check if new template name already exists
    const existingTemplate = await FormTemplate.findOne({
      where: { templateName }
    });

    if (existingTemplate) {
      return ResponseHelper.error(res, 'Template name already exists', 409);
    }

    // Create duplicate template
    const duplicateTemplate = await FormTemplate.create({
      templateName,
      description: originalTemplate.description ? `${originalTemplate.description} (Copy)` : null,
      category: originalTemplate.category,
      formSchema: originalTemplate.formSchema,
      createdBy: req.user.id,
      version: 1, // Reset version for new template
    });

    // Duplicate approval configuration if exists
    if (originalTemplate.approvalConfig) {
      await ApprovalConfig.create({
        templateId: duplicateTemplate.id,
        approverMode: originalTemplate.approvalConfig.approverMode,
        approvers: originalTemplate.approvalConfig.approvers,
      });
    }

    logger.info(`Template duplicated: ${originalTemplate.templateName} -> ${templateName} by ${req.user.username}`);

    return ResponseHelper.success(res, {
      id: duplicateTemplate.id,
      templateName: duplicateTemplate.templateName,
      originalTemplateId: originalTemplate.id
    }, 'Template duplicated successfully', 201);
  });

  /**
   * Delete template (soft delete)
   */
  deleteTemplate = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { templateId } = req.params;

    const template = await FormTemplate.findByPk(templateId);
    if (!template) {
      return ResponseHelper.notFound(res, 'Template not found');
    }

    // Soft delete by setting isActive to false
    await template.update({ isActive: false });

    logger.info(`Template deleted: ${template.templateName} by ${req.user.username}`);

    return ResponseHelper.success(res, null, 'Template deleted successfully');
  });

  /**
   * Get template categories
   */
  getCategories = asyncHandler(async (req, res) => {
    const categories = await TemplateCategory.findAll({
      where: { isActive: true },
      order: [['sortOrder', 'ASC'], ['name', 'ASC']],
      include: [{
        model: FormTemplate,
        as: 'templates',
        attributes: ['id'],
        where: { isActive: true },
        required: false
      }]
    });

    const categoriesWithCount = categories.map(category => ({
      ...category.toJSON(),
      templateCount: category.templates?.length || 0
    }));

    return ResponseHelper.success(res, categoriesWithCount, 'Categories retrieved successfully');
  });

  /**
   * Create template category
   */
  createCategory = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { name, description, color, sortOrder } = req.body;

    // Check if category already exists
    const existingCategory = await TemplateCategory.findOne({
      where: { name }
    });

    if (existingCategory) {
      return ResponseHelper.error(res, 'Category already exists', 409);
    }

    const category = await TemplateCategory.create({
      name,
      description,
      color,
      sortOrder: sortOrder || 0
    });

    logger.info(`Template category created: ${name} by ${req.user.username}`);

    return ResponseHelper.success(res, category, 'Category created successfully', 201);
  });

  /**
   * Validate form data against template schema
   */
  validateFormData = asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return ResponseHelper.validationError(res, errors.array());
    }

    const { templateId } = req.params;
    const { formData } = req.body;

    const template = await FormTemplate.findByPk(templateId);
    if (!template) {
      return ResponseHelper.notFound(res, 'Template not found');
    }

    const schema = template.getFormSchema();
    const validation = FormValidationService.validateFormData(formData, schema);

    return ResponseHelper.success(res, {
      valid: validation.valid,
      errors: validation.errors,
      fieldNames: FormValidationService.getFieldNames(schema.fields)
    }, 'Form data validation completed');
  });

  /**
   * Get template statistics
   */
  getTemplateStats = asyncHandler(async (req, res) => {
    const totalTemplates = await FormTemplate.count();
    const activeTemplates = await FormTemplate.count({ where: { isActive: true } });
    const inactiveTemplates = totalTemplates - activeTemplates;

    const categoriesStats = await FormTemplate.findAll({
      attributes: [
        'category',
        [FormTemplate.sequelize.fn('COUNT', '*'), 'count']
      ],
      where: { isActive: true },
      group: ['category'],
      raw: true
    });

    const creatorsStats = await FormTemplate.findAll({
      attributes: [
        'createdBy',
        [FormTemplate.sequelize.fn('COUNT', '*'), 'count']
      ],
      include: [{
        model: User,
        as: 'creator',
        attributes: ['username', 'email']
      }],
      where: { isActive: true },
      group: ['createdBy', 'creator.id', 'creator.username', 'creator.email'],
      raw: false
    });

    return ResponseHelper.success(res, {
      totalTemplates,
      activeTemplates,
      inactiveTemplates,
      categoriesStats,
      creatorsStats: creatorsStats.map(stat => ({
        createdBy: stat.createdBy,
        creator: stat.creator,
        count: stat.dataValues.count
      }))
    }, 'Template statistics retrieved');
  });
}

// Validation rules
const templateIdValidation = [
  param('templateId').isInt().withMessage('Valid template ID is required'),
];

const createTemplateValidation = [
  body('templateName')
    .isLength({ min: 3, max: 255 })
    .withMessage('Template name must be 3-255 characters'),
  body('category')
    .notEmpty()
    .withMessage('Category is required'),
  body('formSchema')
    .isObject()
    .withMessage('Form schema must be an object'),
  body('formSchema.fields')
    .isArray()
    .withMessage('Form schema must have a fields array'),
  body('description')
    .optional()
    .isLength({ max: 1000 })
    .withMessage('Description must be less than 1000 characters'),
  body('approvers.mode')
    .optional()
    .isIn(['sequential', 'parallel'])
    .withMessage('Approver mode must be sequential or parallel'),
  body('approvers.approvers')
    .optional()
    .isArray()
    .withMessage('Approvers must be an array'),
];

const updateTemplateValidation = [
  ...templateIdValidation,
  body('templateName')
    .optional()
    .isLength({ min: 3, max: 255 })
    .withMessage('Template name must be 3-255 characters'),
  body('category')
    .optional()
    .notEmpty()
    .withMessage('Category cannot be empty'),
  body('formSchema')
    .optional()
    .isObject()
    .withMessage('Form schema must be an object'),
  body('description')
    .optional()
    .isLength({ max: 1000 })
    .withMessage('Description must be less than 1000 characters'),
];

const duplicateTemplateValidation = [
  ...templateIdValidation,
  body('templateName')
    .isLength({ min: 3, max: 255 })
    .withMessage('Template name must be 3-255 characters'),
];

const validateFormDataValidation = [
  ...templateIdValidation,
  body('formData')
    .isObject()
    .withMessage('Form data must be an object'),
];

const createCategoryValidation = [
  body('name')
    .isLength({ min: 2, max: 100 })
    .withMessage('Category name must be 2-100 characters'),
  body('description')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Description must be less than 500 characters'),
  body('color')
    .optional()
    .matches(/^#[0-9A-F]{6}$/i)
    .withMessage('Color must be a valid hex code'),
  body('sortOrder')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Sort order must be a non-negative integer'),
];

module.exports = {
  FormTemplatesController: new FormTemplatesController(),
  templateIdValidation,
  createTemplateValidation,
  updateTemplateValidation,
  duplicateTemplateValidation,
  validateFormDataValidation,
  createCategoryValidation,
};