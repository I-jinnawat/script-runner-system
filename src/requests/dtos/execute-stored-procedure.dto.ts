export class ExecuteStoredProcedureDto {

  procedureName: string;


  parameters: Record<string, any>;


  userId: string;
}