import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera, Upload, X } from "lucide-react";

const types = ["image/jpeg", "image/png", "image/webp"];

export default function ProfileAvatar({ name, url, token, onChange, onUnauthorized, layout = "inline" }: {
  name: string; url: string | null | undefined; token: string; onChange: (url: string) => void; onUnauthorized: () => void;
  layout?: "inline" | "stacked";
}) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const source = preview || url;
  const stacked = layout === "stacked";
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toLocaleUpperCase("es");

  useEffect(() => {
    if (!file) { setPreview(""); return; }
    // La vista previa vive en el navegador hasta que se confirma la subida.
    const objectUrl = URL.createObjectURL(file);
    setPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!selected) return;
    setNotice("");
    setError("");
    setFile(null);
    if (!types.includes(selected.type)) { setError("Selecciona una foto JPG, PNG o WebP."); return; }
    if (selected.size > 4 * 1024 * 1024) { setError("La foto no puede superar los 4 MB."); return; }
    setFile(selected);
  }

  async function upload() {
    if (!file || busy) return;
    const form = new FormData();
    form.append("avatar", file);
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const response = await fetch("/api/upload/avatar", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
      if (response.status === 401 || response.status === 403) { onUnauthorized(); return; }
      const data = await response.json().catch(() => null) as { avatar_url?: string; error?: string } | null;
      if (!response.ok || typeof data?.avatar_url !== "string") throw new Error(data?.error || "No pudimos guardar la foto.");
      onChange(data.avatar_url);
      setFile(null);
      setNotice("Foto actualizada.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No pudimos guardar la foto.");
    } finally { setBusy(false); }
  }

  return <div className={`flex min-w-0 items-center gap-3 ${stacked ? "flex-col text-center" : "flex-wrap"}`}>
    <div className={`grid shrink-0 place-items-center overflow-hidden rounded-full border border-accent/70 bg-card font-display tracking-wide text-accent
      ${stacked ? "my-2 size-36 text-5xl ring-2 ring-accent-gold ring-offset-4 ring-offset-card sm:size-40" : "h-16 w-16 text-3xl sm:h-20 sm:w-20"}`}>
      {source && failed !== source ? <img src={source} alt={preview ? "Vista previa de tu foto" : "Tu foto de perfil"}
        className="h-full w-full object-cover" loading="lazy" onError={() => {
          setFailed(source);
          if (preview) setError("La foto seleccionada no se pudo abrir.");
        }} /> : <span aria-hidden="true">{initials}</span>}
    </div>
    <div className="min-w-0 space-y-2">
      <input ref={input} type="file" accept={types.join(",")} hidden onChange={choose} />
      <div className={`flex flex-wrap gap-2 ${stacked ? "justify-center" : ""}`}>
        <button type="button" className="admin-action" onClick={() => input.current?.click()} disabled={busy}>
          <Camera aria-hidden="true" size={16} /> {stacked ? "Cambiar Foto de Perfil" : "Cambiar foto"}
        </button>
        {file && <>
          <button type="button" className="admin-primary" onClick={() => void upload()} disabled={busy || failed === preview}><Upload aria-hidden="true" size={16} /> {busy ? "Subiendo…" : "Guardar foto"}</button>
          <button type="button" className="admin-action" onClick={() => { setFile(null); setError(""); }} disabled={busy} aria-label="Descartar foto"><X aria-hidden="true" size={16} /></button>
        </>}
      </div>
      {error && <p role="alert" className="text-sm text-negative">{error}</p>}
      {notice && <p role="status" className="text-sm text-positive">{notice}</p>}
    </div>
  </div>;
}
