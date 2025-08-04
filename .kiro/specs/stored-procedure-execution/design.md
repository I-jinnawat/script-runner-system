# Design Document

## Overview

This feature extends the existing NestJS application to provide a complete stored procedure execution workflow. The system leverages the existing CQRS architecture, TypeORM with MSSQL integration, and builds upon the current stored procedure discovery functionality to add parameter handling and execution capabilities.

The solution consists of three main components:
1. **Backend API Extensions** - New CQRS commands and queries for parameter processing and execution
2. **Parameter Processing Service** - Handles conversion between form data and stored procedure parameters
3. **Execution Service** - Manages stored procedure execution with proper error handling and logging

## Architecture

### Current Architecture Analysis
The application uses:
- **NestJS** with TypeScript
- **CQRS pattern** via `@nestjs/cqrs`
- **TypeORM** with MSSQL database
- **Repository pattern** for data access
- Existing endpoints for stored procedure discovery (`/request/stored`, `/request/stored-detail`)

### New Components Architecture

```mermaid
graph TB
    A[Frontend Form] --> B[RequestController]
    B --> C[CQRS Command Bus]
    C --> D[ExecuteStoredProcedureHandler]
    D --> E[ParameterProcessingService]
    D --> F[StoredProcedureExecutionService]
    E --> G[Parameter Validation]
    F --> H[RequestRepository]
    H --> I[MSSQL Database]
    
    J[GetStoredParametersQuery] --> K[GetStoredParametersHandler]
    K --> H
    
    L[Parameter Metadata Cache] --> E
```

## Components and Interfaces

### 1. New CQRS Commands and Queries

#### ExecuteStoredProcedureCommand
```typescript
export class ExecuteStoredProcedureCommand implements ICommand {
  constructor(
    public readonly procedureName: string,
    public readonly parameters: Record<string, any>,
    public readonly userId: string
  ) {}
}
```

#### GetStoredParametersQuery (Enhanced)
```typescript
export class GetStoredParametersQuery implements IQuery {
  constructor(public readonly procedureName: string) {}
}
```

### 2. Parameter Processing Service

```typescript
export interface IParameterProcessingService {
  validateParameters(parameters: StoredProcedureParameter[], inputData: Record<string, any>): ValidationResult;
  convertFormDataToSqlParameters(parameters: StoredProcedureParameter[], formData: Record<string, any>): SqlParameter[];
  generateParameterSchema(parameters: StoredProcedureParameter[]): ParameterSchema;
}
```

### 3. Stored Procedure Execution Service

```typescript
export interface IStoredProcedureExecutionService {
  executeStoredProcedure(procedureName: string, parameters: SqlParameter[]): Promise<ExecutionResult>;
  validateProcedureAccess(procedureName: string, userId: string): Promise<boolean>;
}
```

### 4. Enhanced Repository Methods

```typescript
// Extension to existing RequestRepository
export class RequestRepository {
  // Existing methods...
  
  async getStoredProcedureParameters(procedureName: string): Promise<StoredProcedureParameter[]>;
  async executeStoredProcedure(procedureName: string, parameters: SqlParameter[]): Promise<any>;
  async validateUserProcedureAccess(procedureName: string, userId: string): Promise<boolean>;
}
```

## Data Models

### StoredProcedureParameter
```typescript
export interface StoredProcedureParameter {
  name: string;
  dataType: string;
  maxLength?: number;
  isOutput: boolean;
  isRequired: boolean;
  defaultValue?: any;
  description?: string;
}
```

### SqlParameter
```typescript
export interface SqlParameter {
  name: string;
  value: any;
  type: string;
  direction: 'input' | 'output' | 'inputOutput';
}
```

### ParameterSchema
```typescript
export interface ParameterSchema {
  parameters: {
    [key: string]: {
      type: 'string' | 'number' | 'boolean' | 'date';
      required: boolean;
      maxLength?: number;
      defaultValue?: any;
      validation?: ValidationRule[];
    };
  };
}
```

### ExecutionResult
```typescript
export interface ExecutionResult {
  success: boolean;
  data?: any;
  error?: string;
  executionTime: number;
  affectedRows?: number;
  outputParameters?: Record<string, any>;
}
```

### ValidationResult
```typescript
export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
}

export interface ValidationError {
  parameter: string;
  message: string;
  code: string;
}
```

## API Endpoints

### New Endpoints

1. **GET /request/stored-parameters/:procedureName**
   - Returns enhanced parameter information with validation schema
   - Response: `ParameterSchema`

2. **POST /request/execute-stored-procedure**
   - Executes stored procedure with provided parameters
   - Body: `{ procedureName: string, parameters: Record<string, any>, userId: string }`
   - Response: `ExecutionResult`

### Enhanced Existing Endpoints

1. **GET /request/stored-detail** (Enhanced)
   - Now includes parameter validation information and default values
   - Additional metadata for form generation

## Error Handling

### Error Categories

1. **Validation Errors** (400 Bad Request)
   - Missing required parameters
   - Invalid parameter types
   - Parameter value out of range

2. **Authorization Errors** (403 Forbidden)
   - User doesn't have execute permission on stored procedure
   - Procedure doesn't exist or is not accessible

3. **Execution Errors** (500 Internal Server Error)
   - SQL execution errors
   - Database connection issues
   - Timeout errors

### Error Response Format
```typescript
export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: any;
    timestamp: string;
  };
}
```

## Security Considerations

1. **Parameter Injection Prevention**
   - Use parameterized queries exclusively
   - Validate all input parameters against expected types
   - Sanitize string inputs

2. **Access Control**
   - Verify user permissions before execution
   - Log all execution attempts with user information
   - Implement rate limiting for execution endpoints

3. **Data Validation**
   - Strict type checking for all parameters
   - Length validation for string parameters
   - Range validation for numeric parameters

## Performance Optimizations

1. **Parameter Metadata Caching**
   - Cache stored procedure parameter information
   - Invalidate cache when procedure definitions change

2. **Connection Pooling**
   - Leverage TypeORM's connection pooling
   - Configure appropriate pool sizes for execution load

3. **Execution Monitoring**
   - Track execution times
   - Implement timeout mechanisms
   - Log slow-running procedures

## Testing Strategy

### Unit Tests
- Parameter validation logic
- Type conversion functions
- Error handling scenarios
- Security validation

### Integration Tests
- End-to-end stored procedure execution
- Database connection handling
- CQRS command/query flow
- Error propagation

### Test Data
- Mock stored procedures with various parameter types
- Test users with different permission levels
- Edge cases for parameter validation

## Implementation Notes

1. **Database Query Enhancement**
   - Fix the hardcoded procedure name in `getStoredDetail` method
   - Add proper parameter binding for procedure name
   - Include default value information in parameter queries

2. **Type Safety**
   - Implement proper TypeScript interfaces for all data models
   - Use strict type checking for parameter conversion
   - Validate runtime types against expected schemas

3. **Logging and Monitoring**
   - Log all stored procedure executions
   - Track execution performance metrics
   - Monitor for failed executions and security violations

4. **Frontend Integration Points**
   - Parameter schema provides structure for dynamic form generation
   - Validation errors map directly to form field errors
   - Execution results include all necessary data for result display