import { Controller, Get, Post, Query, Body, BadRequestException, Logger } from '@nestjs/common';
import { QueryBus, CommandBus } from '@nestjs/cqrs';
import { GetTableQuery } from './cqrs/queries/impl/get-table.query';
import { GetStoredDetailQuery } from './cqrs/queries/impl/get-storedDetail.query';
import { GetStoredQuery } from './cqrs/queries/impl/get-stored.query';
import { GetStoredParametersQuery } from './cqrs/queries/impl/get-stored-parameters.query';
import { ExecuteStoredProcedureCommand } from './cqrs/commands/impl/execute-stored-procedure.command';
import { ExecuteStoredProcedureDto, GetStoredParametersDto } from './dtos';
import { ErrorHandlingService } from './services/error-handling.service';
import { SecurityService } from './services/security.service';
import { ApiResponse } from './interfaces/stored-procedure.interfaces';

@Controller()
export class RequestController {
  private readonly logger = new Logger(RequestController.name);
  constructor(
    private readonly queryBus: QueryBus,
    private readonly commandBus: CommandBus,
    private readonly errorHandlingService: ErrorHandlingService,
    private readonly securityService: SecurityService
  ) { }

  @Get('/request/table')
  getHello(@Query() query: { userId: string }) {
    return this.queryBus.execute(new GetTableQuery(query.userId));
  }

  @Get('/request/stored')
  getStoreds(@Query() query: { userId: string }) {
    return this.queryBus.execute(new GetStoredQuery(query.userId));
  }

  @Get('/request/stored-detail')
  getStoredDetailByStoredName(@Query() query: { procedureName: string }) {
    const { procedureName } = query
    return this.queryBus.execute(new GetStoredDetailQuery(procedureName));
  }

  @Get('/request/stored-parameters')
  async getStoredParameters(@Query('procedureName') procedureName: string): Promise<ApiResponse> {
    return this.errorHandlingService.wrapOperation(
      async () => {
        this.logger.debug(`Getting parameters for procedure: ${procedureName}`);

        if (!procedureName || procedureName.trim() === '') {
          throw new BadRequestException('Procedure name is required');
        }

        this.securityService.validateProcedureName(procedureName);

        return await this.queryBus.execute(new GetStoredParametersQuery(procedureName));
      },
      {
        operation: 'getStoredParameters',
        procedureName
      }
    );
  }

  @Post('/request/execute-stored-procedure')
  async executeStoredProcedure(@Body() executeDto: ExecuteStoredProcedureDto): Promise<ApiResponse> {
    return this.errorHandlingService.wrapOperation(
      async () => {
        if (!executeDto.procedureName || executeDto.procedureName.trim() === '') {
          throw new BadRequestException('Procedure name is required');
        }

        if (!executeDto.userId || executeDto.userId.trim() === '') {
          throw new BadRequestException('User ID is required');
        }

        if (!executeDto.parameters) {
          executeDto.parameters = {};
        }

        this.securityService.validateProcedureName(executeDto.procedureName);
        this.securityService.validateUserId(executeDto.userId);

        const result = await this.commandBus.execute(
          new ExecuteStoredProcedureCommand(
            executeDto.procedureName,
            executeDto.parameters,
            executeDto.userId
          )
        );

        return result;
      },
      {
        operation: 'executeStoredProcedure',
        procedureName: executeDto.procedureName,
        userId: executeDto.userId,
        parameterCount: Object.keys(executeDto.parameters || {}).length
      }
    );
  }
}
