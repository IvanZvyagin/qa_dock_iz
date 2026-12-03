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
