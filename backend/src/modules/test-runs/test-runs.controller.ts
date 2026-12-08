import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { TestRunsService } from './test-runs.service';
import { CreateTestRunDto, UpdateTestResultDto } from './dto/create-test-run.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ProjectAccessGuard } from '../../common/guards/project-access.guard';
import {
  ProjectRoles,
  PROJECT_AUTHOR_ROLES,
  PROJECT_LEAD_ROLES,
} from '../../common/decorators/project-roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Controller('api/v1/projects/:projectId/test-runs')
@UseGuards(JwtAuthGuard, ProjectAccessGuard)
export class TestRunsController {
  constructor(private readonly testRunsService: TestRunsService) {}

  @Post()
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  async create(
    @Param('projectId') projectId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateTestRunDto,
  ) {
    return this.testRunsService.create(projectId, userId, dto);
  }

  @Get()
  async findAll(@Param('projectId') projectId: string) {
    return this.testRunsService.findAll(projectId);
  }

  @Get(':id')
  async findOne(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
  ) {
    return this.testRunsService.findOne(projectId, id);
  }

  @Patch(':id/results/bulk')
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  async bulkUpdateResults(
    @Param('projectId') projectId: string,
    @Param('id') runId: string,
    @Body() dto: { resultIds: string[]; status: any },
  ) {
    return this.testRunsService.bulkUpdateResults(projectId, runId, dto);
  }

  @Patch(':id/results/:resultId')
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  async updateResult(
    @Param('projectId') projectId: string,
    @Param('id') runId: string,
    @Param('resultId') resultId: string,
    @Body() dto: UpdateTestResultDto,
  ) {
    return this.testRunsService.updateResult(projectId, runId, resultId, dto);
  }

  @Delete(':id')
  @ProjectRoles(...PROJECT_LEAD_ROLES)
  async remove(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.testRunsService.remove(projectId, id, user);
  }
}
