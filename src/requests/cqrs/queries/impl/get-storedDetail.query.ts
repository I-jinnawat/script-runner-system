import { IQuery } from '@nestjs/cqrs';

export class GetStoredDetailQuery implements IQuery {
  constructor(public  readonly procedureName: string) {}
}
