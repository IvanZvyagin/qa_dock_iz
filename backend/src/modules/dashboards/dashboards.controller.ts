import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { DashboardsService } from './dashboards.service';

@Controller('api/v1/projects/:projectId/dashboards')
@UseGuards(AuthGuard('jwt'))
export class DashboardsController {
  constructor(private readonly dashboardsService: DashboardsService) {}

  @Get()
  list(@Param('projectId') projectId: string, @Req() req: any) {
    return this.dashboardsService.list(projectId, req.user.id, req.user.role);
  }

  @Post()
  create(@Param('projectId') projectId: string, @Req() req: any, @Body() body: any) {
    return this.dashboardsService.create(projectId, req.user.id, body);
  }

  @Patch(':id')
  update(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Req() req: any,
    @Body() body: any,
  ) {
    return this.dashboardsService.update(projectId, id, req.user.id, req.user.role, body);
  }

  @Delete(':id')
  remove(@Param('projectId') projectId: string, @Param('id') id: string, @Req() req: any) {
    return this.dashboardsService.remove(projectId, id, req.user.id, req.user.role);
  }

  @Post(':id/widgets')
  addWidget(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.dashboardsService.addWidget(projectId, id, body);
  }

  @Patch(':id/widgets/:widgetId')
  updateWidget(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Param('widgetId') widgetId: string,
    @Body() body: any,
  ) {
    return this.dashboardsService.updateWidget(projectId, id, widgetId, body);
  }

  @Delete(':id/widgets/:widgetId')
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
