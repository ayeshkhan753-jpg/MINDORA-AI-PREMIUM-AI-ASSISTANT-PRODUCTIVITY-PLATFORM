import { X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

export function ToastContainer() {
  const { toasts, dismissToast } = useAuth();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[60] flex max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => {
        const tone =
          toast.type === 'error'
            ? 'border-rose-500/40 bg-[#1B1218] text-rose-100'
            : toast.type === 'success'
              ? 'border-emerald-500/40 bg-[#101C18] text-emerald-100'
              : 'border-violet-500/40 bg-[#141521] text-slate-100';
        return (
          <div
            key={toast.id}
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs shadow-xl ${tone}`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-1 opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
