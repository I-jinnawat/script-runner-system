import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, InternalServerErrorException } from '@nestjs/common';
import { GetStoredParametersHandler } from './get-stored-parameters.handler';
import { GetStoredParametersQuery } from '../impl/get-stored-parameters.query';
import { RequestRepository } from '../../../repository/request.repository';
import { ParameterProcessingService } from '../../../services/parameter-processing.service';
import { StoredProcedureParameter, ParameterSchema } from '../../../interfaces/stored-procedure.interfaces';

describe('GetStoredParametersHandler', () => {
  let handler: GetStoredParametersHandler;
  let requestRepository: jest.Mocked<RequestRepository>;
  let parameterProcessingService: jest.Mocked<ParameterProcessingService>;

  beforeEach(async () => {
    const mockRequestRepository = {
      getStoredProcedureParameters: jest.fn(),
    };

    const mockParameterProcessingService = {
      generateParameterSchema: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GetStoredParametersHandler,
        { provide: RequestRepository, useValue: mockRequestRepository },
        { provide: ParameterProcessingService, useValue: mockParameterProcessingService },
      ],
    }).compile();

    handler = module.get<GetStoredParametersHandler>(GetStoredParametersHandler);
    requestRepository = module.get(RequestRepository);
    parameterProcessingService = module.get(ParameterProcessingService);
  });

  describe('execute', () => {
    const mockQuery = new GetStoredParametersQuery('TestProcedure');

    const mockParameters: StoredProcedureParameter[] = [
      {
        name: '@param1',
        dataType: 'varchar',
        maxLength: 50,
        isOutput: false,
        isRequired: true,
        description: 'First parameter',
      },
      {
        name: '@param2',
        dataType: 'int',
        isOutput: false,
        isRequired: false,
        defaultValue: 0,
        description: 'Second parameter',
      },
    ];

    const mockParameterSchema: ParameterSchema = {
      parameters: {
        param1: {
          type: 'string',
          required: true,
          maxLength: 50,
          validation: [
            { type: 'required', message: 'Parameter is required' },
            { type: 'maxLength', value: 50, message: 'Maximum length is 50 characters' },
          ],
        },
        param2: {
          type: 'number',
          required: false,
          defaultValue: 0,
          validation: [],
        },
      },
    };

    it('should successfully retrieve parameter schema', async () => {
      // Arrange
      requestRepository.getStoredProcedureParameters.mockResolvedValue(mockParameters);
      parameterProcessingService.generateParameterSchema.mockReturnValue(mockParameterSchema);

      // Act
      const result = await handler.execute(mockQuery);

      // Assert
      expect(result).toEqual(mockParameterSchema);
      expect(requestRepository.getStoredProcedureParameters).toHaveBeenCalledWith('TestProcedure');
      expect(parameterProcessingService.generateParameterSchema).toHaveBeenCalledWith(mockParameters);
    });

    it('should throw NotFoundException when stored procedure not found', async () => {
      // Arrange
      requestRepository.getStoredProcedureParameters.mockResolvedValue(undefined as any);

      // Act & Assert
      await expect(handler.execute(mockQuery)).rejects.toThrow(NotFoundException);
      expect(requestRepository.getStoredProcedureParameters).toHaveBeenCalledWith('TestProcedure');
      expect(parameterProcessingService.generateParameterSchema).not.toHaveBeenCalled();
    });

    it('should handle procedures with no parameters', async () => {
      // Arrange
      const emptyParameterSchema: ParameterSchema = { parameters: {} };
      requestRepository.getStoredProcedureParameters.mockResolvedValue([]);
      parameterProcessingService.generateParameterSchema.mockReturnValue(emptyParameterSchema);

      // Act
      const result = await handler.execute(mockQuery);

      // Assert
      expect(result).toEqual(emptyParameterSchema);
      expect(requestRepository.getStoredProcedureParameters).toHaveBeenCalledWith('TestProcedure');
      expect(parameterProcessingService.generateParameterSchema).toHaveBeenCalledWith([]);
    });

    it('should throw InternalServerErrorException for unexpected errors', async () => {
      // Arrange
      requestRepository.getStoredProcedureParameters.mockRejectedValue(new Error('Database connection failed'));

      // Act & Assert
      await expect(handler.execute(mockQuery)).rejects.toThrow(InternalServerErrorException);
      expect(requestRepository.getStoredProcedureParameters).toHaveBeenCalledWith('TestProcedure');
      expect(parameterProcessingService.generateParameterSchema).not.toHaveBeenCalled();
    });

    it('should re-throw NotFoundException without wrapping', async () => {
      // Arrange
      requestRepository.getStoredProcedureParameters.mockRejectedValue(new NotFoundException('Procedure not found'));

      // Act & Assert
      await expect(handler.execute(mockQuery)).rejects.toThrow(NotFoundException);
    });

    it('should handle complex parameter types', async () => {
      // Arrange
      const complexParameters: StoredProcedureParameter[] = [
        {
          name: '@dateParam',
          dataType: 'datetime',
          isOutput: false,
          isRequired: true,
        },
        {
          name: '@boolParam',
          dataType: 'bit',
          isOutput: false,
          isRequired: false,
          defaultValue: false,
        },
        {
          name: '@outputParam',
          dataType: 'varchar',
          maxLength: 100,
          isOutput: true,
          isRequired: false,
        },
      ];

      const complexSchema: ParameterSchema = {
        parameters: {
          dateParam: {
            type: 'date',
            required: true,
            validation: [{ type: 'required', message: 'Date parameter is required' }],
          },
          boolParam: {
            type: 'boolean',
            required: false,
            defaultValue: false,
            validation: [],
          },
        },
      };

      requestRepository.getStoredProcedureParameters.mockResolvedValue(complexParameters);
      parameterProcessingService.generateParameterSchema.mockReturnValue(complexSchema);

      // Act
      const result = await handler.execute(mockQuery);

      // Assert
      expect(result).toEqual(complexSchema);
      expect(parameterProcessingService.generateParameterSchema).toHaveBeenCalledWith(complexParameters);
    });
  });
});