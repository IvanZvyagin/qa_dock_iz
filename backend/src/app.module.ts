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
import { NotificationsModule } from './modules/notifications/notifications.module';
import { IntegrationsModule } from './modules/integrations/integrations.module';
import { DashboardsModule } from './modules/dashboards/dashboards.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
    }),
    PrismaModule,
    AdminModule,
    NotificationsModule,
    AuthModule,
    ProjectsModule,
    TestSuitesModule,
    TestCasesModule,
    TagsModule,
    TestPlansModule,
    TestRunsModule,
    ConfigurationsModule,
    AutomationIntegrationModule,
    IntegrationsModule,
    DashboardsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
