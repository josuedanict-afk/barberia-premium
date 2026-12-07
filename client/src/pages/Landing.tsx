import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import CustomCursor from "../components/CustomCursor";
import ScrollToTop from "../components/ScrollToTop";

type Service = { id: number; nombre: string; duracion_min: number; precio_base: string; descripcion: string | null };
type Professional = { id: number; nombre: string; bio: string | null; foto_url: string | null; especialidades: string | null };
type Props = { onBook: () => void };

const photo = (id: string, width: number) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=80`;
const photos = {
  hero: photo("photo-1503951914875-452162b0f3f1", 1800),
  team: [photo("photo-1605497788044-5a32c7078486", 900), photo("photo-1622287162716-f311baa1a2b8", 900)],
  gallery: [
    { src: photo("photo-1599351431202-1e0f0137899a", 800), alt: "Trabajo de barbería en detalle", title: "Fade premium" },
    { src: photo("photo-1605497788044-5a32c7078486", 800), alt: "Barbero trabajando con tijera", title: "Corte a tijera" },
    { src: photo("photo-1622287162716-f311baa1a2b8", 800), alt: "Barbero atendiendo a un cliente", title: "Corte clásico" },
    { src: photo("photo-1503951914875-452162b0f3f1", 800), alt: "Sesión de barbería", title: "Corte y barba" },
    { src: photo("photo-1621605815971-fbc98d665033", 800), alt: "Detalle del oficio de barbero", title: "Perfilado de barba" },
    { src: photo("photo-1585747860715-2ba37e788b70", 800), alt: "Interior de barbería con sillas y espejos", title: "El sillón de Andrés" },
  ],
};

const heading = "font-display text-[clamp(2.75rem,7vw,6.5rem)] leading-[0.98] tracking-[0.045em] sm:tracking-[0.075em] text-balance";
const sectionLinks = [
  { id: "experiencia", label: "Experiencia" }, { id: "servicios", label: "Servicios" },
  { id: "equipo", label: "Equipo" }, { id: "galeria", label: "Galería" },
];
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
  const activeLenis = useRef<Lenis | null>(null);
  const [activeSection, setActiveSection] = useState(() => window.location.hash.slice(1));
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
      const lenis = new Lenis({ autoRaf: false, lerp: 0.12, smoothWheel: true, syncTouch: false, anchors: true });
      activeLenis.current = lenis;
      lenis.on("scroll", ScrollTrigger.update);
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      const context = gsap.context((ctx) => {
        gsap.fromTo("[data-hero-word]", { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, force3D: true, duration: 0.9, delay: 0.15, stagger: 0.12, ease: "power3.out" });
        gsap.fromTo("[data-parallax-image]", { yPercent: 0, scale: 1.15 }, {
          yPercent: -15, scale: 1.15, force3D: true, ease: "none",
          scrollTrigger: { trigger: "#inicio", start: "top top", end: "bottom top", scrub: true },
        });
        gsap.utils.toArray<HTMLElement>("[data-experience-reveal]", landing.current).forEach(element => {
          gsap.from(element, {
            opacity: 0, y: 22, duration: 0.55, ease: "power2.out", force3D: true,
            clearProps: "transform,opacity", scrollTrigger: { trigger: element, start: "top 92%", once: true },
          });
        });
        const strokes = landing.current?.querySelectorAll<SVGGeometryElement>("[data-draw-icon] path, [data-draw-icon] circle");
        strokes?.forEach((stroke) => {
          const length = stroke.getTotalLength();
          gsap.fromTo(stroke, { strokeDasharray: length, strokeDashoffset: length }, {
            strokeDashoffset: 0, force3D: true, duration: 0.8, ease: "power2.out",
            scrollTrigger: { trigger: stroke.closest("article"), start: "top 80%", once: true },
          });
        });
        const cards = gsap.utils.toArray<HTMLElement>(".gallery-card", landing.current);
        gsap.set(cards, { opacity: 0, y: 50, force3D: true });
        ScrollTrigger.batch(cards, {
          start: "top 95%", once: true, interval: 0.08,
          onEnter: batch => ctx.add(() => {
            gsap.to(batch, { opacity: 1, y: 0, duration: 0.45, stagger: 0.08, ease: "power2.out", force3D: true, clearProps: "opacity,transform" });
          }),
        });
      }, landing);
      const magneticListeners: Array<() => void> = [];
      if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
        landing.current.querySelectorAll<HTMLElement>("[data-magnetic]").forEach((button) => {
          const moveX = gsap.quickTo(button, "x", { duration: 0.25, ease: "power3.out", force3D: true });
          const moveY = gsap.quickTo(button, "y", { duration: 0.25, ease: "power3.out", force3D: true });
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
      cleanup = () => {
        magneticListeners.forEach(remove => remove());
        context.revert();
        gsap.ticker.remove(tick);
        lenis.off("scroll", ScrollTrigger.update);
        activeLenis.current = null;
        lenis.destroy();
      };
    };
    setup();
    motion.addEventListener("change", setup);
    return () => { motion.removeEventListener("change", setup); cleanup(); };
  }, []);

  useEffect(() => {
    if (activeLenis.current && services.state !== "loading" && professionals.state !== "loading") ScrollTrigger.refresh();
  }, [services.state, professionals.state]);

  useEffect(() => {
    const sections = Array.from(landing.current?.querySelectorAll<HTMLElement>("[data-nav-section]") ?? []);
    const visible = new Set<Element>();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      const current = sections.find(section => visible.has(section));
      setActiveSection(current?.id ?? "");
    }, { rootMargin: "-35% 0px -64% 0px" });
    sections.forEach(section => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  return <main ref={landing} className="landing-motion min-h-screen overflow-x-clip bg-carbon font-sans text-cream">
    <CustomCursor />
    <ScrollToTop lenis={activeLenis} />
    <nav className="sticky top-0 z-30 border-b border-gold/20 bg-carbon/95 backdrop-blur-sm" aria-label="Navegación principal">
      <div className="mx-auto grid w-full max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 pt-2 sm:px-6 lg:grid-cols-[1fr_auto_1fr] lg:gap-x-6 lg:px-8 lg:py-2">
        <a href="#inicio" className="min-w-0 truncate font-display text-2xl tracking-widest text-gold sm:text-3xl">BARBERÍA PREMIUM</a>
        <div className="col-span-2 row-start-2 flex items-center justify-between gap-2 text-[0.65rem] font-bold uppercase tracking-wider text-cream/80 sm:justify-center sm:gap-8 sm:text-xs lg:col-span-1 lg:col-start-2 lg:row-start-1">
          {sectionLinks.map(({ id, label }) => (
            <a key={id} href={`#${id}`} aria-current={activeSection === id ? "location" : undefined}
              onClick={() => setActiveSection(id)}
              className="group relative py-3 hover:text-gold focus-visible:text-gold aria-[current=location]:text-gold motion-safe:transition-colors motion-safe:duration-300">
              {label}
              <span aria-hidden="true" className="absolute inset-x-0 bottom-1 h-0.5 origin-center scale-x-0 bg-gold group-hover:scale-x-100 group-focus-visible:scale-x-100 group-aria-[current=location]:scale-x-100 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out" />
            </a>
          ))}
        </div>
        <div className="col-start-2 row-start-1 flex items-center justify-self-end gap-2 sm:gap-4 lg:col-start-3">
          {clientToken ? <a href="/client-portal" className="rounded-[4px] px-2 py-2 text-center text-xs font-bold uppercase tracking-wider text-gold hover:text-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold sm:px-3">Mi Cuenta</a> : <button type="button" onClick={() => { setLoginError(""); setLoginOpen(true); }} className="rounded-[4px] px-2 py-2 text-center text-xs font-bold uppercase tracking-wider text-gold hover:text-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold sm:px-3">Iniciar Sesión</button>}
          <button type="button" onClick={onBook} className="shrink-0 rounded-[4px] border border-gold bg-gold px-3 py-2 text-xs font-bold uppercase tracking-wider text-carbon hover:opacity-85 motion-safe:transition-opacity motion-safe:duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:px-5">Reservar</button>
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

    <section id="experiencia" data-nav-section className={section} aria-labelledby="experience-title">
      <div className="grid items-center gap-7 md:grid-cols-2 lg:gap-16">
        <div data-experience-reveal className="max-w-xl">
          <h2 id="experience-title" className={heading}>LA EXPERIENCIA</h2>
          <p className="mt-5 max-w-md font-sans text-lg leading-relaxed text-cream/80">Primero, escuchar. Después, el sonido de la tijera y una toalla tibia. Aquí cada visita tiene su propio ritmo.</p>
        </div>
        <div data-experience-reveal className="relative aspect-[16/9] overflow-hidden border-b-2 border-gold/70 bg-[#282421]">
          <img src={photo("photo-1585747860715-2ba37e788b70", 960)} alt="Sillones y espejos en el salón de una barbería" loading="lazy" decoding="async"
            className="h-full w-full object-cover grayscale sepia-[.2]" />
        </div>
      </div>
      <div className="mt-12 grid gap-4 md:grid-cols-3">{pillars.map((pillar) => <article key={pillar.number} className="experience-card border-t-2 border-gold bg-[#2A2A2A] p-7 sm:p-9"><div className="flex items-start justify-between text-gold"><span data-draw-icon>{pillar.icon}</span><span className="font-display text-3xl">{pillar.number}</span></div><h3 className="mt-9 font-display text-4xl leading-none">{pillar.title}</h3><p className="mt-4 leading-relaxed text-cream/75">{pillar.description}</p></article>)}</div>
    </section>

    <section id="servicios" data-nav-section className="bg-[#211D1A]" aria-labelledby="services-title"><div className={section}>
      <h2 id="services-title" className={heading}>NUESTROS SERVICIOS</h2>
      <p className="mt-5 max-w-xl font-sans leading-relaxed text-cream/80">Del filo de la navaja al último toque de peine, elige el cuidado que quieres darle a tu estilo.</p>
      {services.state === "loading" ? <p role="status" className="mt-10 text-cream/75">Cargando servicios…</p> : services.state === "error" ? <p role="alert" className="mt-10 text-cream/75">No pudimos cargar los servicios en este momento.</p> : services.items.length === 0 ? <p className="mt-10 text-cream/75">Aún no hay servicios disponibles.</p> : (
        <div className="mt-11 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{services.items.map(service => (
          <article key={service.id} className="service-card relative flex min-h-60 min-w-0 flex-col rounded border border-gold/30 border-t-2 border-t-gold bg-[#2A2A2A] p-6 sm:p-7">
            <p className="text-xs font-bold uppercase tracking-widest text-gold">{service.duracion_min} minutos</p>
            <h3 className="mt-3 font-display text-4xl leading-none">{service.nombre}</h3>
            <div className="service-detail mt-auto grid gap-4 border-cream/15 pt-6">
              {service.descripcion && <p className="service-description text-sm leading-relaxed text-cream/85">{service.descripcion}</p>}
              <div className="service-actions flex items-center justify-between gap-3 border-t border-gold/25 pt-3">
                <strong className="text-xl text-gold">{currency.format(Number(service.precio_base))}</strong>
                <button type="button" onClick={onBook} aria-label={`Reservar ${service.nombre}`}
                  className="text-sm font-bold uppercase tracking-wider text-cream after:absolute after:inset-0">Reservar →</button>
              </div>
            </div>
          </article>
        ))}</div>
      )}
    </div></section>

    <section id="equipo" data-nav-section className={section} aria-labelledby="team-title">
      <h2 id="team-title" className={heading}>CONOCE A NUESTRO EQUIPO</h2>
      <p className="mt-5 max-w-xl font-sans leading-relaxed text-cream/80">Cada mano tiene su firma. Conoce a quienes dan forma al corte, al degradado y al perfil de tu barba. Retratos de referencia.</p>
      {professionals.state === "loading" ? <p role="status" className="mt-10 text-cream/75">Cargando equipo…</p> : professionals.state === "error" ? <p role="alert" className="mt-10 text-cream/75">No pudimos cargar el equipo en este momento.</p> : professionals.items.length === 0 ? <p className="mt-10 text-cream/75">Pronto conocerás a nuestro equipo.</p> : (
        <div className="mt-11 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{professionals.items.map((person, index) => (
          <article key={person.id} tabIndex={0} className="team-card min-w-0 overflow-hidden rounded border border-gold/25 bg-[#2A2A2A] focus-visible:outline-gold">
            <div className="relative aspect-[4/5] overflow-hidden">
              <img src={person.foto_url || photos.team[index % photos.team.length]} alt={`Retrato referencial de ${person.nombre}`} loading="lazy"
                className="team-image h-full w-full object-cover grayscale sepia-[.2]" />
              <div className="photo-shade pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/55 to-transparent" />
              <div className="absolute inset-x-4 bottom-4 space-y-3">
              {person.bio && <p className="team-bio text-sm leading-relaxed text-cream">{person.bio}</p>}
              <ul aria-label="Especialidades" className="flex flex-wrap gap-2">
                {person.especialidades?.split(",").map(tag => tag.trim()).filter(Boolean).map((tag, i) => (
                  <li key={tag} className="specialty-chip rounded border border-gold/75 bg-carbon/95 px-2 py-1 text-xs font-bold text-gold"
                    style={{ transitionDelay: `${i * 55}ms` }}>{tag}</li>
                ))}
              </ul>
              </div>
            </div>
            <h3 className="border-t border-gold/40 px-5 py-5 font-display text-3xl tracking-wider text-cream">{person.nombre}</h3>
          </article>
        ))}</div>
      )}
    </section>

    <section id="galeria" data-nav-section className="bg-[#211D1A]" aria-labelledby="gallery-title">
      <div className={section}>
        <h2 id="gallery-title" className={heading + " text-gold"}>NUESTRO TRABAJO</h2>
        <p className="mt-4 max-w-xl text-cream/75">Cortes, texturas y acabados que inspiran nuestro oficio. Fotografías de referencia.</p>
        <div className="mt-10 grid grid-flow-row-dense grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {photos.gallery.map(item => (
            <figure key={item.src} tabIndex={0} className="gallery-card relative aspect-[4/5] min-w-0 overflow-hidden rounded bg-[#2A2A2A] focus-visible:outline-gold">
              <img src={item.src} alt={item.alt} loading="lazy" decoding="async" className="gallery-image h-full w-full object-cover grayscale sepia-[.2]" />
              <div className="photo-shade pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
              <figcaption className="gallery-caption absolute inset-x-5 bottom-5 border-l-2 border-gold pl-3 font-sans text-2xl font-light leading-tight tracking-wide text-cream sm:text-3xl">{item.title}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>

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
