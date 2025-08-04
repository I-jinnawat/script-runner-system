import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { StoredProcedureParameter, SqlParameter, ExecutionResult } from '../interfaces/stored-procedure.interfaces';

@Injectable()
export class RequestRepository {
  constructor(@InjectDataSource() private dataSource: DataSource) { }

  public async getAccessibleTables(userId: string): Promise<string[]> {
    const result = await this.dataSource.query(
      `
      SELECT 
      t.name AS tableName,
      STRING_AGG(p.permission_name, ', ') AS permissions
      FROM sys.tables t
      INNER JOIN sys.database_permissions p ON p.major_id = t.object_id
      INNER JOIN sys.database_principals u ON p.grantee_principal_id = u.principal_id
      WHERE u.name = @0 
      AND p.state <> 'D'
      AND p.permission_name IN ('SELECT', 'INSERT', 'UPDATE')
      GROUP BY t.name
      ORDER BY t.name;
    `,
      [userId],
    );
    return result.map((row: any) => row.tableName);
  }

  public async getStores(userId: string): Promise<any[]> {
    const result = await this.dataSource.query(
      `
      SELECT 
      s.name AS schemaName,
      o.name AS procedureName,
      p.permission_name AS permission
      FROM sys.objects o
      JOIN sys.schemas s ON o.schema_id = s.schema_id
      JOIN sys.database_permissions p ON p.major_id = o.object_id
      JOIN sys.database_principals u ON p.grantee_principal_id = u.principal_id
      WHERE o.type = 'P' 
      AND u.name = @0
      AND p.state <> 'D'
      ORDER BY s.name, o.name;
    `,
      [userId],
    );
    return result;
  }

  public async getStoredDetail(procedureName: string) {
    const result = await this.dataSource.query(
      `SELECT
        p.name AS ParameterName,
        TYPE_NAME(p.user_type_id) AS DataType,
        p.max_length AS MaxLength,
        p.is_output AS IsOutput,
        p.has_default_value AS HasDefaultValue,
        p.default_value AS DefaultValue,
        CASE 
          WHEN p.is_nullable = 0 AND p.has_default_value = 0 THEN 1
          ELSE 0
        END AS IsRequired
      FROM sys.parameters p
      JOIN sys.objects o ON p.object_id = o.object_id
      WHERE o.name = @0
      AND o.type = 'P'  -- P = Stored Procedure
      ORDER BY p.parameter_id`,
      [procedureName],
    );
    return result;
  }

  public async getStoredProcedureParameters(procedureName: string): Promise<StoredProcedureParameter[] | null> {
    try {
      const procedureExists = await this.dataSource.query(
        `SELECT COUNT(*) as ProcedureCount
        FROM sys.objects o
        WHERE o.name = @0
        AND o.type = 'P'`,
        [procedureName]
      );

      if (procedureExists[0]?.ProcedureCount === 0) {
        return null;
      }

      const result = await this.dataSource.query(
        `SELECT
          p.name AS ParameterName,
          TYPE_NAME(p.user_type_id) AS DataType,
          p.max_length AS MaxLength,
          p.is_output AS IsOutput,
          p.has_default_value AS HasDefaultValue,
          p.default_value AS DefaultValue,
          CASE 
            WHEN p.is_nullable = 0 AND p.has_default_value = 0 THEN 1
            ELSE 0
          END AS IsRequired
        FROM sys.parameters p
        JOIN sys.objects o ON p.object_id = o.object_id
        WHERE o.name = @0
        AND o.type = 'P'  -- P = Stored Procedure
        ORDER BY p.parameter_id`,
        [procedureName]
      );

      return result.map((row: any) => ({
        name: row.ParameterName,
        dataType: row.DataType,
        maxLength: row.MaxLength > 0 ? row.MaxLength : undefined,
        isOutput: row.IsOutput,
        isRequired: row.IsRequired === 1,
        defaultValue: row.HasDefaultValue ? row.DefaultValue : undefined,
        description: undefined // Could be enhanced with extended properties if needed
      }));
    } catch (error) {
      console.error(`Error retrieving parameters for procedure ${procedureName}:`, error);
      return null;
    }
  }

  public async validateUserProcedureAccess(procedureName: string, userId: string): Promise<boolean> {
    const result = await this.dataSource.query(
      `SELECT COUNT(*) as AccessCount
      FROM sys.objects o
      JOIN sys.schemas s ON o.schema_id = s.schema_id
      JOIN sys.database_permissions p ON p.major_id = o.object_id
      JOIN sys.database_principals u ON p.grantee_principal_id = u.principal_id
      WHERE o.name = @0
      AND o.type = 'P'  -- P = Stored Procedure
      AND u.name = @1
      AND p.permission_name = 'EXECUTE'
      AND p.state <> 'D'  -- Not denied
      `,
      [procedureName, userId]
    );

    return result[0]?.AccessCount > 0;
  }

  public async executeStoredProcedure(procedureName: string, parameters: SqlParameter[]): Promise<ExecutionResult> {
    const startTime = Date.now();

    try {
      const inputParameters = parameters.filter(p => p.direction === 'input' || p.direction === 'inputOutput');
      const outputParameters = parameters.filter(p => p.direction === 'output' || p.direction === 'inputOutput');

      let parameterDeclarations = '';
      let outputParameterNames: string[] = [];

      if (outputParameters.length > 0) {
        const declarations = outputParameters.map((param, index) => {
          const outputParamName = `@out_${param.name}`;
          outputParameterNames.push(outputParamName);
          return `DECLARE ${outputParamName} ${param.type};`;
        }).join(' ');
        parameterDeclarations = declarations;
      }

      const allParameterNames = [
        ...inputParameters.map((_, index) => `@${index}`),
        ...outputParameters.map((param) => `@out_${param.name} OUTPUT`)
      ].join(', ');

      // Build the complete SQL command
      let sql = parameterDeclarations;
      sql += ` EXEC ${procedureName}`;
      if (allParameterNames) {
        sql += ` ${allParameterNames};`;
      } else {
        sql += ';';
      }

      // Add SELECT statement for output parameters if any exist
      if (outputParameterNames.length > 0) {
        const selectOutputs = outputParameterNames.map(name => `${name} AS ${name.replace('@out_', '')}`).join(', ');
        sql += ` SELECT ${selectOutputs};`;
      }

      // Extract input parameter values in the correct order
      const parameterValues = inputParameters.map(p => p.value);

      // Execute the stored procedure
      const result = await this.dataSource.query(sql, parameterValues);

      const executionTime = Date.now() - startTime;

      // Process results
      let data = result;
      let outputParameterValues: Record<string, any> = {};
      let affectedRows: number | undefined;

      // If we have output parameters, the last result set contains their values
      if (outputParameterNames.length > 0 && Array.isArray(result) && result.length > 0) {
        const lastResultSet = result[result.length - 1];
        if (Array.isArray(lastResultSet) && lastResultSet.length > 0) {
          outputParameterValues = lastResultSet[0];
          // Remove the output parameter result set from the main data
          data = result.slice(0, -1);
        }
      }

      // Calculate affected rows if possible
      if (Array.isArray(data)) {
        if (data.length > 0 && Array.isArray(data[0])) {
          // Multiple result sets
          affectedRows = data.reduce((total, resultSet) => {
            if (Array.isArray(resultSet)) {
              return total + resultSet.length;
            }
            return total;
          }, 0);
        } else {
          // Single result set
          affectedRows = data.length;
        }
      }

      return {
        success: true,
        data: data,
        executionTime,
        affectedRows,
        outputParameters: Object.keys(outputParameterValues).length > 0 ? outputParameterValues : undefined
      };

    } catch (error) {
      const executionTime = Date.now() - startTime;

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown execution error',
        executionTime
      };
    }
  }
}
