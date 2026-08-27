"use client";

import { useRef, useState } from "react";
import { Download, FileText, Loader2, Trash2, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { registerFileAction, deleteFileAction } from "@/lib/actions/workspace";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateTime } from "@/lib/utils";
import type { Tables } from "@/lib/database.types";

const MAX_BYTES = 25 * 1024 * 1024;

function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function FilesPanel({
  workspaceId,
  files,
  uploaders,
}: {
  workspaceId: string;
  files: Tables<"project_files">[];
  uploaders: Array<{ id: string; full_name: string }>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setError(null);
    if (file.size > MAX_BYTES) {
      setError("Files must be 25 MB or smaller.");
      return;
    }

    setBusy(true);
    try {
      const supabase = createClient();
      const safeName = file.name.replace(/[^\w.\-]+/g, "_").slice(-80);
      const path = `${workspaceId}/${crypto.randomUUID()}-${safeName}`;

      const { error: uploadError } = await supabase.storage
        .from("project-files")
        .upload(path, file, { cacheControl: "3600", upsert: false });

      if (uploadError) {
        setError(
          /bucket/i.test(uploadError.message)
            ? "The 'project-files' storage bucket is missing. Run supabase/migrations/0002_rls.sql on your project."
            : uploadError.message,
        );
        return;
      }

      const result = await registerFileAction(workspaceId, {
        name: file.name,
        path,
        size: file.size,
        mimeType: file.type || null,
      });
      if (!result.ok) setError(result.message ?? "Could not save the file.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Upload failed.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function download(path: string, name: string) {
    const supabase = createClient();
    const { data, error: signError } = await supabase.storage
      .from("project-files")
      .createSignedUrl(path, 60, { download: name });
    if (signError || !data) {
      setError("Could not create a download link.");
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="space-y-4">
      {error ? <Alert tone="danger">{error}</Alert> : null}

      <label
        className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-white px-6 py-10 text-center transition-colors hover:border-brand-400 hover:bg-brand-50/30"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          const file = event.dataTransfer.files?.[0];
          if (file) void upload(file);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          className="sr-only"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
          }}
        />
        {busy ? (
          <Loader2 className="size-7 animate-spin text-brand-500" />
        ) : (
          <Upload className="size-7 text-slate-400" />
        )}
        <p className="mt-3 text-sm font-medium text-slate-900">
          {busy ? "Uploading…" : "Drop a file here, or click to choose"}
        </p>
        <p className="mt-1 text-xs text-slate-500">Up to 25 MB. Visible to both sides of this project.</p>
      </label>

      {files.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<FileText className="size-10" />}
            title="No files yet"
            description="Share specs, designs, exports and deliverables here so they stay with the project."
          />
        </div>
      ) : (
        <ul className="card divide-y divide-slate-100 overflow-hidden">
          {files.map((file) => (
            <li key={file.id} className="flex items-center gap-3 px-5 py-3.5">
              <FileText className="size-5 shrink-0 text-slate-400" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">{file.file_name}</p>
                <p className="text-xs text-slate-500">
                  {humanSize(Number(file.file_size))} ·{" "}
                  {uploaders.find((person) => person.id === file.uploader_id)?.full_name ?? "User"} ·{" "}
                  {formatDateTime(file.created_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void download(file.storage_path, file.file_name)}
                aria-label={`Download ${file.file_name}`}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <Download className="size-4" />
              </button>
              <form action={deleteFileAction}>
                <input type="hidden" name="fileId" value={file.id} />
                <input type="hidden" name="workspaceId" value={workspaceId} />
                <button
                  type="submit"
                  aria-label={`Delete ${file.file_name}`}
                  className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="size-4" />
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
