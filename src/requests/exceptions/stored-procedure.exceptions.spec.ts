import {
  ParameterValidationException,
  StoredProcedureNotFoundException,
  StoredProcedureAccessDeniedException,
  StoredProcedureExecutionException,
  StoredProcedureTimeoutException,
  InvalidParameterException,
  DatabaseConnectionException
} from './stored-procedure.exceptions';
import { ValidationError } from '../interfaces/stored-procedure.interfaces';

describe('StoredProcedureExceptions', () => {
  describe('ParameterValidationException', () => {
    it('should create exception with validation errors', () => {
      const validationErrors: ValidationError[] = [
        { parameter: 'param1', message: 'Required field', code: 'REQUIRED' },
        { parameter: 'param2', message: 'Invalid type', code: 'INVALID_TYPE' }
      ];
      const procedureName = 'TestProcedure';

      const exception = new ParameterValidationException(validationErrors, procedureName);

      expect(exception.validationErrors).toEqual(validationErrors);
      expect(exception.procedureName).toBe(procedureName);
      expect(exception.getStatus()).toBe(400);
      expect(exception.getResponse()).toMatchObject({
        message: 'Parameter validation failed',
        error: 'PARAMETER_VALIDATION_FAILED',
        validationErrors,
        procedureName
      });
    });

    it('should create exception without procedure name', () => {
      const validationErrors: ValidationError[] = [
        { parameter: 'param1', message: 'Required field', code: 'REQUIRED' }
      ];

      const exception = new ParameterValidationException(validationErrors);

      expect(exception.validationErrors).toEqual(validationErrors);
      expect(exception.procedureName).toBeUndefined();
    });
  });

  describe('StoredProcedureNotFoundException', () => {
    it('should create exception with procedure name', () => {
      const procedureName = 'NonExistentProcedure';

      const exception = new StoredProcedureNotFoundException(procedureName);

      expect(exception.procedureName).toBe(procedureName);
      expect(exception.getStatus()).toBe(404);
      expect(exception.getResponse()).toMatchObject({
        message: `Stored procedure '${procedureName}' not found`,
        error: 'STORED_PROCEDURE_NOT_FOUND',
        procedureName
      });
    });
  });

  describe('StoredProcedureAccessDeniedException', () => {
    it('should create exception with procedure name and user ID', () => {
      const procedureName = 'RestrictedProcedure';
      const userId = 'testuser';

      const exception = new StoredProcedureAccessDeniedException(procedureName, userId);

      expect(exception.procedureName).toBe(procedureName);
      expect(exception.userId).toBe(userId);
      expect(exception.getStatus()).toBe(403);
      expect(exception.getResponse()).toMatchObject({
        message: `Access denied to stored procedure '${procedureName}' for user '${userId}'`,
        error: 'STORED_PROCEDURE_ACCESS_DENIED',
        procedureName,
        userId
      });
    });
  });

  describe('StoredProcedureExecutionException', () => {
    it('should create exception with all parameters', () => {
      const procedureName = 'FailingProcedure';
      const originalError = 'SQL syntax error';
      const executionTime = 1500;
      const sqlErrorCode = 102;

      const exception = new StoredProcedureExecutionException(
        procedureName,
        originalError,
        executionTime,
        sqlErrorCode
      );

      expect(exception.procedureName).toBe(procedureName);
      expect(exception.originalError).toBe(originalError);
      expect(exception.executionTime).toBe(executionTime);
      expect(exception.sqlErrorCode).toBe(sqlErrorCode);
      expect(exception.getStatus()).toBe(500);
      expect(exception.getResponse()).toMatchObject({
        message: `Failed to execute stored procedure '${procedureName}'`,
        error: 'STORED_PROCEDURE_EXECUTION_FAILED',
        procedureName,
        originalError,
        executionTime,
        sqlErrorCode
      });
    });

    it('should create exception with minimal parameters', () => {
      const procedureName = 'FailingProcedure';
      const originalError = 'Unknown error';

      const exception = new StoredProcedureExecutionException(procedureName, originalError);

      expect(exception.procedureName).toBe(procedureName);
      expect(exception.originalError).toBe(originalError);
      expect(exception.executionTime).toBeUndefined();
      expect(exception.sqlErrorCode).toBeUndefined();
    });
  });

  describe('StoredProcedureTimeoutException', () => {
    it('should create exception with procedure name and timeout', () => {
      const procedureName = 'SlowProcedure';
      const timeoutMs = 30000;

      const exception = new StoredProcedureTimeoutException(procedureName, timeoutMs);

      expect(exception.procedureName).toBe(procedureName);
      expect(exception.timeoutMs).toBe(timeoutMs);
      expect(exception.getStatus()).toBe(500);
      expect(exception.getResponse()).toMatchObject({
        message: `Stored procedure '${procedureName}' execution timed out after ${timeoutMs}ms`,
        error: 'STORED_PROCEDURE_TIMEOUT',
        procedureName,
        timeoutMs
      });
    });
  });

  describe('InvalidParameterException', () => {
    it('should create exception with all parameters', () => {
      const parameterName = 'invalidParam';
      const reason = 'Must be a positive number';
      const providedValue = -5;

      const exception = new InvalidParameterException(parameterName, reason, providedValue);

      expect(exception.parameterName).toBe(parameterName);
      expect(exception.reason).toBe(reason);
      expect(exception.providedValue).toBe(providedValue);
      expect(exception.getStatus()).toBe(400);
      expect(exception.getResponse()).toMatchObject({
        message: `Invalid parameter '${parameterName}': ${reason}`,
        error: 'INVALID_PARAMETER',
        parameterName,
        reason,
        providedValue
      });
    });

    it('should create exception without provided value', () => {
      const parameterName = 'missingParam';
      const reason = 'Parameter is required';

      const exception = new InvalidParameterException(parameterName, reason);

      expect(exception.parameterName).toBe(parameterName);
      expect(exception.reason).toBe(reason);
      expect(exception.providedValue).toBeUndefined();
    });
  });

  describe('DatabaseConnectionException', () => {
    it('should create exception with original error', () => {
      const originalError = 'Connection timeout';

      const exception = new DatabaseConnectionException(originalError);

      expect(exception.originalError).toBe(originalError);
      expect(exception.getStatus()).toBe(500);
      expect(exception.getResponse()).toMatchObject({
        message: 'Database connection error occurred',
        error: 'DATABASE_CONNECTION_ERROR',
        originalError
      });
    });
  });

  describe('Exception timestamps', () => {
    it('should include timestamp in all exceptions', () => {
      const beforeTime = new Date().toISOString();
      
      const exception = new StoredProcedureNotFoundException('test');
      
      const afterTime = new Date().toISOString();
      const response = exception.getResponse() as any;
      
      expect(response.timestamp).toBeDefined();
      expect(response.timestamp).toBeGreaterThanOrEqual(beforeTime);
      expect(response.timestamp).toBeLessThanOrEqual(afterTime);
    });
  });
});