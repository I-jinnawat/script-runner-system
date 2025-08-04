export interface StoredProcedureParameter {
  name: string;

  dataType: string;

  maxLength?: number;

  isOutput: boolean;

  isRequired: boolean;

  defaultValue?: any;

  description?: string;
}

export interface SqlParameter {
  name: string;

  value: any;

  type: string;

  direction: 'input' | 'output' | 'inputOutput';
}

/**
 * Interface for parameter validation rules
 * Used to define validation constraints for form inputs
 */
export interface ValidationRule {
  type: 'required' | 'minLength' | 'maxLength' | 'pattern' | 'min' | 'max';

  value?: any;

  message: string;
}

/**
 * Interface for parameter schema used in dynamic form generation
 * Provides frontend with structure needed to build parameter input forms
 */
export interface ParameterSchema {
  /** Parameter definitions keyed by parameter name */
  parameters: {
    [key: string]: {
      /** Frontend input type */
      type: 'string' | 'number' | 'boolean' | 'date';

      /** Whether the parameter is required */
      required: boolean;

      /** Maximum length for string inputs */
      maxLength?: number;

      /** Default value to pre-populate in form */
      defaultValue?: any;

      /** Validation rules for the parameter */
      validation?: ValidationRule[];
    };
  };
}

/**
 * Interface for stored procedure execution results
 * Contains the outcome of stored procedure execution including data and metadata
 */
export interface ExecutionResult {
  /** Whether the execution was successful */
  success: boolean;

  /** Result data from the stored procedure (if successful) */
  data?: any;

  /** Error message (if execution failed) */
  error?: string;

  /** Execution time in milliseconds */
  executionTime: number;

  /** Number of rows affected by the procedure */
  affectedRows?: number;

  /** Output parameter values (if any) */
  outputParameters?: Record<string, any>;
}

/**
 * Interface for parameter validation errors
 * Represents a single validation error for a specific parameter
 */
export interface ValidationError {
  /** Name of the parameter that failed validation */
  parameter: string;

  /** Human-readable error message */
  message: string;

  /** Error code for programmatic handling */
  code: string;
}

/**
 * Interface for parameter validation results
 * Contains the overall validation status and any errors found
 */
export interface ValidationResult {
  /** Whether all parameters passed validation */
  isValid: boolean;

  /** Array of validation errors (empty if isValid is true) */
  errors: ValidationError[];
}

/**
 * Interface for standardized error responses
 * Provides consistent error structure across all endpoints
 */
export interface ErrorResponse {
  /** Always false for error responses */
  success: false;

  /** Error details */
  error: {
    /** Error code for programmatic handling */
    code: string;

    /** Human-readable error message */
    message: string;

    /** Additional error details */
    details?: any;

    /** Timestamp when error occurred */
    timestamp: string;

    /** Validation errors for form feedback */
    validationErrors?: ValidationError[];

    /** Context information (procedure name, user ID, etc.) */
    context?: Record<string, any>;
  };
}

/**
 * Interface for successful responses
 * Provides consistent success structure across all endpoints
 */
export interface SuccessResponse<T = any> {
  /** Always true for success responses */
  success: true;

  /** Response data */
  data: T;

  /** Optional metadata */
  metadata?: {
    /** Execution time in milliseconds */
    executionTime?: number;

    /** Number of affected rows */
    affectedRows?: number;

    /** Additional metadata */
    [key: string]: any;
  };
}

/**
 * Union type for all API responses
 */
export type ApiResponse<T = any> = SuccessResponse<T> | ErrorResponse;