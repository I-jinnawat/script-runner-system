import { IsNotEmpty, IsString } from 'class-validator';
export class GetStoredParametersDto {
  @IsString()
  @IsNotEmpty()
  procedureName: string;
}