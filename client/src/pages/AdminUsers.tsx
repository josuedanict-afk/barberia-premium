import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, EyeOff, Pencil, Search } from "lucide-react";
import { adminJson, type Notify } from "../lib/admin";

const tabs = { profesional: "Barberos", cliente: "Clientes" };
type UserRole = keyof typeof tabs;
type User = {
  id: number;
  nombre: string;
  email: string | null;
  telefono: string | null;
  activo: boolean;
  creado_en: string;
} & ({ rol: "cliente" } | {
  rol: "profesional";
  bio: string | null;
  especialidades: string | null;
  porcentaje_comision: string | null;
});
type DialogAction = { kind: "edit" | "deactivate"; user: User };
type UsersProps = { token: string; timeZone: string; notify: Notify };

const endpoint = "/api/admin/users";
const commissionFormat = new Intl.NumberFormat("es-VE", { style: "percent", maximumFractionDigits: 2 });
const searchKey = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es-VE");

export default function AdminUsers(props: UsersProps) {
  const [role, setRole] = useState<UserRole>("profesional");
  const [searches, setSearches] = useState({ profesional: "", cliente: "" });

  return <section aria-labelledby="admin-users-title">
    <h2 id="admin-users-title" className="font-display text-4xl tracking-wide">Usuarios</h2>
    <div role="tablist" aria-label="Tipos de usuario" className="mb-4 mt-3 flex gap-2 border-b border-border"
      onKeyDown={event => {
        let next: UserRole;
        if (event.key === "Home") next = "profesional";
        else if (event.key === "End") next = "cliente";
        else if (event.key === "ArrowLeft" || event.key === "ArrowRight") next = role === "profesional" ? "cliente" : "profesional";
        else return;
        event.preventDefault();
        setRole(next);
        document.getElementById(`admin-users-tab-${next}`)?.focus();
      }}>
      {(["profesional", "cliente"] as const).map(tab =>
        <button type="button" key={tab} id={`admin-users-tab-${tab}`} role="tab" aria-selected={role === tab}
          aria-controls={`admin-users-panel-${tab}`} tabIndex={role === tab ? 0 : -1} onClick={() => setRole(tab)}
          className="min-h-11 rounded-t border-b-2 border-transparent px-4 font-editorial text-lg italic text-muted hover:bg-accent-gold/10 focus-visible:outline-accent aria-selected:border-accent-gold aria-selected:text-accent">
          {tabs[tab]}
        </button>)}
    </div>
    {(["profesional", "cliente"] as const).map(tab =>
      <div key={tab} id={`admin-users-panel-${tab}`} role="tabpanel" aria-labelledby={`admin-users-tab-${tab}`} hidden={role !== tab}>
        {role === tab && <UserTable {...props} role={tab} search={searches[tab]}
          onSearch={value => setSearches(current => ({ ...current, [tab]: value }))} />}
      </div>)}
  </section>;
}

function UserTable({ token, timeZone, notify, role, search, onSearch }: UsersProps & {
  role: UserRole;
  search: string;
  onSearch: (value: string) => void;
}) {
  const [users, setUsers] = useState<User[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  const [action, setAction] = useState<DialogAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    adminJson<{ users: User[] }>(token, `${endpoint}?role=${role}`, { signal: controller.signal })
      .then(({ users }) => { if (!controller.signal.aborted) setUsers(users); })
      .catch((error: Error) => { if (!controller.signal.aborted) setLoadError(error.message); });
    return () => controller.abort();
  }, [token, role, retry]);

  const query = searchKey(search.trim());
  const visibleUsers = users?.filter(user => [user.nombre, user.email, user.telefono]
    .some(field => field && searchKey(field).includes(query)));
  const dateFormat = new Intl.DateTimeFormat("es-VE", { timeZone, dateStyle: "medium" });

  function openAction(next: DialogAction) {
    setActionError("");
    setAction(next);
  }

  async function save(id: number, method: "PUT" | "PATCH", body: object) {
    if (busy) return;
    setBusy(true);
    setActionError("");
    try {
      if (method === "PUT") {
        const { user } = await adminJson<{ user: User }>(token, `${endpoint}/${id}`, { method, body: JSON.stringify(body) });
        setUsers(current => current?.map(row => row.id === user.id ? user : row) ?? null);
        notify("success", "Cambios guardados.");
      } else {
        const { user } = await adminJson<{ user: Pick<User, "id" | "activo"> }>(token, `${endpoint}/${id}/status`, { method, body: JSON.stringify(body) });
        setUsers(current => current?.map(row => row.id === user.id ? { ...row, activo: user.activo } : row) ?? null);
        notify("success", user.activo ? "Cuenta activada." : "Cuenta desactivada.");
      }
      setAction(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo guardar el cambio.";
      setActionError(message);
      notify("error", message);
    } finally { setBusy(false); }
  }

  return <>
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <label className="grid w-full max-w-sm gap-1 text-sm font-bold">
        Buscar {tabs[role].toLowerCase()}
        <span className="relative">
          <Search aria-hidden="true" size={17} strokeWidth={1.5} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input type="search" value={search} onChange={event => onSearch(event.target.value)}
            placeholder="Nombre, correo o teléfono" className="admin-input pl-9" />
        </span>
      </label>
      {visibleUsers && <p role="status" className="text-sm tabular-nums text-muted">{visibleUsers.length} de {users?.length}</p>}
    </div>
    {loadError ? <div className="admin-surface flex flex-wrap items-center justify-between gap-3 p-4">
      <p role="alert" className="text-negative">{loadError}</p>
      <button type="button" onClick={() => { setLoadError(""); setRetry(value => value + 1); }} className="admin-action">Reintentar</button>
    </div> : !visibleUsers ? <div role="status" aria-label="Cargando usuarios" className="admin-surface divide-y divide-border">
      {[0, 1, 2].map(row => <div key={row} aria-hidden="true" className="grid grid-cols-3 gap-6 p-4 motion-safe:animate-pulse">
        {[0, 1, 2].map(column => <span key={column} className="h-3 rounded bg-foreground/15" />)}
      </div>)}
    </div> : visibleUsers.length === 0 ? <p className="admin-surface p-5 text-muted">
      {query ? "No hay coincidencias para esta búsqueda." : `Todavía no hay ${tabs[role].toLowerCase()} registrados.`}
    </p> : <div className="admin-surface overflow-x-auto">
      <table aria-label={tabs[role]} className="w-full text-left text-sm">
        <thead className="sr-only border-b border-border bg-accent-gold/10 text-xs uppercase tracking-wider text-accent xl:not-sr-only">
          <tr>{["Nombre", "Email", "Teléfono", role === "profesional" ? "Comisión" : "Fecha de registro", "Estado", "Acciones"].map(label =>
            <th key={label} scope="col" className="px-3 py-3">{label}</th>)}</tr>
        </thead>
        <tbody>{visibleUsers.map(user => <tr key={user.id}
          className="grid gap-2 border-b border-border p-4 last:border-b-0 hover:bg-accent-gold/10 sm:grid-cols-2 xl:table-row xl:p-0">
          <th scope="row" className="break-words text-base font-bold xl:px-3 xl:py-3">{user.nombre}</th>
          <td className="break-all xl:px-3 xl:py-3"><span className="mr-2 text-muted xl:hidden">Email</span>{user.email ?? "—"}</td>
          <td className="whitespace-nowrap xl:px-3 xl:py-3"><span className="mr-2 text-muted xl:hidden">Teléfono</span>{user.telefono ?? "—"}</td>
          <td className="whitespace-nowrap tabular-nums xl:px-3 xl:py-3">{user.rol === "profesional" ? <>
            <span className="mr-2 text-muted xl:hidden">Comisión</span>
            {user.porcentaje_comision === null ? "—" : commissionFormat.format(Number(user.porcentaje_comision) / 100)}
          </> : <>
            <span className="mr-2 text-muted xl:hidden">Fecha de registro</span>
            <time dateTime={user.creado_en}>{dateFormat.format(new Date(user.creado_en))}</time>
          </>}</td>
          <td className="xl:px-3 xl:py-3">
            <span className={`inline-block rounded px-2 py-1 text-xs font-bold ${user.activo ? "bg-accent-gold/15 text-accent" : "bg-background text-muted"}`}>
              {user.activo ? "Activo" : "Inactivo"}
            </span>
          </td>
          <td className="xl:px-3 xl:py-3">
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-label={`Editar a ${user.nombre}`} disabled={busy}
                onClick={() => openAction({ kind: "edit", user })} className="admin-action !px-2">
                <Pencil aria-hidden="true" size={16} strokeWidth={1.5} /> Editar
              </button>
              <button type="button" aria-label={`${user.activo ? "Desactivar" : "Activar"} a ${user.nombre}`} disabled={busy}
                onClick={() => user.activo ? openAction({ kind: "deactivate", user }) : void save(user.id, "PATCH", { activo: true })}
                className={`admin-action !px-2 ${user.activo ? "admin-action-destructive" : ""}`}>
                {user.activo ? <EyeOff aria-hidden="true" size={16} strokeWidth={1.5} /> : <Check aria-hidden="true" size={16} strokeWidth={1.5} />}
                {user.activo ? "Desactivar" : "Activar"}
              </button>
            </div>
          </td>
        </tr>)}</tbody>
      </table>
    </div>}
    {action && <UserDialog action={action} busy={busy} error={actionError} onClose={() => setAction(null)}
      onSave={body => save(action.user.id, action.kind === "edit" ? "PUT" : "PATCH", body)} />}
  </>;
}

function UserDialog({ action, busy, error, onClose, onSave }: {
  action: DialogAction;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (body: object) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const reducedMotion = useReducedMotion();
  const { user } = action;
  const edit = action.kind === "edit";
  const professional = user.rol === "profesional" && user.porcentaje_comision !== null ? user : null;

  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!edit) { void onSave({ activo: false }); return; }
    const data = new FormData(event.currentTarget);
    void onSave({
      nombre: data.get("nombre"),
      email: data.get("email"),
      telefono: data.get("telefono"),
      ...(professional && {
        bio: data.get("bio"),
        especialidades: data.get("especialidades"),
        porcentaje_comision: Number(data.get("porcentaje_comision")),
      }),
    });
  }

  return <dialog ref={dialog} aria-labelledby="admin-user-dialog-title" aria-describedby="admin-user-dialog-details"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-auto rounded-md bg-transparent p-0 text-foreground backdrop:bg-photo-surface/75">
    <motion.div initial={reducedMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.2 }} className="admin-surface p-5 sm:p-6">
      <h2 id="admin-user-dialog-title" className={`font-display text-3xl tracking-wide ${edit ? "text-accent" : "text-negative"}`}>
        {edit ? "Editar usuario" : "Desactivar usuario"}
      </h2>
      <p id="admin-user-dialog-details" className="mt-2 break-words text-sm text-muted">
        {edit ? user.nombre : `${user.nombre} no podrá iniciar sesión ni reservar. Su historial de citas se conservará.`}
      </p>
      <form onSubmit={submit} className="mt-4 space-y-4">
        {edit && <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-bold sm:col-span-2">Nombre
            <input name="nombre" required maxLength={120} defaultValue={user.nombre} className="admin-input" autoFocus />
          </label>
          <label className="grid gap-1 text-sm font-bold">Email
            <input name="email" type="email" maxLength={160} defaultValue={user.email ?? ""} className="admin-input" />
          </label>
          <label className="grid gap-1 text-sm font-bold">Teléfono
            <input name="telefono" type="tel" maxLength={30} defaultValue={user.telefono ?? ""} className="admin-input" />
          </label>
          {professional && <>
            <label className="grid gap-1 text-sm font-bold sm:col-span-2">Biografía
              <textarea name="bio" rows={3} maxLength={2000} defaultValue={professional.bio ?? ""} className="admin-input" />
            </label>
            <label className="grid gap-1 text-sm font-bold">Especialidades
              <input name="especialidades" maxLength={300} defaultValue={professional.especialidades ?? ""} className="admin-input" />
            </label>
            <label className="grid gap-1 text-sm font-bold">Porcentaje de comisión
              <input name="porcentaje_comision" type="number" inputMode="decimal" required min={0} max={100} step="0.01"
                defaultValue={professional.porcentaje_comision ?? ""} className="admin-input" />
            </label>
          </>}
          {user.rol === "profesional" && !professional && <p className="text-sm text-muted sm:col-span-2">Esta cuenta no tiene un perfil profesional.</p>}
        </fieldset>}
        {error && <p role="alert" className="text-sm text-negative">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" autoFocus={!edit} disabled={busy} className="admin-action" onClick={onClose}>Cancelar</button>
          <button type="submit" disabled={busy} className={edit ? "admin-primary" : "admin-action admin-action-destructive"}>
            {edit ? (busy ? "Guardando…" : "Guardar Cambios") : (busy ? "Desactivando…" : "Desactivar")}
          </button>
        </div>
      </form>
    </motion.div>
  </dialog>;
}
