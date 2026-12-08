import React from 'react';
import { X, Keyboard } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';

const SHORTCUTS = [
  { keys: ['Ctrl', 'K'], desc: 'Глобальный поиск по #ID кейсов, тест-планам и прогонам' },
  { keys: ['?'], desc: 'Открыть / закрыть справку по горячим клавишам' },
  { keys: ['Esc'], desc: 'Закрыть активное модальное окно или редактор тест-кейса' },
  { keys: ['Ctrl', 'S'], desc: 'Сохранить тест-кейс в редакторе' },
  { keys: ['↑', '↓'], desc: 'Переход к предыдущему / следующему кейсу в прогоне (или J / K)' },
  { keys: ['Ctrl', 'V'], desc: 'Вставить скриншот из буфера обмена в результат прогона' },
  { keys: ['P'], desc: 'Отметить выбранный кейс в тест-ране как Passed' },
  { keys: ['F'], desc: 'Отметить выбранный кейс в тест-ране как Failed' },
  { keys: ['B'], desc: 'Отметить выбранный кейс в тест-ране как Blocked' },
  { keys: ['S'], desc: 'Отметить выбранный кейс в тест-ране как Skipped' },
];

export const HotkeysModal: React.FC = () => {
  const { isHotkeysModalOpen, closeHotkeysModal } = useAppStore();

  if (!isHotkeysModalOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#111318] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-indigo-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Горячие клавиши</h2>
          </div>
          <button
            onClick={closeHotkeysModal}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-2.5">
          {SHORTCUTS.map((s, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800/60 last:border-0"
            >
              <span className="text-xs text-slate-700 dark:text-slate-300">{s.desc}</span>
              <div className="flex items-center gap-1 shrink-0 ml-3">
                {s.keys.map((k) => (
                  <kbd
                    key={k}
                    className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                  >
                    {k}
                  </kbd>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
