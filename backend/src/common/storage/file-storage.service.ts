import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export interface StoredFileMetadata {
  storageKey: string;
  fileName: string;
  mimeType: string;
  size: number;
}

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

const INLINE_SAFE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'video/webm',
  'video/mp4',
  'text/plain',
]);

const EXT_TO_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.txt': 'text/plain',
  '.log': 'text/plain',
  '.csv': 'text/csv',
  '.json': 'application/json',
  '.har': 'application/json',
  '.xml': 'application/xml',
  '.pdf': 'application/pdf',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.zip': 'application/zip',
};

const BLOCKED_EXTENSIONS = new Set([
  '.html',
  '.htm',
  '.svg',
  '.xhtml',
  '.js',
  '.mjs',
  '.cjs',
  '.exe',
  '.bat',
  '.cmd',
  '.sh',
  '.ps1',
]);

@Injectable()
export class FileStorageService {
  private readonly uploadsRoot: string;

  constructor() {
    this.uploadsRoot = path.resolve(
      process.env.UPLOADS_DIR || path.join(process.cwd(), 'uploads'),
    );
  }

  getUploadsRoot(): string {
    return this.uploadsRoot;
  }

  sanitizeFileName(rawName: string): string {
    const base = path.basename(rawName || 'attachment.bin');
    const cleaned = base
      .replace(/[\x00-\x1f<>:"/\\|?*]/g, '_')
      .replace(/\s+/g, ' ')
      .trim();
    return (cleaned || 'attachment.bin').slice(0, 180);
  }

  isSafeForInlineDisplay(mimeType: string): boolean {
    return INLINE_SAFE_MIME_TYPES.has((mimeType || '').toLowerCase());
  }

  private resolveSafePath(storageKey: string): string {
    const normalized = storageKey.replace(/\\/g, '/').replace(/^\/+/, '');
    const fullPath = path.resolve(this.uploadsRoot, normalized);
    const rootWithSep = this.uploadsRoot.endsWith(path.sep)
      ? this.uploadsRoot
      : `${this.uploadsRoot}${path.sep}`;
    if (!fullPath.startsWith(rootWithSep)) {
      throw new BadRequestException('Invalid storage key');
    }
    return fullPath;
  }

  async save(
    subDirectory: string,
    file: { originalname: string; mimetype?: string; size?: number; buffer: Buffer },
  ): Promise<StoredFileMetadata> {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('Файл пустой или не передан');
    }
    const size = file.buffer.length;
    if (size > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException(
        `Размер файла превышает лимит ${Math.round(MAX_FILE_SIZE_BYTES / (1024 * 1024))} МБ`,
      );
    }

    const fileName = this.sanitizeFileName(file.originalname);
    const rawExt = path.extname(fileName).toLowerCase();
    const safeExt =
      rawExt && /^\.[a-z0-9]{1,10}$/.test(rawExt) && !BLOCKED_EXTENSIONS.has(rawExt)
        ? rawExt
        : '.bin';

    let mimeType = (file.mimetype || '').toLowerCase().split(';')[0].trim();
    if (!mimeType || mimeType === 'application/octet-stream') {
      mimeType = EXT_TO_MIME[safeExt] || 'application/octet-stream';
    }
    if (mimeType === 'text/html' || mimeType === 'image/svg+xml') {
      mimeType = 'application/octet-stream';
    }

    const cleanSubDir = subDirectory
      .replace(/\\/g, '/')
      .split('/')
      .filter((seg) => seg && seg !== '.' && seg !== '..')
      .map((seg) => seg.replace(/[^a-zA-Z0-9_-]/g, '_'))
      .join('/');

    const storageKey = `${cleanSubDir}/${crypto.randomUUID()}${safeExt}`;
    const fullPath = this.resolveSafePath(storageKey);

    await fs.promises.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.promises.writeFile(fullPath, file.buffer);

    return {
      storageKey,
      fileName,
      mimeType,
      size,
    };
  }

  createReadStream(storageKey: string): fs.ReadStream {
    const fullPath = this.resolveSafePath(storageKey);
    if (!fs.existsSync(fullPath)) {
      throw new NotFoundException('Файл вложения не найден в хранилище');
    }
    return fs.createReadStream(fullPath);
  }

  async remove(storageKey: string): Promise<void> {
    try {
      const fullPath = this.resolveSafePath(storageKey);
      await fs.promises.unlink(fullPath);
    } catch (err: any) {
      if (err?.code !== 'ENOENT') {
        throw err;
      }
    }
  }
}
