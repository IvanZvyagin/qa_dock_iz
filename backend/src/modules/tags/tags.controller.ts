import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { TagsService } from './tags.service';
import { CreateTagDto } from './dto/create-tag.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ProjectAccessGuard } from '../../common/guards/project-access.guard';
import {
  ProjectRoles,
  PROJECT_AUTHOR_ROLES,
  PROJECT_LEAD_ROLES,
} from '../../common/decorators/project-roles.decorator';

@Controller('api/v1/projects/:projectId/tags')
@UseGuards(JwtAuthGuard, ProjectAccessGuard)
export class TagsController {
  constructor(private readonly tagsService: TagsService) {}

  @Post()
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  async create(
    @Param('projectId') projectId: string,
    @Body() dto: CreateTagDto,
  ) {
    return this.tagsService.create(projectId, dto);
  }

  @Get()
  async findAll(@Param('projectId') projectId: string) {
    return this.tagsService.findAll(projectId);
  }

  @Patch(':id')
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  async update(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() body: { name?: string; color?: string },
  ) {
    return this.tagsService.update(projectId, id, body);
  }

  @Delete(':id')
  @ProjectRoles(...PROJECT_LEAD_ROLES)
  async remove(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
  ) {
    return this.tagsService.remove(projectId, id);
  }
}
