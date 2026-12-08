import { Module } from '@nestjs/common';
import { TestRunsService } from './test-runs.service';
import { TestRunsController } from './test-runs.controller';
import { FileStorageService } from '../../common/storage/file-storage.service';

@Module({
  controllers: [TestRunsController],
  providers: [TestRunsService, FileStorageService],
  exports: [TestRunsService],
})
export class TestRunsModule {}
