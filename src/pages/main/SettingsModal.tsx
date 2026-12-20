import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

export type MachineId = 'rovema' | 'hayssen';

export const MACHINE_LABELS: Record<MachineId, string> = {
  rovema: 'Rovema',
  hayssen: 'Hayssen',
};

export interface PortalConfig {
  FORM_1_TITLE: string;
  FORM_1_URL: string;
  FORM_2_TITLE: string;
  FORM_2_URL: string;
}

export type MachineConfigs = Record<MachineId, PortalConfig>;

export const DEFAULT_PORTAL_CONFIG: PortalConfig = {
  FORM_1_TITLE: 'Demerara',
  FORM_1_URL: '/demer',
  FORM_2_TITLE: 'ไลน์ 1 KG. (No.1-7)',
  FORM_2_URL: '/1kg',
};

export const DEFAULT_MACHINE_CONFIGS: MachineConfigs = {
  rovema: { ...DEFAULT_PORTAL_CONFIG },
  hayssen: { ...DEFAULT_PORTAL_CONFIG },
};

interface SettingsModalProps {
  isOpen: boolean;
  activeMachine: MachineId;
  configs: MachineConfigs;
  onClose: () => void;
  onSave: (nextConfigs: MachineConfigs) => void;
  onReset: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  activeMachine,
  configs,
  onClose,
  onSave,
  onReset,
}) => {
  const [editingMachine, setEditingMachine] = useState<MachineId>(activeMachine);
  const [draftConfigs, setDraftConfigs] = useState<MachineConfigs>(configs);

  useEffect(() => {
    if (!isOpen) return;
    setEditingMachine(activeMachine);
    setDraftConfigs(configs);
  }, [isOpen, activeMachine, configs]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const currentDraft = draftConfigs[editingMachine];

  const updateField = (field: keyof PortalConfig, value: string) => {
    setDraftConfigs((prev) => ({
      ...prev,
      [editingMachine]: {
        ...prev[editingMachine],
        [field]: value,
      },
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      rovema: {
        FORM_1_TITLE:
          draftConfigs.rovema.FORM_1_TITLE.trim() || DEFAULT_PORTAL_CONFIG.FORM_1_TITLE,
        FORM_1_URL: draftConfigs.rovema.FORM_1_URL.trim(),
        FORM_2_TITLE:
          draftConfigs.rovema.FORM_2_TITLE.trim() || DEFAULT_PORTAL_CONFIG.FORM_2_TITLE,
        FORM_2_URL: draftConfigs.rovema.FORM_2_URL.trim(),
      },
      hayssen: {
        FORM_1_TITLE:
          draftConfigs.hayssen.FORM_1_TITLE.trim() || DEFAULT_PORTAL_CONFIG.FORM_1_TITLE,
        FORM_1_URL: draftConfigs.hayssen.FORM_1_URL.trim(),
        FORM_2_TITLE:
          draftConfigs.hayssen.FORM_2_TITLE.trim() || DEFAULT_PORTAL_CONFIG.FORM_2_TITLE,
        FORM_2_URL: draftConfigs.hayssen.FORM_2_URL.trim(),
      },
    });
  };

  const handleReset = () => {
    setDraftConfigs({
      rovema: { ...DEFAULT_PORTAL_CONFIG },
      hayssen: { ...DEFAULT_PORTAL_CONFIG },
    });
    onReset();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="glass-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settingsModalTitle"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.3, ease: [0.34, 1.56, 0.64, 1] }}
            className="glass-modal-panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6 text-left sm:p-8"
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 id="settingsModalTitle" className="text-xl font-bold text-slate-800 dark:text-white">
                  ตั้งค่าลิงก์แบบฟอร์ม
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  บันทึกค่าลงในเบราว์เซอร์เครื่องนี้อัตโนมัติ (localStorage)
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="ปิดหน้าต่าง"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-200/60 text-slate-700 transition hover:bg-slate-300/70 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/20"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="mb-5 flex items-center gap-2 rounded-2xl bg-slate-200/55 p-1.5 dark:bg-white/10">
              {(['rovema', 'hayssen'] as MachineId[]).map((machine) => {
                const isSelected = editingMachine === machine;
                return (
                  <button
                    key={machine}
                    type="button"
                    onClick={() => setEditingMachine(machine)}
                    className={`flex-1 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                      isSelected
                        ? 'bg-gradient-to-r from-sky-500 via-indigo-500 to-pink-500 text-white shadow-md'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {MACHINE_LABELS[machine]}
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-3 rounded-2xl border border-sky-400/25 bg-sky-500/10 p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-sky-700 dark:text-cyan-300">
                  {MACHINE_LABELS[editingMachine]} · ปุ่มที่ 1 (โทนสีฟ้า-คราม)
                </div>
                <div>
                  <label htmlFor="inputTitle1" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    ชื่อปุ่มที่ 1
                  </label>
                  <input
                    id="inputTitle1"
                    type="text"
                    required
                    value={currentDraft.FORM_1_TITLE}
                    onChange={(e) => updateField('FORM_1_TITLE', e.target.value)}
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-slate-800"
                    placeholder="เช่น Demer"
                  />
                </div>
                <div>
                  <label htmlFor="inputUrl1" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    เส้นทางหรือ URL ปุ่มที่ 1
                  </label>
                  <input
                    id="inputUrl1"
                    type="text"
                    value={currentDraft.FORM_1_URL}
                    onChange={(e) => updateField('FORM_1_URL', e.target.value)}
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-slate-800"
                    placeholder="/demer"
                  />
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-pink-400/25 bg-pink-500/10 p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-pink-700 dark:text-pink-300">
                  {MACHINE_LABELS[editingMachine]} · ปุ่มที่ 2 (โทนสีชมพู-ม่วง)
                </div>
                <div>
                  <label htmlFor="inputTitle2" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    ชื่อปุ่มที่ 2
                  </label>
                  <input
                    id="inputTitle2"
                    type="text"
                    required
                    value={currentDraft.FORM_2_TITLE}
                    onChange={(e) => updateField('FORM_2_TITLE', e.target.value)}
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-slate-800"
                    placeholder="เช่น ไลน์ 1 Kg (No.1-7)"
                  />
                </div>
                <div>
                  <label htmlFor="inputUrl2" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    เส้นทางหรือ URL ปุ่มที่ 2
                  </label>
                  <input
                    id="inputUrl2"
                    type="text"
                    value={currentDraft.FORM_2_URL}
                    onChange={(e) => updateField('FORM_2_URL', e.target.value)}
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-slate-800"
                    placeholder="/1kg"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleReset}
                  className="rounded-xl px-4 py-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-200/60 sm:text-sm dark:text-slate-300 dark:hover:bg-white/10"
                >
                  คืนค่าเริ่มต้น
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-pink-500 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:opacity-95 active:scale-95"
                >
                  บันทึกการตั้งค่า
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
