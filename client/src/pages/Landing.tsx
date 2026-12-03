import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import CustomCursor from "../components/CustomCursor";

type Service = { id: number; nombre: string; duracion_min: number; precio_base: string };
type Professional = { id: number; nombre: string; bio: string | null };
type Props = { onBook: () => void };

const photo = (id: string, width: number) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=80`;
const photos = {
  hero: photo("photo-1503951914875-452162b0f3f1", 1800),
  team: [photo("photo-1605497788044-5a32c7078486", 900), photo("photo-1622287162716-f311baa1a2b8", 900)],
  gallery: [
    { src: photo("photo-1585747860715-2ba37e788b70", 1100), alt: "Interior de barbería con sillas y espejos", wide: true },
    { src: photo("photo-1599351431202-1e0f0137899a", 800), alt: "Trabajo de barbería en detalle", wide: false },
    { src: photo("photo-1605497788044-5a32c7078486", 800), alt: "Barbero trabajando con precisión", wide: false },
    { src: photo("photo-1622287162716-f311baa1a2b8", 1100), alt: "Barbero atendiendo a un cliente", wide: true },
  ],
};

const heading = "font-display text-[clamp(3rem,6vw,6.5rem)] leading-none tracking-wide break-words";
const eyebrow = "text-xs font-bold uppercase tracking-[0.3em] text-gold";
const section = "mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24";
const primary = "rounded-[4px] bg-gold px-7 py-3.5 text-sm font-bold uppercase tracking-[0.14em] text-carbon hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold motion-safe:transition-opacity";
const currency = new Intl.NumberFormat("es-VE", { style: "currency", currency: "USD" });
const formatPhone = (digits: string) => digits.length >= 11
  ? `+${digits.slice(0, -10)} ${digits.slice(-10, -7)} ${digits.slice(-7, -4)} ${digits.slice(-4)}`
  : `+${digits}`;

function Icon({ children }: { children: ReactNode }) {
  return <svg viewBox="0 0 48 48" width="48" height="48" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;
}

const pillars = [
  { number: "01", title: "Corte de Precisión", description: "Cada línea tiene intención. Un corte pensado para tu estilo, tu ritmo y la forma en que quieres presentarte.", icon: <Icon><path d="M9 11 37 39M39 11 11 39" /><circle cx="9" cy="9" r="4" /><circle cx="39" cy="9" r="4" /><path d="M21 24h6" /></Icon> },
  { number: "02", title: "Bar & Lounge", description: "Baja el ritmo. Un lugar para hacer una pausa, conversar y disfrutar el ritual de cuidarte.", icon: <Icon><path d="M12 8h24l-3 20H15L12 8ZM19 28v11m10-11v11M15 39h18M15 15h18" /></Icon> },
  { number: "03", title: "Productos Premium", description: "El acabado continúa después del sillón. Cuidado y textura para mantener tu mejor versión cada día.", icon: <Icon><path d="M17 13h14v29H17V13ZM20 7h8v6h-8V7ZM21 23h6M21 29h6" /></Icon> },
];

const sampleReviews = [
  "Un corte cuidado hasta el último detalle. La visita se siente como un momento para uno mismo.",
  "Buen ambiente, conversación tranquila y un resultado que se ve bien incluso semanas después.",
  "El servicio tiene ese equilibrio entre precisión y comodidad que hace querer volver.",
];
const heroWords = ["EL", "ARTE", "DE", "VERTE", "BIEN."];

function SocialIcon({ name }: { name: "Instagram" | "TikTok" | "Facebook" }) {
  return <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === "Instagram" ? <><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M17.5 6.5h.01" /></>
      : name === "TikTok" ? <><path d="M14 3v11.5a4.5 4.5 0 1 1-4.5-4.5" /><path d="M14 3c.5 3 2.5 5 6 5" /></>
        : <path d="M15 21v-8h3l.5-4H15V7c0-1 .5-1.5 1.5-1.5H19V2h-3c-3 0-5 2-5 5v2H8v4h3v8" />}
  </svg>;
}

function useCatalog<T>(path: string) {
  const [items, setItems] = useState<T[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    const controller = new AbortController();
    fetch(path, { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error("No se pudo cargar el catálogo");
      const data: unknown = await response.json();
      if (!Array.isArray(data)) throw new Error("Respuesta inesperada");
      setItems(data as T[]);
      setState("ready");
    }).catch(() => { if (!controller.signal.aborted) setState("error"); });
    return () => controller.abort();
  }, [path]);
  return { items, state };
}

export default function Landing({ onBook }: Props) {
  const landing = useRef<HTMLElement>(null);
  const [clientToken, setClientToken] = useState(() => localStorage.getItem("client_token") ?? "");
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [registerName, setRegisterName] = useState("");
  const [registerEmail, setRegisterEmail] = useState("");
  const [registerPhone, setRegisterPhone] = useState("");
  const [registerPassword, setRegisterPassword] = useState("");
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const registerEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(registerEmail.trim());
  const registerPhoneValid = /^\+?[0-9 ()-]{7,30}$/.test(registerPhone.trim()) && /\d/.test(registerPhone);
  const passwordRules = [
    { label: "Mínimo 8 caracteres", valid: registerPassword.length >= 8 },
    { label: "Al menos una letra mayúscula", valid: /[A-Z]/.test(registerPassword) },
    { label: "Al menos un número", valid: /\d/.test(registerPassword) },
  ];
  const registerPasswordValid = passwordRules.every((rule) => rule.valid);
  const services = useCatalog<Service>("/api/services");
  const professionals = useCatalog<Professional>("/api/professionals");
  const address = import.meta.env.VITE_BRANCH_ADDRESS?.trim();
  const whatsapp = import.meta.env.VITE_WHATSAPP_NUMBER?.replace(/\D/g, "");
  const whatsappLink = `https://wa.me/${whatsapp || "0000000000"}?text=${encodeURIComponent("Hola, quiero reservar una cita.")}`;
  const phoneDisplay = import.meta.env.VITE_PHONE_DISPLAY?.trim() || (whatsapp ? formatPhone(whatsapp) : "+00 000 000 0000 · demostración");
  const mapQuery = import.meta.env.VITE_MAP_QUERY?.trim() || "Caracas, Venezuela";
  const instagram = import.meta.env.VITE_INSTAGRAM_URL?.trim();
  const tiktok = import.meta.env.VITE_TIKTOK_URL?.trim();
  const facebook = import.meta.env.VITE_FACEBOOK_URL?.trim();
  const socialLinks = [
    { name: "Instagram" as const, url: instagram },
    { name: "TikTok" as const, url: tiktok },
    { name: "Facebook" as const, url: facebook },
  ];

  useEffect(() => {
    if (!loginOpen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape" && !loginLoading) setLoginOpen(false); };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [loginOpen, loginLoading]);

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loginLoading) return;
    setLoginError("");
    setLoginLoading(true);
    try {
      const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }) });
      const result: { token?: string; error?: string } = await response.json();
      if (!response.ok || !result.token) throw new Error(result.error || "No pudimos iniciar sesión.");
      const profileResponse = await fetch("/api/auth/me", { headers: { Authorization: `Bearer ${result.token}` } });
      const profile: { user?: { rol?: string } } = await profileResponse.json();
      if (!profileResponse.ok || !profile.user?.rol) throw new Error("No pudimos verificar tu cuenta. Inténtalo de nuevo.");
      if (["admin", "recepcion", "profesional"].includes(profile.user.rol)) {
        localStorage.removeItem("client_token");
        sessionStorage.setItem("staff_token", result.token);
        sessionStorage.setItem("staff_login_notice", "Sesión iniciada. Te llevamos al Panel de Administración.");
        window.location.assign("/admin");
        return;
      }
      if (profile.user.rol !== "cliente") throw new Error("No pudimos identificar el destino de tu cuenta.");
      localStorage.setItem("client_token", result.token);
      setClientToken(result.token);
      window.location.assign("/client-portal");
    } catch (reason) {
      setLoginError(reason instanceof Error ? reason.message : "No pudimos iniciar sesión.");
    } finally { setLoginLoading(false); }
  }

  async function submitRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loginLoading || !registerName.trim() || !registerEmailValid || !registerPhoneValid || !registerPasswordValid || !privacyAccepted) return;
    setLoginError("");
    setLoginLoading(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: registerName.trim(), email: registerEmail.trim(), telefono: registerPhone.trim(), password: registerPassword, consentimiento_datos: true }),
      });
      const result: { token?: string; error?: string } | null = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || (response.status >= 500 ? "Error interno del servidor" : "No se pudo completar el registro"));
      if (!result?.token) throw new Error("Tu cuenta se creó, pero no se pudo iniciar sesión. Entra con tu correo y contraseña.");
      localStorage.setItem("client_token", result.token);
      setClientToken(result.token);
      setLoginOpen(false);
      sessionStorage.setItem("client_welcome_notice", "¡Bienvenido a Barbería Premium! Tu cuenta está lista.");
      window.location.assign("/client-portal");
    } catch (reason) {
      setLoginError(reason instanceof Error ? reason.message : "Error interno del servidor");
    } finally { setLoginLoading(false); }
  }

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let cleanup = () => {};
    const setup = () => {
      cleanup();
      cleanup = () => {};
      if (motion.matches || !landing.current) {
        console.info("Movimiento reducido activo: GSAP y Lenis desactivados");
        return;
      }
      const lenis = new Lenis({ lerp: 0.055, smoothWheel: true, anchors: true });
      lenis.on("scroll", ScrollTrigger.update);
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      const context = gsap.context(() => {
        gsap.fromTo("[data-hero-word]", { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.9, delay: 0.15, stagger: 0.12, ease: "power3.out" });
        gsap.fromTo("[data-parallax-image]", { yPercent: 0, scale: 1.15 }, {
          yPercent: -15, scale: 1.15, ease: "none",
          scrollTrigger: { trigger: "#inicio", start: "top top", end: "bottom top", scrub: true },
        });
        const strokes = landing.current?.querySelectorAll<SVGGeometryElement>("[data-draw-icon] path, [data-draw-icon] circle");
        strokes?.forEach((stroke) => {
          const length = stroke.getTotalLength();
          gsap.fromTo(stroke, { strokeDasharray: length, strokeDashoffset: length }, {
            strokeDashoffset: 0, duration: 0.8, ease: "power2.out",
            scrollTrigger: { trigger: stroke.closest("article"), start: "top 80%", once: true },
          });
        });
      }, landing);
      const magneticListeners: Array<() => void> = [];
      if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
        landing.current.querySelectorAll<HTMLElement>("[data-magnetic]").forEach((button) => {
          const moveX = gsap.quickTo(button, "x", { duration: 0.25, ease: "power3.out" });
          const moveY = gsap.quickTo(button, "y", { duration: 0.25, ease: "power3.out" });
          const move = (event: PointerEvent) => {
            const rect = button.getBoundingClientRect();
            const deltaX = event.clientX - rect.left - rect.width / 2;
            const deltaY = event.clientY - rect.top - rect.height / 2;
            if (Math.hypot(deltaX, deltaY) > Math.max(rect.width, rect.height) / 2 + 80) { moveX(0); moveY(0); return; }
            moveX(deltaX * 0.16);
            moveY(deltaY * 0.16);
          };
          document.addEventListener("pointermove", move);
          magneticListeners.push(() => { document.removeEventListener("pointermove", move); gsap.killTweensOf(button); button.style.transform = ""; });
        });
      }
      ScrollTrigger.refresh();
      console.log("GSAP y Lenis inicializados");
      cleanup = () => { magneticListeners.forEach((remove) => remove()); context.revert(); gsap.ticker.remove(tick); lenis.off("scroll", ScrollTrigger.update); lenis.destroy(); };
    };
    setup();
    motion.addEventListener("change", setup);
    return () => { motion.removeEventListener("change", setup); cleanup(); };
  }, []);

  return <main ref={landing} className="landing-motion min-h-screen overflow-x-hidden bg-carbon font-sans text-cream">
    <CustomCursor />
    <nav className="sticky top-0 z-30 border-b border-gold/20 bg-carbon/95 backdrop-blur-sm" aria-label="Navegación principal">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <a href="#inicio" className="min-w-0 truncate font-display text-2xl tracking-widest text-gold sm:text-3xl">BARBERÍA PREMIUM</a>
        <div className="hidden flex-nowrap items-center gap-8 whitespace-nowrap text-xs font-bold uppercase tracking-widest text-cream/80 lg:flex"><a className="hover:text-gold" href="#experiencia">Experiencia</a><a className="hover:text-gold" href="#servicios">Servicios</a><a className="hover:text-gold" href="#equipo">Equipo</a><a className="hover:text-gold" href="#galeria">Galería</a></div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-4">
          {clientToken ? <a href="/client-portal" className="rounded-[4px] px-2 py-2 text-center text-xs font-bold uppercase tracking-wider text-gold hover:text-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold sm:px-3">Mi Cuenta</a> : <button type="button" onClick={() => { setLoginError(""); setLoginOpen(true); }} className="rounded-[4px] px-2 py-2 text-center text-xs font-bold uppercase tracking-wider text-gold hover:text-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold sm:px-3">Iniciar Sesión</button>}
          <button type="button" onClick={onBook} className="shrink-0 rounded-[4px] border border-gold px-3 py-2 text-xs font-bold uppercase tracking-wider text-gold hover:bg-gold hover:text-carbon focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:px-5">Reservar</button>
        </div>
      </div>
    </nav>

    {loginOpen && <div className="login-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-carbon/85 px-4 py-8 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget && !loginLoading) setLoginOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="client-login-title" data-lenis-prevent className="login-dialog my-auto max-h-[90vh] max-h-[90dvh] w-full max-w-md touch-pan-y overflow-y-auto overscroll-contain rounded-[6px] border border-gold/40 bg-[#211D1A] shadow-[0_28px_90px_rgba(0,0,0,0.65)]">
        <div className="h-1 bg-gold" />
        <div className="p-7 sm:p-10">
          <div className="flex items-start justify-between gap-4"><div><p className={eyebrow}>{authMode === "login" ? "Bienvenido de nuevo" : "Tu experiencia comienza aquí"}</p><h2 id="client-login-title" className="mt-3 font-display text-5xl leading-none text-cream sm:text-6xl">{authMode === "login" ? "INICIAR SESIÓN" : "CREAR CUENTA"}</h2></div><button type="button" onClick={() => setLoginOpen(false)} disabled={loginLoading} aria-label="Cerrar ventana" className="rounded-[4px] px-2 text-2xl text-gold hover:text-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold">×</button></div>
          <p className="mt-4 text-sm leading-relaxed text-cream/65">{authMode === "login" ? "Tu espacio para volver a vivir la experiencia." : "Reserva con facilidad y guarda tus citas en un solo lugar."}</p>
          <div key={authMode} className="auth-form-enter">
          {authMode === "login" ? <form onSubmit={submitLogin} className="mt-8 space-y-5">
            <div><label htmlFor="client-login-email" className="mb-2 block text-xs font-bold uppercase tracking-widest text-gold">Email</label><input id="client-login-email" type="email" autoComplete="email" required maxLength={160} autoFocus value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} className="login-input w-full rounded-[4px] border border-cream/20 bg-carbon px-4 py-3.5 text-cream placeholder:text-cream/35 focus:outline-none" placeholder="tu@email.com" /></div>
            <div><label htmlFor="client-login-password" className="mb-2 block text-xs font-bold uppercase tracking-widest text-gold">Contraseña</label><div className="relative"><input id="client-login-password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} className="login-input w-full rounded-[4px] border border-cream/20 bg-carbon px-4 py-3.5 pr-12 text-cream placeholder:text-cream/35 focus:outline-none" placeholder="Tu contraseña" /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={showPassword} className="absolute inset-y-0 right-2 flex w-10 items-center justify-center rounded-[4px] text-gold hover:text-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{showPassword && <path d="M3 21 21 3" />}</svg></button></div><a href="#recuperar" onClick={(event) => event.preventDefault()} title="Recuperación de contraseña próximamente" className="mt-2 inline-block text-xs font-bold text-gold/80 underline-offset-4 hover:underline">¿Olvidaste tu contraseña? <span className="text-cream/45">Próximamente</span></a></div>
            {loginError && <p role="alert" className="rounded-[4px] border-l-2 border-[#C1292E] bg-[#C1292E]/10 px-3 py-2 text-sm text-cream">{loginError}</p>}
            <button type="submit" disabled={loginLoading} className={`${primary} flex w-full items-center justify-center gap-3 disabled:cursor-wait disabled:opacity-60`}>{loginLoading ? <><span className="login-spinner h-5 w-5 rounded-full border-2 border-carbon/30 border-t-carbon" aria-hidden="true" />Verificando...</> : "Entrar a mi cuenta"}</button>
          </form> : <form onSubmit={submitRegistration} className="mt-8 space-y-4">
            <div><label htmlFor="register-name" className="mb-2 block text-xs font-bold uppercase tracking-widest text-gold">Nombre completo</label><input id="register-name" required maxLength={120} autoComplete="name" autoFocus value={registerName} onChange={(event) => setRegisterName(event.target.value)} className="login-input w-full rounded-[4px] border border-cream/20 bg-carbon px-4 py-3 text-cream focus:outline-none" /></div>
            <div><label htmlFor="register-email" className="mb-2 block text-xs font-bold uppercase tracking-widest text-gold">Email</label><input id="register-email" required type="email" maxLength={160} autoComplete="email" value={registerEmail} onFocus={() => setEmailTouched(true)} onChange={(event) => setRegisterEmail(event.target.value)} aria-invalid={emailTouched && !registerEmailValid} className={`login-input w-full rounded-[4px] border bg-carbon px-4 py-3 text-cream focus:outline-none ${!emailTouched ? "border-cream/20" : registerEmailValid ? "register-valid border-emerald-500" : "register-invalid border-[#C1292E]"}`} /></div>
            <div><label htmlFor="register-phone" className="mb-2 block text-xs font-bold uppercase tracking-widest text-gold">Teléfono</label><input id="register-phone" required type="tel" maxLength={30} autoComplete="tel" value={registerPhone} onFocus={() => setPhoneTouched(true)} onChange={(event) => setRegisterPhone(event.target.value)} aria-invalid={phoneTouched && !registerPhoneValid} className={`login-input w-full rounded-[4px] border bg-carbon px-4 py-3 text-cream focus:outline-none ${!phoneTouched ? "border-cream/20" : registerPhoneValid ? "register-valid border-emerald-500" : "register-invalid border-[#C1292E]"}`} /></div>
            <div><label htmlFor="register-password" className="mb-2 block text-xs font-bold uppercase tracking-widest text-gold">Contraseña</label><div className="relative"><input id="register-password" required type={showPassword ? "text" : "password"} minLength={8} autoComplete="new-password" value={registerPassword} onFocus={() => setPasswordTouched(true)} onChange={(event) => setRegisterPassword(event.target.value)} aria-invalid={passwordTouched && !registerPasswordValid} className={`login-input w-full rounded-[4px] border bg-carbon px-4 py-3 pr-12 text-cream focus:outline-none ${!passwordTouched ? "border-cream/20" : registerPasswordValid ? "register-valid border-emerald-500" : "register-invalid border-[#C1292E]"}`} /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={showPassword} className="absolute inset-y-0 right-2 flex w-10 items-center justify-center text-gold hover:text-cream"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{showPassword && <path d="M3 21 21 3" />}</svg></button></div><ul className="mt-3 space-y-1.5" aria-label="Requisitos de contraseña">{passwordRules.map((rule) => <li key={rule.label} className={`flex items-center gap-2 text-xs ${rule.valid ? "text-emerald-300" : "text-cream/55"}`}><span aria-hidden="true" className={`inline-flex h-4 w-4 items-center justify-center rounded-full border ${rule.valid ? "border-emerald-400" : "border-cream/40"}`}>{rule.valid ? "✓" : ""}</span>{rule.label}</li>)}</ul></div>
            <label className="flex items-start gap-3 pt-1 text-sm leading-relaxed text-cream/75"><input required type="checkbox" checked={privacyAccepted} onChange={(event) => setPrivacyAccepted(event.target.checked)} className="mt-1 accent-gold" /><span>Acepto la política de privacidad y el tratamiento de mis datos.</span></label>
            {loginError && <p role="alert" className="rounded-[4px] border-l-2 border-[#C1292E] bg-[#C1292E]/10 px-3 py-2 text-sm text-cream">{loginError}</p>}
            <button type="submit" disabled={loginLoading || !registerName.trim() || !registerEmailValid || !registerPhoneValid || !registerPasswordValid || !privacyAccepted} className={`${primary} flex w-full items-center justify-center gap-3 disabled:cursor-not-allowed disabled:opacity-60`}>{loginLoading ? <><span className="login-spinner h-5 w-5 rounded-full border-2 border-carbon/30 border-t-carbon" aria-hidden="true" />Creando cuenta...</> : "Registrarme"}</button>
          </form>}
          <p className="mt-6 border-t border-gold/20 pt-5 text-center text-sm text-cream/65">{authMode === "login" ? "¿Aún no tienes cuenta?" : "¿Ya tienes cuenta?"} <button type="button" disabled={loginLoading} onClick={() => { setAuthMode(authMode === "login" ? "register" : "login"); setLoginError(""); setShowPassword(false); }} className="ml-1 font-bold text-gold hover:text-cream disabled:opacity-50">{authMode === "login" ? "Crear Cuenta" : "Iniciar Sesión"}</button></p>
          </div>
        </div>
      </section>
    </div>}

    <section id="inicio" className="relative isolate flex min-h-[calc(100svh-65px)] items-center overflow-hidden px-4 py-20 sm:px-6 lg:px-8" aria-labelledby="hero-title">
      <img data-parallax-image src={photos.hero} alt="Barbero realizando un servicio de precisión" className="absolute inset-0 -z-20 h-full w-full max-w-full object-cover grayscale" fetchPriority="high" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-carbon via-carbon/90 to-carbon/45" />
      <div className="mx-auto w-full max-w-4xl text-center">
        <p className={eyebrow}>Un ritual. Un estilo. Tu momento.</p>
        <h1 id="hero-title" className="mx-auto mt-5 max-w-4xl break-words font-display text-[clamp(3.5rem,9vw,8rem)] leading-[0.9] tracking-wide text-cream">{heroWords.map((word, index) => <span key={word} className={`inline-block overflow-hidden align-bottom ${index >= 3 ? "text-gold" : ""}`}><span data-hero-word className="inline-block">{word}</span></span>).reduce<ReactNode[]>((result, word, index) => index ? [...result, " ", word] : [word], [])}</h1>
        <p className="mx-auto mt-8 max-w-xl text-base leading-relaxed text-cream sm:text-xl">Cortes precisos, atención memorable y un espacio hecho para disfrutar cada visita.</p>
        <div className="mt-9 flex flex-wrap items-center justify-center gap-5"><button data-magnetic type="button" onClick={onBook} className={primary}>Reservar Cita</button><a href="#experiencia" className="border-b border-gold pb-1 text-sm font-bold uppercase tracking-wider text-cream hover:text-gold">Descubre la experiencia</a></div>
      </div>
      <span className="absolute bottom-6 right-5 text-xs uppercase tracking-widest text-cream/75 sm:right-8">Caracas · Venezuela</span>
    </section>

    <section id="experiencia" className={section} aria-labelledby="experience-title">
      <div className="max-w-2xl"><p className={eyebrow}>Más que un corte</p><h2 id="experience-title" className={`${heading} mt-4`}>LA EXPERIENCIA</h2><p className="mt-5 text-lg leading-relaxed text-cream/75">La diferencia está en los detalles: oficio, ambiente y un cuidado que se siente desde que entras.</p></div>
      <div className="mt-12 grid gap-4 md:grid-cols-3">{pillars.map((pillar) => <article key={pillar.number} className="experience-card border-t-2 border-gold bg-[#2A2A2A] p-7 sm:p-9"><div className="flex items-start justify-between text-gold"><span data-draw-icon>{pillar.icon}</span><span className="font-display text-3xl">{pillar.number}</span></div><h3 className="mt-9 font-display text-4xl leading-none">{pillar.title}</h3><p className="mt-4 leading-relaxed text-cream/75">{pillar.description}</p></article>)}</div>
    </section>

    <section id="servicios" className="bg-[#211D1A]" aria-labelledby="services-title"><div className={section}>
      <div className="flex flex-wrap items-end justify-between gap-6"><div><p className={eyebrow}>Hecho a tu medida</p><h2 id="services-title" className={`${heading} mt-4`}>NUESTROS SERVICIOS</h2></div><p className="max-w-md leading-relaxed text-cream/75">Elige tu ritual. Cada servicio tiene tiempo para trabajar bien los detalles.</p></div>
      {services.state === "loading" ? <p role="status" className="mt-10 text-cream/75">Cargando servicios…</p> : services.state === "error" ? <p role="alert" className="mt-10 text-cream/75">No pudimos cargar los servicios en este momento.</p> : services.items.length === 0 ? <p className="mt-10 text-cream/75">Aún no hay servicios disponibles.</p> : <div className="mt-11 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{services.items.map((service, index) => <article key={service.id} className="flex min-h-64 flex-col border-t-[3px] border-gold bg-[#2A2A2A] p-7"><span className="font-display text-3xl text-gold">{String(index + 1).padStart(2, "0")}</span><h3 className="mt-6 font-display text-4xl leading-none">{service.nombre}</h3><p className="mt-3 text-sm uppercase tracking-widest text-cream/65">{service.duracion_min} minutos</p><div className="mt-auto flex items-end justify-between gap-3 border-t border-cream/15 pt-6"><strong className="text-xl text-gold">{currency.format(Number(service.precio_base))}</strong><button type="button" onClick={onBook} className="text-sm font-bold uppercase tracking-wider text-cream hover:text-gold">Reservar →</button></div></article>)}</div>}
    </div></section>

    <section id="equipo" className={section} aria-labelledby="team-title"><p className={eyebrow}>Manos expertas</p><h2 id="team-title" className={`${heading} mt-4`}>CONOCE AL EQUIPO</h2><p className="mt-5 max-w-2xl text-cream/75">Profesionales que entienden que un buen corte empieza escuchando. Fotografías referenciales del oficio.</p>
      {professionals.state === "loading" ? <p role="status" className="mt-10 text-cream/75">Cargando equipo…</p> : professionals.state === "error" ? <p role="alert" className="mt-10 text-cream/75">No pudimos cargar el equipo en este momento.</p> : professionals.items.length === 0 ? <p className="mt-10 text-cream/75">Pronto conocerás a nuestro equipo.</p> : <div className="mt-11 grid gap-6 sm:grid-cols-2">{professionals.items.map((person, index) => <article key={person.id} className="group overflow-hidden bg-[#2A2A2A]"><div className="aspect-[4/3] overflow-hidden"><img src={photos.team[index % photos.team.length]} alt="Barbero trabajando; fotografía referencial" loading="lazy" className="h-full w-full object-cover grayscale sepia-[.25]" /></div><div className="border-t border-gold/40 p-6"><p className="text-xs uppercase tracking-widest text-gold">Profesional · Corte y estilo</p><h3 className="mt-2 font-display text-4xl">{person.nombre}</h3><p className="mt-2 text-sm leading-relaxed text-cream/70">{person.bio || "Atención personalizada en cada detalle."}</p></div></article>)}</div>}
    </section>

    <section id="galeria" className="bg-[#211D1A]" aria-labelledby="gallery-title"><div className={section}><div className="flex flex-wrap items-end justify-between gap-6"><div><p className={eyebrow}>Detalles que hablan</p><h2 id="gallery-title" className={`${heading} mt-4`}>GALERÍA / PORTAFOLIO</h2></div><p className="text-sm text-cream/65">Imágenes editoriales de referencia.</p></div><div className="mt-11 grid auto-rows-[220px] grid-cols-2 gap-3 sm:auto-rows-[300px] lg:grid-cols-4">{photos.gallery.map((item, index) => <figure key={item.src} className={`gallery-card relative overflow-hidden bg-[#2A2A2A] ${item.wide ? "col-span-2" : "col-span-1"}`}><img src={item.src} alt={item.alt} loading="lazy" className="gallery-image h-full w-full object-cover grayscale sepia-[.25]" /><div className="gallery-overlay absolute inset-0 bg-gradient-to-t from-carbon via-carbon/75 to-transparent opacity-0" /><figcaption className="gallery-caption absolute bottom-4 left-4 right-4 text-cream opacity-0"><span className="block text-xs font-bold uppercase tracking-widest text-gold">Imagen referencial · {professionals.items[index % professionals.items.length]?.nombre ?? "Barbería Premium"}</span><span className="mt-2 block font-display text-2xl sm:text-3xl">{item.alt}</span></figcaption></figure>)}</div></div></section>

    <section id="testimonios" className="bg-cream text-[#1F1A17]" aria-labelledby="reviews-title"><div className={section}><p className="text-xs font-bold uppercase tracking-[0.3em] text-whiskey">La voz de la experiencia</p><h2 id="reviews-title" className={`${heading} mt-4`}>LO QUE SE SIENTE</h2><p className="mt-4 text-sm text-[#1F1A17]/75">Reseñas de muestra para visualizar esta sección.</p><div className="mt-11 grid gap-4 md:grid-cols-3">{sampleReviews.map((review, index) => <blockquote key={review} className="flex flex-col border-t-2 border-whiskey bg-[#EBE4D8] p-6 sm:p-8"><span aria-label="Cinco estrellas" className="text-2xl tracking-[0.18em] text-whiskey">★★★★★</span><p className="mt-6 text-lg leading-relaxed">“{review}”</p><footer className="mt-auto pt-8 text-xs font-bold uppercase tracking-widest text-[#1F1A17]/75">Cliente de muestra {index + 1}</footer></blockquote>)}</div></div></section>

    <section id="antes-de-tu-visita" className="bg-carbon" aria-labelledby="visit-policy-title"><div className={section}>
      <p className={eyebrow}>Detalles para disfrutar tu experiencia</p>
      <h2 id="visit-policy-title" className={`${heading} mt-4`}>ANTES DE TU VISITA</h2>
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        <article className="border-t-2 border-gold bg-[#2A2A2A] p-6"><h3 className="font-display text-3xl text-gold">CANCELACIONES</h3><p className="mt-3 leading-relaxed text-cream/80">Si cambian tus planes, cancela con al menos 2 horas de anticipación.</p></article>
        <article className="border-t-2 border-gold bg-[#2A2A2A] p-6"><h3 className="font-display text-3xl text-gold">PUNTUALIDAD</h3><p className="mt-3 leading-relaxed text-cream/80">Tienes 10 minutos de cortesía después de la hora de tu cita.</p></article>
        <article className="border-t-2 border-gold bg-[#2A2A2A] p-6"><h3 className="font-display text-3xl text-gold">BEBIDA DE CORTESÍA</h3><p className="mt-3 leading-relaxed text-cream/80">Disfruta una bebida de cortesía durante tu visita.</p></article>
      </div>
    </div></section>

    <section id="visitanos" className="bg-[#211D1A]" aria-labelledby="visit-title"><div className={section}>
      <p className={eyebrow}>Estamos cerca</p><h2 id="visit-title" className={`${heading} mt-4`}>VISÍTANOS</h2>
      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,1fr)] lg:items-stretch">
        <div className="overflow-hidden border border-gold/30 bg-[#2A2A2A]"><iframe title="Mapa de ubicación de referencia de la barbería" src={`https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&output=embed`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="map-frame h-[320px] w-full border-0 sm:h-[420px]" /></div>
        <div className="flex flex-col justify-center border-t-2 border-gold bg-[#2A2A2A] p-7 sm:p-9"><p className="text-xs font-bold uppercase tracking-widest text-gold">Dirección</p><p className="mt-3 text-xl leading-relaxed">{address || "Caracas, Venezuela · ubicación de referencia"}</p><p className="mt-7 text-xs font-bold uppercase tracking-widest text-gold">Teléfono</p><p className="mt-3 text-xl">{phoneDisplay}</p><p className="mt-7 text-xs font-bold uppercase tracking-widest text-gold">Horario</p><p className="mt-3 text-xl">Lunes a sábado · 09:00–18:00</p></div>
      </div>
    </div></section>

    <footer className="bg-carbon" aria-label="Información de la barbería"><div className={`${section} pb-10`}>
      <div className="grid gap-12 border-b border-gold/25 pb-14 md:grid-cols-2 lg:grid-cols-4">
        <div className="lg:col-span-2"><p className="font-display text-5xl leading-none text-gold">BARBERÍA PREMIUM</p><p className="mt-5 max-w-sm leading-relaxed text-cream/70">El oficio de verte bien, en un espacio para disfrutar cada visita.</p><button type="button" onClick={onBook} className={`${primary} mt-7`}>Reservar Cita</button></div>
        <div><h2 className="text-xs font-bold uppercase tracking-widest text-gold">Ubicación y horario</h2><p className="mt-5 leading-relaxed text-cream/80">{address || "Caracas, Venezuela · dirección por confirmar"}</p><p className="mt-3 leading-relaxed text-cream/80">Lunes a sábado<br />09:00 – 18:00</p></div>
        <div><h2 className="text-xs font-bold uppercase tracking-widest text-gold">Conversemos</h2><p className="mt-5 text-cream/80">{phoneDisplay}</p><a className="mt-4 inline-block rounded-[4px] border border-gold px-5 py-3 font-bold text-gold hover:bg-gold hover:text-carbon" href={whatsappLink} target="_blank" rel="noopener noreferrer">WhatsApp {whatsapp ? "↗" : "· Demo"}</a><div className="mt-6 flex gap-5 text-gold">{socialLinks.map(({ name, url }) => url ? <a key={name} href={url} target="_blank" rel="noopener noreferrer" aria-label={name} className="hover:text-cream"><SocialIcon name={name} /></a> : <span key={name} title={`${name} por configurar`} aria-label={`${name} por configurar`} className="text-gold/50"><SocialIcon name={name} /></span>)}</div></div>
      </div><p className="pt-7 text-xs uppercase tracking-wider text-cream/55">© {new Date().getFullYear()} Barbería Premium</p>
    </div></footer>

    <a data-magnetic href={whatsappLink} target="_blank" rel="noopener noreferrer" aria-label={whatsapp ? "Escribir por WhatsApp" : "WhatsApp de demostración; número por configurar"} title={whatsapp ? "Escríbenos por WhatsApp" : "Número de demostración"} className="whatsapp-fab fixed bottom-5 right-5 z-40 flex h-16 w-16 items-center justify-center rounded-full border-2 border-carbon bg-gold text-carbon shadow-lg shadow-black/40 sm:bottom-7 sm:right-7"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.5 11.7a8.5 8.5 0 0 1-12.4 7.5L3 20l1-4.9a8.5 8.5 0 1 1 16.5-3.4Z" /><path d="M8.5 8.2c-.4.3-.6.8-.5 1.5.3 2.2 2.8 4.7 5 5.1.7.1 1.2-.1 1.6-.5l.6-1.1-1.9-.9-.8.7c-1.1-.5-2-1.4-2.5-2.5l.7-.8-.9-1.9-1.3.4Z" /></svg></a>
  </main>;
}
