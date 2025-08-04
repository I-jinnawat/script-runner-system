import { ICommand } from '@nestjs/cqrs';

/**
 * Command to execute a stored procedure with provided parameters
 * Implements the CQRS command pattern for stored procedure execution
 */
export class ExecuteStoredProcedureCommand implements ICommand {
  constructor(
    /** Name of the stored procedure to execute */
    public readonly procedureName: string,
    /** Parameters to pass to the stored procedure */
    public readonly parameters: Record<string, any>,
    /** ID of the user requesting the execution */
    public readonly userId: string
  ) {}
}