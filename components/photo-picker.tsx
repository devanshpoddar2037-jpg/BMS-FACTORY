"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Camera, X } from "lucide-react";

const MAX_SIDE = 1600;

/** Resize + re-encode as JPEG in the browser so uploads are small on mobile data. */
async function compress(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.8));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file; // unsupported format (e.g. HEIC in some browsers): let the server decide
  }
}

export function PhotoPicker({ files, onChange, max = 4 }: { files: File[]; onChange: (f: File[]) => void; max?: number }) {
  const t = useTranslations("tasks.update");
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [previews, setPreviews] = useState<string[]>([]);

  async function add(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    const room = Math.max(0, max - files.length);
    const next = await Promise.all(Array.from(list).slice(0, room).map(compress));
    const all = [...files, ...next];
    onChange(all);
    setPreviews((p) => [...p, ...next.map((f) => URL.createObjectURL(f))]);
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  function remove(i: number) {
    URL.revokeObjectURL(previews[i]);
    onChange(files.filter((_, idx) => idx !== i));
    setPreviews(previews.filter((_, idx) => idx !== i));
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {previews.map((src, i) => (
          <div key={src} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="size-20 rounded-lg object-cover ring-1 ring-slate-200" />
            <button
              type="button"
              onClick={() => remove(i)}
              className="absolute -right-1.5 -top-1.5 rounded-full bg-slate-800 p-0.5 text-white"
              aria-label={t("removePhoto")}
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        {files.length < max && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="flex size-20 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 text-xs text-slate-500 hover:border-brand-500 hover:text-brand-700"
          >
            <Camera className="size-5" />
            {busy ? "…" : t("addPhoto")}
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        className="hidden"
        onChange={(e) => add(e.target.files)}
      />
    </div>
  );
}
