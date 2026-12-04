"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

type ToastType = "success" | "error";

interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastContextValue {
  notify: (message: string, type?: ToastType, action?: ToastAction) => void;
}

const ToastContext = React.createContext<ToastContextValue>({
  notify: () => {},
});

export function useToast() {
  return React.useContext(ToastContext);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  const notify = React.useCallback(
    (message: string, type: ToastType = "success", action?: ToastAction) => {
      const options = action
        ? {
            action: {
              label: action.label,
              onClick: action.onClick,
            },
          }
        : undefined;
      if (type === "error") {
        toast.error(message, options);
      } else {
        toast.success(message, options);
      }
    },
    []
  );

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={200}>
        <ToastContext.Provider value={{ notify }}>
          {children}
          <Toaster
            position="bottom-right"
            gap={8}
            closeButton
            toastOptions={{
              classNames: {
                toast:
                  "!rounded-xl !border !border-border !bg-popover !text-popover-foreground !shadow-popover !text-[13px] !font-normal",
                title: "!text-[13px] !font-medium",
                description: "!text-muted-foreground",
                actionButton: "!bg-primary !text-primary-foreground !rounded-md",
                cancelButton: "!bg-muted !text-muted-foreground !rounded-md",
                closeButton:
                  "!bg-popover !border-border !text-muted-foreground hover:!text-foreground",
                success: "[&_[data-icon]]:!text-brand",
                error: "[&_[data-icon]]:!text-destructive",
              },
            }}
          />
        </ToastContext.Provider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}
