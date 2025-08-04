import { IQuery } from '@nestjs/cqrs';

export class GetStoredQuery implements IQuery {
  constructor(public  readonly userId: string) {}
}
