import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Logger } from '@nestjs/common';
import { ExecuteStoredProcedureCommand } from '../impl/execute-stored-procedure.command';
import { RequestRepository } from '../../../repository/request.repository';
import { ParameterProcessingService } from '../../../services/parameter-processing.service';
import { SecurityService } from '../../../services/security.service';
import { ExecutionResult } from '../../../interfaces/stored-procedure.interfaces';
import {
  ParameterValidationException,
  StoredProcedureAccessDeniedException,
  StoredProcedureNotFoundException,
  StoredProcedureExecutionException
} from '../../../exceptions/stored-procedure.exceptions';


@CommandHandler(ExecuteStoredProcedureCommand)
export class ExecuteStoredProcedureHandler implements ICommandHandler<ExecuteStoredProcedureCommand> {
  private readonly logger = new Logger(ExecuteStoredProcedureHandler.name);

  constructor(
    private readonly requestRepository: RequestRepository,
    private readonly parameterProcessingService: ParameterProcessingService,
    private readonly securityService: SecurityService
  ) { }

  async execute(command: ExecuteStoredProcedureCommand): Promise<ExecutionResult> {
    const { procedureName, parameters, userId } = command;

    this.logger.log(`Executing stored procedure: ${procedureName} for user: ${userId}`);

    try {
      // Security validation: Validate procedure name and user ID for injection attempts
      this.securityService.validateProcedureName(procedureName);
      this.securityService.validateUserId(userId);

      // Validate user access to the stored procedure
      const hasAccess = await this.requestRepository.validateUserProcedureAccess(procedureName, userId);
      if (!hasAccess) {
        this.logger.warn(`User ${userId} denied access to procedure ${procedureName}`);
        throw new StoredProcedureAccessDeniedException(procedureName, userId);
      }

      // Get stored procedure parameter metadata
      const procedureParameters = await this.requestRepository.getStoredProcedureParameters(procedureName);
      if (procedureParameters === null) {
        this.logger.warn(`Stored procedure not found: ${procedureName}`);
        throw new StoredProcedureNotFoundException(procedureName);
      }

      // Validate provided parameters against procedure requirements
      const validationResult = this.parameterProcessingService.validateParameters(
        procedureParameters || [],
        parameters
      );

      if (!validationResult.isValid) {
        this.logger.warn(`Parameter validation failed for procedure ${procedureName}:`, validationResult.errors);
        throw new ParameterValidationException(validationResult.errors, procedureName);
      }

      // Convert form data to SQL parameters
      const sqlParameters = this.parameterProcessingService.convertFormDataToSqlParameters(
        procedureParameters || [],
        parameters
      );

      // Security validation: Sanitize and validate all SQL parameters
      const sanitizedParameters = this.securityService.validateAndSanitizeParameters(
        sqlParameters,
        procedureName
      );

      // Execute the stored procedure with sanitized parameters
      const startTime = Date.now();
      const repositoryResult = await this.requestRepository.executeStoredProcedure(procedureName, sanitizedParameters);

      if (!repositoryResult.success) {
        throw new StoredProcedureExecutionException(
          procedureName,
          repositoryResult.error || 'Repository execution failed',
          Date.now() - startTime
        );
      }

      const executionTime = Date.now() - startTime;
      this.logger.log(`Successfully executed procedure ${procedureName} in ${executionTime}ms`);

      return {
        success: true,
        data: repositoryResult.data,
        executionTime: repositoryResult.executionTime,
        affectedRows: repositoryResult.affectedRows,
        outputParameters: repositoryResult.outputParameters,
      };

    } catch (error) {
      this.logger.error(`Error executing stored procedure ${procedureName}:`, error);

      // Re-throw custom exceptions
      if (error instanceof ParameterValidationException ||
        error instanceof StoredProcedureAccessDeniedException ||
        error instanceof StoredProcedureNotFoundException) {
        throw error;
      }

      // Wrap unknown errors in execution exception
      throw new StoredProcedureExecutionException(
        procedureName,
        error.message,
        undefined,
        error.number
      );
    }
  }
}