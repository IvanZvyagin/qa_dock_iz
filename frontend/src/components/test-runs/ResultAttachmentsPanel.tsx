import React, { useEffect, useRef, useState } from 'react';
import {
  Paperclip,
  Upload,
  Trash2,
  Download,
  Image as ImageIcon,
  FileText,
  X,
  ClipboardPaste,
  Loader2,
} from 'lucide-react';
import { api } from '../../lib/api';
import { buildClipboardScreenshotName, formatFileSize } from '../../lib/testRunHelpers';
import { useToast } from '../ui/Toast';
import { cn } from '../../lib/utils';

export interface ResultAttachmentItem {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: string;
  uploadedBy?: { id: string; name: string } | null;
}

interface ResultAttachmentsPanelProps {
  projectId: string;
  runId: string;
  resultId: string;
  attachments: ResultAttachmentItem[];
  onChanged: () => void;
}

const isImageMime = (mime: string) => (mime || '').toLowerCase().startsWith('image/');

export const ResultAttachmentsPanel: React.FC<ResultAttachmentsPanelProps> = ({
  projectId,
  runId,
  resultId,
  attachments,
  onChanged,
}) => {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [lightbox, setLightbox] = useState<{ url: string; fileName: string } | null>(null);

  const uploadFile = async (file: File, customName?: string) => {
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file, customName || file.name);
      await api.post(
        `/projects/${projectId}/test-runs/${runId}/results/${resultId}/attachments`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      toast.success('Файл прикреплён', customName || file.name);
      onChanged();
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Не удалось загрузить файл';
      toast.error('Ошибка загрузки вложения', Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setIsUploading(false);
    }
  };

  const handleFilesSelected = async (files: FileList | File[]) => {
    const list = Array.from(files);
    for (const file of list) {
      await uploadFile(file);
    }
  };

  // Global Ctrl+V clipboard screenshot paste while execution panel is mounted
  useEffect(() => {
    const handlePaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items || items.length === 0) return;

      const imageFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) imageFiles.push(blob);
        }
      }

      if (imageFiles.length === 0) return;

      e.preventDefault();
      for (const img of imageFiles) {
        const name =
          img.name && img.name !== 'image.png'
            ? img.name
            : buildClipboardScreenshotName(img.type);
        await uploadFile(img, name);
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [projectId, runId, resultId]);

  // Load authenticated blob previews for image attachments
  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];

    const loadPreviews = async () => {
      const imageItems = attachments.filter((att) => isImageMime(att.mimeType));
      const next: Record<string, string> = {};

      await Promise.all(
        imageItems.map(async (att) => {
          try {
            const res = await api.get(
              `/projects/${projectId}/test-runs/${runId}/results/${resultId}/attachments/${att.id}`,
              { responseType: 'blob' },
            );
            const url = URL.createObjectURL(res.data);
            createdUrls.push(url);
            next[att.id] = url;
          } catch {
            // ignore broken preview
          }
        }),
      );

      if (!cancelled) {
        setPreviewUrls(next);
      } else {
        createdUrls.forEach((u) => URL.revokeObjectURL(u));
      }
    };

    loadPreviews();

    return () => {
      cancelled = true;
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [projectId, runId, resultId, attachments.map((a) => a.id).join(',')]);

  const handleDownload = async (att: ResultAttachmentItem) => {
    try {
      const res = await api.get(
        `/projects/${projectId}/test-runs/${runId}/results/${resultId}/attachments/${att.id}`,
        { responseType: 'blob' },
      );
      const blobUrl = URL.createObjectURL(res.data);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = att.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch {
      toast.error('Не удалось скачать файл');
    }
  };

  const handleDelete = async (att: ResultAttachmentItem) => {
    setDeletingId(att.id);
    try {
      await api.delete(
        `/projects/${projectId}/test-runs/${runId}/results/${resultId}/attachments/${att.id}`,
      );
      toast.info('Вложение удалено', att.fileName);
      onChanged();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Не удалось удалить вложение');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <Paperclip className="w-3.5 h-3.5 text-indigo-500" />
          <span>Доказательства и вложения ({attachments.length})</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-slate-400">
            <ClipboardPaste className="w-3 h-3" />
            <span>Ctrl+V — вставить скриншот</span>
          </span>
          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors disabled:opacity-50"
          >
            {isUploading ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Upload className="w-3 h-3" />
            )}
            <span>Прикрепить файл</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            accept="image/*,.log,.txt,.har,.json,.xml,.csv,.pdf,.zip,.mp4,.webm"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                handleFilesSelected(e.target.files);
                e.target.value = '';
              }
            }}
          />
        </div>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            handleFilesSelected(e.dataTransfer.files);
          }
        }}
        className={cn(
          'rounded-xl border border-dashed p-2.5 transition-colors',
          isDragging
            ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/30'
            : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40',
        )}
      >
        {attachments.length === 0 ? (
          <div className="py-2 text-center text-[11px] text-slate-400">
            Перетащите скриншот, лог или HAR сюда, нажмите «Прикрепить файл» или вставьте из буфера (<kbd className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono text-[10px]">Ctrl+V</kbd>). До 15 МБ.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {attachments.map((att) => {
              const imgUrl = previewUrls[att.id];
              const isImg = isImageMime(att.mimeType);

              return (
                <div
                  key={att.id}
                  className="flex items-center gap-2.5 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 group"
                >
                  {isImg && imgUrl ? (
                    <button
                      type="button"
                      onClick={() => setLightbox({ url: imgUrl, fileName: att.fileName })}
                      className="w-11 h-11 rounded-md overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 hover:ring-2 hover:ring-indigo-500 transition-all"
                      title="Увеличить скриншот"
                    >
                      <img
                        src={imgUrl}
                        alt={att.fileName}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ) : (
                    <div className="w-11 h-11 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 text-slate-500 dark:text-slate-400">
                      {isImg ? (
                        <ImageIcon className="w-4 h-4" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div
                      className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate"
                      title={att.fileName}
                    >
                      {att.fileName}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {formatFileSize(att.size)}
                      {att.uploadedBy?.name ? ` • ${att.uploadedBy.name}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDownload(att)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Скачать"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === att.id}
                      onClick={() => handleDelete(att)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 disabled:opacity-40"
                      title="Удалить вложение"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Lightbox Modal for full-size screenshot preview */}
      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-5xl max-h-[90vh] flex flex-col bg-slate-950 rounded-xl overflow-hidden border border-slate-800 shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800 text-xs text-slate-200">
              <span className="truncate font-medium">{lightbox.fileName}</span>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-auto p-3 flex items-center justify-center">
              <img
                src={lightbox.url}
                alt={lightbox.fileName}
                className="max-w-full max-h-[80vh] object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
