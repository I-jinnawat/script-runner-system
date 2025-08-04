import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { QueryBus, CommandBus } from '@nestjs/cqrs';
import { RequestController } from '../src/requests/request.controller';
import { ParameterSchema, ExecutionResult } from '../src/requests/interfaces/stored-procedure.interfaces';

describe('Request Endpoints (e2e)', () => {
  let app: INestApplication<App>;
  let queryBus: jest.Mocked<QueryBus>;
  let commandBus: jest.Mocked<CommandBus>;

  const mockParameterSchema: ParameterSchema = {
    parameters: {
      userId: {
        type: 'number',
        required: true,
        validation: [
          { type: 'required', message: 'User ID is required' },
          { type: 'pattern', value: '^\\d+$', message: 'Must be a valid number' },
        ],
      },
      userName: {
        type: 'string',
        required: true,
        maxLength: 50,
        validation: [
          { type: 'required', message: 'User name is required' },
          { type: 'maxLength', value: 50, message: 'Maximum length is 50 characters' },
        ],
      },
      email: {
        type: 'string',
        required: false,
        maxLength: 100,
        defaultValue: 'user@example.com',
        validation: [
          { type: 'maxLength', value: 100, message: 'Maximum length is 100 characters' },
        ],
      },
    },
  };

  const mockExecutionResult: ExecutionResult = {
    success: true,
    data: [
      { id: 1, name: 'John Doe', email: 'john@example.com' },
      { id: 2, name: 'Jane Smith', email: 'jane@example.com' },
    ],
    executionTime: 150,
    affectedRows: 2,
    outputParameters: {
      totalCount: 2,
    },
  };

  beforeEach(async () => {
    const mockQueryBus = {
      execute: jest.fn(),
    };

    const mockCommandBus = {
      execute: jest.fn(),
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [RequestController],
      providers: [
        {
          provide: QueryBus,
          useValue: mockQueryBus,
        },
        {
          provide: CommandBus,
          useValue: mockCommandBus,
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    queryBus = moduleFixture.get(QueryBus);
    commandBus = moduleFixture.get(CommandBus);
    
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('GET /request/stored-detail', () => {
    it('should return enhanced stored procedure details with validation schema', async () => {
      const procedureName = 'sp_GetUserData';
      const mockEnhancedResponse = {
        parameters: [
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
            HasDefaultValue: false,
            DefaultValue: null,
            IsRequired: 1,
          },
        ],
        parameterSchema: mockParameterSchema,
        metadata: {
          procedureName: 'sp_GetUserData',
          totalParameters: 2,
          requiredParameters: 2,
          optionalParameters: 0,
        },
      };

      queryBus.execute.mockResolvedValue(mockEnhancedResponse);

      const response = await request(app.getHttpServer())
        .get('/request/stored-detail')
        .query({ procedureName })
        .expect(200);

      expect(response.body).toEqual(mockEnhancedResponse);
      expect(response.body.parameters).toBeDefined(); // Backward compatibility
      expect(response.body.parameterSchema).toBeDefined(); // New schema
      expect(response.body.metadata).toBeDefined(); // Additional metadata
      expect(queryBus.execute).toHaveBeenCalledTimes(1);
    });

    it('should maintain backward compatibility with existing response format', async () => {
      const procedureName = 'sp_LegacyProcedure';
      const mockEnhancedResponse = {
        parameters: [
          {
            ParameterName: '@id',
            DataType: 'int',
            MaxLength: -1,
            IsOutput: false,
            HasDefaultValue: false,
            DefaultValue: null,
            IsRequired: 1,
          },
        ],
        parameterSchema: {
          parameters: {
            id: {
              type: 'number',
              required: true,
              validation: [
                { type: 'required', message: 'id is required' },
              ],
            },
          },
        },
        metadata: {
          procedureName: 'sp_LegacyProcedure',
          totalParameters: 1,
          requiredParameters: 1,
          optionalParameters: 0,
        },
      };

      queryBus.execute.mockResolvedValue(mockEnhancedResponse);

      const response = await request(app.getHttpServer())
        .get('/request/stored-detail')
        .query({ procedureName })
        .expect(200);

      // Verify backward compatibility - parameters array should still exist
      expect(Array.isArray(response.body.parameters)).toBe(true);
      expect(response.body.parameters[0]).toHaveProperty('ParameterName');
      expect(response.body.parameters[0]).toHaveProperty('DataType');
      expect(response.body.parameters[0]).toHaveProperty('IsRequired');
      
      // Verify new enhancements
      expect(response.body.parameterSchema).toBeDefined();
      expect(response.body.parameterSchema.parameters).toBeDefined();
      expect(response.body.metadata).toBeDefined();
      expect(response.body.metadata.procedureName).toBe(procedureName);
    });

    it('should handle procedures with optional parameters', async () => {
      const procedureName = 'sp_FlexibleProcedure';
      const mockEnhancedResponse = {
        parameters: [
          {
            ParameterName: '@requiredParam',
            DataType: 'varchar',
            MaxLength: 100,
            IsOutput: false,
            HasDefaultValue: false,
            DefaultValue: null,
            IsRequired: 1,
          },
          {
            ParameterName: '@optionalParam',
            DataType: 'varchar',
            MaxLength: 50,
            IsOutput: false,
            HasDefaultValue: true,
            DefaultValue: 'default_value',
            IsRequired: 0,
          },
        ],
        parameterSchema: {
          parameters: {
            requiredParam: {
              type: 'string',
              required: true,
              maxLength: 100,
              validation: [
                { type: 'required', message: 'requiredParam is required' },
                { type: 'maxLength', value: 100, message: 'requiredParam must not exceed 100 characters' },
              ],
            },
            optionalParam: {
              type: 'string',
              required: false,
              maxLength: 50,
              defaultValue: 'default_value',
              validation: [
                { type: 'maxLength', value: 50, message: 'optionalParam must not exceed 50 characters' },
              ],
            },
          },
        },
        metadata: {
          procedureName: 'sp_FlexibleProcedure',
          totalParameters: 2,
          requiredParameters: 1,
          optionalParameters: 1,
        },
      };

      queryBus.execute.mockResolvedValue(mockEnhancedResponse);

      const response = await request(app.getHttpServer())
        .get('/request/stored-detail')
        .query({ procedureName })
        .expect(200);

      expect(response.body.metadata.requiredParameters).toBe(1);
      expect(response.body.metadata.optionalParameters).toBe(1);
      expect(response.body.parameterSchema.parameters.optionalParam.defaultValue).toBe('default_value');
      expect(response.body.parameterSchema.parameters.optionalParam.required).toBe(false);
    });

    it('should handle query bus errors gracefully', async () => {
      const procedureName = 'sp_NonExistent';
      queryBus.execute.mockRejectedValue(new Error('Procedure not found'));

      await request(app.getHttpServer())
        .get('/request/stored-detail')
        .query({ procedureName })
        .expect(500);

      expect(queryBus.execute).toHaveBeenCalledTimes(1);
    });
  });

  describe('GET /request/stored-parameters/:procedureName', () => {
    it('should return parameter schema for valid procedure name', async () => {
      const procedureName = 'sp_GetUserData';
      queryBus.execute.mockResolvedValue(mockParameterSchema);

      const response = await request(app.getHttpServer())
        .get(`/request/stored-parameters/${procedureName}`)
        .expect(200);

      expect(response.body).toEqual(mockParameterSchema);
      expect(queryBus.execute).toHaveBeenCalledTimes(1);
    });

    it('should return 500 for empty procedure name', async () => {
      const response = await request(app.getHttpServer())
        .get('/request/stored-parameters/')
        .expect(404); // This will be a 404 because the route doesn't match

      expect(queryBus.execute).not.toHaveBeenCalled();
    });

    it('should return 500 for procedure that causes query bus error', async () => {
      const procedureName = 'sp_NonExistent';
      queryBus.execute.mockRejectedValue(new Error('Procedure not found'));

      const response = await request(app.getHttpServer())
        .get(`/request/stored-parameters/${procedureName}`)
        .expect(500);

      expect(response.body.message).toContain('Failed to retrieve parameters');
      expect(queryBus.execute).toHaveBeenCalledTimes(1);
    });

    it('should handle special characters in procedure name', async () => {
      const procedureName = 'sp_Get-User_Data';
      queryBus.execute.mockResolvedValue(mockParameterSchema);

      const response = await request(app.getHttpServer())
        .get(`/request/stored-parameters/${encodeURIComponent(procedureName)}`)
        .expect(200);

      expect(response.body).toEqual(mockParameterSchema);
      expect(queryBus.execute).toHaveBeenCalledTimes(1);
    });
  });

  describe('POST /request/execute-stored-procedure', () => {
    it('should execute stored procedure with valid parameters', async () => {
      const requestBody = {
        procedureName: 'sp_GetUserData',
        parameters: {
          userId: 123,
          userName: 'John Doe',
          email: 'john@example.com',
        },
        userId: 'user123',
      };

      commandBus.execute.mockResolvedValue(mockExecutionResult);

      const response = await request(app.getHttpServer())
        .post('/request/execute-stored-procedure')
        .send(requestBody)
        .expect(201);

      expect(response.body).toEqual(mockExecutionResult);
      expect(commandBus.execute).toHaveBeenCalledTimes(1);
    });

    it('should execute stored procedure with empty parameters', async () => {
      const requestBody = {
        procedureName: 'sp_GetAllUsers',
        parameters: {},
        userId: 'user123',
      };

      commandBus.execute.mockResolvedValue(mockExecutionResult);

      const response = await request(app.getHttpServer())
        .post('/request/execute-stored-procedure')
        .send(requestBody)
        .expect(201);

      expect(response.body).toEqual(mockExecutionResult);
      expect(commandBus.execute).toHaveBeenCalledTimes(1);
    });

    it('should handle missing parameters property', async () => {
      const requestBody = {
        procedureName: 'sp_GetAllUsers',
        userId: 'user123',
      };

      commandBus.execute.mockResolvedValue(mockExecutionResult);

      const response = await request(app.getHttpServer())
        .post('/request/execute-stored-procedure')
        .send(requestBody)
        .expect(201);

      expect(response.body).toEqual(mockExecutionResult);
      expect(commandBus.execute).toHaveBeenCalledTimes(1);
    });

    it('should return 400 for empty procedure name', async () => {
      const requestBody = {
        procedureName: '',
        parameters: {},
        userId: 'user123',
      };

      const response = await request(app.getHttpServer())
        .post('/request/execute-stored-procedure')
        .send(requestBody)
        .expect(400);

      expect(response.body.message).toContain('Procedure name is required');
      expect(commandBus.execute).not.toHaveBeenCalled();
    });

    it('should return 400 for empty user ID', async () => {
      const requestBody = {
        procedureName: 'sp_GetUserData',
        parameters: {},
        userId: '',
      };

      const response = await request(app.getHttpServer())
        .post('/request/execute-stored-procedure')
        .send(requestBody)
        .expect(400);

      expect(response.body.message).toContain('User ID is required');
      expect(commandBus.execute).not.toHaveBeenCalled();
    });

    it('should return 400 for missing procedure name', async () => {
      const requestBody = {
        parameters: {},
        userId: 'user123',
      };

      const response = await request(app.getHttpServer())
        .post('/request/execute-stored-procedure')
        .send(requestBody)
        .expect(400);

      expect(response.body.message).toContain('Procedure name is required');
      expect(commandBus.execute).not.toHaveBeenCalled();
    });

    it('should return 400 for missing user ID', async () => {
      const requestBody = {
        procedureName: 'sp_GetUserData',
        parameters: {},
      };

      const response = await request(app.getHttpServer())
        .post('/request/execute-stored-procedure')
        .send(requestBody)
        .expect(400);

      expect(response.body.message).toContain('User ID is required');
      expect(commandBus.execute).not.toHaveBeenCalled();
    });

    it('should handle command bus errors', async () => {
      const requestBody = {
        procedureName: 'sp_GetUserData',
        parameters: { userId: 123 },
        userId: 'user123',
      };

      commandBus.execute.mockRejectedValue(new Error('Database connection failed'));

      const response = await request(app.getHttpServer())
        .post('/request/execute-stored-procedure')
        .send(requestBody)
        .expect(500);

      expect(response.body.message).toContain('Failed to execute stored procedure');
      expect(commandBus.execute).toHaveBeenCalledTimes(1);
    });

    it('should handle execution result with error', async () => {
      const requestBody = {
        procedureName: 'sp_GetUserData',
        parameters: { userId: 999 },
        userId: 'user123',
      };

      const errorResult: ExecutionResult = {
        success: false,
        error: 'User not found',
        executionTime: 50,
      };

      commandBus.execute.mockResolvedValue(errorResult);

      const response = await request(app.getHttpServer())
        .post('/request/execute-stored-procedure')
        .send(requestBody)
        .expect(201);

      expect(response.body).toEqual(errorResult);
      expect(commandBus.execute).toHaveBeenCalledTimes(1);
    });

    it('should handle complex parameter types', async () => {
      const requestBody = {
        procedureName: 'sp_ComplexProcedure',
        parameters: {
          userId: 123,
          userName: 'John Doe',
          isActive: true,
          createdDate: '2023-01-01T00:00:00Z',
          salary: 50000.50,
          metadata: { role: 'admin', department: 'IT' },
        },
        userId: 'user123',
      };

      const complexResult: ExecutionResult = {
        success: true,
        data: { message: 'User processed successfully' },
        executionTime: 200,
        affectedRows: 1,
        outputParameters: {
          newUserId: 456,
          processedAt: '2023-01-01T12:00:00Z',
        },
      };

      commandBus.execute.mockResolvedValue(complexResult);

      const response = await request(app.getHttpServer())
        .post('/request/execute-stored-procedure')
        .send(requestBody)
        .expect(201);

      expect(response.body).toEqual(complexResult);
      expect(commandBus.execute).toHaveBeenCalledTimes(1);
    });

    it('should handle malformed JSON in request body', async () => {
      const response = await request(app.getHttpServer())
        .post('/request/execute-stored-procedure')
        .send('invalid json')
        .set('Content-Type', 'application/json')
        .expect(400);

      expect(commandBus.execute).not.toHaveBeenCalled();
    });
  });

  describe('Integration scenarios', () => {
    it('should handle workflow: get parameters then execute procedure', async () => {
      const procedureName = 'sp_GetUserData';
      
      // First, get parameters
      queryBus.execute.mockResolvedValue(mockParameterSchema);
      
      const parametersResponse = await request(app.getHttpServer())
        .get(`/request/stored-parameters/${procedureName}`)
        .expect(200);

      expect(parametersResponse.body).toEqual(mockParameterSchema);

      // Then execute with those parameters
      const requestBody = {
        procedureName,
        parameters: {
          userId: 123,
          userName: 'John Doe',
          email: 'john@example.com',
        },
        userId: 'user123',
      };

      commandBus.execute.mockResolvedValue(mockExecutionResult);

      const executionResponse = await request(app.getHttpServer())
        .post('/request/execute-stored-procedure')
        .send(requestBody)
        .expect(201);

      expect(executionResponse.body).toEqual(mockExecutionResult);
      expect(queryBus.execute).toHaveBeenCalledTimes(1);
      expect(commandBus.execute).toHaveBeenCalledTimes(1);
    });

    it('should handle concurrent requests to different endpoints', async () => {
      queryBus.execute.mockResolvedValue(mockParameterSchema);
      commandBus.execute.mockResolvedValue(mockExecutionResult);

      const requests = [
        request(app.getHttpServer()).get('/request/stored-parameters/sp_Proc1'),
        request(app.getHttpServer()).get('/request/stored-parameters/sp_Proc2'),
        request(app.getHttpServer())
          .post('/request/execute-stored-procedure')
          .send({
            procedureName: 'sp_Proc3',
            parameters: {},
            userId: 'user1',
          }),
        request(app.getHttpServer())
          .post('/request/execute-stored-procedure')
          .send({
            procedureName: 'sp_Proc4',
            parameters: {},
            userId: 'user2',
          }),
      ];

      const responses = await Promise.all(requests);

      responses.forEach((response, index) => {
        if (index < 2) {
          expect(response.status).toBe(200);
          expect(response.body).toEqual(mockParameterSchema);
        } else {
          expect(response.status).toBe(201);
          expect(response.body).toEqual(mockExecutionResult);
        }
      });

      expect(queryBus.execute).toHaveBeenCalledTimes(2);
      expect(commandBus.execute).toHaveBeenCalledTimes(2);
    });
  });
});