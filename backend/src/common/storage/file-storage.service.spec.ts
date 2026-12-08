import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { BadRequestException } from '@nestjs/common';
import { FileStorageService } from './file-storage.service';

describe('FileStorageService', () => {
  let tmpDir: string;
  let storage: FileStorageService;
  const origEnv = process.env.UPLOADS_DIR;

  beforeEach(async () => {
    tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'qadock-uploads-'));
    process.env.UPLOADS_DIR = tmpDir;
    storage = new FileStorageService();
  });

  afterEach(async () => {
    process.env.UPLOADS_DIR = origEnv;
    await fs.promises.rm(tmpDir, { recursive: true, force: true });
  });

  it('saves, reads, and removes an image file without path traversal', async () => {
    const saved = await storage.save('prj-1/run-1', {
      originalname: '../../screenshot.png',
      mimetype: 'image/png',
      buffer: Buffer.from('fake-png-bytes'),
    });

    expect(saved.fileName).toBe('screenshot.png');
    expect(saved.mimeType).toBe('image/png');
    expect(saved.storageKey).toMatch(/^prj-1\/run-1\/[0-9a-f-]+\.png$/);

    const stream = storage.createReadStream(saved.storageKey);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.from(chunk));
    }
    expect(Buffer.concat(chunks).toString()).toBe('fake-png-bytes');

    await storage.remove(saved.storageKey);
    expect(() => storage.createReadStream(saved.storageKey)).toThrow();
  });

  it('neutralizes HTML/SVG uploads to application/octet-stream with .bin extension', async () => {
    const saved = await storage.save('prj-1/run-1', {
      originalname: 'evil.svg',
      mimetype: 'image/svg+xml',
      buffer: Buffer.from('<svg onload="alert(1)"/>'),
    });

    expect(saved.mimeType).toBe('application/octet-stream');
    expect(saved.storageKey.endsWith('.bin')).toBe(true);
    expect(storage.isSafeForInlineDisplay(saved.mimeType)).toBe(false);
  });

  it('rejects path traversal on read', () => {
    expect(() => storage.createReadStream('../../../etc/passwd')).toThrow(BadRequestException);
  });
});
