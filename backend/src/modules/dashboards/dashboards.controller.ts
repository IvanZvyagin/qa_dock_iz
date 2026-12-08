import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ProjectAccessGuard } from '../../common/guards/project-access.guard';
import { ProjectRoles, PROJECT_AUTHOR_ROLES } from '../../common/decorators/project-roles.decorator';
import { DashboardsService } from './dashboards.service';

@Controller('api/v1/projects/:projectId/dashboards')
@UseGuards(JwtAuthGuard, ProjectAccessGuard)
export class DashboardsController {
  constructor(private readonly dashboardsService: DashboardsService) {}

  @Get()
  list(@Param('projectId') projectId: string, @Req() req: any) {
    return this.dashboardsService.list(projectId, req.user.id, req.user.role);
  }

  @Post()
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  create(@Param('projectId') projectId: string, @Req() req: any, @Body() body: any) {
    return this.dashboardsService.create(projectId, req.user.id, body);
  }

  @Patch(':id')
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  update(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Req() req: any,
    @Body() body: any,
  ) {
    return this.dashboardsService.update(projectId, id, req.user.id, req.user.role, body);
  }

  @Delete(':id')
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  remove(@Param('projectId') projectId: string, @Param('id') id: string, @Req() req: any) {
    return this.dashboardsService.remove(projectId, id, req.user.id, req.user.role);
  }

  @Post(':id/widgets')
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  addWidget(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.dashboardsService.addWidget(projectId, id, body);
  }

  @Patch(':id/widgets/:widgetId')
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  updateWidget(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Param('widgetId') widgetId: string,
    @Body() body: any,
  ) {
    return this.dashboardsService.updateWidget(projectId, id, widgetId, body);
  }

  @Delete(':id/widgets/:widgetId')
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  removeWidget(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Param('widgetId') widgetId: string,
  ) {
    return this.dashboardsService.removeWidget(projectId, id, widgetId);
  }

  @Post('widget-data')
  getWidgetData(
    @Param('projectId') projectId: string,
    @Body() body: { widgetType: string; filters?: any },
  ) {
    return this.dashboardsService.getWidgetData(projectId, body.widgetType, body.filters);
  }
}
