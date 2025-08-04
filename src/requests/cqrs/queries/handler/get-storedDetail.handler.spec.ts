import { Test, TestingModule } from '@nestjs/testing';
import { GetStoredDetailHandler, StoredProcedureDetailResponse } from './get-storedDetail.handler';
import { GetStoredDetailQuery } from '../impl/get-storedDetail.query';
import { RequestRepository } from '../../../repository/request.repository';
import { ParameterProcessingService } from '../../../services/parameter-processing.service';
import { StoredProcedureParameter, ParameterSchema } from '../../../interfaces/stored-procedure.interfaces';

describe('GetStoredDetailHandler', () => {
  let handler: GetStoredDetailHandler;
  let requestRepository: jest.Mocked<RequestRepository>;
  let parameterProcessingService: jest.Mocked<ParameterProcessingService>;

  const mockRawParameters = [
    {
      ParameterName: '@userId',
      DataType: 'int',
      MaxLength: -1,
      IsOutput: false,
      HasDefaultValue: false,
      DefaultValue: null,
      IsRequired: 1,
    },
    {
      ParameterName: '@userName',
      DataType: 'varchar',
      MaxLength: 50,
      IsOutput: false,
      HasDefaultValue: true,
      DefaultValue: 'default_user',
      IsRequired: 0,
    },
  ];

  const mockStructuredParameters: StoredProcedureParameter[] = [
    {
      name: '@userId',
      dataType: 'int',
      maxLength: undefined,
      isOutput: false,
      isRequired: true,
      defaultValue: undefined,
      description: undefined,
    },
    {
      name: '@userName',
      dataType: 'varchar',
      maxLength: 50,
      isOutput: false,
      isRequired: false,
      defaultValue: 'default_user',
      description: undefined,
    },
  ];

  const mockParameterSchema: ParameterSchema = {
    parameters: {
      '@userId': {
        type: 'number',
        required: true,
        validation: [
          { type: 'required', message: '@userId is required' },
        ],
      },
      '@userName': {
        type: 'string',
        required: false,
        maxLength: 50,
        defaultValue: 'default_user',
        validation: [
          { type: 'maxLength', value: 50, message: '@userName must not exceed 50 characters' },
        ],
      },
    },
  };

  beforeEach(async () => {
    const mockRequestRepository = {
      getStoredDetail: jest.fn(),
      getStoredProcedureParameters: jest.fn(),
    };

    const mockParameterProcessingService = {
      generateParameterSchema: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GetStoredDetailHandler,
        {
          provide: RequestRepository,
          useValue: mockRequestRepository,
        },
        {
          provide: ParameterProcessingService,
          useValue: mockParameterProcessingService,
        },
      ],
    }).compile();

    handler = module.get<GetStoredDetailHandler>(GetStoredDetailHandler);
    requestRepository = module.get(RequestRepository);
    parameterProcessingService = module.get(ParameterProcessingService);
  });

  it('should be defined', () => {
    expect(handler).toBeDefined();
  });

  describe('execute', () => {
    it('should return enhanced stored procedure details with validation schema', async () => {
      const procedureName = 'sp_TestProcedure';
      const query = new GetStoredDetailQuery(procedureName);

      requestRepository.getStoredDetail.mockResolvedValue(mockRawParameters);
      requestRepository.getStoredProcedureParameters.mockResolvedValue(mockStructuredParameters);
      parameterProcessingService.generateParameterSchema.mockReturnValue(mockParameterSchema);

      const result: StoredProcedureDetailResponse = await handler.execute(query);

      expect(result).toBeDefined();
      expect(result.parameters).toEqual(mockRawParameters);
      expect(result.parameterSchema).toEqual(mockParameterSchema);
      expect(result.metadata).toBeDefined();
      expect(result.metadata.procedureName).toBe(procedureName);
      expect(result.metadata.totalParameters).toBe(2);
      expect(result.metadata.requiredParameters).toBe(1);
      expect(result.metadata.optionalParameters).toBe(1);

      expect(requestRepository.getStoredDetail).toHaveBeenCalledWith(procedureName);
      expect(requestRepository.getStoredProcedureParameters).toHaveBeenCalledWith(procedureName);
      expect(parameterProcessingService.generateParameterSchema).toHaveBeenCalledWith(mockStructuredParameters);
    });

    it('should maintain backward compatibility with parameters array', async () => {
      const procedureName = 'sp_LegacyProcedure';
      const query = new GetStoredDetailQuery(procedureName);

      requestRepository.getStoredDetail.mockResolvedValue(mockRawParameters);
      requestRepository.getStoredProcedureParameters.mockResolvedValue(mockStructuredParameters);
      parameterProcessingService.generateParameterSchema.mockReturnValue(mockParameterSchema);

      const result = await handler.execute(query);

      // Verify backward compatibility - parameters array should still exist and match original format
      expect(Array.isArray(result.parameters)).toBe(true);
      expect(result.parameters).toEqual(mockRawParameters);
      expect(result.parameters[0]).toHaveProperty('ParameterName');
      expect(result.parameters[0]).toHaveProperty('DataType');
      expect(result.parameters[0]).toHaveProperty('IsRequired');
    });

    it('should handle procedures with only required parameters', async () => {
      const procedureName = 'sp_RequiredOnly';
      const query = new GetStoredDetailQuery(procedureName);

      const requiredOnlyStructured: StoredProcedureParameter[] = [
        {
          name: '@param1',
          dataType: 'int',
          isOutput: false,
          isRequired: true,
          defaultValue: undefined,
        },
        {
          name: '@param2',
          dataType: 'varchar',
          maxLength: 100,
          isOutput: false,
          isRequired: true,
          defaultValue: undefined,
        },
      ];

      requestRepository.getStoredDetail.mockResolvedValue([]);
      requestRepository.getStoredProcedureParameters.mockResolvedValue(requiredOnlyStructured);
      parameterProcessingService.generateParameterSchema.mockReturnValue({ parameters: {} });

      const result = await handler.execute(query);

      expect(result.metadata.requiredParameters).toBe(2);
      expect(result.metadata.optionalParameters).toBe(0);
      expect(result.metadata.totalParameters).toBe(2);
    });

    it('should handle procedures with only optional parameters', async () => {
      const procedureName = 'sp_OptionalOnly';
      const query = new GetStoredDetailQuery(procedureName);

      const optionalOnlyStructured: StoredProcedureParameter[] = [
        {
          name: '@param1',
          dataType: 'int',
          isOutput: false,
          isRequired: false,
          defaultValue: 100,
        },
        {
          name: '@param2',
          dataType: 'varchar',
          maxLength: 50,
          isOutput: false,
          isRequired: false,
          defaultValue: 'default',
        },
      ];

      requestRepository.getStoredDetail.mockResolvedValue([]);
      requestRepository.getStoredProcedureParameters.mockResolvedValue(optionalOnlyStructured);
      parameterProcessingService.generateParameterSchema.mockReturnValue({ parameters: {} });

      const result = await handler.execute(query);

      expect(result.metadata.requiredParameters).toBe(0);
      expect(result.metadata.optionalParameters).toBe(2);
      expect(result.metadata.totalParameters).toBe(2);
    });

    it('should exclude output parameters from required/optional counts', async () => {
      const procedureName = 'sp_WithOutputParams';
      const query = new GetStoredDetailQuery(procedureName);

      const mixedParameters: StoredProcedureParameter[] = [
        {
          name: '@inputParam',
          dataType: 'int',
          isOutput: false,
          isRequired: true,
          defaultValue: undefined,
        },
        {
          name: '@outputParam',
          dataType: 'int',
          isOutput: true,
          isRequired: false,
          defaultValue: undefined,
        },
        {
          name: '@optionalParam',
          dataType: 'varchar',
          maxLength: 50,
          isOutput: false,
          isRequired: false,
          defaultValue: 'default',
        },
      ];

      requestRepository.getStoredDetail.mockResolvedValue([]);
      requestRepository.getStoredProcedureParameters.mockResolvedValue(mixedParameters);
      parameterProcessingService.generateParameterSchema.mockReturnValue({ parameters: {} });

      const result = await handler.execute(query);

      expect(result.metadata.requiredParameters).toBe(1); // Only input required params
      expect(result.metadata.optionalParameters).toBe(1); // Only input optional params
      expect(result.metadata.totalParameters).toBe(3); // All parameters including output
    });

    it('should handle empty parameter list', async () => {
      const procedureName = 'sp_NoParams';
      const query = new GetStoredDetailQuery(procedureName);

      requestRepository.getStoredDetail.mockResolvedValue([]);
      requestRepository.getStoredProcedureParameters.mockResolvedValue([]);
      parameterProcessingService.generateParameterSchema.mockReturnValue({ parameters: {} });

      const result = await handler.execute(query);

      expect(result.parameters).toEqual([]);
      expect(result.parameterSchema.parameters).toEqual({});
      expect(result.metadata.totalParameters).toBe(0);
      expect(result.metadata.requiredParameters).toBe(0);
      expect(result.metadata.optionalParameters).toBe(0);
    });

    it('should handle repository errors gracefully', async () => {
      const procedureName = 'sp_NonExistent';
      const query = new GetStoredDetailQuery(procedureName);

      requestRepository.getStoredDetail.mockRejectedValue(new Error('Procedure not found'));

      await expect(handler.execute(query)).rejects.toThrow('Procedure not found');
    });

    it('should handle parameter processing service errors gracefully', async () => {
      const procedureName = 'sp_TestProcedure';
      const query = new GetStoredDetailQuery(procedureName);

      requestRepository.getStoredDetail.mockResolvedValue(mockRawParameters);
      requestRepository.getStoredProcedureParameters.mockResolvedValue(mockStructuredParameters);
      parameterProcessingService.generateParameterSchema.mockImplementation(() => {
        throw new Error('Schema generation failed');
      });

      await expect(handler.execute(query)).rejects.toThrow('Schema generation failed');
    });
  });
});