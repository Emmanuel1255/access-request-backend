// src/models/FormTemplate.js
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const FormTemplate = sequelize.define('FormTemplate', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    templateName: {
      type: DataTypes.STRING(255),
      allowNull: false,
      validate: {
        notEmpty: true,
        len: [3, 255],
      },
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    category: {
      type: DataTypes.STRING(100),
      allowNull: false,
      validate: {
        notEmpty: true,
      },
    },
    formSchema: {
      type: DataTypes.TEXT, // JSON string
      allowNull: false,
      defaultValue: '{"fields":[]}',
      validate: {
        isValidJSON(value) {
          try {
            const parsed = JSON.parse(value);
            if (!parsed.fields || !Array.isArray(parsed.fields)) {
              throw new Error('Form schema must have a fields array');
            }
          } catch (error) {
            throw new Error('Invalid JSON format for form schema');
          }
        },
      },
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },
    isDefault: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    version: {
      type: DataTypes.INTEGER,
      defaultValue: 1,
    },
    createdBy: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
  }, {
    tableName: 'form_templates',
    indexes: [
      { fields: ['templateName'] },
      { fields: ['category'] },
      { fields: ['isActive'] },
      { fields: ['isDefault'] },
      { fields: ['createdBy'] },
    ],
    hooks: {
      beforeSave: (template) => {
        // Ensure only one default template per category
        if (template.isDefault && template.changed('isDefault')) {
          return FormTemplate.update(
            { isDefault: false },
            {
              where: {
                category: template.category,
                id: { [sequelize.Sequelize.Op.ne]: template.id || 0 },
              },
            }
          );
        }
      },
    },
  });

  // Instance methods
  FormTemplate.prototype.getFormSchema = function() {
    try {
      return JSON.parse(this.formSchema);
    } catch (error) {
      return { fields: [] };
    }
  };

  FormTemplate.prototype.setFormSchema = function(schema) {
    this.formSchema = JSON.stringify(schema);
  };

  FormTemplate.prototype.getFieldCount = function() {
    const schema = this.getFormSchema();
    return this.countFields(schema.fields || []);
  };

  FormTemplate.prototype.countFields = function(fields) {
    let count = 0;
    fields.forEach(field => {
      if (['container', 'columns', 'grid'].includes(field.type)) {
        count += this.countFields(field.children || []);
      } else {
        count++;
      }
    });
    return count;
  };

  FormTemplate.prototype.getRequiredFieldCount = function() {
    const schema = this.getFormSchema();
    return this.countRequiredFields(schema.fields || []);
  };

  FormTemplate.prototype.countRequiredFields = function(fields) {
    let count = 0;
    fields.forEach(field => {
      if (['container', 'columns', 'grid'].includes(field.type)) {
        count += this.countRequiredFields(field.children || []);
      } else if (field.required) {
        count++;
      }
    });
    return count;
  };

  return FormTemplate;
};