import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { TestCasesService } from './test-cases.service';
import { CreateTestCaseDto } from './dto/create-test-case.dto';
import { UpdateTestCaseDto } from './dto/update-test-case.dto';
import { BulkActionDto, FilterTestCaseDto } from './dto/filter-test-case.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Controller('api/v1/projects/:projectId/test-cases')
@UseGuards(JwtAuthGuard)
export class TestCasesController {
  constructor(private readonly testCasesService: TestCasesService) {}

  @Post()
  async create(
    @Param('projectId') projectId: string,
    @Body() dto: CreateTestCaseDto,
    @Req() req: any,
  ) {
    return this.testCasesService.create(projectId, dto, req.user?.id);
  }

  @Get()
  async findAll(
    @Param('projectId') projectId: string,
    @Query() filter: FilterTestCaseDto,
  ) {
    return this.testCasesService.findAll(projectId, filter);
  }

  @Get(':id')
  async findOne(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
  ) {
    return this.testCasesService.findOne(projectId, id);
  }

  @Patch(':id')
  async update(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() dto: UpdateTestCaseDto,
    @Req() req: any,
  ) {
    return this.testCasesService.update(projectId, id, dto, req.user?.id);
  }

  @Delete(':id')
  async remove(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
  ) {
    return this.testCasesService.remove(projectId, id);
  }

  @Post(':id/restore')
  async restore(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
  ) {
    return this.testCasesService.restore(projectId, id);
  }

  @Delete(':id/permanent')
  async removePermanent(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
  ) {
    return this.testCasesService.removePermanent(projectId, id);
  }

  @Post('trash/empty')
  async emptyTrash(@Param('projectId') projectId: string) {
    return this.testCasesService.emptyTrash(projectId);
  }

  @Patch(':id/favorite')
  async toggleFavorite(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() body: { isFavorite: boolean },
  ) {
    return this.testCasesService.toggleFavorite(projectId, id, body.isFavorite);
  }

  @Get(':id/comments')
  async getComments(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
  ) {
    return this.testCasesService.getComments(projectId, id);
  }

  @Post(':id/comments')
  async addComment(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() body: { content: string; mentions?: string[] },
  ) {
    return this.testCasesService.addComment(projectId, id, userId, body);
  }

  @Delete(':id/comments/:commentId')
  async deleteComment(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Param('commentId') commentId: string,
  ) {
    return this.testCasesService.deleteComment(projectId, id, commentId);
  }

  @Post('import')
  async importCases(
    @Param('projectId') projectId: string,
    @CurrentUser('id') userId: string,
    @Body() body: any,
  ) {
    return this.testCasesService.importCases(projectId, userId, body);
  }

  @Post('bulk')
  async bulkAction(
    @Param('projectId') projectId: string,
    @Body() dto: BulkActionDto,
  ) {
    return this.testCasesService.bulkAction(projectId, dto);
  }

  @Post(':id/attachments')
  async addAttachment(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() body: { fileName: string; mimeType: string; size: number; contentBase64: string },
  ) {
    return this.testCasesService.addAttachment(projectId, id, body);
  }

  @Get(':id/attachments/:attachmentId')
  async getAttachment(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
  ) {
    return this.testCasesService.getAttachment(projectId, id, attachmentId);
  }

  @Delete(':id/attachments/:attachmentId')
  async deleteAttachment(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
  ) {
    return this.testCasesService.deleteAttachment(projectId, id, attachmentId);
  }
}
