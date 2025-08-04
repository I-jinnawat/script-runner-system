import { IQuery } from '@nestjs/cqrs';

export class GetTableQuery implements IQuery {
  constructor(public  readonly userId: string) {}
}
