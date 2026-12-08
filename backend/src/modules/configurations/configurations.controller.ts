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
import {
  ConfigurationsService,
  CreateConfigurationDto,
  UpdateConfigurationDto,
} from './configurations.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ProjectAccessGuard } from '../../common/guards/project-access.guard';
import { ProjectRoles, PROJECT_QA_ROLES } from '../../common/decorators/project-roles.decorator';

@Controller('api/v1/projects/:projectId/configurations')
@UseGuards(JwtAuthGuard, ProjectAccessGuard)
export class ConfigurationsController {
  constructor(private readonly configurationsService: ConfigurationsService) {}

  @Get()
  findAll(@Param('projectId') projectId: string) {
    return this.configurationsService.findAll(projectId);
  }

  @Get('parameters')
  listParameters(@Param('projectId') projectId: string) {
    return this.configurationsService.listParameters(projectId);
  }

  @Post('parameters')
  @ProjectRoles(...PROJECT_QA_ROLES)
  createParameter(
    @Param('projectId') projectId: string,
    @Body() body: { name: string; values: string[] },
  ) {
    return this.configurationsService.createParameter(projectId, body);
  }

  @Patch('parameters/:paramId')
  @ProjectRoles(...PROJECT_QA_ROLES)
  updateParameter(
    @Param('projectId') projectId: string,
    @Param('paramId') paramId: string,
    @Body() body: { name?: string; values?: string[] },
  ) {
    return this.configurationsService.updateParameter(projectId, paramId, body);
  }

  @Delete('parameters/:paramId')
  @ProjectRoles(...PROJECT_QA_ROLES)
  deleteParameter(
    @Param('projectId') projectId: string,
    @Param('paramId') paramId: string,
  ) {
    return this.configurationsService.deleteParameter(projectId, paramId);
  }

  @Post('generate-matrix')
  @ProjectRoles(...PROJECT_QA_ROLES)
  generateMatrix(
    @Param('projectId') projectId: string,
    @Body() body: { parameterIds: string[] },
  ) {
    return this.configurationsService.generateMatrix(projectId, body.parameterIds || []);
  }

  @Post()
  @ProjectRoles(...PROJECT_QA_ROLES)
  create(
    @Param('projectId') projectId: string,
    @Body() dto: CreateConfigurationDto,
  ) {
    return this.configurationsService.create(projectId, dto);
  }

  @Patch(':id')
  @ProjectRoles(...PROJECT_QA_ROLES)
  update(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() dto: UpdateConfigurationDto,
  ) {
    return this.configurationsService.update(projectId, id, dto);
  }

  @Delete(':id')
  @ProjectRoles(...PROJECT_QA_ROLES)
  remove(@Param('projectId') projectId: string, @Param('id') id: string) {
    return this.configurationsService.remove(projectId, id);
  }
}
