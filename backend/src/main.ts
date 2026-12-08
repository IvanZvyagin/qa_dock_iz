import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, text, urlencoded } from 'express';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  const jwtSecret = process.env.JWT_SECRET || '';
  if (!jwtSecret || jwtSecret === 'qa_dock_super_secret_jwt_key_2026') {
    logger.warn(
      'SECURITY WARNING: Using default or empty JWT_SECRET. Set a strong random JWT_SECRET in .env before exposing QA Dock to a team.',
    );
  }

  const app = await NestFactory.create(AppModule);
  app.use(json({ limit: '15mb' }));
  app.use(urlencoded({ extended: true, limit: '15mb' }));
  // Parse raw JUnit XML payloads sent directly via curl / CI pipelines
  app.use(text({ type: ['application/xml', 'text/xml', 'text/plain'], limit: '25mb' }));

  // Safe CORS configuration (supports comma-separated CORS_ORIGINS in production)
  const rawOrigins = (process.env.CORS_ORIGINS || '').trim();
  const allowedOrigins = rawOrigins
    ? rawOrigins
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean)
    : null;

  app.enableCors({
    origin: allowedOrigins ? allowedOrigins : true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  // Global DTO validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  // Swagger Documentation Setup
  const config = new DocumentBuilder()
    .setTitle('QA Dock TMS API')
    .setDescription('REST API for QA Dock - Modern Test Management System')
    .setVersion('1.0')
    .addBearerAuth()
    .addApiKey(
      { type: 'apiKey', name: 'Authorization', in: 'header', description: 'PrivateToken <API_TOKEN>' },
      'PrivateToken',
    )
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || 4000;
  await app.listen(port);
  logger.log(`QA Dock Backend running on http://localhost:${port}`);
  logger.log(`Swagger Documentation available at http://localhost:${port}/api/docs`);
}

bootstrap();
