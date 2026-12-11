import * as React from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { deleteFile, getFile, storeFile } from "@/lib/db/client";
import { downloadBlob, uid } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export interface UploadedFile {
  key: string;
  name: string;
  mimeType: string;
  size: number;
}

export function FileUploadButton({
  onUploaded,
  label = "Upload file",
  variant = "secondary",
  size = "md",
}: {
  onUploaded: (file: UploadedFile) => void | Promise<void>;
  label?: string;
  variant?: "primary" | "secondary" | "outline" | "ghost";
  size?: "sm" | "md";
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setBusy(true);
          try {
            const key = `doc-${uid()}`;
            await storeFile(key, file);
            await onUploaded({
              key,
              name: file.name,
              mimeType: file.type || "application/octet-stream",
              size: file.size,
            });
            toast.success("File stored locally");
          } catch (err) {
            toast.error(err instanceof Error ? err.message : "Upload failed");
          } finally {
            setBusy(false);
          }
        }}
      />
      <Button
        variant={variant}
        size={size}
        loading={busy}
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="size-3.5" /> {label}
      </Button>
    </>
  );
}

export async function downloadStoredFile(key: string, name: string) {
  const blob = await getFile(key);
  if (!blob) {
    toast.error("The stored file could not be found on this device");
    return;
  }
  downloadBlob(blob, name, blob.type || "application/octet-stream");
}

export async function removeStoredFile(key: string) {
  await deleteFile(key);
}
