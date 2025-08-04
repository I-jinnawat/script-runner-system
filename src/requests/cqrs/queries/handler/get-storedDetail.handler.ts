import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Logger } from '@nestjs/common';
import { RequestRepository } from '../../../repository/request.repository';
import { ParameterProcessingService } from '../../../services/parameter-processing.service';
import { GetStoredDetailQuery } from '../impl/get-storedDetail.query';
import { ParameterSchema } from '../../../interfaces/stored-procedure.interfaces';


export interface StoredProcedureDetailResponse {
  parameters: any[];
  parameterSchema: ParameterSchema;
  metadata: {
    procedureName: string;
    totalParameters: number;
    requiredParameters: number;
    optionalParameters: number;
  };
}

@QueryHandler(GetStoredDetailQuery)
export class GetStoredDetailHandler
  implements IQueryHandler<GetStoredDetailQuery> {
  private readonly logger = new Logger(GetStoredDetailHandler.name);

  constructor(
    private readonly requestRepo: RequestRepository,
    private readonly parameterProcessingService: ParameterProcessingService
  ) { }

  async execute(query: GetStoredDetailQuery): Promise<StoredProcedureDetailResponse> {
    try {
      const rawParameters = await this.requestRepo.getStoredDetail(query.procedureName);

      const structuredParameters = await this.requestRepo.getStoredProcedureParameters(query.procedureName);

      if (!structuredParameters) {
        return {
          parameters: rawParameters, // Maintain backward compatibility
          parameterSchema: { parameters: {} },
          metadata: {
            procedureName: query.procedureName,
            totalParameters: 0,
            requiredParameters: 0,
            optionalParameters: 0
          }
        };
      }

      // Generate parameter schema for form generation
      const parameterSchema = this.parameterProcessingService.generateParameterSchema(structuredParameters);

      // Calculate metadata
      const requiredParameters = structuredParameters.filter(p => p.isRequired && !p.isOutput).length;
      const optionalParameters = structuredParameters.filter(p => !p.isRequired && !p.isOutput).length;

      return {
        parameters: rawParameters, // Maintain backward compatibility
        parameterSchema,
        metadata: {
          procedureName: query.procedureName,
          totalParameters: structuredParameters.length,
          requiredParameters,
          optionalParameters
        }
      };
    } catch (error) {
      this.logger.error(`Failed to get stored procedure details for '${query.procedureName}': ${error.message}`);
      throw error;
    }
  }
}
