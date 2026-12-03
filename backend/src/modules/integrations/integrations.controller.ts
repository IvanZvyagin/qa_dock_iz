import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { IntegrationsService } from './integrations.service';

@Controller('api/v1/projects/:projectId/integrations')
@UseGuards(AuthGuard('jwt'))
export class IntegrationsController {
  constructor(private readonly integrationsService: IntegrationsService) {}

  @Get()
  list(@Param('projectId') projectId: string) {
    return this.integrationsService.list(projectId);
  }

  @Post()
  create(@Param('projectId') projectId: string, @Body() body: any) {
    return this.integrationsService.create(projectId, body);
  }

  @Patch(':id')
  update(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.integrationsService.update(projectId, id, body);
  }

  @Delete(':id')
  remove(@Param('projectId') projectId: string, @Param('id') id: string) {
    return this.integrationsService.remove(projectId, id);
  }

  @Post(':id/create-issue')
  createIssue(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() body: { summary: string; description?: string; testResultId?: string },
  ) {
    return this.integrationsService.createIssue(projectId, id, body);
  }
}
