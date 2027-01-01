import { create } from 'zustand';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastMessage {
  id: number;
  text: string;
  variant: ToastVariant;
}

export interface ConfirmDialogRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
}

interface FeedbackState {
  toast: ToastMessage | null;
  dialog: ConfirmDialogRequest | null;
  showToast: (text: string, variant?: ToastVariant) => void;
  hideToast: () => void;
  confirm: (request: ConfirmDialogRequest) => void;
  closeDialog: () => void;
}

let toastSeq = 0;
let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const useFeedbackStore = create<FeedbackState>((set) => ({
  toast: null,
  dialog: null,

  showToast: (text, variant = 'info') => {
    if (toastTimer) clearTimeout(toastTimer);
    toastSeq += 1;
    const id = toastSeq;
    set({ toast: { id, text, variant } });
    toastTimer = setTimeout(() => {
      set((state) => (state.toast?.id === id ? { toast: null } : state));
    }, 3200);
  },

  hideToast: () => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: null });
  },

  confirm: (request) => set({ dialog: request }),

  closeDialog: () => set({ dialog: null }),
}));
