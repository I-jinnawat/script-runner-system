import { IQuery } from '@nestjs/cqrs';

export class GetStoredParametersQuery implements IQuery {
  constructor(
    public readonly procedureName: string
  ) { }
}