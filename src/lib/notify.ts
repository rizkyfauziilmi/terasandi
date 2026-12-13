import { toast } from "@/components/ui/toast";

export function notifySuccess(description: string, id?: string) {
  toast.add({ id, type: "success", description });
}

export function notifyError(description: string, id?: string) {
  toast.add({ id, type: "error", description });
}

export function notifyInfo(description: string, id?: string) {
  toast.add({ id, type: "info", description });
}

export function notifyWarning(description: string, id?: string) {
  toast.add({ id, type: "warning", description });
}

export function notifyLoading(description: string, id?: string) {
  toast.add({ id, type: "loading", description });
}
