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

@Controller('api/v1/projects/:projectId/configurations')
@UseGuards(JwtAuthGuard)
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
  createParameter(
    @Param('projectId') projectId: string,
    @Body() body: { name: string; values: string[] },
  ) {
    return this.configurationsService.createParameter(projectId, body);
  }

  @Patch('parameters/:paramId')
  updateParameter(
    @Param('projectId') projectId: string,
    @Param('paramId') paramId: string,
    @Body() body: { name?: string; values?: string[] },
  ) {
    return this.configurationsService.updateParameter(projectId, paramId, body);
  }

  @Delete('parameters/:paramId')
  deleteParameter(
    @Param('projectId') projectId: string,
    @Param('paramId') paramId: string,
  ) {
    return this.configurationsService.deleteParameter(projectId, paramId);
  }

  @Post('generate-matrix')
  generateMatrix(
    @Param('projectId') projectId: string,
    @Body() body: { parameterIds: string[] },
  ) {
    return this.configurationsService.generateMatrix(projectId, body.parameterIds || []);
  }

  @Post()
  create(
    @Param('projectId') projectId: string,
    @Body() dto: CreateConfigurationDto,
  ) {
    return this.configurationsService.create(projectId, dto);
  }

  @Patch(':id')
  update(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() dto: UpdateConfigurationDto,
  ) {
    return this.configurationsService.update(projectId, id, dto);
  }

  @Delete(':id')
  remove(@Param('projectId') projectId: string, @Param('id') id: string) {
    return this.configurationsService.remove(projectId, id);
  }
}
