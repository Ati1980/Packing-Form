import React, { useEffect, useRef, useState } from 'react';
import { Lock, Trash2, X } from 'lucide-react';

export interface DeletePinModalProps {
  isOpen: boolean;
  itemLabel?: string;
  onClose: () => void;
  onConfirmDelete: () => Promise<void> | void;
}

const REQUIRED_DELETE_PIN = '8888';

const DeletePinModal: React.FC<DeletePinModalProps> = ({
  isOpen,
  itemLabel,
  onClose,
  onConfirmDelete,
}) => {
  const [pin, setPin] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPin('');
    setError('');
    setIsDeleting(false);
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
    return () => clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isDeleting, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDeleting) return;

    if (pin.trim() !== REQUIRED_DELETE_PIN) {
      setError('รหัส PIN ไม่ถูกต้อง กรุณากรอกรหัส 4 หลักอีกครั้ง');
      inputRef.current?.focus();
      inputRef.current?.select();
      return;
    }

    setError('');
    setIsDeleting(true);
    try {
      await onConfirmDelete();
      onClose();
    } catch {
      setError('เกิดข้อผิดพลาดในการลบข้อมูล กรุณาลองใหม่อีกครั้ง');
      setIsDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-pin-modal-title"
      onClick={() => {
        if (!isDeleting) onClose();
      }}
      className="fixed inset-0 z-[70] bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xs rounded-3xl bg-white border border-slate-200/90 shadow-2xl p-5 space-y-4 animate-modal-pop"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
              <Trash2 className="w-4 h-4" />
            </div>
            <div>
              <h4 id="delete-pin-modal-title" className="text-sm font-black text-slate-900 font-display leading-tight">
                ยืนยันรหัส PIN ก่อนลบ
              </h4>
              <p className="text-[11px] font-semibold text-slate-500">กรอกรหัส PIN เพื่อยืนยันการลบรายการ</p>
            </div>
          </div>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {itemLabel && (
          <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] font-bold text-slate-700 truncate">
            {itemLabel}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="delete-pin-input" className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-rose-500" />
              <span>รหัส PIN (4 หลัก)</span>
            </label>
            <input
              ref={inputRef}
              id="delete-pin-input"
              type="password"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              value={pin}
              onChange={(e) => {
                setPin(e.target.value);
                if (error) setError('');
              }}
              placeholder="••••"
              disabled={isDeleting}
              className="w-full h-11 px-3 rounded-2xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/35 focus:border-rose-500 text-center font-mono text-lg font-black tracking-[0.45em] text-slate-900 placeholder-slate-400 transition"
            />
            {error && (
              <p className="text-[11px] font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5 text-center">
                {error}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              disabled={isDeleting}
              onClick={onClose}
              className="py-2.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition disabled:opacity-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isDeleting || !pin.trim()}
              className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shadow-md shadow-rose-500/25 flex items-center justify-center gap-1.5 transition disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isDeleting ? 'กำลังลบ...' : 'ยืนยันลบ'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default DeletePinModal;
