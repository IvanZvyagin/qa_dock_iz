import { IsArray, IsBooleanString, IsEnum, IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { Priority, TestCaseStatus, WorkItemType } from '@prisma/client';

export class FilterTestCaseDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(Priority)
  priority?: Priority;

  @IsOptional()
  @IsEnum(TestCaseStatus)
  status?: TestCaseStatus;

  @IsOptional()
  @IsEnum(WorkItemType)
  workItemType?: WorkItemType;

  @IsOptional()
  @IsBooleanString()
  withoutLinks?: string;

  @IsOptional()
  @IsBooleanString()
  isAutomated?: string;

  @IsOptional()
  @IsBooleanString()
  isShared?: string;

  @IsOptional()
  @IsBooleanString()
  isFavorite?: string;

  @IsOptional()
  @IsBooleanString()
  trashed?: string;

  @IsOptional()
  @IsString()
  suiteId?: string;

  @IsOptional()
  @IsString()
  tagId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 50;

  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc', 'ASC', 'DESC'])
  sortOrder?: 'asc' | 'desc' = 'desc';
}

export class BulkActionDto {
  @IsArray()
  @IsString({ each: true })
  caseIds: string[];

  @IsString()
  @IsIn(['DELETE', 'SET_PRIORITY', 'SET_STATUS', 'ADD_TAG', 'REMOVE_TAG', 'SET_SUITE'])
  action: 'DELETE' | 'SET_PRIORITY' | 'SET_STATUS' | 'ADD_TAG' | 'REMOVE_TAG' | 'SET_SUITE';

  @IsOptional()
  @IsEnum(Priority)
  priority?: Priority;

  @IsOptional()
  @IsEnum(TestCaseStatus)
  status?: TestCaseStatus;

  @IsOptional()
  @IsEnum(WorkItemType)
  workItemType?: WorkItemType;

  @IsOptional()
  @IsBooleanString()
  withoutLinks?: string;

  @IsOptional()
  @IsString()
  tagId?: string;

  @IsOptional()
  @IsString()
  suiteId?: string;
}
