'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.bulkInsert('form_templates', [
      {
        id: 1,
        templateName: 'Leave Request',
        description: 'Standard leave request form for all types of leave',
        category: 'HR',
        formSchema: JSON.stringify({
          fields: [
            {
              id: 'leave_type',
              type: 'select',
              label: 'Type of Leave',
              required: true,
              options: ['Annual Leave', 'Sick Leave', 'Personal Leave', 'Maternity/Paternity Leave', 'Emergency Leave']
            },
            {
              id: 'start_date',
              type: 'date',
              label: 'Start Date',
              required: true
            },
            {
              id: 'end_date',
              type: 'date',
              label: 'End Date',
              required: true
            },
            {
              id: 'reason',
              type: 'textarea',
              label: 'Reason for Leave',
              required: true,
              rows: 4
            },
            {
              id: 'emergency_contact',
              type: 'text',
              label: 'Emergency Contact',
              required: false
            }
          ]
        }),
        isActive: true,
        isDefault: true,
        version: 1,
        createdBy: 1,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 2,
        templateName: 'IT Equipment Request',
        description: 'Request for new IT equipment or hardware',
        category: 'IT',
        formSchema: JSON.stringify({
          fields: [
            {
              id: 'equipment_type',
              type: 'select',
              label: 'Equipment Type',
              required: true,
              options: ['Laptop', 'Desktop', 'Monitor', 'Printer', 'Phone', 'Tablet', 'Other']
            },
            {
              id: 'justification',
              type: 'textarea',
              label: 'Business Justification',
              required: true,
              rows: 4
            },
            {
              id: 'preferred_specs',
              type: 'textarea',
              label: 'Preferred Specifications',
              required: false,
              rows: 3
            },
            {
              id: 'urgency',
              type: 'select',
              label: 'Urgency Level',
              required: true,
              options: ['Low', 'Medium', 'High', 'Critical']
            },
            {
              id: 'budget_estimate',
              type: 'number',
              label: 'Estimated Budget ($)',
              required: false
            }
          ]
        }),
        isActive: true,
        isDefault: true,
        version: 1,
        createdBy: 1,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 3,
        templateName: 'Purchase Order Request',
        description: 'Request for purchasing goods or services',
        category: 'Finance',
        formSchema: JSON.stringify({
          fields: [
            {
              id: 'vendor_name',
              type: 'text',
              label: 'Vendor Name',
              required: true
            },
            {
              id: 'item_description',
              type: 'textarea',
              label: 'Item/Service Description',
              required: true,
              rows: 4
            },
            {
              id: 'quantity',
              type: 'number',
              label: 'Quantity',
              required: true
            },
            {
              id: 'unit_price',
              type: 'number',
              label: 'Unit Price ($)',
              required: true
            },
            {
              id: 'total_amount',
              type: 'number',
              label: 'Total Amount ($)',
              required: true
            },
            {
              id: 'delivery_date',
              type: 'date',
              label: 'Required Delivery Date',
              required: true
            },
            {
              id: 'cost_center',
              type: 'text',
              label: 'Cost Center Code',
              required: true
            }
          ]
        }),
        isActive: true,
        isDefault: true,
        version: 1,
        createdBy: 1,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 4,
        templateName: 'Facility Access Request',
        description: 'Request for physical access to facilities or buildings',
        category: 'Access',
        formSchema: JSON.stringify({
          fields: [
            {
              id: 'facility_name',
              type: 'select',
              label: 'Facility/Building',
              required: true,
              options: ['Main Office', 'Warehouse', 'Data Center', 'Research Lab', 'Manufacturing Floor']
            },
            {
              id: 'access_type',
              type: 'select',
              label: 'Access Type',
              required: true,
              options: ['Permanent', 'Temporary', 'Visitor', 'Contractor']
            },
            {
              id: 'access_areas',
              type: 'checkbox',
              label: 'Specific Areas',
              required: true,
              options: ['Reception', 'Office Areas', 'Meeting Rooms', 'Cafeteria', 'Parking', 'Restricted Areas']
            },
            {
              id: 'start_date',
              type: 'date',
              label: 'Access Start Date',
              required: true
            },
            {
              id: 'end_date',
              type: 'date',
              label: 'Access End Date',
              required: false
            },
            {
              id: 'business_purpose',
              type: 'textarea',
              label: 'Business Purpose',
              required: true,
              rows: 3
            },
            {
              id: 'escort_required',
              type: 'radio',
              label: 'Escort Required?',
              required: true,
              options: ['Yes', 'No']
            }
          ]
        }),
        isActive: true,
        isDefault: true,
        version: 1,
        createdBy: 1,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 5,
        templateName: 'Maintenance Request',
        description: 'Request for facility or equipment maintenance',
        category: 'Operations',
        formSchema: JSON.stringify({
          fields: [
            {
              id: 'maintenance_type',
              type: 'select',
              label: 'Maintenance Type',
              required: true,
              options: ['Routine Maintenance', 'Emergency Repair', 'Preventive Maintenance', 'Upgrade']
            },
            {
              id: 'location',
              type: 'text',
              label: 'Location/Room Number',
              required: true
            },
            {
              id: 'equipment_id',
              type: 'text',
              label: 'Equipment ID (if applicable)',
              required: false
            },
            {
              id: 'issue_description',
              type: 'textarea',
              label: 'Issue Description',
              required: true,
              rows: 4
            },
            {
              id: 'priority_level',
              type: 'select',
              label: 'Priority Level',
              required: true,
              options: ['Low', 'Medium', 'High', 'Emergency']
            },
            {
              id: 'preferred_time',
              type: 'select',
              label: 'Preferred Maintenance Time',
              required: false,
              options: ['Business Hours', 'After Hours', 'Weekend', 'Any Time']
            }
          ]
        }),
        isActive: true,
        isDefault: true,
        version: 1,
        createdBy: 1,
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ]);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.bulkDelete('form_templates', null, {});
  }
};
