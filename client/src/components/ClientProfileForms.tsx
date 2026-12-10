import { useState, type FormEvent, type ReactNode } from "react";
import { Check, Pencil, Save, Scissors, ShieldCheck, UserRound, X } from "lucide-react";
import { caracasToday } from "../lib/bookingDate";
import type { ClientProfile, ProfileChanges } from "../lib/clientPortal";

type Props = {
  profile: ClientProfile;
  saving: boolean;
  save: (changes: ProfileChanges, success: string) => Promise<ClientProfile | null>;
};

export function StylePassport({ profile, save, saving }: Props) {
  const [editing, setEditing] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    // Las alergias y notas comparten el campo existente del pasaporte.
    const updated = await save({
      preferencia_atencion: String(form.get("preferencia_atencion") ?? ""),
      alergias_notas: String(form.get("alergias_notas") ?? ""),
    }, "Pasaporte de estilo actualizado.");
    if (updated) setEditing(false);
  }

  return <section aria-labelledby="passport-title"
    className="client-passport admin-surface relative mx-auto max-w-3xl overflow-hidden border-gold/70 p-5 sm:p-9">
    <div aria-hidden="true" className="pointer-events-none absolute inset-2 rounded border border-gold/30 sm:inset-3" />
    <div className="relative">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-admin-accent"><Scissors aria-hidden="true" size={18} /> Barbería Premium</p>
          <h2 id="passport-title" className="font-display text-5xl leading-none tracking-wide sm:text-6xl">Pasaporte <span className="text-admin-accent">de estilo</span></h2>
        </div>
        {!editing && <button type="button" className="admin-action bg-admin-card" onClick={() => setEditing(true)}><Pencil aria-hidden="true" size={16} /> Editar pasaporte</button>}
      </div>
      <p className="mt-4 break-words border-b border-gold/50 pb-4 font-display text-2xl tracking-wider">{profile.nombre}</p>
      {editing ? <form onSubmit={submit} className="mt-5">
        <fieldset disabled={saving} className="grid gap-4">
          <label className="grid gap-2 text-sm font-bold">Barbero favorito
            <input autoFocus name="preferencia_atencion" className="admin-input" maxLength={120} defaultValue={profile.preferencia_atencion ?? ""} />
          </label>
          <label className="grid gap-2 text-sm font-bold">Alergias y notas
            <textarea name="alergias_notas" className="admin-input" rows={4} maxLength={1000} defaultValue={profile.alergias_notas ?? ""} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="admin-primary"><Save aria-hidden="true" size={17} /> {saving ? "Guardando…" : "Guardar pasaporte"}</button>
            <button type="button" className="admin-action" onClick={() => setEditing(false)}><X aria-hidden="true" size={16} /> Cancelar edición</button>
          </div>
        </fieldset>
      </form> : <dl className="mt-5 grid gap-4 sm:grid-cols-[1fr_1.5fr]">
        <div className="rounded border border-admin-border bg-admin-card/85 p-4">
          <dt className="text-xs font-bold uppercase tracking-wider text-admin-accent">Barbero favorito</dt>
          <dd className="mt-2 break-words">{profile.preferencia_atencion ?? "Sin preferencia"}</dd>
        </div>
        <div className="rounded border border-admin-border bg-admin-card/85 p-4">
          <dt className="text-xs font-bold uppercase tracking-wider text-admin-accent">Alergias y notas</dt>
          <dd className="mt-2 whitespace-pre-wrap break-words text-admin-muted">{profile.alergias_notas ?? "Sin notas registradas"}</dd>
        </div>
      </dl>}
    </div>
  </section>;
}

export function PersonalProfile({ profile, save, saving, avatar }: Props & { avatar: ReactNode }) {
  const [name, setName] = useState(profile.nombre);
  const [phone, setPhone] = useState(profile.telefono ?? "");
  const [birth, setBirth] = useState(profile.fecha_nacimiento ?? "");
  const changed = name.trim() !== profile.nombre || phone.trim() !== (profile.telefono ?? "") || birth !== (profile.fecha_nacimiento ?? "");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !changed) return;
    const updated = await save({ nombre: name, telefono: phone, fecha_nacimiento: birth || null }, "Tus datos personales se actualizaron.");
    if (updated) {
      setName(updated.nombre);
      setPhone(updated.telefono ?? "");
      setBirth(updated.fecha_nacimiento ?? "");
    }
  }

  return <section aria-labelledby="personal-title" className="admin-surface mx-auto max-w-3xl overflow-hidden">
    <div className="flex items-center gap-4 border-b border-admin-border bg-gold/10 p-5 sm:p-7">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded border border-gold/50 bg-admin-card text-admin-accent"><UserRound aria-hidden="true" size={25} /></span>
      <h2 id="personal-title" className="font-display text-4xl tracking-wide">Mi perfil</h2>
    </div>
    <div className="border-b border-admin-border p-5 sm:p-7">{avatar}</div>
    <form onSubmit={submit} className="p-5 sm:p-7">
      <fieldset disabled={saving} className="grid gap-5 sm:grid-cols-2">
        <label className="grid gap-2 text-sm font-bold">Nombre<input className="admin-input" autoComplete="name" required maxLength={120} value={name} onChange={event => setName(event.target.value)} /></label>
        <label className="grid gap-2 text-sm font-bold">Teléfono<input className="admin-input" type="tel" autoComplete="tel" maxLength={30} value={phone} onChange={event => setPhone(event.target.value)} /></label>
        <label className="grid min-w-0 gap-2 text-sm font-bold">Fecha de nacimiento<input className="admin-input" type="date" autoComplete="bday" max={caracasToday()} value={birth} onChange={event => setBirth(event.target.value)} /></label>
        <label className="grid min-w-0 gap-2 text-sm font-bold"><span className="flex items-center gap-2">Email <ShieldCheck aria-hidden="true" size={15} className="text-admin-accent" /><span className="text-xs font-normal text-admin-muted">Solo lectura</span></span>
          <input className="admin-input text-admin-muted" type="email" autoComplete="email" readOnly value={profile.email ?? ""} placeholder="Sin correo registrado" />
        </label>
        <div className="border-t border-admin-border pt-4 sm:col-span-2">
          <button type="submit" disabled={saving || !changed} className="admin-primary"><Check aria-hidden="true" size={17} /> {saving ? "Guardando…" : "Guardar cambios"}</button>
        </div>
      </fieldset>
    </form>
  </section>;
}
