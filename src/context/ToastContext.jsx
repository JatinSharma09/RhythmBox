import React, { createContext, useState, useContext, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { MdCheckCircle, MdError, MdInfo, MdClose } from 'react-icons/md';
import { AnimatePresence, m } from 'framer-motion';

export const ToastContext = createContext(null);

export const useToast = () => {
    const context = useContext(ToastContext);
    if (!context) {
        throw new Error('useToast must be used within a ToastProvider');
    }
    return context;
};

export const ToastProvider = ({ children }) => {
    const [toasts, setToasts] = useState([]);

    const removeToast = useCallback((id) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const addToast = useCallback((message, type = 'success', duration = 3000) => {
        let msg = message;
        let toastType = type;
        let toastDuration = duration;
        let toastAction = null;

        if (typeof message === 'object' && message !== null) {
            msg = message.description || message.title || message.message || 'Notification';
            toastType = message.type || type;
            toastDuration = message.duration || duration;
            toastAction = message.action || null;
        }

        const id = Date.now() + Math.random();
        setToasts((prev) => [...prev, { id, message: String(msg), type: toastType, duration: toastDuration, action: toastAction }]);

        if (toastDuration) {
            setTimeout(() => {
                removeToast(id);
            }, toastDuration);
        }
    }, [removeToast]);

    return (
        <ToastContext.Provider value={{ addToast, removeToast }}>
            {children}
            {typeof document !== 'undefined' && createPortal(
                <div
                    role="status"
                    aria-live="polite"
                    className="fixed bottom-40 sm:bottom-28 right-4 z-[9999] flex flex-col gap-2 pointer-events-none max-w-[calc(100vw-2rem)]"
                >
                    <AnimatePresence>
                        {toasts.map((toast) => (
                            <ToastItem key={toast.id} toast={toast} onClose={() => removeToast(toast.id)} />
                        ))}
                    </AnimatePresence>
                </div>,
                document.body
            )}
        </ToastContext.Provider>
    );
};

const ToastItem = ({ toast, onClose }) => {
    const icons = {
        success: <MdCheckCircle size={20} className="text-green-500 flex-shrink-0" />,
        error: <MdError size={20} className="text-red-500 flex-shrink-0" />,
        info: <MdInfo size={20} className="text-blue-500 flex-shrink-0" />,
    };

    return (
        <m.div
            initial={{ opacity: 0, transform: 'translate3d(0, 20px, 0) scale(0.95)' }}
            animate={{ opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }}
            exit={{
                opacity: 0,
                transform: 'translate3d(24px, 0, 0) scale(0.96)',
                transition: { duration: 0.14, ease: [0.4, 0, 1, 1] },
            }}
            transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
            className="pointer-events-auto rb-dock text-ink px-4 py-3 rounded-2xl flex items-center gap-3 min-w-[260px] max-w-[400px]"
        >
            {icons[toast.type] || icons.info}
            <p className="text-sm font-medium flex-1 truncate">{toast.message}</p>
            {toast.action && toast.action.label && (
                <button
                    onClick={() => {
                        try {
                            toast.action.onClick?.();
                        } finally {
                            onClose();
                        }
                    }}
                    className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-primary/15 text-primary hover:bg-primary/25 transition-colors cursor-pointer flex-shrink-0"
                >
                    {toast.action.label}
                </button>
            )}
            <button
                onClick={onClose}
                aria-label="Close notification"
                className="text-ink-muted hover:text-ink transition-colors p-1 cursor-pointer"
            >
                <MdClose size={18} />
            </button>
        </m.div>
    );
};
