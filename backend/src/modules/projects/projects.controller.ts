import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ProjectsService } from './projects.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ProjectAccessGuard } from '../../common/guards/project-access.guard';
import {
  ProjectRoles,
  PROJECT_ADMIN_ROLES,
  PROJECT_AUTHOR_ROLES,
  PROJECT_LEAD_ROLES,
} from '../../common/decorators/project-roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '@prisma/client';

@Controller('api/v1/projects')
@UseGuards(JwtAuthGuard, ProjectAccessGuard)
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Post()
  async create(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateProjectDto,
  ) {
    return this.projectsService.create(userId, dto);
  }

  @Get()
  async findAll(@CurrentUser('id') userId: string) {
    return this.projectsService.findAll(userId);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.projectsService.findOne(id);
  }

  @Patch(':id')
  @ProjectRoles(...PROJECT_ADMIN_ROLES)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projectsService.update(id, dto);
  }

  @Delete(':id')
  @ProjectRoles(...PROJECT_ADMIN_ROLES)
  async remove(@Param('id') id: string, @CurrentUser() user: any) {
    return this.projectsService.remove(id, user);
  }

  @Get(':id/analytics')
  async getAnalytics(@Param('id') id: string) {
    return this.projectsService.getAnalytics(id);
  }

  @Patch(':id/favorite')
  async toggleFavorite(
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() body: { isFavorite: boolean },
  ) {
    return this.projectsService.toggleFavorite(id, userId, body.isFavorite);
  }

  @Get(':id/search')
  async searchProject(
    @Param('id') id: string,
    @Query('q') query: string,
  ) {
    return this.projectsService.searchProject(id, query || '');
  }

  @Get(':id/members')
  async getMembers(@Param('id') id: string) {
    return this.projectsService.getMembers(id);
  }

  @Post(':id/members')
  @ProjectRoles(...PROJECT_ADMIN_ROLES)
  async addMember(
    @Param('id') id: string,
    @Body('email') email: string,
    @Body('role') role?: Role,
  ) {
    return this.projectsService.addMember(id, email, role);
  }

  @Delete(':id/members/:userId')
  @ProjectRoles(...PROJECT_ADMIN_ROLES)
  async removeMember(
    @Param('id') id: string,
    @Param('userId') userId: string,
  ) {
    return this.projectsService.removeMember(id, userId);
  }

  @Get(':id/tokens')
  @ProjectRoles(...PROJECT_LEAD_ROLES)
  async getTokens(@Param('id') id: string) {
    return this.projectsService.getTokens(id);
  }

  @Post(':id/tokens')
  @ProjectRoles(...PROJECT_ADMIN_ROLES)
  async createToken(@Param('id') id: string, @Body('name') name: string) {
    return this.projectsService.createToken(id, name);
  }

  @Delete(':id/tokens/:tokenId')
  @ProjectRoles(...PROJECT_ADMIN_ROLES)
  async deleteToken(
    @Param('id') id: string,
    @Param('tokenId') tokenId: string,
  ) {
    return this.projectsService.deleteToken(id, tokenId);
  }

  @Get(':id/webhooks')
  @ProjectRoles(...PROJECT_LEAD_ROLES)
  async getWebhooks(@Param('id') id: string) {
    return this.projectsService.getWebhooks(id);
  }

  @Post(':id/webhooks')
  @ProjectRoles(...PROJECT_ADMIN_ROLES)
  async createWebhook(
    @Param('id') id: string,
    @Body() dto: { name: string; url: string; events: string[]; secret?: string },
  ) {
    return this.projectsService.createWebhook(id, dto);
  }

  @Patch(':id/webhooks/:webhookId')
  @ProjectRoles(...PROJECT_ADMIN_ROLES)
  async updateWebhook(
    @Param('id') id: string,
    @Param('webhookId') webhookId: string,
    @Body() dto: { name?: string; url?: string; events?: string[]; isActive?: boolean },
  ) {
    return this.projectsService.updateWebhook(id, webhookId, dto);
  }

  @Delete(':id/webhooks/:webhookId')
  @ProjectRoles(...PROJECT_ADMIN_ROLES)
  async deleteWebhook(
    @Param('id') id: string,
    @Param('webhookId') webhookId: string,
  ) {
    return this.projectsService.deleteWebhook(id, webhookId);
  }

  // --- Custom Fields ---

  @Get(':id/custom-fields')
  async getCustomFields(@Param('id') id: string) {
    return this.projectsService.getCustomFields(id);
  }

  @Post(':id/custom-fields')
  @ProjectRoles(...PROJECT_ADMIN_ROLES)
  async createCustomField(
    @Param('id') id: string,
    @Body() body: { name: string; fieldType?: 'TEXT' | 'NUMBER' | 'SELECT' | 'CHECKBOX'; options?: string[]; isRequired?: boolean },
  ) {
    return this.projectsService.createCustomField(id, body);
  }

  @Patch(':id/custom-fields/:fieldId')
  @ProjectRoles(...PROJECT_ADMIN_ROLES)
  async updateCustomField(
    @Param('id') id: string,
    @Param('fieldId') fieldId: string,
    @Body() body: { name?: string; fieldType?: 'TEXT' | 'NUMBER' | 'SELECT' | 'CHECKBOX'; options?: string[]; isRequired?: boolean },
  ) {
    return this.projectsService.updateCustomField(id, fieldId, body);
  }

  @Delete(':id/custom-fields/:fieldId')
  @ProjectRoles(...PROJECT_ADMIN_ROLES)
  async deleteCustomField(
    @Param('id') id: string,
    @Param('fieldId') fieldId: string,
  ) {
    return this.projectsService.deleteCustomField(id, fieldId);
  }

  // --- Saved Filters ---

  @Get(':id/saved-filters')
  async getSavedFilters(@Param('id') id: string, @CurrentUser('id') userId: string) {
    return this.projectsService.getSavedFilters(id, userId);
  }

  @Post(':id/saved-filters')
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  async createSavedFilter(
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() body: { name: string; criteria: Record<string, any>; isShared?: boolean },
  ) {
    return this.projectsService.createSavedFilter(id, userId, body);
  }

  @Delete(':id/saved-filters/:filterId')
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  async deleteSavedFilter(
    @Param('id') id: string,
    @Param('filterId') filterId: string,
  ) {
    return this.projectsService.deleteSavedFilter(id, filterId);
  }
}
