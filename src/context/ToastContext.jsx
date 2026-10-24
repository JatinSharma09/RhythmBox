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
        const id = Date.now() + Math.random();
        setToasts((prev) => [...prev, { id, message, type, duration }]);

        if (duration) {
            setTimeout(() => {
                removeToast(id);
            }, duration);
        }
    }, [removeToast]);

    return (
        <ToastContext.Provider value={{ addToast, removeToast }}>
            {children}
            {typeof document !== 'undefined' && createPortal(
                <div 
                    role="status" 
                    aria-live="polite" 
                    className="fixed bottom-24 right-4 z-50 flex flex-col gap-2 pointer-events-none"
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
            initial={{ opacity: 0, y: 30, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.15 } }}
            layout
            className="pointer-events-auto bg-[#1e1e1e] border border-white/10 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 min-w-[280px] max-w-[400px] backdrop-blur-md bg-opacity-95"
        >
            {icons[toast.type] || icons.info}
            <p className="text-sm font-medium flex-1 truncate">{toast.message}</p>
            <button 
                onClick={onClose} 
                aria-label="Close notification"
                className="text-gray-400 hover:text-white transition-colors p-1"
            >
                <MdClose size={18} />
            </button>
        </m.div>
    );
};
