import { IsArray, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { TestResultStatus, TestRunStatus } from '@prisma/client';

export class CreateTestRunDto {
  @IsNotEmpty()
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  testPlanId?: string;

  @IsOptional()
  @IsString()
  environment?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  testCaseIds?: string[];
}

export class UpdateTestResultDto {
  @IsEnum(TestResultStatus)
  status: TestResultStatus;

  @IsOptional()
  @IsString()
  actualResult?: string;

  @IsOptional()
  @IsString()
  errorLogs?: string;

  @IsOptional()
  @IsNumber()
  executionTime?: number;

  @IsOptional()
  stepResults?: any;

  @IsOptional()
  @IsString()
  failureReason?: string;

  @IsOptional()
  @IsString()
  defectUrl?: string;
}

export class RerunTestRunDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  environment?: string;

  @IsOptional()
  @IsArray()
  @IsEnum(TestResultStatus, { each: true })
  statuses?: TestResultStatus[];
}
