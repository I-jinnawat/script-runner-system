import { BadRequestException, ForbiddenException, NotFoundException, InternalServerErrorException } from '@nestjs/common';
import { ValidationError } from '../interfaces/stored-procedure.interfaces';

export class ParameterValidationException extends BadRequestException {
  constructor(
    public readonly validationErrors: ValidationError[],
    public readonly procedureName?: string
  ) {
    super({
      message: 'Parameter validation failed',
      error: 'PARAMETER_VALIDATION_FAILED',
      validationErrors,
      procedureName,
      timestamp: new Date().toISOString()
    });
  }
}


export class StoredProcedureNotFoundException extends NotFoundException {
  constructor(public readonly procedureName: string) {
    super({
      message: `Stored procedure '${procedureName}' not found`,
      error: 'STORED_PROCEDURE_NOT_FOUND',
      procedureName,
      timestamp: new Date().toISOString()
    });
  }
}


export class StoredProcedureAccessDeniedException extends ForbiddenException {
  constructor(
    public readonly procedureName: string,
    public readonly userId: string
  ) {
    super({
      message: `Access denied to stored procedure '${procedureName}' for user '${userId}'`,
      error: 'STORED_PROCEDURE_ACCESS_DENIED',
      procedureName,
      userId,
      timestamp: new Date().toISOString()
    });
  }
}

export class StoredProcedureExecutionException extends InternalServerErrorException {
  constructor(
    public readonly procedureName: string,
    public readonly originalError: string,
    public readonly executionTime?: number,
    public readonly sqlErrorCode?: number
  ) {
    super({
      message: `Failed to execute stored procedure '${procedureName}'`,
      error: 'STORED_PROCEDURE_EXECUTION_FAILED',
      procedureName,
      originalError,
      executionTime,
      sqlErrorCode,
      timestamp: new Date().toISOString()
    });
  }
}


export class StoredProcedureTimeoutException extends InternalServerErrorException {
  constructor(
    public readonly procedureName: string,
    public readonly timeoutMs: number
  ) {
    super({
      message: `Stored procedure '${procedureName}' execution timed out after ${timeoutMs}ms`,
      error: 'STORED_PROCEDURE_TIMEOUT',
      procedureName,
      timeoutMs,
      timestamp: new Date().toISOString()
    });
  }
}


export class InvalidParameterException extends BadRequestException {
  constructor(
    public readonly parameterName: string,
    public readonly reason: string,
    public readonly providedValue?: any
  ) {
    super({
      message: `Invalid parameter '${parameterName}': ${reason}`,
      error: 'INVALID_PARAMETER',
      parameterName,
      reason,
      providedValue,
      timestamp: new Date().toISOString()
    });
  }
}


export class DatabaseConnectionException extends InternalServerErrorException {
  constructor(public readonly originalError: string) {
    super({
      message: 'Database connection error occurred',
      error: 'DATABASE_CONNECTION_ERROR',
      originalError,
      timestamp: new Date().toISOString()
    });
  }
}