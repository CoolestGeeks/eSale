import type {
  CampaignEnrollment,
  ConditionOperator,
  Contact,
  Conversation,
  JsonSchemaObject,
  Opportunity,
  ProductMatch,
  TargetType,
  WorkflowConditionGroup,
  WorkflowExecution,
} from './models';
import { isValidMoney } from './money';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

function isNonEmptyId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function validateContact(contact: Contact): ValidationResult {
  const errors: string[] = [];
  if (!isNonEmptyId(contact.id)) {
    errors.push('Contact.id must be a non-empty string.');
  }
  if (contact.companyId === '') {
    errors.push('Contact.companyId must be null (not empty string) for independent individuals.');
  } else if (contact.companyId !== null && !isNonEmptyId(contact.companyId)) {
    errors.push('Contact.companyId must be a valid non-empty ID or null.');
  }
  if (!isNonEmptyId(contact.name)) {
    errors.push('Contact.name must be a non-empty string.');
  }
  return { valid: errors.length === 0, errors };
}

export function validateTargetRelation(
  entityName: string,
  target: { targetType: TargetType; companyId: string | null; contactId: string | null },
  options?: { requireContactForCompany?: boolean }
): ValidationResult {
  const errors: string[] = [];

  if (target.companyId === '') {
    errors.push(`${entityName}.companyId must be null instead of an empty string.`);
  }
  if (target.contactId === '') {
    errors.push(`${entityName}.contactId must be null instead of an empty string.`);
  }

  if (target.targetType === 'company') {
    if (!isNonEmptyId(target.companyId)) {
      errors.push(`${entityName} with targetType='company' requires a non-empty companyId.`);
    }
    if (options?.requireContactForCompany && !isNonEmptyId(target.contactId)) {
      errors.push(`${entityName} with targetType='company' requires a non-empty contactId.`);
    }
  } else if (target.targetType === 'individual') {
    if (target.companyId !== null) {
      errors.push(`${entityName} with targetType='individual' must have companyId=null.`);
    }
    if (!isNonEmptyId(target.contactId)) {
      errors.push(`${entityName} with targetType='individual' requires a non-empty contactId.`);
    }
  } else {
    errors.push(`${entityName}.targetType must be 'company' or 'individual'.`);
  }

  return { valid: errors.length === 0, errors };
}

export function validateProductMatch(match: ProductMatch): ValidationResult {
  const base = validateTargetRelation('ProductMatch', match);
  if (!isNonEmptyId(match.productId)) {
    base.errors.push('ProductMatch.productId must be a non-empty string.');
  }
  return { valid: base.errors.length === 0, errors: base.errors };
}

export function validateCampaignEnrollment(enrollment: CampaignEnrollment): ValidationResult {
  const base = validateTargetRelation('CampaignEnrollment', enrollment);
  if (!isNonEmptyId(enrollment.campaignId)) {
    base.errors.push('CampaignEnrollment.campaignId must be a non-empty string.');
  }
  return { valid: base.errors.length === 0, errors: base.errors };
}

export function validateWorkflowExecution(execution: WorkflowExecution): ValidationResult {
  const base = validateTargetRelation('WorkflowExecution', execution);
  if (!isNonEmptyId(execution.workflowDefinitionId)) {
    base.errors.push('WorkflowExecution.workflowDefinitionId must be a non-empty string.');
  }
  if (!isNonEmptyId(execution.workflowVersionId)) {
    base.errors.push('WorkflowExecution.workflowVersionId must be a non-empty string.');
  }
  if (!isNonEmptyId(execution.campaignId)) {
    base.errors.push('WorkflowExecution.campaignId must be a non-empty string.');
  }
  return { valid: base.errors.length === 0, errors: base.errors };
}

export function validateConversation(conversation: Conversation): ValidationResult {
  const base = validateTargetRelation('Conversation', conversation, {
    requireContactForCompany: true,
  });
  if (!isNonEmptyId(conversation.campaignId)) {
    base.errors.push('Conversation.campaignId must be a non-empty string.');
  }
  return { valid: base.errors.length === 0, errors: base.errors };
}

export function validateOpportunity(opportunity: Opportunity): ValidationResult {
  const base = validateTargetRelation('Opportunity', opportunity);
  if (!isNonEmptyId(opportunity.productId)) {
    base.errors.push('Opportunity.productId must be a non-empty string.');
  }
  if (!isValidMoney(opportunity.value)) {
    base.errors.push('Opportunity.value must be a valid Money object with an ISO 4217 currency.');
  }
  return { valid: base.errors.length === 0, errors: base.errors };
}

const VALID_OPERATORS = new Set<ConditionOperator>([
  'eq',
  'neq',
  'gt',
  'gte',
  'lt',
  'lte',
  'contains',
  'exists',
  'in',
]);

const SAFE_FIELD_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)*$/;

export function validateWorkflowConditionGroup(logic: WorkflowConditionGroup): ValidationResult {
  const errors: string[] = [];
  if (!logic || (logic.combinator !== 'all' && logic.combinator !== 'any')) {
    errors.push('Condition combinator must be "all" or "any".');
    return { valid: false, errors };
  }
  if (!Array.isArray(logic.rules)) {
    errors.push('Condition rules must be an array.');
    return { valid: false, errors };
  }

  for (const rule of logic.rules) {
    if (!SAFE_FIELD_REGEX.test(rule.field)) {
      errors.push(`Invalid condition field identifier: "${rule.field}".`);
    }
    if (!VALID_OPERATORS.has(rule.operator)) {
      errors.push(`Unsupported condition operator: "${rule.operator}".`);
    }
    if (rule.operator !== 'exists' && rule.value === undefined) {
      errors.push(`Condition rule on "${rule.field}" with operator "${rule.operator}" requires a value.`);
    }
    if (rule.operator === 'in' && !Array.isArray(rule.value)) {
      errors.push(`Condition rule on "${rule.field}" with operator "in" requires an array value.`);
    }
  }

  return { valid: errors.length === 0, errors };
}

export function validateJsonSchemaObject(schema: unknown): ValidationResult {
  const errors: string[] = [];
  if (!schema || typeof schema !== 'object') {
    return { valid: false, errors: ['Schema must be an object.'] };
  }
  const s = schema as Partial<JsonSchemaObject>;
  if (s.type !== 'object') {
    errors.push('Schema.type must be "object".');
  }
  if (!s.properties || typeof s.properties !== 'object' || Array.isArray(s.properties)) {
    errors.push('Schema.properties must be a record of property definitions.');
  }
  if (!Array.isArray(s.required)) {
    errors.push('Schema.required must be an array of field names.');
  } else if (s.properties && typeof s.properties === 'object') {
    for (const reqKey of s.required) {
      if (!(reqKey in s.properties)) {
        errors.push(`Schema.required field "${reqKey}" is not declared in properties.`);
      }
    }
  }
  return { valid: errors.length === 0, errors };
}
