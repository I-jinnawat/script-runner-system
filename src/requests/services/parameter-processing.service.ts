import { Injectable } from '@nestjs/common';
import {
  StoredProcedureParameter,
  SqlParameter,
  ParameterSchema,
  ValidationResult,
  ValidationError,
  ValidationRule,
} from '../interfaces/stored-procedure.interfaces';
import { InvalidParameterException } from '../exceptions/stored-procedure.exceptions';

/**
 * Service responsible for processing stored procedure parameters
 * Handles validation, conversion, and schema generation for parameter handling
 */
@Injectable()
export class ParameterProcessingService {
  /**
   * Validates input data against stored procedure parameter requirements
   * @param parameters Array of stored procedure parameter definitions
   * @param inputData User-provided input data from form
   * @returns ValidationResult indicating success/failure and any errors
   */
  validateParameters(
    parameters: StoredProcedureParameter[],
    inputData: Record<string, any>,
  ): ValidationResult {
    const errors: ValidationError[] = [];

    for (const param of parameters) {
      // Skip output-only parameters
      if (param.isOutput && !param.name.includes('input')) {
        continue;
      }

      const value = inputData[param.name];
      const paramErrors = this.validateSingleParameter(param, value);
      errors.push(...paramErrors);
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  /**
   * Converts form data to SQL parameters for stored procedure execution
   * @param parameters Array of stored procedure parameter definitions
   * @param formData User-provided form data
   * @returns Array of SqlParameter objects ready for execution
   */
  convertFormDataToSqlParameters(
    parameters: StoredProcedureParameter[],
    formData: Record<string, any>,
  ): SqlParameter[] {
    const sqlParameters: SqlParameter[] = [];

    for (const param of parameters) {
      const value = formData[param.name];
      
      // Skip if no value provided and parameter is optional
      if (value === undefined && !param.isRequired) {
        continue;
      }

      const sqlParam: SqlParameter = {
        name: param.name,
        value: this.convertValueToSqlType(value, param.dataType),
        type: this.mapDataTypeToSqlType(param.dataType),
        direction: param.isOutput ? 'output' : 'input',
      };

      sqlParameters.push(sqlParam);
    }

    return sqlParameters;
  }

  /**
   * Generates parameter schema for frontend form generation
   * @param parameters Array of stored procedure parameter definitions
   * @returns ParameterSchema object for dynamic form creation
   */
  generateParameterSchema(parameters: StoredProcedureParameter[]): ParameterSchema {
    const schema: ParameterSchema = {
      parameters: {},
    };

    for (const param of parameters) {
      // Skip output-only parameters for form generation
      if (param.isOutput && !param.name.includes('input')) {
        continue;
      }

      schema.parameters[param.name] = {
        type: this.mapDataTypeToFormType(param.dataType),
        required: param.isRequired,
        maxLength: param.maxLength,
        defaultValue: param.defaultValue,
        validation: this.generateValidationRules(param),
      };
    }

    return schema;
  }

  /**
   * Validates a single parameter against its definition
   * @param param Parameter definition
   * @param value User-provided value
   * @returns Array of validation errors
   */
  private validateSingleParameter(
    param: StoredProcedureParameter,
    value: any,
  ): ValidationError[] {
    const errors: ValidationError[] = [];

    // Check required parameters
    if (param.isRequired && (value === undefined || value === null || value === '')) {
      errors.push({
        parameter: param.name,
        message: `Parameter '${param.name}' is required`,
        code: 'REQUIRED',
      });
      return errors; // Don't continue validation if required value is missing
    }

    // Skip further validation if value is empty and parameter is optional
    if (!param.isRequired && (value === undefined || value === null || value === '')) {
      return errors;
    }

    // Type-specific validation
    const typeErrors = this.validateParameterType(param, value);
    errors.push(...typeErrors);

    // Length validation for string types
    if (param.maxLength && typeof value === 'string' && value.length > param.maxLength) {
      errors.push({
        parameter: param.name,
        message: `Parameter '${param.name}' exceeds maximum length of ${param.maxLength}`,
        code: 'MAX_LENGTH',
      });
    }

    return errors;
  }

  /**
   * Validates parameter value against its expected data type
   * @param param Parameter definition
   * @param value User-provided value
   * @returns Array of validation errors
   */
  private validateParameterType(
    param: StoredProcedureParameter,
    value: any,
  ): ValidationError[] {
    const errors: ValidationError[] = [];
    const dataType = param.dataType.toLowerCase();

    switch (true) {
      case dataType.includes('int') || dataType.includes('numeric') || dataType.includes('decimal'):
        if (!this.isValidNumber(value)) {
          errors.push({
            parameter: param.name,
            message: `Parameter '${param.name}' must be a valid number`,
            code: 'INVALID_TYPE',
          });
        }
        break;

      case dataType.includes('bit') || dataType.includes('boolean'):
        if (!this.isValidBoolean(value)) {
          errors.push({
            parameter: param.name,
            message: `Parameter '${param.name}' must be a valid boolean`,
            code: 'INVALID_TYPE',
          });
        }
        break;

      case dataType.includes('date') || dataType.includes('time'):
        if (!this.isValidDate(value)) {
          errors.push({
            parameter: param.name,
            message: `Parameter '${param.name}' must be a valid date`,
            code: 'INVALID_TYPE',
          });
        }
        break;

      case dataType.includes('varchar') || dataType.includes('char') || dataType.includes('text'):
        if (typeof value !== 'string') {
          errors.push({
            parameter: param.name,
            message: `Parameter '${param.name}' must be a string`,
            code: 'INVALID_TYPE',
          });
        }
        break;
    }

    return errors;
  }

  /**
   * Converts user input value to appropriate SQL type
   * @param value User input value
   * @param dataType SQL data type
   * @returns Converted value
   */
  private convertValueToSqlType(value: any, dataType: string): any {
    if (value === undefined || value === null || value === '') {
      return null;
    }

    const type = dataType.toLowerCase();

    switch (true) {
      case type.includes('int'):
        return parseInt(value, 10);
      
      case type.includes('decimal') || type.includes('numeric') || type.includes('float'):
        return parseFloat(value);
      
      case type.includes('bit') || type.includes('boolean'):
        return this.convertToBoolean(value);
      
      case type.includes('date') || type.includes('time'):
        return new Date(value);
      
      default:
        return String(value);
    }
  }

  /**
   * Maps SQL data type to TypeORM/SQL parameter type
   * @param dataType SQL data type
   * @returns TypeORM parameter type
   */
  private mapDataTypeToSqlType(dataType: string): string {
    const type = dataType.toLowerCase();

    switch (true) {
      case type.includes('varchar') || type.includes('char') || type.includes('text'):
        return 'varchar';
      case type.includes('int'):
        return 'int';
      case type.includes('decimal') || type.includes('numeric'):
        return 'decimal';
      case type.includes('float'):
        return 'float';
      case type.includes('bit') || type.includes('boolean'):
        return 'bit';
      case type.includes('datetime'):
        return 'datetime';
      case type.includes('date'):
        return 'date';
      case type.includes('time'):
        return 'time';
      default:
        return 'varchar';
    }
  }

  /**
   * Maps SQL data type to frontend form input type
   * @param dataType SQL data type
   * @returns Frontend form input type
   */
  private mapDataTypeToFormType(dataType: string): 'string' | 'number' | 'boolean' | 'date' {
    const type = dataType.toLowerCase();

    switch (true) {
      case type.includes('int') || type.includes('decimal') || type.includes('numeric') || type.includes('float'):
        return 'number';
      case type.includes('bit') || type.includes('boolean'):
        return 'boolean';
      case type.includes('date') || type.includes('time'):
        return 'date';
      default:
        return 'string';
    }
  }

  /**
   * Generates validation rules for a parameter
   * @param param Parameter definition
   * @returns Array of validation rules
   */
  private generateValidationRules(param: StoredProcedureParameter): ValidationRule[] {
    const rules: ValidationRule[] = [];

    if (param.isRequired) {
      rules.push({
        type: 'required',
        message: `${param.name} is required`,
      });
    }

    if (param.maxLength) {
      rules.push({
        type: 'maxLength',
        value: param.maxLength,
        message: `${param.name} must not exceed ${param.maxLength} characters`,
      });
    }

    // Add type-specific validation rules
    const dataType = param.dataType.toLowerCase();
    if (dataType.includes('int') || dataType.includes('numeric') || dataType.includes('decimal')) {
      rules.push({
        type: 'pattern',
        value: '^-?\\d*\\.?\\d+$',
        message: `${param.name} must be a valid number`,
      });
    }

    return rules;
  }

  /**
   * Validates if a value is a valid number
   * @param value Value to validate
   * @returns True if valid number
   */
  private isValidNumber(value: any): boolean {
    if (typeof value === 'number') return !isNaN(value);
    if (typeof value === 'string') {
      const num = parseFloat(value);
      return !isNaN(num) && isFinite(num);
    }
    return false;
  }

  /**
   * Validates if a value is a valid boolean
   * @param value Value to validate
   * @returns True if valid boolean
   */
  private isValidBoolean(value: any): boolean {
    if (typeof value === 'boolean') return true;
    if (typeof value === 'string') {
      const lower = value.toLowerCase();
      return ['true', 'false', '1', '0', 'yes', 'no'].includes(lower);
    }
    if (typeof value === 'number') {
      return value === 0 || value === 1;
    }
    return false;
  }

  /**
   * Validates if a value is a valid date
   * @param value Value to validate
   * @returns True if valid date
   */
  private isValidDate(value: any): boolean {
    if (value instanceof Date) return !isNaN(value.getTime());
    if (typeof value === 'string') {
      const date = new Date(value);
      return !isNaN(date.getTime());
    }
    return false;
  }

  /**
   * Converts various input types to boolean
   * @param value Value to convert
   * @returns Boolean value
   */
  private convertToBoolean(value: any): boolean {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      const lower = value.toLowerCase();
      return ['true', '1', 'yes'].includes(lower);
    }
    if (typeof value === 'number') {
      return value === 1;
    }
    return false;
  }
}