import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Logger } from '@nestjs/common';
import { GetStoredParametersQuery } from '../impl/get-stored-parameters.query';
import { RequestRepository } from '../../../repository/request.repository';
import { ParameterProcessingService } from '../../../services/parameter-processing.service';
import { ParameterSchema } from '../../../interfaces/stored-procedure.interfaces';
import { StoredProcedureNotFoundException } from '../../../exceptions/stored-procedure.exceptions';


@QueryHandler(GetStoredParametersQuery)
export class GetStoredParametersHandler implements IQueryHandler<GetStoredParametersQuery> {
  private readonly logger = new Logger(GetStoredParametersHandler.name);

  constructor(
    private readonly requestRepository: RequestRepository,
    private readonly parameterProcessingService: ParameterProcessingService
  ) { }

  async execute(query: GetStoredParametersQuery): Promise<ParameterSchema> {
    const { procedureName } = query;

    this.logger.log(`Retrieving parameters for stored procedure: ${procedureName}`);

    try {
      const parameters = await this.requestRepository.getStoredProcedureParameters(procedureName);

      if (parameters === null) {
        this.logger.warn(`Stored procedure not found: ${procedureName}`);
        throw new StoredProcedureNotFoundException(procedureName);
      }

      const parameterSchema = this.parameterProcessingService.generateParameterSchema(parameters);

      this.logger.log(`Successfully retrieved ${parameters.length} parameters for procedure: ${procedureName}`);
      return parameterSchema;

    } catch (error) {
      this.logger.error(`Error retrieving parameters for procedure ${procedureName}:`, error);

      if (error instanceof StoredProcedureNotFoundException) {
        throw error;
      }

      throw new StoredProcedureNotFoundException(procedureName);
    }
  }
}