import { Test, TestingModule } from '@nestjs/testing';
import { ExecuteStoredProcedureHandler } from './execute-stored-procedure.handler';
import { ExecuteStoredProcedureCommand } from '../impl/execute-stored-procedure.command';
import { RequestRepository } from '../../../repository/request.repository';
import { ParameterProcessingService } from '../../../services/parameter-processing.service';
import { SecurityService } from '../../../services/security.service';
import { StoredProcedureParameter, ValidationResult, SqlParameter, ExecutionResult } from '../../../interfaces/stored-procedure.interfaces';
import {
  ParameterValidationException,
  StoredProcedureAccessDeniedException,
  StoredProcedureNotFoundException,
  StoredProcedureExecutionException
} from '../../../exceptions/stored-procedure.exceptions';

describe('ExecuteStoredProcedureHandler', () => {
  let handler: ExecuteStoredProcedureHandler;
  let requestRepository: jest.Mocked<RequestRepository>;
  let parameterProcessingService: jest.Mocked<ParameterProcessingService>;
  let securityService: jest.Mocked<SecurityService>;

  beforeEach(async () => {
    const mockRequestRepository = {
      validateUserProcedureAccess: jest.fn(),
      getStoredProcedureParameters: jest.fn(),
      executeStoredProcedure: jest.fn(),
    };

    const mockParameterProcessingService = {
      validateParameters: jest.fn(),
      convertFormDataToSqlParameters: jest.fn(),
    };

    const mockSecurityService = {
      validateProcedureName: jest.fn(),
      validateUserId: jest.fn(),
      validateAndSanitizeParameters: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExecuteStoredProcedureHandler,
        { provide: RequestRepository, useValue: mockRequestRepository },
        { provide: ParameterProcessingService, useValue: mockParameterProcessingService },
        { provide: SecurityService, useValue: mockSecurityService },
      ],
    }).compile();

    handler = module.get<ExecuteStoredProcedureHandler>(ExecuteStoredProcedureHandler);
    requestRepository = module.get(RequestRepository);
    parameterProcessingService = module.get(ParameterProcessingService);
    securityService = module.get(SecurityService);
  });

  describe('execute', () => {
    const mockCommand = new ExecuteStoredProcedureCommand(
      'TestProcedure',
      { param1: 'value1', param2: 123 },
      'user123'
    );

    const mockParameters: StoredProcedureParameter[] = [
      {
        name: '@param1',
        dataType: 'varchar',
        maxLength: 50,
        isOutput: false,
        isRequired: true,
      },
      {
        name: '@param2',
        dataType: 'int',
        isOutput: false,
        isRequired: false,
        defaultValue: 0,
      },
    ];

    const mockSqlParameters: SqlParameter[] = [
      { name: '@param1', value: 'value1', type: 'varchar', direction: 'input' },
      { name: '@param2', value: 123, type: 'int', direction: 'input' },
    ];

    const mockExecutionResult: ExecutionResult = {
      success: true,
      data: [{ result: 'success' }],
      executionTime: 150,
      affectedRows: 1,
    };

    it('should successfully execute stored procedure', async () => {
      // Arrange
      securityService.validateProcedureName.mockReturnValue(undefined);
      securityService.validateUserId.mockReturnValue(undefined);
      securityService.validateAndSanitizeParameters.mockReturnValue(mockSqlParameters);
      requestRepository.validateUserProcedureAccess.mockResolvedValue(true);
      requestRepository.getStoredProcedureParameters.mockResolvedValue(mockParameters);
      requestRepository.executeStoredProcedure.mockResolvedValue({
        success: true,
        data: mockExecutionResult.data,
        executionTime: mockExecutionResult.executionTime,
        affectedRows: mockExecutionResult.affectedRows,
        outputParameters: mockExecutionResult.outputParameters,
      });
      parameterProcessingService.validateParameters.mockReturnValue({
        isValid: true,
        errors: [],
      });
      parameterProcessingService.convertFormDataToSqlParameters.mockReturnValue(mockSqlParameters);

      // Act
      const result = await handler.execute(mockCommand);

      // Assert
      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockExecutionResult.data);
      expect(securityService.validateProcedureName).toHaveBeenCalledWith('TestProcedure');
      expect(securityService.validateUserId).toHaveBeenCalledWith('user123');
      expect(securityService.validateAndSanitizeParameters).toHaveBeenCalledWith(mockSqlParameters, 'TestProcedure');
      expect(requestRepository.validateUserProcedureAccess).toHaveBeenCalledWith('TestProcedure', 'user123');
      expect(requestRepository.getStoredProcedureParameters).toHaveBeenCalledWith('TestProcedure');
      expect(parameterProcessingService.validateParameters).toHaveBeenCalledWith(mockParameters, mockCommand.parameters);
      expect(parameterProcessingService.convertFormDataToSqlParameters).toHaveBeenCalledWith(mockParameters, mockCommand.parameters);
      expect(requestRepository.executeStoredProcedure).toHaveBeenCalledWith('TestProcedure', mockSqlParameters);
    });

    it('should throw StoredProcedureAccessDeniedException when user lacks access', async () => {
      // Arrange
      securityService.validateProcedureName.mockReturnValue(undefined);
      securityService.validateUserId.mockReturnValue(undefined);
      requestRepository.validateUserProcedureAccess.mockResolvedValue(false);

      // Act & Assert
      await expect(handler.execute(mockCommand)).rejects.toThrow(StoredProcedureAccessDeniedException);
      expect(requestRepository.validateUserProcedureAccess).toHaveBeenCalledWith('TestProcedure', 'user123');
      expect(requestRepository.getStoredProcedureParameters).not.toHaveBeenCalled();
    });

    it('should handle procedures with no parameters', async () => {
      // Arrange
      const commandWithoutParams = new ExecuteStoredProcedureCommand('SimpleProcedure', {}, 'user123');
      requestRepository.validateUserProcedureAccess.mockResolvedValue(true);
      requestRepository.getStoredProcedureParameters.mockResolvedValue([]);
      requestRepository.executeStoredProcedure.mockResolvedValue({
        success: true,
        data: mockExecutionResult.data,
        executionTime: mockExecutionResult.executionTime,
        affectedRows: mockExecutionResult.affectedRows,
      });
      parameterProcessingService.validateParameters.mockReturnValue({
        isValid: true,
        errors: [],
      });
      parameterProcessingService.convertFormDataToSqlParameters.mockReturnValue([]);

      // Act
      const result = await handler.execute(commandWithoutParams);

      // Assert
      expect(result.success).toBe(true);
      expect(parameterProcessingService.validateParameters).toHaveBeenCalledWith([], {});
    });

    it('should throw ParameterValidationException when parameter validation fails', async () => {
      // Arrange
      const validationResult: ValidationResult = {
        isValid: false,
        errors: [
          { parameter: 'param1', message: 'Required parameter missing', code: 'REQUIRED' },
        ],
      };

      requestRepository.validateUserProcedureAccess.mockResolvedValue(true);
      requestRepository.getStoredProcedureParameters.mockResolvedValue(mockParameters);
      parameterProcessingService.validateParameters.mockReturnValue(validationResult);

      // Act & Assert
      await expect(handler.execute(mockCommand)).rejects.toThrow(ParameterValidationException);
      expect(parameterProcessingService.convertFormDataToSqlParameters).not.toHaveBeenCalled();
      expect(requestRepository.executeStoredProcedure).not.toHaveBeenCalled();
    });

    it('should throw StoredProcedureExecutionException for unexpected errors', async () => {
      // Arrange
      requestRepository.validateUserProcedureAccess.mockRejectedValue(new Error('Database connection failed'));

      // Act & Assert
      await expect(handler.execute(mockCommand)).rejects.toThrow(StoredProcedureExecutionException);
    });

    it('should throw StoredProcedureNotFoundException when procedure not found', async () => {
      // Arrange
      requestRepository.validateUserProcedureAccess.mockResolvedValue(true);
      requestRepository.getStoredProcedureParameters.mockResolvedValue(null);

      // Act & Assert
      await expect(handler.execute(mockCommand)).rejects.toThrow(StoredProcedureNotFoundException);
    });

    it('should handle repository execution failure', async () => {
      // Arrange
      requestRepository.validateUserProcedureAccess.mockResolvedValue(true);
      requestRepository.getStoredProcedureParameters.mockResolvedValue(mockParameters);
      requestRepository.executeStoredProcedure.mockResolvedValue({
        success: false,
        error: 'Execution failed',
      });
      parameterProcessingService.validateParameters.mockReturnValue({
        isValid: true,
        errors: [],
      });
      parameterProcessingService.convertFormDataToSqlParameters.mockReturnValue(mockSqlParameters);
      securityService.validateAndSanitizeParameters.mockReturnValue(mockSqlParameters);

      // Act & Assert
      await expect(handler.execute(mockCommand)).rejects.toThrow(StoredProcedureExecutionException);
    });
  });
});