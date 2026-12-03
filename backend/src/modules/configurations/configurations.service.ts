import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export interface CreateConfigurationDto {
  name: string;
  description?: string;
  isDefault?: boolean;
  capabilities?: Record<string, string>;
}

export interface UpdateConfigurationDto {
  name?: string;
  description?: string;
  isDefault?: boolean;
  capabilities?: Record<string, string>;
}

@Injectable()
export class ConfigurationsService {
  constructor(private prisma: PrismaService) {}

  async findAll(projectId: string) {
    return this.prisma.configuration.findMany({
      where: { projectId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
  }

  async create(projectId: string, dto: CreateConfigurationDto) {
    if (dto.isDefault) {
      await this.prisma.configuration.updateMany({
        where: { projectId, isDefault: true },
        data: { isDefault: false },
      });
    }
    return this.prisma.configuration.create({
      data: {
        projectId,
        name: dto.name,
        description: dto.description,
        isDefault: dto.isDefault ?? false,
        capabilities: dto.capabilities ?? {},
      },
    });
  }

  async update(projectId: string, id: string, dto: UpdateConfigurationDto) {
    const existing = await this.prisma.configuration.findFirst({
      where: { id, projectId },
    });
    if (!existing) {
      throw new NotFoundException(`Configuration ${id} not found`);
    }
    if (dto.isDefault) {
      await this.prisma.configuration.updateMany({
        where: { projectId, isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
    }
    return this.prisma.configuration.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        isDefault: dto.isDefault,
        capabilities: dto.capabilities,
      },
    });
  }

  async remove(projectId: string, id: string) {
    const existing = await this.prisma.configuration.findFirst({
      where: { id, projectId },
    });
    if (!existing) {
      throw new NotFoundException(`Configuration ${id} not found`);
    }
    return this.prisma.configuration.delete({ where: { id } });
  }
}
