import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Logger } from '@nestjs/common';
import { RequestRepository } from '../../../repository/request.repository';
import { GetStoredQuery } from '../impl/get-stored.query';

@QueryHandler(GetStoredQuery)
export class GetStoredHandler implements IQueryHandler<GetStoredQuery> {
  private readonly logger = new Logger(GetStoredHandler.name);
  constructor(private readonly requestRepo: RequestRepository) {}

  async execute(query: GetStoredQuery): Promise<any> {
    return this.requestRepo.getStores(query.userId);
  }
}
