"use client";

import { useState, useCallback } from "react";
import { ToastProvider, ToastViewport, Toast, ToastTitle, ToastDescription, ToastClose } from "./toast";

interface ToastItem {
  id: string;
  title?: string;
  description?: string;
  variant?: "default" | "destructive";
}

let globalToaster: ((item: Omit<ToastItem, "id">) => void) | null = null;

export function toast(item: Omit<ToastItem, "id">) {
  globalToaster?.(item);
}

export function Toaster() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const addToast = useCallback((item: Omit<ToastItem, "id">) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev, { ...item, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  }, []);

  // Register global handler
  globalToaster = addToast;

  return (
    <ToastProvider>
      {toasts.map((t) => (
        <Toast key={t.id} className={t.variant === "destructive" ? "border-red-200 bg-red-50" : ""}>
          <div>
            {t.title && <ToastTitle>{t.title}</ToastTitle>}
            {t.description && <ToastDescription>{t.description}</ToastDescription>}
          </div>
          <ToastClose />
        </Toast>
      ))}
      <ToastViewport />
    </ToastProvider>
  );
}
