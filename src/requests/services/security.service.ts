import { Injectable, Logger } from '@nestjs/common';
import { SqlParameter } from '../interfaces/stored-procedure.interfaces';
import { InvalidParameterException } from '../exceptions/stored-procedure.exceptions';

/**
 * Service responsible for security validations and input sanitization
 * Provides protection against SQL injection and other security threats
 */
@Injectable()
export class SecurityService {
  private readonly logger = new Logger(SecurityService.name);

  // Patterns that could indicate SQL injection attempts
  private readonly SQL_INJECTION_PATTERNS = [
    /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC|EXECUTE|UNION|SCRIPT)\b)/gi,
    /(--|\/\*|\*\/|;|'|"|`)/g,
    /(\bOR\b|\bAND\b).*(\b=\b|\b<\b|\b>\b)/gi,
    /(\bUNION\b.*\bSELECT\b)/gi,
    /(\bEXEC\b|\bEXECUTE\b).*\(/gi,
    /(\bCAST\b|\bCONVERT\b).*\(/gi,
    /(\bCHAR\b|\bASCII\b|\bCONCAT\b).*\(/gi
  ];

  // Dangerous characters that should be escaped or rejected
  private readonly DANGEROUS_CHARS = [
    "'", '"', ';', '--', '/*', '*/'
  ];

  // Maximum allowed string lengths for different parameter types
  private readonly MAX_STRING_LENGTHS = {
    default: 8000,
    varchar: 8000,
    nvarchar: 4000,
    char: 8000,
    nchar: 4000,
    text: 2147483647
  };

  /**
   * Validates and sanitizes stored procedure parameters to prevent SQL injection
   * @param parameters Array of SQL parameters to validate
   * @param procedureName Name of the stored procedure for logging
   * @returns Sanitized parameters
   */
  validateAndSanitizeParameters(
    parameters: SqlParameter[],
    procedureName: string
  ): SqlParameter[] {
    this.logger.debug(`Validating ${parameters.length} parameters for procedure: ${procedureName}`);

    const sanitizedParameters: SqlParameter[] = [];

    for (const param of parameters) {
      try {
        const sanitizedParam = this.sanitizeParameter(param, procedureName);
        sanitizedParameters.push(sanitizedParam);
      } catch (error) {
        this.logger.warn(
          `Parameter validation failed for ${param.name} in procedure ${procedureName}: ${error.message}`
        );
        throw error;
      }
    }

    this.logger.debug(`Successfully validated and sanitized ${sanitizedParameters.length} parameters`);
    return sanitizedParameters;
  }

  /**
   * Validates procedure name to prevent injection through procedure name
   * @param procedureName Name of the stored procedure
   * @returns True if valid, throws exception if invalid
   */
  validateProcedureName(procedureName: string): boolean {
    if (!procedureName || typeof procedureName !== 'string') {
      throw new InvalidParameterException(
        'procedureName',
        'Procedure name must be a non-empty string',
        procedureName
      );
    }

    // Check for dangerous system procedures
    if (this.isDangerousSystemProcedure(procedureName)) {
      this.logger.warn(`Attempt to execute dangerous system procedure: ${procedureName}`);
      throw new InvalidParameterException(
        'procedureName',
        'Access to system procedures is not allowed',
        procedureName
      );
    }

    // Check for basic SQL injection patterns in procedure name
    if (this.containsSqlInjectionPatterns(procedureName)) {
      this.logger.warn(`Potential SQL injection attempt in procedure name: ${procedureName}`);
      throw new InvalidParameterException(
        'procedureName',
        'Procedure name contains potentially dangerous characters or patterns',
        procedureName
      );
    }

    // Validate procedure name format (alphanumeric, underscore, dot for schema)
    const validProcedureNamePattern = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)?$/;
    if (!validProcedureNamePattern.test(procedureName)) {
      throw new InvalidParameterException(
        'procedureName',
        'Procedure name must contain only alphanumeric characters, underscores, and optional schema prefix',
        procedureName
      );
    }

    // Check length limits
    if (procedureName.length > 128) {
      throw new InvalidParameterException(
        'procedureName',
        'Procedure name exceeds maximum length of 128 characters',
        procedureName
      );
    }

    return true;
  }

  /**
   * Validates user ID to prevent injection through user identification
   * @param userId User identifier
   * @returns True if valid, throws exception if invalid
   */
  validateUserId(userId: string): boolean {
    if (!userId || typeof userId !== 'string') {
      throw new InvalidParameterException(
        'userId',
        'User ID must be a non-empty string',
        userId
      );
    }

    // Check for SQL injection patterns in user ID
    if (this.containsSqlInjectionPatterns(userId)) {
      this.logger.warn(`Potential SQL injection attempt in user ID: ${userId}`);
      throw new InvalidParameterException(
        'userId',
        'User ID contains potentially dangerous characters or patterns',
        userId
      );
    }

    // Validate user ID format (adjust pattern based on your user ID format)
    const validUserIdPattern = /^[a-zA-Z0-9@._-]+$/;
    if (!validUserIdPattern.test(userId)) {
      throw new InvalidParameterException(
        'userId',
        'User ID contains invalid characters',
        userId
      );
    }

    // Check length limits
    if (userId.length > 256) {
      throw new InvalidParameterException(
        'userId',
        'User ID exceeds maximum length of 256 characters',
        userId
      );
    }

    return true;
  }

  /**
   * Sanitizes a single parameter to prevent SQL injection
   * @param param SQL parameter to sanitize
   * @param procedureName Procedure name for logging context
   * @returns Sanitized parameter
   */
  private sanitizeParameter(param: SqlParameter, procedureName: string): SqlParameter {
    // Validate parameter structure
    this.validateParameterStructure(param);

    // Create sanitized copy
    const sanitizedParam: SqlParameter = {
      name: param.name,
      value: param.value,
      type: param.type,
      direction: param.direction
    };

    // Skip sanitization for null/undefined values
    if (param.value === null || param.value === undefined) {
      return sanitizedParam;
    }

    // Type-specific sanitization
    switch (param.type.toLowerCase()) {
      case 'varchar':
      case 'nvarchar':
      case 'char':
      case 'nchar':
      case 'text':
      case 'ntext':
        sanitizedParam.value = this.sanitizeStringParameter(param.value, param.type, param.name);
        break;

      case 'int':
      case 'bigint':
      case 'smallint':
      case 'tinyint':
        sanitizedParam.value = this.sanitizeIntegerParameter(param.value, param.name);
        break;

      case 'decimal':
      case 'numeric':
      case 'float':
      case 'real':
        sanitizedParam.value = this.sanitizeDecimalParameter(param.value, param.name);
        break;

      case 'bit':
        sanitizedParam.value = this.sanitizeBooleanParameter(param.value, param.name);
        break;

      case 'datetime':
      case 'datetime2':
      case 'date':
      case 'time':
        sanitizedParam.value = this.sanitizeDateParameter(param.value, param.name);
        break;

      default:
        // For unknown types, treat as string and apply string sanitization
        this.logger.warn(`Unknown parameter type '${param.type}' for parameter '${param.name}', treating as string`);
        sanitizedParam.value = this.sanitizeStringParameter(param.value, 'varchar', param.name);
    }

    return sanitizedParam;
  }

  /**
   * Validates the basic structure of a parameter
   * @param param Parameter to validate
   */
  private validateParameterStructure(param: SqlParameter): void {
    if (!param.name || typeof param.name !== 'string') {
      throw new InvalidParameterException(
        param.name || 'unknown',
        'Parameter name is required and must be a string',
        param.name
      );
    }

    if (!param.type || typeof param.type !== 'string') {
      throw new InvalidParameterException(
        param.name,
        'Parameter type is required and must be a string',
        param.type
      );
    }

    if (!['input', 'output', 'inputOutput'].includes(param.direction)) {
      throw new InvalidParameterException(
        param.name,
        "Parameter direction must be 'input', 'output', or 'inputOutput'",
        param.direction
      );
    }

    // Validate parameter name format
    const validParamNamePattern = /^@?[a-zA-Z][a-zA-Z0-9_]*$/;
    if (!validParamNamePattern.test(param.name.replace('@', ''))) {
      throw new InvalidParameterException(
        param.name,
        'Parameter name contains invalid characters',
        param.name
      );
    }
  }

  /**
   * Sanitizes string parameters to prevent SQL injection
   * @param value Parameter value
   * @param type SQL type
   * @param paramName Parameter name for error reporting
   * @returns Sanitized string value
   */
  private sanitizeStringParameter(value: any, type: string, paramName: string): string {
    // Convert to string
    const stringValue = String(value);

    // Check for SQL injection patterns
    if (this.containsSqlInjectionPatterns(stringValue)) {
      this.logger.warn(`Potential SQL injection attempt in parameter '${paramName}': ${stringValue}`);
      throw new InvalidParameterException(
        paramName,
        'Parameter value contains potentially dangerous SQL patterns',
        value
      );
    }

    // Check length limits
    const maxLength = this.MAX_STRING_LENGTHS[type.toLowerCase()] || this.MAX_STRING_LENGTHS.default;
    if (stringValue.length > maxLength) {
      throw new InvalidParameterException(
        paramName,
        `Parameter value exceeds maximum length of ${maxLength} characters`,
        value
      );
    }

    // Additional sanitization: remove or escape dangerous characters
    let sanitizedValue = stringValue;

    // Remove null bytes and control characters (except common whitespace)
    sanitizedValue = sanitizedValue.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

    // Normalize whitespace
    sanitizedValue = sanitizedValue.replace(/\s+/g, ' ').trim();

    return sanitizedValue;
  }

  /**
   * Sanitizes integer parameters
   * @param value Parameter value
   * @param paramName Parameter name for error reporting
   * @returns Sanitized integer value
   */
  private sanitizeIntegerParameter(value: any, paramName: string): number {
    const numValue = Number(value);

    if (!Number.isInteger(numValue) || !Number.isFinite(numValue)) {
      throw new InvalidParameterException(
        paramName,
        'Parameter value must be a valid integer',
        value
      );
    }

    // Check for reasonable bounds (adjust as needed)
    if (numValue < -2147483648 || numValue > 2147483647) {
      throw new InvalidParameterException(
        paramName,
        'Integer parameter value is out of acceptable range',
        value
      );
    }

    return numValue;
  }

  /**
   * Sanitizes decimal/numeric parameters
   * @param value Parameter value
   * @param paramName Parameter name for error reporting
   * @returns Sanitized decimal value
   */
  private sanitizeDecimalParameter(value: any, paramName: string): number {
    const numValue = Number(value);

    if (!Number.isFinite(numValue)) {
      throw new InvalidParameterException(
        paramName,
        'Parameter value must be a valid number',
        value
      );
    }

    return numValue;
  }

  /**
   * Sanitizes boolean parameters
   * @param value Parameter value
   * @param paramName Parameter name for error reporting
   * @returns Sanitized boolean value
   */
  private sanitizeBooleanParameter(value: any, paramName: string): boolean {
    if (typeof value === 'boolean') {
      return value;
    }

    if (typeof value === 'string') {
      const lowerValue = value.toLowerCase().trim();
      if (['true', '1', 'yes', 'on'].includes(lowerValue)) {
        return true;
      }
      if (['false', '0', 'no', 'off'].includes(lowerValue)) {
        return false;
      }
    }

    if (typeof value === 'number') {
      if (value === 1) return true;
      if (value === 0) return false;
    }

    throw new InvalidParameterException(
      paramName,
      'Parameter value must be a valid boolean',
      value
    );
  }

  /**
   * Sanitizes date parameters
   * @param value Parameter value
   * @param paramName Parameter name for error reporting
   * @returns Sanitized date value
   */
  private sanitizeDateParameter(value: any, paramName: string): Date {
    let dateValue: Date;

    if (value instanceof Date) {
      dateValue = value;
    } else if (typeof value === 'string') {
      dateValue = new Date(value);
    } else {
      throw new InvalidParameterException(
        paramName,
        'Parameter value must be a valid date',
        value
      );
    }

    if (isNaN(dateValue.getTime())) {
      throw new InvalidParameterException(
        paramName,
        'Parameter value must be a valid date',
        value
      );
    }

    // Check for reasonable date bounds (adjust as needed)
    const minDate = new Date('1900-01-01');
    const maxDate = new Date('2100-12-31');

    if (dateValue < minDate || dateValue > maxDate) {
      throw new InvalidParameterException(
        paramName,
        'Date parameter value is out of acceptable range (1900-2100)',
        value
      );
    }

    return dateValue;
  }

  /**
   * Checks if a procedure name is a dangerous system procedure
   * @param procedureName Procedure name to check
   * @returns True if it's a dangerous system procedure
   */
  private isDangerousSystemProcedure(procedureName: string): boolean {
    const dangerousSystemProcedures = [
      // SQL Server extended procedures
      'xp_cmdshell', 'xp_regread', 'xp_regwrite', 'xp_regdelete',
      'xp_servicecontrol', 'xp_availablemedia', 'xp_dirtree',
      'xp_enumgroups', 'xp_loginconfig', 'xp_msver',
      
      // SQL Server system procedures that could be dangerous
      'sp_configure', 'sp_addextendedproc', 'sp_dropextendedproc',
      'sp_oacreate', 'sp_oamethod', 'sp_oadestroy',
      'sp_addlinkedserver', 'sp_addlogin', 'sp_password'
    ];

    const lowerProcedureName = procedureName.toLowerCase();
    return dangerousSystemProcedures.some(dangerous => 
      lowerProcedureName === dangerous || 
      lowerProcedureName.endsWith('.' + dangerous)
    );
  }

  /**
   * Checks if a string contains potential SQL injection patterns
   * @param value String to check
   * @returns True if potentially dangerous patterns are found
   */
  private containsSqlInjectionPatterns(value: string): boolean {
    if (!value || typeof value !== 'string') {
      return false;
    }

    // Check against known SQL injection patterns
    for (const pattern of this.SQL_INJECTION_PATTERNS) {
      if (pattern.test(value)) {
        return true;
      }
    }

    // Check for dangerous character combinations
    for (const dangerousChar of this.DANGEROUS_CHARS) {
      if (value.includes(dangerousChar)) {
        return true;
      }
    }

    return false;
  }
}