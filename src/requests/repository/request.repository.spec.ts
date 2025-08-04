import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { RequestRepository } from './request.repository';
import { SqlParameter, ExecutionResult } from '../interfaces/stored-procedure.interfaces';

describe('RequestRepository Integration Tests', () => {
    let repository: RequestRepository;
    let dataSource: DataSource;
    let mockDataSource: jest.Mocked<DataSource>;

    beforeEach(async () => {
        mockDataSource = {
            query: jest.fn(),
        } as any;

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                RequestRepository,
                {
                    provide: DataSource,
                    useValue: mockDataSource,
                },
            ],
        }).compile();

        repository = module.get<RequestRepository>(RequestRepository);
        dataSource = module.get<DataSource>(DataSource);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    describe('executeStoredProcedure', () => {
        it('should execute stored procedure with input parameters only', async () => {
            // Arrange
            const procedureName = 'TestProcedure';
            const parameters: SqlParameter[] = [
                {
                    name: 'param1',
                    value: 'test value',
                    type: 'varchar',
                    direction: 'input'
                },
                {
                    name: 'param2',
                    value: 123,
                    type: 'int',
                    direction: 'input'
                }
            ];

            const mockResult = [
                { id: 1, name: 'Test Result 1' },
                { id: 2, name: 'Test Result 2' }
            ];

            mockDataSource.query.mockResolvedValue(mockResult);

            // Act
            const result = await repository.executeStoredProcedure(procedureName, parameters);

            // Assert
            expect(result.success).toBe(true);
            expect(result.data).toEqual(mockResult);
            expect(result.executionTime).toBeGreaterThanOrEqual(0);
            expect(result.affectedRows).toBe(2);
            expect(result.outputParameters).toBeUndefined();
            expect(result.error).toBeUndefined();

            expect(mockDataSource.query).toHaveBeenCalledWith(
                ' EXEC TestProcedure @0, @1;',
                ['test value', 123]
            );
        });

        it('should execute stored procedure with output parameters', async () => {
            // Arrange
            const procedureName = 'TestProcedureWithOutput';
            const parameters: SqlParameter[] = [
                {
                    name: 'inputParam',
                    value: 'input value',
                    type: 'varchar',
                    direction: 'input'
                },
                {
                    name: 'outputParam',
                    value: null,
                    type: 'int',
                    direction: 'output'
                }
            ];

            const mockResult = [
                [{ id: 1, name: 'Data Result' }],
                [{ outputParam: 42 }]
            ];

            mockDataSource.query.mockResolvedValue(mockResult);

            // Act
            const result = await repository.executeStoredProcedure(procedureName, parameters);

            // Assert
            expect(result.success).toBe(true);
            expect(result.data).toEqual([[{ id: 1, name: 'Data Result' }]]);
            expect(result.outputParameters).toEqual({ outputParam: 42 });
            expect(result.executionTime).toBeGreaterThanOrEqual(0);

            expect(mockDataSource.query).toHaveBeenCalledWith(
                'DECLARE @out_outputParam int; EXEC TestProcedureWithOutput @0, @out_outputParam OUTPUT; SELECT @out_outputParam AS outputParam;',
                ['input value']
            );
        });

        it('should execute stored procedure with input-output parameters', async () => {
            // Arrange
            const procedureName = 'TestProcedureWithInputOutput';
            const parameters: SqlParameter[] = [
                {
                    name: 'inOutParam',
                    value: 10,
                    type: 'int',
                    direction: 'inputOutput'
                }
            ];

            const mockResult = [
                [{ result: 'success' }],
                [{ inOutParam: 20 }]
            ];

            mockDataSource.query.mockResolvedValue(mockResult);

            // Act
            const result = await repository.executeStoredProcedure(procedureName, parameters);

            // Assert
            expect(result.success).toBe(true);
            expect(result.data).toEqual([[{ result: 'success' }]]);
            expect(result.outputParameters).toEqual({ inOutParam: 20 });

            expect(mockDataSource.query).toHaveBeenCalledWith(
                'DECLARE @out_inOutParam int; EXEC TestProcedureWithInputOutput @0, @out_inOutParam OUTPUT; SELECT @out_inOutParam AS inOutParam;',
                [10]
            );
        });

        it('should execute stored procedure with no parameters', async () => {
            // Arrange
            const procedureName = 'TestProcedureNoParams';
            const parameters: SqlParameter[] = [];

            const mockResult = [{ message: 'No params procedure executed' }];
            mockDataSource.query.mockResolvedValue(mockResult);

            // Act
            const result = await repository.executeStoredProcedure(procedureName, parameters);

            // Assert
            expect(result.success).toBe(true);
            expect(result.data).toEqual(mockResult);
            expect(result.outputParameters).toBeUndefined();

            expect(mockDataSource.query).toHaveBeenCalledWith(
                ' EXEC TestProcedureNoParams;',
                []
            );
        });

        it('should handle execution errors gracefully', async () => {
            // Arrange
            const procedureName = 'FailingProcedure';
            const parameters: SqlParameter[] = [
                {
                    name: 'param1',
                    value: 'test',
                    type: 'varchar',
                    direction: 'input'
                }
            ];

            const errorMessage = 'Stored procedure execution failed';
            mockDataSource.query.mockRejectedValue(new Error(errorMessage));

            // Act
            const result = await repository.executeStoredProcedure(procedureName, parameters);

            // Assert
            expect(result.success).toBe(false);
            expect(result.error).toBe(errorMessage);
            expect(result.data).toBeUndefined();
            expect(result.executionTime).toBeGreaterThanOrEqual(0);
        });

        it('should handle multiple output parameters', async () => {
            // Arrange
            const procedureName = 'MultiOutputProcedure';
            const parameters: SqlParameter[] = [
                {
                    name: 'output1',
                    value: null,
                    type: 'int',
                    direction: 'output'
                },
                {
                    name: 'output2',
                    value: null,
                    type: 'varchar',
                    direction: 'output'
                }
            ];

            const mockResult = [
                [{ data: 'main result' }],
                [{ output1: 100, output2: 'output value' }]
            ];

            mockDataSource.query.mockResolvedValue(mockResult);

            // Act
            const result = await repository.executeStoredProcedure(procedureName, parameters);

            // Assert
            expect(result.success).toBe(true);
            expect(result.outputParameters).toEqual({
                output1: 100,
                output2: 'output value'
            });

            expect(mockDataSource.query).toHaveBeenCalledWith(
                'DECLARE @out_output1 int; DECLARE @out_output2 varchar; EXEC MultiOutputProcedure @out_output1 OUTPUT, @out_output2 OUTPUT; SELECT @out_output1 AS output1, @out_output2 AS output2;',
                []
            );
        });
    });

    describe('getStoredProcedureParameters', () => {
        it('should retrieve stored procedure parameters correctly', async () => {
            // Arrange
            const procedureName = 'TestProcedure';
            const mockDbResult = [
                {
                    ParameterName: '@param1',
                    DataType: 'varchar',
                    MaxLength: 50,
                    IsOutput: false,
                    HasDefaultValue: false,
                    DefaultValue: null,
                    IsRequired: 1
                },
                {
                    ParameterName: '@param2',
                    DataType: 'int',
                    MaxLength: -1,
                    IsOutput: false,
                    HasDefaultValue: true,
                    DefaultValue: '0',
                    IsRequired: 0
                }
            ];

            mockDataSource.query.mockResolvedValue(mockDbResult);

            // Act
            const result = await repository.getStoredProcedureParameters(procedureName);

            // Assert
            expect(result).toHaveLength(2);
            expect(result[0]).toEqual({
                name: '@param1',
                dataType: 'varchar',
                maxLength: 50,
                isOutput: false,
                isRequired: true,
                defaultValue: undefined,
                description: undefined
            });
            expect(result[1]).toEqual({
                name: '@param2',
                dataType: 'int',
                maxLength: undefined,
                isOutput: false,
                isRequired: false,
                defaultValue: '0',
                description: undefined
            });

            expect(mockDataSource.query).toHaveBeenCalledWith(
                expect.stringContaining('WHERE o.name = @0'),
                [procedureName]
            );
        });
    });

    describe('validateUserProcedureAccess', () => {
        it('should return true when user has execute permission', async () => {
            // Arrange
            const procedureName = 'TestProcedure';
            const userId = 'testuser';
            const mockResult = [{ AccessCount: 1 }];

            mockDataSource.query.mockResolvedValue(mockResult);

            // Act
            const result = await repository.validateUserProcedureAccess(procedureName, userId);

            // Assert
            expect(result).toBe(true);
            expect(mockDataSource.query).toHaveBeenCalledWith(
                expect.stringContaining('WHERE o.name = @0'),
                [procedureName, userId]
            );
        });

        it('should return false when user does not have execute permission', async () => {
            // Arrange
            const procedureName = 'TestProcedure';
            const userId = 'testuser';
            const mockResult = [{ AccessCount: 0 }];

            mockDataSource.query.mockResolvedValue(mockResult);

            // Act
            const result = await repository.validateUserProcedureAccess(procedureName, userId);

            // Assert
            expect(result).toBe(false);
        });

        it('should return false when query returns no results', async () => {
            // Arrange
            const procedureName = 'TestProcedure';
            const userId = 'testuser';
            const mockResult: any[] = [];

            mockDataSource.query.mockResolvedValue(mockResult);

            // Act
            const result = await repository.validateUserProcedureAccess(procedureName, userId);

            // Assert
            expect(result).toBe(false);
        });
    });
});