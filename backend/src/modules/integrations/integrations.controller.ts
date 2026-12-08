import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ProjectAccessGuard } from '../../common/guards/project-access.guard';
import {
  ProjectRoles,
  PROJECT_ADMIN_ROLES,
  PROJECT_AUTHOR_ROLES,
} from '../../common/decorators/project-roles.decorator';
import { IntegrationsService } from './integrations.service';

@Controller('api/v1/projects/:projectId/integrations')
@UseGuards(JwtAuthGuard, ProjectAccessGuard)
export class IntegrationsController {
  constructor(private readonly integrationsService: IntegrationsService) {}

  @Get()
  list(@Param('projectId') projectId: string) {
    return this.integrationsService.list(projectId);
  }

  @Post()
  @ProjectRoles(...PROJECT_ADMIN_ROLES)
  create(@Param('projectId') projectId: string, @Body() body: any) {
    return this.integrationsService.create(projectId, body);
  }

  @Patch(':id')
  @ProjectRoles(...PROJECT_ADMIN_ROLES)
  update(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.integrationsService.update(projectId, id, body);
  }

  @Delete(':id')
  @ProjectRoles(...PROJECT_ADMIN_ROLES)
  remove(@Param('projectId') projectId: string, @Param('id') id: string) {
    return this.integrationsService.remove(projectId, id);
  }

  @Post(':id/create-issue')
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  createIssue(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() body: { summary: string; description?: string; testResultId?: string },
  ) {
    return this.integrationsService.createIssue(projectId, id, body);
  }
}
