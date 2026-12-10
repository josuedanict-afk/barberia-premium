import { useState, type FormEvent } from "react";
import { Save } from "lucide-react";
import ProfileAvatar from "../components/ProfileAvatar";
import { adminJson, staffRoles, type Notify, type StaffProfile } from "../lib/admin";

export default function AdminProfile({ token, profile, onSaved, onAvatarChange, onUnauthorized, notify }: {
  token: string; profile: StaffProfile; onSaved: (profile: StaffProfile) => void; notify: Notify;
  onAvatarChange: (url: string) => void; onUnauthorized: () => void;
}) {
  const [name, setName] = useState(profile.nombre);
  const [email, setEmail] = useState(profile.email ?? "");
  const [phone, setPhone] = useState(profile.telefono ?? "");
  const [saving, setSaving] = useState(false);
  const changed = name.trim() !== profile.nombre || email.trim().toLowerCase() !== (profile.email ?? "") || phone.trim() !== (profile.telefono ?? "");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !changed) return;
    setSaving(true);
    try {
      // El servidor actualiza únicamente al titular de la sesión.
      const { user } = await adminJson<{ user: StaffProfile }>(token, "/api/admin/profile", {
        method: "PUT", body: JSON.stringify({ nombre: name, email, telefono: phone }),
      });
      onSaved(user);
      setName(user.nombre);
      setEmail(user.email ?? "");
      setPhone(user.telefono ?? "");
      notify("success", "Perfil actualizado.");
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "No se pudo guardar el perfil.");
    } finally { setSaving(false); }
  }

  return <section aria-labelledby="profile-title" className="admin-surface max-w-3xl overflow-hidden">
    <div className="flex flex-wrap items-center gap-5 border-b border-admin-border bg-gold/10 p-5 sm:p-8">
      <ProfileAvatar name={profile.nombre} url={profile.avatar_url} token={token} onChange={onAvatarChange} onUnauthorized={onUnauthorized} />
      <div className="min-w-0">
        <h2 id="profile-title" className="font-display text-4xl tracking-wide">Perfil</h2>
        <p className="mt-1 break-words text-sm text-admin-muted">{staffRoles[profile.rol]} · {profile.sucursal ?? "Sin sucursal asignada"}</p>
      </div>
    </div>
    <form onSubmit={save} className="grid gap-5 p-5 sm:grid-cols-2 sm:p-8">
      <label className="grid gap-2 text-sm font-bold sm:col-span-2">Nombre<input className="admin-input" autoComplete="name" required maxLength={120} value={name} onChange={event => setName(event.target.value)} /></label>
      <label className="grid gap-2 text-sm font-bold">Email<input className="admin-input" type="email" autoComplete="email" required maxLength={160} value={email} onChange={event => setEmail(event.target.value)} /></label>
      <label className="grid gap-2 text-sm font-bold">Teléfono<input className="admin-input" type="tel" autoComplete="tel" maxLength={30} value={phone} onChange={event => setPhone(event.target.value)} /></label>
      <div className="border-t border-admin-border pt-5 sm:col-span-2">
        <button type="submit" disabled={saving || !changed} className="admin-primary"><Save aria-hidden="true" size={17} />{saving ? "Guardando…" : "Guardar cambios"}</button>
      </div>
    </form>
  </section>;
}
