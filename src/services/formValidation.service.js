// src/services/formValidation.service.js
const Joi = require('joi');
const logger = require('../utils/logger');

class FormValidationService {
  constructor() {
    this.supportedFieldTypes = [
      'text', 'email', 'tel', 'number', 'textarea', 'password',
      'select', 'multiselect', 'checkbox', 'radio', 'date', 'datetime',
      'file', 'signature', 'container', 'columns', 'grid', 'divider', 'html'
    ];
  }

  /**
   * Validate form schema structure
   */
  validateFormSchema(schema) {
    const schemaValidation = Joi.object({
      fields: Joi.array().items(Joi.object()).required(),
      title: Joi.string().optional(),
      description: Joi.string().optional(),
    });

    const { error } = schemaValidation.validate(schema);
    if (error) {
      return { valid: false, errors: [error.details[0].message] };
    }

    return this.validateFields(schema.fields);
  }

  /**
   * Validate individual fields
   */
  validateFields(fields, path = '') {
    const errors = [];

    fields.forEach((field, index) => {
      const fieldPath = path ? `${path}.fields[${index}]` : `fields[${index}]`;
      const fieldErrors = this.validateField(field, fieldPath);
      errors.push(...fieldErrors);
    });

    return { valid: errors.length === 0, errors };
  }

  /**
   * Validate a single field
   */
  validateField(field, path) {
    const errors = [];

    // Required properties
    if (!field.type) {
      errors.push(`${path}: Field type is required`);
      return errors;
    }

    if (!this.supportedFieldTypes.includes(field.type)) {
      errors.push(`${path}: Unsupported field type '${field.type}'`);
      return errors;
    }

    if (!field.name && !['container', 'columns', 'grid', 'divider', 'html'].includes(field.type)) {
      errors.push(`${path}: Field name is required for ${field.type} fields`);
    }

    if (!field.label && !['container', 'columns', 'grid', 'divider', 'html'].includes(field.type)) {
      errors.push(`${path}: Field label is required for ${field.type} fields`);
    }

    // Type-specific validation
    switch (field.type) {
      case 'select':
      case 'multiselect':
      case 'radio':
        if (!field.options || !Array.isArray(field.options) || field.options.length === 0) {
          errors.push(`${path}: Options array is required for ${field.type} fields`);
        } else {
          field.options.forEach((option, optionIndex) => {
            if (!option.value || !option.label) {
              errors.push(`${path}.options[${optionIndex}]: Both value and label are required`);
            }
          });
        }
        break;

      case 'number':
        if (field.min !== undefined && field.max !== undefined && field.min > field.max) {
          errors.push(`${path}: Min value cannot be greater than max value`);
        }
        break;

      case 'text':
      case 'textarea':
        if (field.minLength !== undefined && field.maxLength !== undefined && field.minLength > field.maxLength) {
          errors.push(`${path}: minLength cannot be greater than maxLength`);
        }
        break;

      case 'container':
      case 'columns':
      case 'grid':
        if (field.children && Array.isArray(field.children)) {
          const childValidation = this.validateFields(field.children, `${path}.children`);
          errors.push(...childValidation.errors);
        }
        break;

      case 'file':
        if (field.acceptedTypes && !Array.isArray(field.acceptedTypes)) {
          errors.push(`${path}: acceptedTypes must be an array`);
        }
        if (field.maxSize && (typeof field.maxSize !== 'number' || field.maxSize <= 0)) {
          errors.push(`${path}: maxSize must be a positive number`);
        }
        break;
    }

    return errors;
  }

  /**
   * Validate form data against schema
   */
  validateFormData(data, schema) {
    const errors = {};
    const fields = schema.fields || [];

    this.validateFieldsData(data, fields, errors);

    return {
      valid: Object.keys(errors).length === 0,
      errors
    };
  }

  /**
   * Recursively validate form data
   */
  validateFieldsData(data, fields, errors, prefix = '') {
    fields.forEach(field => {
      if (['container', 'columns', 'grid'].includes(field.type)) {
        if (field.children) {
          this.validateFieldsData(data, field.children, errors, prefix);
        }
        return;
      }

      if (['divider', 'html'].includes(field.type)) {
        return; // No validation needed for display-only fields
      }

      const fieldName = prefix ? `${prefix}.${field.name}` : field.name;
      const value = data[field.name];

      // Required field validation
      if (field.required && (value === undefined || value === null || value === '')) {
        errors[fieldName] = `${field.label} is required`;
        return;
      }

      // Skip validation if field is empty and not required
      if (value === undefined || value === null || value === '') {
        return;
      }

      // Type-specific validation
      switch (field.type) {
        case 'email':
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
            errors[fieldName] = `${field.label} must be a valid email address`;
          }
          break;

        case 'tel':
          if (!/^\+?[\d\s\-\(\)]+$/.test(value)) {
            errors[fieldName] = `${field.label} must be a valid phone number`;
          }
          break;

        case 'number':
          if (isNaN(value)) {
            errors[fieldName] = `${field.label} must be a valid number`;
          } else {
            const numValue = parseFloat(value);
            if (field.min !== undefined && numValue < field.min) {
              errors[fieldName] = `${field.label} must be at least ${field.min}`;
            }
            if (field.max !== undefined && numValue > field.max) {
              errors[fieldName] = `${field.label} must be at most ${field.max}`;
            }
          }
          break;

        case 'text':
        case 'textarea':
          if (field.minLength && value.length < field.minLength) {
            errors[fieldName] = `${field.label} must be at least ${field.minLength} characters`;
          }
          if (field.maxLength && value.length > field.maxLength) {
            errors[fieldName] = `${field.label} must be at most ${field.maxLength} characters`;
          }
          break;

        case 'select':
        case 'radio':
          if (field.options && !field.options.find(opt => opt.value === value)) {
            errors[fieldName] = `${field.label} contains an invalid option`;
          }
          break;

        case 'multiselect':
          if (!Array.isArray(value)) {
            errors[fieldName] = `${field.label} must be an array`;
          } else if (field.options) {
            const validValues = field.options.map(opt => opt.value);
            const invalidValues = value.filter(v => !validValues.includes(v));
            if (invalidValues.length > 0) {
              errors[fieldName] = `${field.label} contains invalid options: ${invalidValues.join(', ')}`;
            }
          }
          break;

        case 'checkbox':
          if (typeof value !== 'boolean') {
            errors[fieldName] = `${field.label} must be true or false`;
          }
          break;

        case 'date':
        case 'datetime':
          if (!Date.parse(value)) {
            errors[fieldName] = `${field.label} must be a valid date`;
          }
          break;
      }
    });
  }

  /**
   * Get all field names from schema (for data extraction)
   */
  getFieldNames(fields, names = []) {
    fields.forEach(field => {
      if (['container', 'columns', 'grid'].includes(field.type)) {
        if (field.children) {
          this.getFieldNames(field.children, names);
        }
      } else if (!['divider', 'html'].includes(field.type) && field.name) {
        names.push(field.name);
      }
    });
    return names;
  }
}

module.exports = new FormValidationService();