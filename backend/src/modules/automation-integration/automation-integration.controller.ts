import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ProjectAccessGuard } from '../../common/guards/project-access.guard';
import { ApiTokenOrJwtGuard } from '../../common/guards/api-token-or-jwt.guard';
import { ProjectRoles, PROJECT_AUTHOR_ROLES } from '../../common/decorators/project-roles.decorator';
import { AutomationIntegrationService } from './automation-integration.service';

@Controller('api/v1/projects/:projectId/automation')
export class AutomationIntegrationController {
  constructor(
    private readonly automationService: AutomationIntegrationService,
  ) {}

  @Post('results')
  @UseGuards(ApiTokenOrJwtGuard)
  @HttpCode(HttpStatus.OK)
  async ingestResults(
    @Param('projectId') projectId: string,
    @Body() body: any,
    @Headers('content-type') contentType: string = 'application/json',
    @Req() req: Request,
  ) {
    // If raw body text is provided (e.g. from curl with XML)
    const payload = req.body || body;
    return this.automationService.processResults(projectId, payload, contentType);
  }

  @Get('tests')
  @UseGuards(JwtAuthGuard, ProjectAccessGuard)
  listAutoTests(@Param('projectId') projectId: string) {
    return this.automationService.listAutoTests(projectId);
  }

  @Patch('tests/:autoTestId/link')
  @UseGuards(JwtAuthGuard, ProjectAccessGuard)
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  linkAutoTest(
    @Param('projectId') projectId: string,
    @Param('autoTestId') autoTestId: string,
    @Body() body: { testCaseId: string | null },
  ) {
    return this.automationService.linkAutoTest(projectId, autoTestId, body.testCaseId ?? null);
  }

  @Delete('tests/:autoTestId')
  @UseGuards(JwtAuthGuard, ProjectAccessGuard)
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  deleteAutoTest(
    @Param('projectId') projectId: string,
    @Param('autoTestId') autoTestId: string,
  ) {
    return this.automationService.deleteAutoTest(projectId, autoTestId);
  }

  @Post('trigger')
  @UseGuards(JwtAuthGuard, ProjectAccessGuard)
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  triggerPipeline(
    @Param('projectId') projectId: string,
    @Body() body: { integrationId?: string; testPlanId?: string; branch?: string; environment?: string },
  ) {
    return this.automationService.triggerPipeline(projectId, body);
  }
}
