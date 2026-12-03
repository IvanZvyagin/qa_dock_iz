import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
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

  // --- Project Parameters & Matrix Generator ---

  async listParameters(projectId: string) {
    return this.prisma.projectParameter.findMany({
      where: { projectId },
      orderBy: { name: 'asc' },
    });
  }

  async createParameter(projectId: string, dto: { name: string; values: string[] }) {
    const name = dto.name?.trim();
    if (!name) throw new BadRequestException('Название параметра обязательно');
    const values = (dto.values || []).map((v) => String(v).trim()).filter(Boolean);
    if (values.length === 0) throw new BadRequestException('Укажите хотя бы одно значение параметра');

    const existing = await this.prisma.projectParameter.findUnique({
      where: { projectId_name: { projectId, name } },
    });
    if (existing) throw new ConflictException(`Параметр "${name}" уже существует`);

    return this.prisma.projectParameter.create({
      data: { projectId, name, values },
    });
  }

  async updateParameter(projectId: string, paramId: string, dto: { name?: string; values?: string[] }) {
    const existing = await this.prisma.projectParameter.findFirst({
      where: { id: paramId, projectId },
    });
    if (!existing) throw new NotFoundException('Параметр не найден');

    return this.prisma.projectParameter.update({
      where: { id: paramId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.values !== undefined
          ? { values: dto.values.map((v) => String(v).trim()).filter(Boolean) }
          : {}),
      },
    });
  }

  async deleteParameter(projectId: string, paramId: string) {
    await this.prisma.projectParameter.deleteMany({
      where: { id: paramId, projectId },
    });
    return { success: true };
  }

  async generateMatrix(projectId: string, parameterIds: string[]) {
    if (!parameterIds || parameterIds.length === 0) {
      throw new BadRequestException('Выберите хотя бы один параметр для генерации матрицы');
    }
    const params = await this.prisma.projectParameter.findMany({
      where: { projectId, id: { in: parameterIds } },
      orderBy: { name: 'asc' },
    });
    const validParams = params.filter((p) => p.values.length > 0);
    if (validParams.length === 0) {
      throw new BadRequestException('Выбранные параметры не содержат значений');
    }

    // Cartesian product
    let combos: Array<Record<string, string>> = [{}];
    for (const p of validParams) {
      const next: Array<Record<string, string>> = [];
      for (const combo of combos) {
        for (const val of p.values) {
          next.push({ ...combo, [p.name]: val });
        }
      }
      combos = next;
    }

    const existingConfigs = await this.prisma.configuration.findMany({
      where: { projectId },
      select: { name: true },
    });
    const existingNames = new Set(existingConfigs.map((c) => c.name.toLowerCase()));

    const created: any[] = [];
    for (const combo of combos) {
      const name = Object.values(combo).join(' / ');
      if (existingNames.has(name.toLowerCase())) continue;
      const cfg = await this.prisma.configuration.create({
        data: {
          projectId,
          name,
          capabilities: combo,
          isDefault: false,
        },
      });
      created.push(cfg);
      existingNames.add(name.toLowerCase());
    }

    return { createdCount: created.length, configurations: created };
  }
}
