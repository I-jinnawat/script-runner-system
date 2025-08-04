import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { RequestController } from './request.controller';
import { RequestRepository } from './repository/request.repository';
import {
  GetTableHandler,
  GetStoredHandler,
  GetStoredDetailHandler,
  GetStoredParametersHandler,
} from './cqrs/queries';

// Import command handlers using barrel exports
import {
  ExecuteStoredProcedureHandler,
} from './cqrs/commands';

// Import services using barrel exports
import {
  ParameterProcessingService,
  ErrorHandlingService,
  SecurityService,
} from './services';

@Module({
  imports: [CqrsModule],
  controllers: [RequestController],
  providers: [
    // Repository
    RequestRepository,

    // Query Handlers
    GetTableHandler,
    GetStoredHandler,
    GetStoredDetailHandler,
    GetStoredParametersHandler,

    // Command Handlers
    ExecuteStoredProcedureHandler,

    // Services
    ParameterProcessingService,
    ErrorHandlingService,
    SecurityService,
  ],
  exports: [
    // Export services that might be used by other modules
    RequestRepository,
    ParameterProcessingService,
    ErrorHandlingService,
    SecurityService,
  ],
})
export class RequestModule { }
