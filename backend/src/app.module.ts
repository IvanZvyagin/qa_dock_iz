import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { ProjectsModule } from './modules/projects/projects.module';
import { TestCasesModule } from './modules/test-cases/test-cases.module';
import { TagsModule } from './modules/tags/tags.module';
import { TestPlansModule } from './modules/test-plans/test-plans.module';
import { TestRunsModule } from './modules/test-runs/test-runs.module';
import { AutomationIntegrationModule } from './modules/automation-integration/automation-integration.module';

import { TestSuitesModule } from './modules/test-suites/test-suites.module';
import { ConfigurationsModule } from './modules/configurations/configurations.module';
import { AdminModule } from './modules/admin/admin.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
    }),
    PrismaModule,
    AdminModule,
    AuthModule,
    ProjectsModule,
    TestSuitesModule,
    TestCasesModule,
    TagsModule,
    TestPlansModule,
    TestRunsModule,
    ConfigurationsModule,
    AutomationIntegrationModule,
  ],
})
export class AppModule {}
