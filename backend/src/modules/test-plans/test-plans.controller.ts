import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { TestPlansService } from './test-plans.service';
import { CreateTestPlanDto } from './dto/create-test-plan.dto';
import { UpdateTestPlanDto } from './dto/update-test-plan.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ProjectAccessGuard } from '../../common/guards/project-access.guard';
import {
  ProjectRoles,
  PROJECT_AUTHOR_ROLES,
  PROJECT_LEAD_ROLES,
  PROJECT_QA_ROLES,
} from '../../common/decorators/project-roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { TestPointStatus } from '@prisma/client';

@Controller('api/v1/projects/:projectId/test-plans')
@UseGuards(JwtAuthGuard, ProjectAccessGuard)
export class TestPlansController {
  constructor(private readonly testPlansService: TestPlansService) {}

  @Post()
  @ProjectRoles(...PROJECT_QA_ROLES)
  async create(
    @Param('projectId') projectId: string,
    @Body() dto: CreateTestPlanDto,
  ) {
    return this.testPlansService.create(projectId, dto);
  }

  @Post('import')
  @ProjectRoles(...PROJECT_QA_ROLES)
  async importPlan(
    @Param('projectId') projectId: string,
    @CurrentUser('id') userId: string,
    @Body() body: any,
  ) {
    return this.testPlansService.importPlan(projectId, userId, body);
  }

  @Get()
  async findAll(@Param('projectId') projectId: string) {
    return this.testPlansService.findAll(projectId);
  }

  @Get(':id')
  async findOne(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
  ) {
    return this.testPlansService.findOne(projectId, id);
  }

  @Patch(':id')
  @ProjectRoles(...PROJECT_QA_ROLES)
  async update(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() dto: UpdateTestPlanDto,
  ) {
    return this.testPlansService.update(projectId, id, dto);
  }

  @Delete(':id')
  @ProjectRoles(...PROJECT_LEAD_ROLES)
  async remove(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.testPlansService.remove(projectId, id, user);
  }

  @Patch(':id/lock')
  @ProjectRoles(...PROJECT_LEAD_ROLES)
  async toggleLock(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() body: { isLocked: boolean },
  ) {
    return this.testPlansService.toggleLock(projectId, id, body.isLocked);
  }

  @Post(':id/points/:pointId/sync-version')
  @ProjectRoles(...PROJECT_QA_ROLES)
  async syncPointVersion(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Param('pointId') pointId: string,
  ) {
    return this.testPlansService.syncPointVersion(projectId, id, pointId);
  }

  // --- Suites inside Test Plan ---

  @Post(':id/suites')
  @ProjectRoles(...PROJECT_QA_ROLES)
  async createSuite(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() dto: { name: string; parentId?: string },
  ) {
    return this.testPlansService.createSuite(projectId, id, dto);
  }

  @Patch(':id/suites/:suiteId')
  @ProjectRoles(...PROJECT_QA_ROLES)
  async updateSuite(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Param('suiteId') suiteId: string,
    @Body() dto: { name?: string; order?: number },
  ) {
    return this.testPlansService.updateSuite(projectId, id, suiteId, dto);
  }

  @Delete(':id/suites/:suiteId')
  @ProjectRoles(...PROJECT_QA_ROLES)
  async removeSuite(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Param('suiteId') suiteId: string,
  ) {
    return this.testPlansService.removeSuite(projectId, id, suiteId);
  }

  // --- Test Points ---

  @Post(':id/suites/:suiteId/points')
  @ProjectRoles(...PROJECT_QA_ROLES)
  async addPointsToSuite(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Param('suiteId') suiteId: string,
    @Body()
    dto: {
      testCaseIds: string[];
      configurationIds?: string[];
      assigneeId?: string | null;
    },
  ) {
    return this.testPlansService.addPointsToSuite(projectId, id, suiteId, dto);
  }

  @Patch(':id/points/bulk')
  @ProjectRoles(...PROJECT_QA_ROLES)
  async bulkUpdatePoints(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body()
    dto: {
      pointIds: string[];
      assigneeId?: string | null;
      status?: TestPointStatus;
      configurationId?: string | null;
    },
  ) {
    return this.testPlansService.bulkUpdatePoints(projectId, id, dto);
  }

  @Post(':id/points/bulk-delete')
  @ProjectRoles(...PROJECT_QA_ROLES)
  async bulkDeletePoints(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() dto: { pointIds: string[] },
  ) {
    return this.testPlansService.bulkDeletePoints(projectId, id, dto);
  }

  @Post(':id/run')
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  async launchRun(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Req() req: any,
    @Body()
    dto: {
      title?: string;
      environment?: string;
      pointIds?: string[];
      suiteId?: string;
      configurationId?: string;
    },
  ) {
    return this.testPlansService.launchRunFromPlan(
      projectId,
      id,
      req.user?.id,
      dto,
    );
  }
}
