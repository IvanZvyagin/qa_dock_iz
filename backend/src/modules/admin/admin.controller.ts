import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AdminService } from './admin.service';

@UseGuards(JwtAuthGuard)
@Controller('api/v1/admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  private assertGlobalAdmin(user: { role?: string }) {
    if (user?.role !== 'ADMIN') {
      throw new ForbiddenException('Доступ разрешён только глобальному администратору');
    }
  }

  @Get('users')
  listUsers(@CurrentUser() user: any) {
    this.assertGlobalAdmin(user);
    return this.adminService.listUsers();
  }

  @Post('users')
  createUser(
    @CurrentUser() user: any,
    @Body() body: { name: string; email: string; password: string; role?: Role },
  ) {
    this.assertGlobalAdmin(user);
    return this.adminService.createUser(user, body);
  }

  @Patch('users/:id')
  updateUser(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: { name?: string; role?: Role; isBlocked?: boolean },
  ) {
    this.assertGlobalAdmin(user);
    return this.adminService.updateUser(user, id, body);
  }

  @Post('users/:id/reset-password')
  resetPassword(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: { newPassword: string },
  ) {
    this.assertGlobalAdmin(user);
    return this.adminService.resetPassword(user, id, body.newPassword);
  }

  @Delete('users/:id')
  deleteUser(@CurrentUser() user: any, @Param('id') id: string) {
    this.assertGlobalAdmin(user);
    return this.adminService.deleteUser(user, id);
  }

  @Get('groups')
  listGroups(@CurrentUser() user: any) {
    this.assertGlobalAdmin(user);
    return this.adminService.listGroups();
  }

  @Post('groups')
  createGroup(
    @CurrentUser() user: any,
    @Body() body: { name: string; description?: string },
  ) {
    this.assertGlobalAdmin(user);
    return this.adminService.createGroup(user, body);
  }

  @Patch('groups/:id')
  updateGroup(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: { name?: string; description?: string },
  ) {
    this.assertGlobalAdmin(user);
    return this.adminService.updateGroup(id, body);
  }

  @Delete('groups/:id')
  deleteGroup(@CurrentUser() user: any, @Param('id') id: string) {
    this.assertGlobalAdmin(user);
    return this.adminService.deleteGroup(user, id);
  }

  @Post('groups/:id/members')
  addGroupMember(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: { userId: string },
  ) {
    this.assertGlobalAdmin(user);
    return this.adminService.addGroupMember(id, body.userId);
  }

  @Delete('groups/:id/members/:userId')
  removeGroupMember(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Param('userId') userId: string,
  ) {
    this.assertGlobalAdmin(user);
    return this.adminService.removeGroupMember(id, userId);
  }

  @Get('audit-logs')
  listAuditLogs(
    @CurrentUser() user: any,
    @Query('action') action?: string,
    @Query('entityType') entityType?: string,
    @Query('limit') limit?: string,
  ) {
    this.assertGlobalAdmin(user);
    return this.adminService.listAuditLogs({
      action,
      entityType,
      limit: limit ? Number(limit) : undefined,
    });
  }
}
