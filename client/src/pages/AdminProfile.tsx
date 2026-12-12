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

  return <div className="max-w-3xl space-y-6"><section aria-labelledby="profile-title" className="admin-surface overflow-hidden">
    <div className="flex flex-wrap items-center gap-5 border-b border-border bg-accent-gold/10 p-5 sm:p-8">
      <ProfileAvatar name={profile.nombre} url={profile.avatar_url} token={token} onChange={onAvatarChange} onUnauthorized={onUnauthorized} />
      <div className="min-w-0">
        <h2 id="profile-title" className="font-display text-xl tracking-wide md:text-3xl">Perfil</h2>
        <p className="mt-1 break-words text-sm text-muted">{staffRoles[profile.rol]} · {profile.sucursal ?? "Sin sucursal asignada"}</p>
      </div>
    </div>
    <form onSubmit={save} className="grid gap-5 p-5 sm:grid-cols-2 sm:p-8">
      <label className="grid gap-2 text-sm font-bold sm:col-span-2">Nombre<input className="admin-input" autoComplete="name" required maxLength={120} value={name} onChange={event => setName(event.target.value)} /></label>
      <label className="grid gap-2 text-sm font-bold">Email<input className="admin-input" type="email" autoComplete="email" required maxLength={160} value={email} onChange={event => setEmail(event.target.value)} /></label>
      <label className="grid gap-2 text-sm font-bold">Teléfono<input className="admin-input" type="tel" autoComplete="tel" maxLength={30} value={phone} onChange={event => setPhone(event.target.value)} /></label>
      <div className="border-t border-border pt-5 sm:col-span-2">
        <button type="submit" disabled={saving || !changed} className="admin-primary"><Save aria-hidden="true" size={17} />{saving ? "Guardando…" : "Guardar cambios"}</button>
      </div>
    </form>
  </section>
    {profile.rol === "admin" && <AddBarber token={token} notify={notify} />}
  </div>;
}

function AddBarber({ token, notify }: { token: string; notify: Notify }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setSaving(true);
    setError("");
    try {
      const { user } = await adminJson<{ user: { nombre: string } }>(token, "/api/auth/register", {
        method: "POST", body: JSON.stringify({ ...data, rol: "profesional" }),
      });
      form.reset();
      notify("success", `${user.nombre} ya tiene perfil y horario.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo agregar al barbero.");
    } finally { setSaving(false); }
  }

  return <section aria-labelledby="add-barber-title" className="admin-surface p-5 sm:p-8">
    <h2 id="add-barber-title" className="font-display text-3xl">Agregar Barbero</h2>
    <p className="mt-1 text-sm text-muted">Horario inicial de lunes a sábado, de 09:00 a 18:00.</p>
    <form onSubmit={create} autoComplete="off" className="mt-5 grid gap-5 sm:grid-cols-2">
      <label className="grid gap-2 text-sm font-bold">Nombre<input name="nombre" className="admin-input" required maxLength={120} /></label>
      <label className="grid gap-2 text-sm font-bold">Email<input name="email" className="admin-input" type="email" required maxLength={160} /></label>
      <label className="grid gap-2 text-sm font-bold">Teléfono<input name="telefono" className="admin-input" type="tel" required minLength={7} maxLength={30} /></label>
      <label className="grid gap-2 text-sm font-bold">Contraseña temporal<input name="password" className="admin-input"
        type="password" autoComplete="new-password" required minLength={8} maxLength={72} aria-describedby="new-barber-password-help" />
        <span id="new-barber-password-help" className="font-normal text-muted">Al menos 8 caracteres, una mayúscula y un número.</span>
      </label>
      {error && <p role="alert" className="text-sm text-negative sm:col-span-2">{error}</p>}
      <div className="sm:col-span-2"><button type="submit" disabled={saving} className="admin-primary">{saving ? "Creando…" : "Agregar Barbero"}</button></div>
    </form>
  </section>;
}
