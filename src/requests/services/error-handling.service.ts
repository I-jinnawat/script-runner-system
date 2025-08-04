import { Injectable, Logger } from '@nestjs/common';
import { 
  ErrorResponse, 
  ValidationError, 
  SuccessResponse,
  ApiResponse 
} from '../interfaces/stored-procedure.interfaces';
import {
  ParameterValidationException,
  StoredProcedureNotFoundException,
  StoredProcedureAccessDeniedException,
  StoredProcedureExecutionException,
  StoredProcedureTimeoutException,
  InvalidParameterException,
  DatabaseConnectionException
} from '../exceptions/stored-procedure.exceptions';

/**
 * Service responsible for standardizing error handling and response formatting
 * across all stored procedure related operations
 */
@Injectable()
export class ErrorHandlingService {
  private readonly logger = new Logger(ErrorHandlingService.name);

  /**
   * Creates a standardized error response from an exception
   * @param error The error/exception to format
   * @param context Additional context information
   * @returns Formatted error response
   */
  createErrorResponse(error: any, context?: Record<string, any>): ErrorResponse {
    this.logger.error('Creating error response', {
      error: error.message,
      stack: error.stack,
      context
    });

    // Handle custom stored procedure exceptions
    if (error instanceof ParameterValidationException) {
      return this.createParameterValidationErrorResponse(error, context);
    }

    if (error instanceof StoredProcedureNotFoundException) {
      return this.createNotFoundErrorResponse(error, context);
    }

    if (error instanceof StoredProcedureAccessDeniedException) {
      return this.createAccessDeniedErrorResponse(error, context);
    }

    if (error instanceof StoredProcedureExecutionException) {
      return this.createExecutionErrorResponse(error, context);
    }

    if (error instanceof StoredProcedureTimeoutException) {
      return this.createTimeoutErrorResponse(error, context);
    }

    if (error instanceof InvalidParameterException) {
      return this.createInvalidParameterErrorResponse(error, context);
    }

    if (error instanceof DatabaseConnectionException) {
      return this.createDatabaseConnectionErrorResponse(error, context);
    }

    // Handle standard NestJS exceptions
    if (error.response && error.status) {
      return this.createStandardErrorResponse(error, context);
    }

    // Handle SQL errors
    if (this.isSqlError(error)) {
      return this.createSqlErrorResponse(error, context);
    }

    // Handle generic errors
    return this.createGenericErrorResponse(error, context);
  }

  /**
   * Creates a standardized success response
   * @param data The response data
   * @param metadata Optional metadata
   * @returns Formatted success response
   */
  createSuccessResponse<T>(data: T, metadata?: Record<string, any>): SuccessResponse<T> {
    return {
      success: true,
      data,
      ...(metadata && { metadata })
    };
  }

  /**
   * Wraps an operation with standardized error handling
   * @param operation The operation to execute
   * @param context Additional context for error handling
   * @returns Promise resolving to standardized API response
   */
  async wrapOperation<T>(
    operation: () => Promise<T>,
    context?: Record<string, any>
  ): Promise<ApiResponse<T>> {
    try {
      const result = await operation();
      return this.createSuccessResponse(result);
    } catch (error) {
      return this.createErrorResponse(error, context);
    }
  }

  /**
   * Maps validation errors to form-friendly format
   * @param validationErrors Array of validation errors
   * @returns Mapped validation errors for form feedback
   */
  mapValidationErrorsForForm(validationErrors: ValidationError[]): Record<string, string[]> {
    const formErrors: Record<string, string[]> = {};

    for (const error of validationErrors) {
      if (!formErrors[error.parameter]) {
        formErrors[error.parameter] = [];
      }
      formErrors[error.parameter].push(error.message);
    }

    return formErrors;
  }

  /**
   * Creates error response for parameter validation failures
   */
  private createParameterValidationErrorResponse(
    error: ParameterValidationException,
    context?: Record<string, any>
  ): ErrorResponse {
    return {
      success: false,
      error: {
        code: 'PARAMETER_VALIDATION_FAILED',
        message: 'One or more parameters failed validation',
        details: {
          procedureName: error.procedureName,
          formErrors: this.mapValidationErrorsForForm(error.validationErrors)
        },
        timestamp: new Date().toISOString(),
        validationErrors: error.validationErrors,
        context
      }
    };
  }

  /**
   * Creates error response for stored procedure not found
   */
  private createNotFoundErrorResponse(
    error: StoredProcedureNotFoundException,
    context?: Record<string, any>
  ): ErrorResponse {
    return {
      success: false,
      error: {
        code: 'STORED_PROCEDURE_NOT_FOUND',
        message: `Stored procedure '${error.procedureName}' was not found`,
        details: {
          procedureName: error.procedureName,
          suggestion: 'Please verify the procedure name and ensure it exists in the database'
        },
        timestamp: new Date().toISOString(),
        context
      }
    };
  }

  /**
   * Creates error response for access denied scenarios
   */
  private createAccessDeniedErrorResponse(
    error: StoredProcedureAccessDeniedException,
    context?: Record<string, any>
  ): ErrorResponse {
    return {
      success: false,
      error: {
        code: 'STORED_PROCEDURE_ACCESS_DENIED',
        message: 'You do not have permission to execute this stored procedure',
        details: {
          procedureName: error.procedureName,
          userId: error.userId,
          suggestion: 'Please contact your administrator to request execute permissions'
        },
        timestamp: new Date().toISOString(),
        context
      }
    };
  }

  /**
   * Creates error response for execution failures
   */
  private createExecutionErrorResponse(
    error: StoredProcedureExecutionException,
    context?: Record<string, any>
  ): ErrorResponse {
    return {
      success: false,
      error: {
        code: 'STORED_PROCEDURE_EXECUTION_FAILED',
        message: 'The stored procedure execution failed',
        details: {
          procedureName: error.procedureName,
          executionTime: error.executionTime,
          sqlErrorCode: error.sqlErrorCode,
          originalError: error.originalError
        },
        timestamp: new Date().toISOString(),
        context
      }
    };
  }

  /**
   * Creates error response for timeout scenarios
   */
  private createTimeoutErrorResponse(
    error: StoredProcedureTimeoutException,
    context?: Record<string, any>
  ): ErrorResponse {
    return {
      success: false,
      error: {
        code: 'STORED_PROCEDURE_TIMEOUT',
        message: 'The stored procedure execution timed out',
        details: {
          procedureName: error.procedureName,
          timeoutMs: error.timeoutMs,
          suggestion: 'The procedure may be taking too long to execute. Please try again or contact support.'
        },
        timestamp: new Date().toISOString(),
        context
      }
    };
  }

  /**
   * Creates error response for invalid parameters
   */
  private createInvalidParameterErrorResponse(
    error: InvalidParameterException,
    context?: Record<string, any>
  ): ErrorResponse {
    return {
      success: false,
      error: {
        code: 'INVALID_PARAMETER',
        message: `Invalid parameter: ${error.parameterName}`,
        details: {
          parameterName: error.parameterName,
          reason: error.reason,
          providedValue: error.providedValue
        },
        timestamp: new Date().toISOString(),
        context
      }
    };
  }

  /**
   * Creates error response for database connection issues
   */
  private createDatabaseConnectionErrorResponse(
    error: DatabaseConnectionException,
    context?: Record<string, any>
  ): ErrorResponse {
    return {
      success: false,
      error: {
        code: 'DATABASE_CONNECTION_ERROR',
        message: 'Unable to connect to the database',
        details: {
          suggestion: 'Please try again later or contact support if the problem persists'
        },
        timestamp: new Date().toISOString(),
        context
      }
    };
  }

  /**
   * Creates error response for standard NestJS exceptions
   */
  private createStandardErrorResponse(error: any, context?: Record<string, any>): ErrorResponse {
    return {
      success: false,
      error: {
        code: error.response?.error || 'UNKNOWN_ERROR',
        message: error.response?.message || error.message || 'An unknown error occurred',
        details: error.response?.details || {},
        timestamp: new Date().toISOString(),
        context
      }
    };
  }

  /**
   * Creates error response for SQL-specific errors
   */
  private createSqlErrorResponse(error: any, context?: Record<string, any>): ErrorResponse {
    const sqlErrorMessage = this.formatSqlError(error);
    
    return {
      success: false,
      error: {
        code: 'SQL_ERROR',
        message: sqlErrorMessage,
        details: {
          sqlErrorNumber: error.number,
          sqlErrorCode: error.code,
          originalMessage: error.message
        },
        timestamp: new Date().toISOString(),
        context
      }
    };
  }

  /**
   * Creates error response for generic/unknown errors
   */
  private createGenericErrorResponse(error: any, context?: Record<string, any>): ErrorResponse {
    return {
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An internal server error occurred',
        details: {
          originalError: error.message || 'Unknown error'
        },
        timestamp: new Date().toISOString(),
        context
      }
    };
  }

  /**
   * Checks if an error is a SQL-related error
   */
  private isSqlError(error: any): boolean {
    return (
      error.number !== undefined || // SQL Server error numbers
      (error.code && 
       (error.code.startsWith('EREQUEST') || 
        error.code.startsWith('ETIMEOUT') ||
        error.code.startsWith('ELOGIN')))
    );
  }

  /**
   * Formats SQL errors into user-friendly messages
   */
  private formatSqlError(error: any): string {
    // Handle common SQL Server error codes
    if (error.number) {
      switch (error.number) {
        case 2:
          return 'The specified stored procedure could not be found';
        case 201:
          return 'The stored procedure is missing required parameters';
        case 8144:
          return 'Too many parameters were provided to the stored procedure';
        case 229:
          return 'You do not have permission to execute this stored procedure';
        case 2812:
          return 'The stored procedure name is invalid or does not exist';
        case 515:
          return 'A required parameter value was not provided';
        default:
          return `Database error occurred (Error ${error.number}): ${error.message}`;
      }
    }

    // Handle other SQL errors
    if (error.code) {
      switch (error.code) {
        case 'EREQUEST':
          return 'The database request was invalid';
        case 'ETIMEOUT':
          return 'The database request timed out';
        case 'ELOGIN':
          return 'Database authentication failed';
        case 'ECONNRESET':
          return 'Database connection was reset';
        default:
          return `Database connection error (${error.code}): ${error.message}`;
      }
    }

    return error.message || 'An unknown database error occurred';
  }
}