import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { Priority, TestCaseStatus, WorkItemType } from '@prisma/client';
import { TestStepDto } from './test-step.dto';

export class CreateTestCaseDto {
  @IsNotEmpty()
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  suiteId?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  preConditions?: string;

  @IsOptional()
  @IsString()
  postConditions?: string;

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
  @IsString()
  duration?: string;

  @IsOptional()
  @IsArray()
  links?: any[];

  @IsOptional()
  @IsArray()
  parameters?: any[];

  @IsOptional()
  customFields?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isFavorite?: boolean;

  @IsOptional()
  @IsBoolean()
  isAutomated?: boolean;

  @IsOptional()
  @IsBoolean()
  isShared?: boolean;

  @IsOptional()
  @IsString()
  @Matches(/^[a-zA-Z0-9._\-/:#]{3,200}$/, {
    message:
      'Automation ID должен содержать от 3 до 200 символов (латиница, цифры, . _ - / : #) без пробелов',
  })
  automationId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tagIds?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TestStepDto)
  steps?: TestStepDto[];
}
