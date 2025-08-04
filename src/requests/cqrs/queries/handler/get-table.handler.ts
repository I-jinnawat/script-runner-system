import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Logger } from '@nestjs/common';
import { RequestRepository } from '../../../repository/request.repository';
import { GetTableQuery } from '../impl/get-table.query';

@QueryHandler(GetTableQuery)
export class GetTableHandler
  implements IQueryHandler<GetTableQuery>
{
  private readonly logger = new Logger(GetTableHandler.name);
  constructor(private readonly requestRepo: RequestRepository) {}

  async execute(query: GetTableQuery): Promise<any> {
    return this.requestRepo.getAccessibleTables(query.userId);
  }
}
