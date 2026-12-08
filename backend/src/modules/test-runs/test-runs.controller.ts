import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { TestRunsService } from './test-runs.service';
import {
  CreateTestRunDto,
  RerunTestRunDto,
  UpdateTestResultDto,
} from './dto/create-test-run.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ProjectAccessGuard } from '../../common/guards/project-access.guard';
import {
  ProjectRoles,
  PROJECT_AUTHOR_ROLES,
  PROJECT_LEAD_ROLES,
} from '../../common/decorators/project-roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

interface UploadedFilePayload {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

@Controller('api/v1/projects/:projectId/test-runs')
@UseGuards(JwtAuthGuard, ProjectAccessGuard)
export class TestRunsController {
  constructor(private readonly testRunsService: TestRunsService) {}

  @Post()
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  async create(
    @Param('projectId') projectId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateTestRunDto,
  ) {
    return this.testRunsService.create(projectId, userId, dto);
  }

  @Get()
  async findAll(@Param('projectId') projectId: string) {
    return this.testRunsService.findAll(projectId);
  }

  @Get(':id')
  async findOne(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
  ) {
    return this.testRunsService.findOne(projectId, id);
  }

  @Post(':id/rerun')
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  async rerun(
    @Param('projectId') projectId: string,
    @Param('id') runId: string,
    @CurrentUser() user: any,
    @Body() dto: RerunTestRunDto,
  ) {
    return this.testRunsService.rerun(projectId, runId, user, dto || {});
  }

  @Patch(':id/results/bulk')
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  async bulkUpdateResults(
    @Param('projectId') projectId: string,
    @Param('id') runId: string,
    @Body() dto: { resultIds: string[]; status: any },
  ) {
    return this.testRunsService.bulkUpdateResults(projectId, runId, dto);
  }

  @Patch(':id/results/:resultId')
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  async updateResult(
    @Param('projectId') projectId: string,
    @Param('id') runId: string,
    @Param('resultId') resultId: string,
    @Body() dto: UpdateTestResultDto,
  ) {
    return this.testRunsService.updateResult(projectId, runId, resultId, dto);
  }

  @Post(':id/results/:resultId/attachments')
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 15 * 1024 * 1024 },
    }),
  )
  async uploadAttachment(
    @Param('projectId') projectId: string,
    @Param('id') runId: string,
    @Param('resultId') resultId: string,
    @CurrentUser('id') userId: string,
    @UploadedFile() file?: UploadedFilePayload,
  ) {
    if (!file) {
      throw new BadRequestException('Файл не передан (поле form-data: file)');
    }
    return this.testRunsService.addResultAttachment(
      projectId,
      runId,
      resultId,
      userId,
      file,
    );
  }

  @Get(':id/results/:resultId/attachments/:attachmentId')
  async downloadAttachment(
    @Param('projectId') projectId: string,
    @Param('id') runId: string,
    @Param('resultId') resultId: string,
    @Param('attachmentId') attachmentId: string,
    @Res() res: Response,
  ) {
    const { attachment, stream, inline } =
      await this.testRunsService.getResultAttachmentStream(
        projectId,
        runId,
        resultId,
        attachmentId,
      );

    const encodedFileName = encodeURIComponent(attachment.fileName);
    res.setHeader('Content-Type', attachment.mimeType || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodedFileName}`,
    );
    stream.pipe(res);
  }

  @Delete(':id/results/:resultId/attachments/:attachmentId')
  @ProjectRoles(...PROJECT_AUTHOR_ROLES)
  async removeAttachment(
    @Param('projectId') projectId: string,
    @Param('id') runId: string,
    @Param('resultId') resultId: string,
    @Param('attachmentId') attachmentId: string,
  ) {
    return this.testRunsService.removeResultAttachment(
      projectId,
      runId,
      resultId,
      attachmentId,
    );
  }

  @Delete(':id')
  @ProjectRoles(...PROJECT_LEAD_ROLES)
  async remove(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.testRunsService.remove(projectId, id, user);
  }
}
