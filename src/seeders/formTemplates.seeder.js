// src/seeders/formTemplates.seeder.js
const { FormTemplate, ApprovalConfig, TemplateCategory, User } = require('../models');
const logger = require('../utils/logger');

class FormTemplateSeeder {
  async createCategories() {
    const categories = [
      {
        name: 'IT Security',
        description: 'Information Technology and Security related requests',
        color: '#dc3545',
        sortOrder: 1
      },
      {
        name: 'Server Room Access Request',
        description: 'Request physical access to server rooms',
        color: '#28a745',
        sortOrder: 2
      },
      {
        name:"Switch Room Access Request",
        description:"Request physical access to switch rooms",
        color:"#28a745",
        sortOrder:3
      }
    ];

    logger.info('Creating template categories...');
    
    for (const categoryData of categories) {
      try {
        const [category, created] = await TemplateCategory.findOrCreate({
          where: { name: categoryData.name },
          defaults: categoryData,
        });
        
        if (created) {
          logger.info(`Created category: ${category.name}`);
        } else {
          logger.info(`Category already exists: ${category.name}`);
        }
      } catch (error) {
        logger.error(`Failed to create category ${categoryData.name}:`, error.message);
      }
    }
  }

  async createFormTemplates() {
    // Get admin user for template creation
    const adminUser = await User.findOne({ where: { role: 'admin' } });
    if (!adminUser) {
      logger.error('Admin user not found. Cannot create form templates.');
      return;
    }

    const templates = [
      {
        templateName: 'IT System Access Request',
        description: 'Request access to IT systems and applications',
        category: 'IT Security',
        formSchema: {
          fields: [
            {
              type: 'text',
              name: 'requestTitle',
              label: 'Request Title',
              required: true,
              placeholder: 'Brief description of access needed'
            },
            {
              type: 'select',
              name: 'accessType',
              label: 'Access Type',
              required: true,
              options: [
                { value: 'new', label: 'New Access' },
                { value: 'modify', label: 'Modify Existing Access' },
                { value: 'temporary', label: 'Temporary Access' }
              ]
            },
            {
              type: 'multiselect',
              name: 'systemAccess',
              label: 'Systems Requiring Access',
              required: true,
              options: [
                { value: 'network_management', label: 'Network Management System' },
                { value: 'billing_system', label: 'Billing System' },
                { value: 'customer_management', label: 'Customer Management' },
                { value: 'inventory_management', label: 'Inventory Management' },
                { value: 'monitoring_tools', label: 'Network Monitoring Tools' }
              ]
            },
            {
              type: 'select',
              name: 'accessLevel',
              label: 'Access Level Required',
              required: true,
              options: [
                { value: 'read_only', label: 'Read Only' },
                { value: 'read_write', label: 'Read/Write' },
                { value: 'administrator', label: 'Administrator' }
              ]
            },
            {
              type: 'textarea',
              name: 'businessJustification',
              label: 'Business Justification',
              required: true,
              maxLength: 1000,
              placeholder: 'Explain why this access is needed and how it relates to your job responsibilities'
            },
            {
              type: 'select',
              name: 'duration',
              label: 'Access Duration',
              required: true,
              options: [
                { value: 'permanent', label: 'Permanent' },
                { value: '30_days', label: '30 Days' },
                { value: '60_days', label: '60 Days' },
                { value: '90_days', label: '90 Days' }
              ]
            },
            {
              type: 'date',
              name: 'startDate',
              label: 'Required Start Date',
              required: true
            },
            {
              type: 'text',
              name: 'supervisorApproval',
              label: 'Supervisor Approval',
              required: true,
              placeholder: 'Name and title of approving supervisor'
            },
            {
              type: 'checkbox',
              name: 'complianceAcknowledgment',
              label: 'I acknowledge that I will comply with all IT security policies and procedures',
              required: true
            }
          ]
        },
        approvers: [
          { userId: 2, name: 'John Doe', role: 'IT Manager', order: 1 },
          { userId: 1, name: 'Admin', role: 'System Administrator', order: 2 }
        ],
        approverMode: 'sequential'
      }
    ];

    logger.info('Creating form templates...');
    
    for (const templateData of templates) {
      try {
        const [template, created] = await FormTemplate.findOrCreate({
          where: { templateName: templateData.templateName },
          defaults: {
            templateName: templateData.templateName,
            description: templateData.description,
            category: templateData.category,
            formSchema: JSON.stringify(templateData.formSchema),
            createdBy: adminUser.id,
          },
        });
        
        if (created) {
          logger.info(`Created template: ${template.templateName}`);
          
          // Create approval configuration
          await ApprovalConfig.create({
            templateId: template.id,
            approverMode: templateData.approverMode,
            approvers: JSON.stringify(templateData.approvers),
          });
          
          logger.info(`Created approval config for: ${template.templateName}`);
        } else {
          logger.info(`Template already exists: ${template.templateName}`);
        }
      } catch (error) {
        logger.error(`Failed to create template ${templateData.templateName}:`, error.message);
      }
    }
  }

  async seedAll() {
    try {
      await this.createCategories();
      await this.createFormTemplates();
      logger.info('Form template seeding completed successfully!');
    } catch (error) {
      logger.error('Form template seeding failed:', error);
      throw error;
    }
  }
}

module.exports = new FormTemplateSeeder();