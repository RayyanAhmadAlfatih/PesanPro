"use client";

import { useEffect, useId, useRef, useState } from "react";
import { FileAudio, FileImage, FileText, FileUp, FileVideo, Images, Loader2, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

type PrivateMediaDto = {
  id: string;
  originalName: string;
  mimeType: string;
  mediaType: string;
  sizeBytes: string;
};

type Envelope<T> = { data?: T; error?: { code?: string; message?: string } };

type LoadState = "idle" | "loading" | "uploading";

type LibraryState = "idle" | "loading" | "ready" | "error";

type UploadPolicy = {
  canUpload: boolean;
  limits: { image: number; video: number; audio: number; document: number };
};

function capForFile(policy: UploadPolicy, file: File) {
  const mime = file.type.toLowerCase();
  if (mime.startsWith("image/")) return policy.limits.image;
  if (mime.startsWith("video/")) return policy.limits.video;
  if (mime.startsWith("audio/")) return policy.limits.audio;
  return policy.limits.document;
}

function overLimitMessage(file: File, cap: number) {
  const size = formatBytes(String(file.size));
  const limit = formatBytes(String(cap));
  if (file.type.toLowerCase().startsWith("video/")) {
    return `Video ${size} melebihi ${limit}. WhatsApp hanya mengizinkan video sampai ${limit}, jadi perkecil videonya dulu sebelum dikirim.`;
  }
  return `Ukuran file ${size} melebihi batas ${limit} per file.`;
}

// One request per page load, shared by every picker on the page.
let uploadPolicyPromise: Promise<UploadPolicy | null> | null = null;

function loadUploadPolicy() {
  if (!uploadPolicyPromise) {
    uploadPolicyPromise = fetch("/api/media/upload-policy", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return null;
        const payload = await response.json() as { data?: UploadPolicy };
        return payload.data ?? null;
      })
      .catch(() => null);
  }
  return uploadPolicyPromise;
}

const ACCEPT = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "audio/mpeg",
  "audio/ogg",
  "audio/mp4",
  "audio/wav",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
].join(",");

export function formatBytes(value: string | undefined) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function readMediaEnvelope<T>(response: Response): Promise<Envelope<T>> {
  const raw = await response.text();
  try {
    return JSON.parse(raw) as Envelope<T>;
  } catch {
    throw new Error(response.ok
      ? "Respons server tidak dapat dibaca"
      : `Server menolak permintaan (${response.status})`);
  }
}

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function MediaIcon({ mimeType }: { mimeType: string }) {
  if (mimeType.startsWith("image/")) return <FileImage className="size-5 text-[var(--pp-muted)]" aria-hidden="true" />;
  if (mimeType.startsWith("video/")) return <FileVideo className="size-5 text-[var(--pp-muted)]" aria-hidden="true" />;
  if (mimeType.startsWith("audio/")) return <FileAudio className="size-5 text-[var(--pp-muted)]" aria-hidden="true" />;
  return <FileText className="size-5 text-[var(--pp-muted)]" aria-hidden="true" />;
}

export type MediaPickerProps = {
  value: string;
  onChange: (next: string) => void;
  label?: string;
  disabled?: boolean;
};

export function MediaPicker({ value, onChange, label = "Media (opsional)", disabled = false }: MediaPickerProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const provisionalUploads = useRef(new Set<string>());
  const [meta, setMeta] = useState<PrivateMediaDto | null>(null);
  const [policy, setPolicy] = useState<UploadPolicy | null>(null);
  const [state, setState] = useState<LoadState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryItems, setLibraryItems] = useState<PrivateMediaDto[]>([]);
  const [libraryState, setLibraryState] = useState<LibraryState>("idle");
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const busy = state === "loading" || state === "uploading";
  const uploadBlocked = policy !== null && !policy.canUpload;

  useEffect(() => {
    let cancelled = false;
    void loadUploadPolicy().then((next) => {
      if (!cancelled) setPolicy(next);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!value) {
      setMeta(null);
      setError(null);
      setState("idle");
      return;
    }
    let cancelled = false;
    setState("loading");
    setError(null);
    void (async () => {
      try {
        const response = await fetch(`/api/v1/media/${encodeURIComponent(value)}?metadata=1`, { cache: "no-store" });
        const payload = await readMediaEnvelope<PrivateMediaDto>(response);
        if (!response.ok || !payload.data) throw new Error(payload.error?.message || "Media tidak dapat dimuat");
        if (!cancelled) setMeta(payload.data);
      } catch (err) {
        if (!cancelled) {
          setMeta(null);
          setError(errorMessage(err, "Media tidak dapat dimuat"));
        }
      } finally {
        if (!cancelled) setState("idle");
      }
    })();
    return () => { cancelled = true; };
  }, [value, reloadKey]);

  const cleanupProvisional = (mediaId: string) => {
    if (!provisionalUploads.current.delete(mediaId)) return;
    void fetch(`/api/v1/media/${encodeURIComponent(mediaId)}`, { method: "DELETE" }).catch(() => undefined);
  };

  const pick = async (file: File | undefined) => {
    if (!file || disabled) return;
    if (uploadBlocked) {
      setError("Paket Anda belum aktif. Pilih paket di halaman Billing untuk mengunggah media.");
      return;
    }
    if (policy) {
      const cap = capForFile(policy, file);
      if (file.size > cap) {
        setError(overLimitMessage(file, cap));
        return;
      }
    }
    setState("uploading");
    setError(null);
    try {
      const form = new FormData();
      form.set("file", file);
      const response = await fetch("/api/v1/media", { method: "POST", body: form });
      const payload = await readMediaEnvelope<PrivateMediaDto>(response);
      if (!response.ok || !payload.data) throw new Error(payload.error?.message || "Unggahan media gagal");
      const previousValue = value;
      provisionalUploads.current.add(payload.data.id);
      setMeta(payload.data);
      onChange(payload.data.id);
      setChooserOpen(false);
      setLibraryOpen(false);
      if (previousValue && previousValue !== payload.data.id) cleanupProvisional(previousValue);
    } catch (err) {
      setError(errorMessage(err, "Unggahan media gagal"));
    } finally {
      setState("idle");
    }
  };

  const loadLibrary = async () => {
    setLibraryState("loading");
    setLibraryError(null);
    try {
      const response = await fetch("/api/v1/media?limit=100", { cache: "no-store" });
      const payload = await readMediaEnvelope<PrivateMediaDto[]>(response);
      if (!response.ok || !payload.data) throw new Error(payload.error?.message || "Pustaka media tidak dapat dimuat");
      setLibraryItems(payload.data);
      setLibraryState("ready");
    } catch (err) {
      setLibraryItems([]);
      setLibraryError(errorMessage(err, "Pustaka media tidak dapat dimuat"));
      setLibraryState("error");
    }
  };

  const openLibrary = () => {
    if (disabled || busy) return;
    setLibraryOpen(true);
    void loadLibrary();
  };

  // Picking a library file never registers it as provisional, so clearing or
  // replacing this attachment cannot delete media another workflow may use.
  const chooseFromLibrary = (item: PrivateMediaDto) => {
    const previousValue = value;
    if (previousValue && previousValue !== item.id) cleanupProvisional(previousValue);
    setMeta(item);
    setError(null);
    setChooserOpen(false);
    setLibraryOpen(false);
    onChange(item.id);
  };

  const clear = () => {
    const previousValue = value;
    setMeta(null);
    setError(null);
    setChooserOpen(false);
    setLibraryOpen(false);
    onChange("");
    if (previousValue) cleanupProvisional(previousValue);
  };

  const openFile = () => inputRef.current?.click();
  const openChooser = () => {
    if (disabled || busy) return;
    setChooserOpen(true);
  };
  const bytes = formatBytes(meta?.sizeBytes);
  const libraryPanel = libraryOpen ? (
    <div className="space-y-2 rounded-lg border border-[var(--pp-line)] bg-[var(--pp-paper)] p-2" role="group" aria-label="Pustaka Media">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-sm font-semibold">Pustaka Media</p>
        <Button type="button" variant="ghost" size="sm" className="min-h-11" disabled={libraryState === "loading"} onClick={() => void loadLibrary()}>
          <RefreshCw className="mr-1.5 size-4" aria-hidden="true" /> Muat ulang
        </Button>
      </div>
      {libraryState === "loading" ? (
        <div className="flex min-h-11 items-center gap-2 px-1 text-sm text-[var(--pp-muted)]">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Memuat pustaka media...
        </div>
      ) : libraryState === "error" ? (
        <div className="flex flex-wrap items-center gap-2 px-1 text-sm text-[var(--pp-danger)]" role="alert">
          <p className="min-w-0 flex-1">{libraryError}</p>
          <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={() => void loadLibrary()}>
            <RefreshCw className="mr-1.5 size-4" aria-hidden="true" /> Coba lagi
          </Button>
        </div>
      ) : libraryItems.length === 0 ? (
        <p className="px-1 py-3 text-sm text-[var(--pp-muted)]">Belum ada media di pustaka. Unggah file baru untuk mulai memilih.</p>
      ) : (
        <ul className="max-h-64 space-y-1 overflow-y-auto">
          {libraryItems.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="flex min-h-11 w-full items-center gap-3 rounded-md p-2 text-left hover:bg-[var(--pp-highlight)]/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--pp-ink)]"
                onClick={() => chooseFromLibrary(item)}
                aria-label={`Pilih ${item.originalName} dari pustaka`}
              >
                <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-md border border-[var(--pp-line)] bg-white">
                  <MediaIcon mimeType={item.mimeType} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold" title={item.originalName}>{item.originalName}</span>
                  <span className="block truncate text-xs text-[var(--pp-muted)]">
                    {[formatBytes(item.sizeBytes), item.mediaType.toLowerCase()].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="hidden truncate text-xs text-[var(--pp-muted)] sm:block">{item.mimeType}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  ) : null;
  const chooserPanel = (
    <div className="space-y-2 rounded-lg border border-dashed border-[var(--pp-line)] bg-white p-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" className="min-h-11" disabled={disabled || busy || uploadBlocked} onClick={openFile}>
          {state === "uploading" ? <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" /> : <FileUp className="mr-1.5 size-4" aria-hidden="true" />}
          {state === "uploading" ? "Mengunggah..." : "Pilih file"}
        </Button>
        <Button type="button" variant="outline" className="min-h-11" disabled={disabled || busy} onClick={openLibrary}>
          <Images className="mr-1.5 size-4" aria-hidden="true" /> Pilih file yang sudah diunggah
        </Button>
        <p className="min-w-0 flex-1 text-xs text-[var(--pp-muted)]">
          {uploadBlocked
            ? "Paket Anda belum aktif. Pilih paket di halaman Billing untuk mengunggah media."
            : policy
              ? `Gambar, video MP4, audio, atau dokumen. Maksimal ${formatBytes(String(policy.limits.image))} gambar, ${formatBytes(String(policy.limits.video))} video, ${formatBytes(String(policy.limits.audio))} audio, dan ${formatBytes(String(policy.limits.document))} dokumen.`
              : "Gambar (JPEG, PNG, WebP), video MP4, audio, atau dokumen PDF dan Office."}
        </p>
      </div>
      {libraryPanel}
    </div>
  );

  return (
    <div className="relative space-y-2">
      <Label htmlFor={inputId}>{label}</Label>

      <input
        id={inputId}
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        aria-label={label}
        disabled={disabled || busy || uploadBlocked}
        onChange={(event) => {
          void pick(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      {value && meta ? (
        <div className="flex items-center gap-3 rounded-lg border border-[var(--pp-line)] bg-white p-2">
          <div className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-md border border-[var(--pp-line)] bg-[var(--pp-paper)]">
            <MediaIcon mimeType={meta.mimeType} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold" title={meta.originalName}>{meta.originalName}</p>
            <p className="truncate text-xs text-[var(--pp-muted)]">
              {[bytes, meta.mediaType.toLowerCase()].filter(Boolean).join(" · ")}
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" className="min-h-11" disabled={disabled || busy} onClick={openChooser}>
            {state === "uploading" ? <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" /> : null}
            Ganti
          </Button>
          <Button type="button" variant="ghost" size="sm" className="min-h-11 text-[var(--pp-danger)]" disabled={disabled || busy} onClick={clear} aria-label="Lepas lampiran media">
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>
      ) : value && state === "loading" ? (
        <div className="flex min-h-11 items-center gap-2 rounded-lg border border-[var(--pp-line)] bg-white px-3 text-sm text-[var(--pp-muted)]">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Membaca media...
        </div>
      ) : value && error ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--pp-danger)] bg-white p-3">
          <FileText className="size-5 shrink-0 text-[var(--pp-danger)]" aria-hidden="true" />
          <p className="min-w-48 flex-1 text-sm text-[var(--pp-danger)]">Lampiran tersimpan tidak dapat dibaca.</p>
          <Button type="button" variant="outline" size="sm" className="min-h-11" disabled={disabled || busy} onClick={() => setReloadKey((key) => key + 1)}>
            <RefreshCw className="mr-1.5 size-4" aria-hidden="true" /> Coba lagi
          </Button>
          <Button type="button" variant="outline" size="sm" className="min-h-11" disabled={disabled || busy} onClick={openChooser}>
            <Images className="mr-1.5 size-4" aria-hidden="true" /> Ganti
          </Button>
          <Button type="button" variant="ghost" size="sm" className="min-h-11 text-[var(--pp-danger)]" disabled={disabled || busy} onClick={clear}>
            <X className="mr-1.5 size-4" aria-hidden="true" /> Lepas
          </Button>
        </div>
      ) : null}

      {!value || chooserOpen ? chooserPanel : null}

      {error && !(value && !meta) ? (
        <p className="text-xs font-medium text-[var(--pp-danger)]" role="alert">{error}</p>
      ) : null}
    </div>
  );
}
