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
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { TestPointStatus } from '@prisma/client';

@Controller('api/v1/projects/:projectId/test-plans')
@UseGuards(JwtAuthGuard)
export class TestPlansController {
  constructor(private readonly testPlansService: TestPlansService) {}

  @Post()
  async create(
    @Param('projectId') projectId: string,
    @Body() dto: CreateTestPlanDto,
  ) {
    return this.testPlansService.create(projectId, dto);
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
  async update(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() dto: UpdateTestPlanDto,
  ) {
    return this.testPlansService.update(projectId, id, dto);
  }

  @Delete(':id')
  async remove(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.testPlansService.remove(projectId, id, user);
  }

  @Patch(':id/lock')
  async toggleLock(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() body: { isLocked: boolean },
  ) {
    return this.testPlansService.toggleLock(projectId, id, body.isLocked);
  }

  @Post(':id/points/:pointId/sync-version')
  async syncPointVersion(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Param('pointId') pointId: string,
  ) {
    return this.testPlansService.syncPointVersion(projectId, id, pointId);
  }

  // --- Suites inside Test Plan ---

  @Post(':id/suites')
  async createSuite(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() dto: { name: string; parentId?: string },
  ) {
    return this.testPlansService.createSuite(projectId, id, dto);
  }

  @Patch(':id/suites/:suiteId')
  async updateSuite(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Param('suiteId') suiteId: string,
    @Body() dto: { name?: string; order?: number },
  ) {
    return this.testPlansService.updateSuite(projectId, id, suiteId, dto);
  }

  @Delete(':id/suites/:suiteId')
  async removeSuite(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Param('suiteId') suiteId: string,
  ) {
    return this.testPlansService.removeSuite(projectId, id, suiteId);
  }

  // --- Test Points ---

  @Post(':id/suites/:suiteId/points')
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
  async bulkDeletePoints(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() dto: { pointIds: string[] },
  ) {
    return this.testPlansService.bulkDeletePoints(projectId, id, dto);
  }

  @Post(':id/run')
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
