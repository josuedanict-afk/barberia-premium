import { motion, type Variants } from "framer-motion";
import { TapButton, useMotionAllowed } from "../components/TapButton";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowDown, ArrowUpRight, Check, Eye, EyeOff, Menu, X } from "lucide-react";
import CustomCursor from "../components/CustomCursor";
import ScrollToTop from "../components/ScrollToTop";
import Logo from "../components/Logo";
import BeforeAfter from "../components/BeforeAfter";
import ThemeToggle from "../components/ThemeToggle";
import { useTheme } from "../lib/useTheme";
import heroPhoto from "../assets/hero-barberia.jpg";

type Service = { id: number; nombre: string; duracion_min: number; precio_base: string; descripcion: string | null };
type Professional = { id: number; nombre: string; bio: string | null; foto_url: string | null; especialidades: string | null };
type Props = { onBook: () => void };

const photo = (id: string, width: number) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=80`;
const photos = {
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

const heading = "font-display text-[clamp(2rem,8vw,2.625rem)] leading-[0.98] tracking-widest text-balance md:text-[clamp(2.625rem,7vw,6.5rem)]";
const sectionLinks = [
  { id: "experiencia", label: "Experiencia" }, { id: "servicios", label: "Servicios" },
  { id: "equipo", label: "Equipo" }, { id: "galeria", label: "Galería" },
];
const eyebrow = "text-xs font-bold uppercase tracking-[0.3em] text-accent";
const section = "mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 md:py-24 lg:px-8 lg:py-32";
const primary = "rounded-[4px] bg-accent-gold px-7 py-3.5 text-sm font-bold uppercase tracking-[0.14em] text-on-gold hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent motion-safe:transition-opacity";
const currency = new Intl.NumberFormat("es-VE", { style: "currency", currency: "USD" });
const address = import.meta.env.VITE_BRANCH_ADDRESS?.trim() || "Barinas, Venezuela";
const whatsapp = import.meta.env.VITE_WHATSAPP_NUMBER?.replace(/\D/g, "") || "584125223360";
const whatsappLink = `https://wa.me/${whatsapp}`;
const internationalPhone = `+${whatsapp}`;
const phoneLink = `tel:${internationalPhone}`;
const phoneDisplay = import.meta.env.VITE_PHONE_DISPLAY?.trim() ||
  internationalPhone.replace(/^\+58(\d{3})(\d{3})(\d{4})$/, "0$1-$2 $3");
const mapQuery = encodeURIComponent(import.meta.env.VITE_MAP_QUERY?.trim() || address);
const mapEmbed = `https://www.google.com/maps?q=${mapQuery}&output=embed`;
const mapLink = `https://www.google.com/maps/search/?api=1&query=${mapQuery}`;
const hours = "Lunes a sábado · 09:00–18:00";
const contactLink = "underline decoration-accent-gold/50 underline-offset-4 hover:text-accent focus-visible:outline-accent";
const socials = [
  { name: "Instagram", host: "instagram.com", profile: import.meta.env.VITE_INSTAGRAM_URL },
  { name: "TikTok", host: "tiktok.com", profile: import.meta.env.VITE_TIKTOK_URL },
  { name: "Facebook", host: "facebook.com", profile: import.meta.env.VITE_FACEBOOK_URL },
] as const;

function socialProfile(value: string | undefined, host: string) {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol === "https:" && !url.username && !url.password && !url.port &&
        [host, `www.${host}`].includes(url.hostname) && url.pathname !== "/") return url.href;
  } catch { /* Una URL inválida usa la página principal de la plataforma. */ }
  return null;
}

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
const entrance = { type: "tween", duration: 0.5, ease: [0.16, 1, 0.3, 1] } as const;
const fadeUp: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: entrance },
};
const cascade: Variants = {
  visible: { transition: { staggerChildren: 0.08 } },
};
const viewport = { once: true, amount: 0.2 };

function EditorialDivider() {
  return <svg aria-hidden="true" viewBox="0 0 112 12" width="112" height="12" className="mx-auto my-12 block text-accent-gold md:my-0">
    <path d="M0 6h48m16 0h48" stroke="currentColor" />
    <path d="m56 1 5 5-5 5-5-5Z" fill="currentColor" />
  </svg>;
}

function SocialIcon({ name }: { name: "Instagram" | "TikTok" | "Facebook" }) {
  return <svg viewBox="0 0 24 24" width="27" height="27" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
    className="motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-[1.15] motion-safe:group-focus-visible:scale-[1.15]">
    {name === "Instagram" ? <><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M17.5 6.5h.01" /></>
      : name === "TikTok" ? <><path d="M14 3v11.5a4.5 4.5 0 1 1-4.5-4.5" /><path d="M14 3c.5 3 2.5 5 6 5" /></>
        : <path d="M15 21v-8h3l.5-4H15V7c0-1 .5-1.5 1.5-1.5H19V2h-3c-3 0-5 2-5 5v2H8v4h3v8" />}
  </svg>;
}

function SocialLinks() {
  return <ul aria-label="Redes sociales" className="flex gap-2.5">
    {socials.map(({ name, host, profile }) => {
      const url = socialProfile(profile, host);
      const label = url ? `Síguenos en ${name}` : `Abrir ${name}`;
      return <li key={name}>
        <a href={url ?? `https://www.${host}/`} target="_blank" rel="noopener noreferrer" aria-label={label}
          className="group relative flex size-11 items-center justify-center rounded-md border border-border text-accent hover:bg-photo-surface hover:text-accent-gold focus-visible:bg-photo-surface focus-visible:text-accent-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          <SocialIcon name={name} />
          <span aria-hidden="true" className="invisible absolute bottom-full left-0 z-30 whitespace-nowrap pb-2 group-hover:visible group-focus-visible:visible">
            <span className="block rounded border border-accent-terracotta bg-[color-mix(in_srgb,var(--accent-terracotta)_12%,var(--card))] px-2.5 py-1.5 text-xs text-foreground shadow-md">{label}</span>
          </span>
        </a>
      </li>;
    })}
  </ul>;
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

function readStaffPanel() {
  if (!localStorage.getItem("staff_token")) return null;
  return localStorage.getItem("staff_panel") === "/barber" ? "/barber" : "/admin";
}

export default function Landing({ onBook }: Props) {
  const { theme, toggleTheme } = useTheme();
  const landing = useRef<HTMLElement>(null);
  const activeLenis = useRef<Lenis | null>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const allowMotion = useMotionAllowed();
  // Con movimiento reducido el contenido se muestra desde el primer renderizado.
  const reveal = allowMotion
    ? { initial: "hidden", whileInView: "visible", viewport }
    : { initial: false as const, animate: "visible" };
  const item = allowMotion ? fadeUp : { visible: { opacity: 1, y: 0, transition: { duration: 0 } } };
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [navScrolled, setNavScrolled] = useState(() => window.scrollY >= 50);
  const [reviewsPaused, setReviewsPaused] = useState(false);
  const [activeSection, setActiveSection] = useState(() => window.location.hash.slice(1));
  const [clientToken, setClientToken] = useState(() => localStorage.getItem("client_token") ?? "");
  const [staffPanel, setStaffPanel] = useState(readStaffPanel);
  useEffect(() => {
    // La landing también refleja el cierre de sesión en otra pestaña.
    const syncStaff = () => setStaffPanel(readStaffPanel());
    window.addEventListener("storage", syncStaff);
    window.addEventListener("pageshow", syncStaff);
    return () => {
      window.removeEventListener("storage", syncStaff);
      window.removeEventListener("pageshow", syncStaff);
    };
  }, []);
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
    { label: "8+ caracteres", valid: registerPassword.length >= 8 },
    { label: "1 mayúscula", valid: /[A-Z]/.test(registerPassword) },
    { label: "1 número", valid: /\d/.test(registerPassword) },
  ];
  const registerPasswordValid = passwordRules.every((rule) => rule.valid);
  const services = useCatalog<Service>("/api/services");
  const professionals = useCatalog<Professional>("/api/professionals");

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
        // El panel necesita encontrar el token antes de validar la sesión al montarse.
        localStorage.removeItem("client_token");
        localStorage.setItem("staff_token", result.token);
        const destination = profile.user.rol === "profesional" ? "/barber" : "/admin";
        localStorage.setItem("staff_panel", destination);
        if (destination === "/admin") sessionStorage.setItem("staff_login_notice", "Sesión iniciada. Te llevamos al Panel de Administración.");
        window.location.assign(destination);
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
    console.log("Colores de acento cargados");
    gsap.registerPlugin(ScrollTrigger);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const compactMotion = window.matchMedia("(max-width: 767px), (pointer: coarse)");
    let cleanup = () => {};
    const setup = () => {
      cleanup();
      cleanup = () => {};
      if (motion.matches || !landing.current) {
        console.info("Movimiento reducido activo: GSAP y Lenis desactivados");
        return;
      }
      const compact = compactMotion.matches;
      const lenis = compact ? null : new Lenis({ autoRaf: false, lerp: 0.12, smoothWheel: true, syncTouch: false, anchors: true });
      activeLenis.current = lenis;
      const tick = (time: number) => lenis?.raf(time * 1000);
      if (lenis) {
        lenis.on("scroll", ScrollTrigger.update);
        gsap.ticker.add(tick);
      }
      const root = landing.current;
      let imageFrame = 0;
      // Las imágenes diferidas también pueden llegar después del primer cálculo de la página.
      const onImageLoad = (event: Event) => {
        if (!(event.target instanceof HTMLImageElement) || imageFrame) return;
        imageFrame = requestAnimationFrame(() => {
          imageFrame = 0;
          lenis?.resize();
          ScrollTrigger.refresh();
        });
      };
      root.addEventListener("load", onImageLoad, true);
      const context = gsap.context(() => {
        gsap.fromTo("[data-hero-word]", { yPercent: compact ? 28 : 110, opacity: 0 }, { yPercent: 0, opacity: 1, force3D: true, duration: compact ? 0.28 : 0.9, delay: compact ? 0 : 0.15, stagger: compact ? 0.06 : 0.12, ease: "power3.out" });
        const strokes = compact ? null : root.querySelectorAll<SVGGeometryElement>("[data-draw-icon] path, [data-draw-icon] circle");
        strokes?.forEach((stroke) => {
          const length = stroke.getTotalLength();
          gsap.fromTo(stroke, { strokeDasharray: length, strokeDashoffset: length }, {
            strokeDashoffset: 0, force3D: true, duration: 0.8, ease: "power2.out",
            scrollTrigger: { trigger: stroke.closest("article"), start: "top 80%", once: true },
          });
        });
      }, landing);
      const magneticListeners: Array<() => void> = [];
      if (!compact && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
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
      lenis?.resize();
      ScrollTrigger.refresh();
      cleanup = () => {
        root.removeEventListener("load", onImageLoad, true);
        cancelAnimationFrame(imageFrame);
        magneticListeners.forEach(remove => remove());
        context.revert();
        if (lenis) {
          gsap.ticker.remove(tick);
          lenis.off("scroll", ScrollTrigger.update);
          lenis.destroy();
        }
        activeLenis.current = null;
      };
    };
    setup();
    motion.addEventListener("change", setup);
    compactMotion.addEventListener("change", setup);
    return () => {
      motion.removeEventListener("change", setup);
      compactMotion.removeEventListener("change", setup);
      cleanup();
    };
  }, []);

  useEffect(() => {
    if (ScrollTrigger.getAll().length && services.state !== "loading" && professionals.state !== "loading") ScrollTrigger.refresh();
  }, [services.state, professionals.state]);

  useEffect(() => {
    // El fondo del navbar responde también al scroll nativo con movimiento reducido.
    const updateNav = () => setNavScrolled(window.scrollY >= 50);
    updateNav();
    window.addEventListener("scroll", updateNav, { passive: true });
    return () => window.removeEventListener("scroll", updateNav);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const dialog = drawer.current;
    dialog?.showModal();
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) setMobileMenuOpen(false); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      desktop.removeEventListener("change", closeOnDesktop);
      dialog?.close();
    };
  }, [mobileMenuOpen]);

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

  const accountLinks = <>
    {staffPanel && <a href={staffPanel} aria-label={staffPanel === "/barber" ? "Panel del barbero" : "Panel de administración"} className="inline-flex min-h-11 items-center rounded px-2 text-xs font-bold text-accent hover:text-foreground focus-visible:outline-accent sm:px-3 lg:min-h-0 lg:py-2">Panel</a>}
    {clientToken ? <a href="/client-portal" className="inline-flex min-h-11 items-center rounded px-2 text-xs font-bold text-accent hover:text-foreground focus-visible:outline-accent sm:px-3 lg:min-h-0 lg:py-2">Mi Cuenta</a>
      : !staffPanel && <button type="button" onClick={() => { setMobileMenuOpen(false); setLoginError(""); setLoginOpen(true); }} className="min-h-11 rounded px-2 text-xs font-bold text-accent hover:text-foreground focus-visible:outline-accent sm:px-3 lg:min-h-0 lg:py-2">Iniciar Sesión</button>}
  </>;
  const navigation = sectionLinks.map(({ id, label }) => (
    <a key={id} href={`#${id}`} aria-current={activeSection === id ? "location" : undefined}
      onClick={() => {
        setActiveSection(id);
        if (!mobileMenuOpen) return;
        drawer.current?.close();
        setMobileMenuOpen(false);
        document.getElementById(id)?.focus({ preventScroll: true });
      }}
      className="group relative flex min-h-11 items-center px-2 py-3 max-lg:border-b max-lg:border-border max-lg:py-5 max-lg:text-base hover:text-accent focus-visible:text-accent aria-[current=location]:text-accent motion-safe:transition-colors motion-safe:duration-300 lg:min-h-0 lg:px-0">
      {label}
      <span aria-hidden="true" className="absolute inset-x-0 bottom-1 hidden h-0.5 origin-center scale-x-0 bg-accent-gold group-hover:scale-x-100 group-focus-visible:scale-x-100 group-aria-[current=location]:scale-x-100 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out lg:block" />
    </a>
  ));
  const reserveButton = <TapButton type="button" onClick={onBook} className="min-h-11 shrink-0 rounded border border-accent-gold bg-accent-gold px-2 py-2 text-xs font-bold uppercase tracking-wider text-on-gold hover:opacity-85 motion-safe:transition-opacity motion-safe:duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-5 lg:min-h-0">Reservar</TapButton>;

  return <main ref={landing} className="landing-motion min-h-screen overflow-x-clip bg-background font-sans text-foreground">
    <CustomCursor />
    <ScrollToTop lenis={activeLenis} />
    <nav className="fixed inset-x-0 top-0 z-30 isolate bg-background" aria-label="Navegación principal">
      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 border-b border-border shadow-md shadow-photo-surface/15 motion-safe:transition-opacity motion-safe:duration-300 ${navScrolled ? "opacity-100" : "opacity-0"}`} />
      <div className="mx-auto grid w-full max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 px-3 py-2 sm:gap-x-3 sm:px-6 lg:grid-cols-[1fr_auto_1fr] lg:gap-x-6 lg:px-8">
        <a href="#inicio" onClick={() => setMobileMenuOpen(false)} className="w-fit min-w-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"><Logo /></a>
        <div className="col-start-2 row-start-1 flex items-center gap-1 lg:hidden">
          {reserveButton}
          <button type="button" aria-expanded={mobileMenuOpen} aria-controls="landing-menu"
            aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"} onClick={() => setMobileMenuOpen(open => !open)}
            className="grid size-11 shrink-0 place-items-center rounded text-accent hover:bg-card focus-visible:outline-accent">
            {mobileMenuOpen ? <X aria-hidden="true" size={21} /> : <Menu aria-hidden="true" size={21} />}
          </button>
        </div>
        <div className="col-start-2 row-start-1 hidden items-center justify-center gap-8 text-xs font-bold uppercase tracking-wider text-muted lg:flex">
          {navigation}
        </div>
        <div className="col-start-3 row-start-1 hidden items-center justify-self-end gap-3 lg:flex">
          {accountLinks}
          {reserveButton}
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </div>
      </div>
    </nav>
    <dialog ref={drawer} id="landing-menu" aria-label="Menú principal" data-lenis-prevent
      onCancel={() => setMobileMenuOpen(false)}
      onClick={event => { if (event.target === event.currentTarget) setMobileMenuOpen(false); }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-transparent text-foreground backdrop:bg-photo-surface/50 backdrop:backdrop-blur-md">
      {mobileMenuOpen && <motion.nav initial={allowMotion ? { x: "100%" } : false} animate={{ x: 0 }}
        transition={allowMotion ? entrance : { duration: 0 }}
        className="ml-auto flex h-full w-[86%] max-w-sm flex-col overflow-y-auto overscroll-contain border-l border-border bg-background px-5 py-3 text-xs font-bold uppercase tracking-wider text-muted shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <Logo />
          <button type="button" aria-label="Cerrar menú" onClick={() => setMobileMenuOpen(false)}
            className="grid size-11 shrink-0 place-items-center text-accent focus-visible:outline-accent"><X aria-hidden="true" /></button>
        </div>
        {navigation}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-8 pb-5 normal-case tracking-normal lg:hidden">
          <div className="flex flex-wrap items-center gap-1">{accountLinks}</div>
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </div>
      </motion.nav>}
    </dialog>

    {loginOpen && <div className="login-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-photo-surface/75 p-2 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget && !loginLoading) setLoginOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="client-login-title" data-lenis-prevent className="login-dialog my-auto max-h-[85vh] max-h-[85dvh] w-full max-w-md touch-pan-y overflow-y-auto overscroll-contain rounded-[6px] border border-border bg-card shadow-2xl shadow-photo-surface/40">
        <div className="h-1 bg-accent-gold" />
        <div className="auth-body p-4 sm:p-7">
          <div className="flex items-start justify-between gap-4"><div><p className={eyebrow}>{authMode === "login" ? "Bienvenido de nuevo" : "Tu experiencia comienza aquí"}</p><h2 id="client-login-title" className="mt-2 font-display text-4xl leading-none text-foreground sm:text-5xl">{authMode === "login" ? "INICIAR SESIÓN" : "CREAR CUENTA"}</h2></div><button type="button" onClick={() => setLoginOpen(false)} disabled={loginLoading} aria-label="Cerrar ventana" className="rounded-[4px] px-2 text-2xl text-accent hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"><X aria-hidden="true" size={22} /></button></div>
          <p className="mt-2 text-sm leading-relaxed text-muted">{authMode === "login" ? "Tu espacio para volver a vivir la experiencia." : "Reserva con facilidad y guarda tus citas en un solo lugar."}</p>
          <div key={authMode} className="auth-form-enter">
          {authMode === "login" ? <form onSubmit={submitLogin} className="mt-4 grid gap-4">
            <div><label htmlFor="client-login-email" className="mb-2 block text-xs font-bold uppercase tracking-widest text-accent">Email</label><input id="client-login-email" type="email" autoComplete="email" required maxLength={160} autoFocus value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} className="login-input w-full rounded-[4px] border border-muted bg-background px-4 py-3.5 text-foreground placeholder:text-muted focus:outline-none" placeholder="tu@email.com" /></div>
            <div><label htmlFor="client-login-password" className="mb-2 block text-xs font-bold uppercase tracking-widest text-accent">Contraseña</label><div className="relative"><input id="client-login-password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} className="login-input w-full rounded-[4px] border border-muted bg-background px-4 py-3.5 pr-12 text-foreground placeholder:text-muted focus:outline-none" placeholder="Tu contraseña" /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={showPassword} className="absolute inset-y-0 right-2 flex w-10 items-center justify-center rounded-[4px] text-accent hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">{showPassword ? <EyeOff aria-hidden="true" size={21} /> : <Eye aria-hidden="true" size={21} />}</button></div><a href="#recuperar" onClick={(event) => event.preventDefault()} title="Recuperación de contraseña próximamente" className="mt-2 inline-block text-xs font-bold text-accent underline-offset-4 hover:underline">¿Olvidaste tu contraseña? <span className="text-muted">Próximamente</span></a></div>
            {loginError && <p role="alert" className="rounded-[4px] border-l-2 border-negative bg-negative/10 px-3 py-2 text-sm text-negative">{loginError}</p>}
            <button type="submit" disabled={loginLoading} className={`${primary} flex w-full items-center justify-center gap-3 disabled:cursor-wait disabled:opacity-60`}>{loginLoading ? <><span className="login-spinner h-5 w-5 rounded-full border-2 border-on-gold/30 border-t-on-gold" aria-hidden="true" />Verificando...</> : "Entrar a mi cuenta"}</button>
          </form> : <form onSubmit={submitRegistration} className="auth-register mt-4 grid gap-3">
            <div><label htmlFor="register-name" className="mb-2 block text-xs font-bold uppercase tracking-widest text-accent">Nombre completo</label><input id="register-name" required maxLength={120} autoComplete="name" autoFocus value={registerName} onChange={(event) => setRegisterName(event.target.value)} className="login-input w-full rounded-[4px] border border-muted bg-background px-4 py-3 text-foreground focus:outline-none" /></div>
            <div><label htmlFor="register-email" className="mb-2 block text-xs font-bold uppercase tracking-widest text-accent">Email</label><input id="register-email" required type="email" maxLength={160} autoComplete="email" value={registerEmail} onFocus={() => setEmailTouched(true)} onChange={(event) => setRegisterEmail(event.target.value)} aria-invalid={emailTouched && !registerEmailValid} className={`login-input w-full rounded-[4px] border bg-background px-4 py-3 text-foreground focus:outline-none ${!emailTouched ? "border-muted" : registerEmailValid ? "register-valid border-positive" : "register-invalid border-negative"}`} /></div>
            <div><label htmlFor="register-phone" className="mb-2 block text-xs font-bold uppercase tracking-widest text-accent">Teléfono</label><input id="register-phone" required type="tel" maxLength={30} autoComplete="tel" value={registerPhone} onFocus={() => setPhoneTouched(true)} onChange={(event) => setRegisterPhone(event.target.value)} aria-invalid={phoneTouched && !registerPhoneValid} className={`login-input w-full rounded-[4px] border bg-background px-4 py-3 text-foreground focus:outline-none ${!phoneTouched ? "border-muted" : registerPhoneValid ? "register-valid border-positive" : "register-invalid border-negative"}`} /></div>
            <div><label htmlFor="register-password" className="mb-2 block text-xs font-bold uppercase tracking-widest text-accent">Contraseña</label><div className="relative"><input id="register-password" required type={showPassword ? "text" : "password"} minLength={8} autoComplete="new-password" value={registerPassword} onFocus={() => setPasswordTouched(true)} onChange={(event) => setRegisterPassword(event.target.value)} aria-invalid={passwordTouched && !registerPasswordValid} className={`login-input w-full rounded-[4px] border bg-background px-4 py-3 pr-12 text-foreground focus:outline-none ${!passwordTouched ? "border-muted" : registerPasswordValid ? "register-valid border-positive" : "register-invalid border-negative"}`} /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={showPassword} className="absolute inset-y-0 right-2 flex w-10 items-center justify-center text-accent hover:text-foreground">{showPassword ? <EyeOff aria-hidden="true" size={21} /> : <Eye aria-hidden="true" size={21} />}</button></div></div>
            <ul className="flex flex-wrap gap-x-3 gap-y-1" aria-label="Requisitos de contraseña">{passwordRules.map((rule) => <li key={rule.label} className={`flex items-center gap-1 text-xs ${rule.valid ? "text-positive" : "text-muted"}`}><span aria-hidden="true" className={`inline-flex h-4 w-4 items-center justify-center rounded-full border ${rule.valid ? "border-positive" : "border-border"}`}>{rule.valid && <Check size={12} />}</span>{rule.label}</li>)}</ul>
            <label className="flex items-start gap-2 text-sm leading-snug text-muted"><input required type="checkbox" checked={privacyAccepted} onChange={(event) => setPrivacyAccepted(event.target.checked)} className="mt-1 accent-accent-gold" /><span>Acepto la política de privacidad y el tratamiento de mis datos.</span></label>
            {loginError && <p role="alert" className="rounded-[4px] border-l-2 border-negative bg-negative/10 px-3 py-2 text-sm text-negative">{loginError}</p>}
            <button type="submit" disabled={loginLoading || !registerName.trim() || !registerEmailValid || !registerPhoneValid || !registerPasswordValid || !privacyAccepted} className={`${primary} flex w-full items-center justify-center gap-3 disabled:cursor-not-allowed disabled:opacity-60`}>{loginLoading ? <><span className="login-spinner h-5 w-5 rounded-full border-2 border-on-gold/30 border-t-on-gold" aria-hidden="true" />Creando cuenta...</> : "Registrarme"}</button>
          </form>}
          <p className="mt-1 text-center text-sm text-muted">{authMode === "login" ? "¿Aún no tienes cuenta?" : "¿Ya tienes cuenta?"} <button type="button" disabled={loginLoading} onClick={() => { setAuthMode(authMode === "login" ? "register" : "login"); setLoginError(""); setShowPassword(false); }} className="min-h-11 font-bold text-accent hover:text-foreground disabled:opacity-50">{authMode === "login" ? "Crear Cuenta" : "Iniciar Sesión"}</button></p>
          </div>
        </div>
      </section>
    </div>}

    <section id="inicio" className="grid w-full items-center gap-y-1 px-4 pb-0 pt-[4.5rem] sm:px-6 md:gap-y-8 md:pb-16 md:pt-24 lg:min-h-[clamp(38rem,55vw,52rem)] lg:grid-cols-12 lg:gap-y-10 lg:p-0" aria-labelledby="hero-title">
      <div className="min-w-0 px-2 text-center sm:px-12 lg:col-span-7 lg:py-24 lg:pl-24 lg:pr-10 lg:text-left xl:pl-32">
        <p className={eyebrow}>Barbería en Barinas</p>
        <h1 id="hero-title" className="mt-3 font-display text-[clamp(2.5rem,9.5vw,3.5rem)] leading-[0.9] text-foreground md:mt-5 md:text-[clamp(3.5rem,8vw,7.5rem)]">
          <span data-hero-word className="block">EL ARTE DE</span>{" "}
          <em data-hero-word className="mt-3 block font-editorial text-[0.72em] leading-[1.12] text-[color:var(--hero-gold)] sm:mt-4">verte bien.</em>
        </h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-muted sm:text-xl md:mt-8 lg:mx-0">Cortes precisos, atención memorable y un espacio hecho para disfrutar cada visita.</p>
        <div className="mt-8 flex flex-col items-center gap-6 lg:mt-6 lg:items-start lg:gap-4">
          <TapButton data-magnetic type="button" onClick={onBook} className={primary}>Reservar Cita</TapButton>
          <a href="#experiencia"
            onClick={event => {
              // En pantallas táctiles y pequeñas, Lenis deja el desplazamiento al navegador.
              if (activeLenis.current || !allowMotion || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              const section = document.getElementById("experiencia");
              if (!section) return;
              event.preventDefault();
              section.focus({ preventScroll: true });
              section.scrollIntoView({ behavior: "smooth" });
            }}
            className="inline-flex min-h-11 items-center gap-2 text-sm text-muted hover:text-accent focus-visible:outline-accent motion-safe:transition-colors">
            Descubre la experiencia <ArrowDown aria-hidden="true" size={16} strokeWidth={1.5} />
          </a>
        </div>
      </div>
      <div className="relative mx-auto h-[clamp(11rem,34svh,16rem)] w-full max-w-xl overflow-hidden md:h-[min(40svh,22rem)] lg:col-span-5 lg:mx-0 lg:h-full lg:max-w-none">
        <img src={heroPhoto} alt="Barbero perfilando la barba de un cliente con tijeras" width={900} height={600} className="hero-photo absolute inset-0 h-full w-full object-cover object-center" fetchPriority="high" decoding="async" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-2/5 bg-gradient-to-b from-background to-transparent md:hidden" />
      </div>
    </section>

    <EditorialDivider />
    <motion.section {...reveal} id="experiencia" data-nav-section tabIndex={-1} className={section} aria-labelledby="experience-title">
      {/* El ancla permanece fija mientras aparece el contenido. */}
      <motion.div variants={item}>
        <div className="grid items-center gap-7 md:grid-cols-2 lg:gap-16">
          <div className="max-w-xl">
            <h2 id="experience-title" className={heading}>LA EXPERIENCIA</h2>
            <span aria-hidden="true" className="mt-3 block h-0.5 w-12 bg-accent-terracotta" />
            <p className="mt-3 max-w-md font-sans leading-relaxed text-muted md:mt-5 md:text-lg">Primero, escuchar. Después, el sonido de la tijera y una toalla tibia. Aquí cada visita tiene su propio ritmo.</p>
          </div>
          <BeforeAfter />
        </div>
        <div className="mt-7 grid gap-4 md:mt-12 md:grid-cols-3">{pillars.map((pillar) => <article key={pillar.number} className="experience-card border-t-2 border-accent-gold bg-card p-4 sm:p-6 md:p-9"><div className="flex items-start justify-between text-accent"><span data-draw-icon className="max-md:[&_svg]:size-8">{pillar.icon}</span><span className="font-display text-2xl md:text-3xl">{pillar.number}</span></div><h3 className="mt-3 font-display text-3xl leading-none md:mt-9 md:text-4xl">{pillar.title}</h3><p className="mt-2 leading-relaxed text-muted md:mt-4">{pillar.description}</p></article>)}</div>
      </motion.div>
    </motion.section>

    <EditorialDivider />
    <section id="servicios" data-nav-section tabIndex={-1} className={section} aria-labelledby="services-title">
      <div className="max-md:pr-4">
        <motion.h2 {...reveal} variants={item} id="services-title" className={heading}>Nuestros <em className="font-editorial text-[0.74em] tracking-normal text-accent">servicios</em></motion.h2>
        <motion.p {...reveal} variants={item} className="mt-5 max-w-xl font-sans leading-relaxed text-muted">Del filo de la navaja al último toque de peine, elige el cuidado que quieres darle a tu estilo.</motion.p>
      </div>
      {services.state === "loading" ? <p role="status" className="mt-10 text-muted">Cargando servicios…</p> : services.state === "error" ? <p role="alert" className="mt-10 text-muted">No pudimos cargar los servicios en este momento.</p> : services.items.length === 0 ? <p className="mt-10 text-muted">Aún no hay servicios disponibles.</p> : (
        <motion.div {...reveal} variants={allowMotion ? cascade : undefined} className="-mx-1 mt-5 grid auto-cols-[calc((100%-0.75rem)/1.5)] auto-rows-fr grid-flow-col gap-3 overflow-x-auto overscroll-x-contain p-1 max-md:snap-x max-md:snap-mandatory max-md:scroll-px-1 md:mx-0 md:mt-11 md:grid-flow-row md:grid-cols-3 md:gap-6 md:overflow-visible md:p-0">{services.items.map(service => (
          <motion.article variants={item} key={service.id} className="service-card relative flex h-full min-w-0 flex-col border border-border border-t-2 border-t-accent-gold bg-card p-3 max-md:snap-start md:min-h-60 md:p-6">
            <p className="text-xs font-bold uppercase tracking-widest text-accent">{service.duracion_min} minutos</p>
            <h3 className="mt-2 font-display text-2xl leading-none [overflow-wrap:anywhere] md:mt-3 md:text-4xl">{service.nombre}</h3>
            {service.descripcion && <p className="mt-2 pb-3 text-sm leading-relaxed text-muted [overflow-wrap:anywhere] md:mt-3 md:pb-4">{service.descripcion}</p>}
            <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border pt-3">
              <strong className="break-words text-xl tabular-nums text-accent">{currency.format(Number(service.precio_base))}</strong>
              <TapButton type="button" onClick={onBook} aria-label={`Reservar ${service.nombre}`}
                className="min-h-11 text-sm font-bold uppercase tracking-wider text-foreground after:absolute after:inset-0 md:min-h-9">Reservar →</TapButton>
            </div>
          </motion.article>
        ))}</motion.div>
      )}
    </section>

    <EditorialDivider />
    <section id="equipo" data-nav-section tabIndex={-1} className={section} aria-labelledby="team-title">
      <motion.h2 {...reveal} variants={item} id="team-title" className={heading}>CONOCE A NUESTRO EQUIPO</motion.h2>
      <motion.p {...reveal} variants={item} className="mt-5 max-w-xl font-sans leading-relaxed text-muted">Cada mano tiene su firma. Conoce a quienes dan forma al corte, al degradado y al perfil de tu barba. Retratos de referencia.</motion.p>
      {professionals.state === "loading" ? <p role="status" className="mt-10 text-muted">Cargando equipo…</p> : professionals.state === "error" ? <p role="alert" className="mt-10 text-muted">No pudimos cargar el equipo en este momento.</p> : professionals.items.length === 0 ? <p className="mt-10 text-muted">Pronto conocerás a nuestro equipo.</p> : (
        <motion.div {...reveal} variants={allowMotion ? cascade : undefined} className="mt-5 grid gap-3 sm:grid-cols-2 md:mt-11 md:gap-5 lg:grid-cols-4">{professionals.items.map((person, index) => (
          <motion.article variants={item} key={person.id} tabIndex={0} className="team-card grid min-w-0 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] grid-rows-[auto_1fr] overflow-hidden rounded border border-accent-gold/25 bg-card focus-visible:outline-accent md:block">
            <div className="contents md:relative md:block md:aspect-[4/5] md:overflow-hidden">
              <img src={person.foto_url || photos.team[index % photos.team.length]} alt={`Retrato referencial de ${person.nombre}`} loading="lazy"
                className="team-image col-start-1 row-span-2 row-start-1 h-28 w-full object-cover grayscale sepia-[.2] sm:h-32 md:h-full" />
              <div className="photo-shade pointer-events-none absolute inset-0 hidden bg-gradient-to-t from-photo-surface via-photo-surface/80 to-transparent md:block" />
              <div className="col-start-2 row-start-2 min-w-0 space-y-2 px-3 pb-3 md:absolute md:inset-x-4 md:bottom-4 md:space-y-3 md:p-0">
              {person.bio && <p className="team-bio hidden bg-card p-2 text-sm leading-relaxed text-foreground md:block">{person.bio}</p>}
              <ul aria-label="Especialidades" className="flex flex-wrap gap-1 md:gap-2">
                {person.especialidades?.split(",").map(tag => tag.trim()).filter(Boolean).map((tag, i) => (
                  <li key={tag} className="specialty-chip max-w-full rounded border border-accent-gold/75 bg-card px-1.5 py-0.5 text-xs font-bold text-accent [overflow-wrap:anywhere] md:px-2 md:py-1"
                    style={{ transitionDelay: `${i * 55}ms` }}>{tag}</li>
                ))}
              </ul>
              {person.bio && <details className="text-xs text-muted md:hidden">
                <summary className="cursor-pointer py-1 font-bold text-accent">Biografía</summary>
                <p className="mt-1 leading-relaxed [overflow-wrap:anywhere]">{person.bio}</p>
              </details>}
              </div>
            </div>
            <h3 className="col-start-2 row-start-1 min-w-0 px-3 pb-1 pt-3 font-display text-xl tracking-wider text-foreground [overflow-wrap:anywhere] md:border-t md:border-accent-gold/40 md:px-5 md:py-5 md:text-3xl">{person.nombre}</h3>
          </motion.article>
        ))}</motion.div>
      )}
    </section>

    <EditorialDivider />
    <motion.section {...reveal} variants={item} id="galeria" data-nav-section tabIndex={-1} aria-labelledby="gallery-title">
      <div className={section}>
        <h2 id="gallery-title" className={heading + " text-accent"}>NUESTRO TRABAJO</h2>
        <p className="mt-4 max-w-xl text-muted">Cortes, texturas y acabados que inspiran nuestro oficio. Fotografías de referencia.</p>
        <div className="mt-5 grid grid-flow-row-dense grid-cols-2 gap-2 md:mt-10 md:gap-3 lg:grid-cols-3">
          {photos.gallery.map(item => (
            <figure key={item.src} data-selected={selectedPhoto === item.src} tabIndex={0} className="gallery-card group relative max-md:focus-visible:[&_.gallery-caption]:opacity-100 aspect-square min-w-0 overflow-hidden rounded bg-card focus-visible:outline-accent md:aspect-[4/5]">
              <img src={item.src} alt={item.alt} loading="lazy" decoding="async" className="gallery-image max-md:motion-safe:transition-transform max-md:motion-safe:duration-200 max-md:motion-safe:group-data-[selected=true]:scale-[1.03] h-full w-full object-cover grayscale sepia-[.2]" />
              <div className="max-md:opacity-0 max-md:group-data-[selected=true]:opacity-100 max-md:motion-safe:transition-opacity max-md:motion-safe:duration-200 photo-shade pointer-events-none absolute inset-0 bg-gradient-to-t from-photo-surface via-photo-surface/55 to-transparent" />
              <button type="button" aria-label={item.title} aria-pressed={selectedPhoto === item.src}
                onClick={() => setSelectedPhoto(current => current === item.src ? null : item.src)}
                className="absolute inset-0 z-10 focus-visible:-outline-offset-2 focus-visible:outline-accent md:hidden" />
              <figcaption className="max-md:opacity-0 max-md:group-data-[selected=true]:opacity-100 max-md:motion-safe:transition-opacity max-md:motion-safe:duration-200 gallery-caption absolute inset-x-2 bottom-2 border-l-2 border-accent-gold bg-card px-2 py-1 font-editorial text-sm italic leading-tight tracking-wide text-foreground [overflow-wrap:anywhere] sm:text-xl md:inset-x-5 md:bottom-5 md:px-3 md:py-2 md:text-3xl">{item.title}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </motion.section>

    <EditorialDivider />
    <motion.section {...reveal} variants={item} id="testimonios" aria-labelledby="reviews-title">
      <div className={section}>
        <h2 id="reviews-title" className={heading}>LO QUE SE SIENTE</h2>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="font-sans text-sm text-muted">Reseñas de muestra para visualizar esta sección.</p>
          <button type="button" onClick={() => setReviewsPaused(paused => !paused)}
            className="min-h-11 rounded-sm border border-border px-3 text-sm font-bold text-foreground hover:bg-card focus-visible:outline-accent motion-reduce:hidden">
            {reviewsPaused ? "Reanudar testimonios" : "Pausar testimonios"}
          </button>
        </div>
        {/* Cada grupo ocupa lo mismo para que el bucle enlace sin saltos. */}
        <div className="reviews-window mt-8 overflow-hidden">
          <div className="reviews-track" data-paused={reviewsPaused}>
            {[false, true].map(duplicate => (
              <div key={String(duplicate)} aria-hidden={duplicate} className={`reviews-group grid gap-4 md:grid-cols-3 ${duplicate ? "hidden motion-safe:grid" : ""}`}>
                {sampleReviews.map((review, index) => (
                  <blockquote key={review} className="flex flex-col border-t-2 border-accent-gold bg-card p-6 sm:p-8">
                    <span role="img" aria-label="Cinco estrellas" className="text-xl tracking-[0.18em] text-accent">★★★★★</span>
                    <p className="mt-5 font-editorial text-xl italic leading-relaxed">“{review}”</p>
                    <footer className="mt-auto pt-7 text-xs font-bold uppercase tracking-widest text-muted">Cliente de muestra {index + 1}</footer>
                  </blockquote>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </motion.section>

    <EditorialDivider />
    <motion.section {...reveal} variants={item} id="antes-de-tu-visita" className="bg-background" aria-labelledby="visit-policy-title"><div className={section}>
      <p className={eyebrow}>Detalles para disfrutar tu experiencia</p>
      <h2 id="visit-policy-title" className={`${heading} mt-4`}>ANTES DE TU VISITA</h2>
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        <article className="border-t-2 border-accent-gold bg-card p-6"><h3 className="font-display text-3xl text-accent">CANCELACIONES</h3><p className="mt-3 leading-relaxed text-muted">Si cambian tus planes, cancela con al menos 2 horas de anticipación.</p></article>
        <article className="border-t-2 border-accent-gold bg-card p-6"><h3 className="font-display text-3xl text-accent">PUNTUALIDAD</h3><p className="mt-3 leading-relaxed text-muted">Tienes 10 minutos de cortesía después de la hora de tu cita.</p></article>
        <article className="border-t-2 border-accent-gold bg-card p-6"><h3 className="font-display text-3xl text-accent">BEBIDA DE CORTESÍA</h3><p className="mt-3 leading-relaxed text-muted">Disfruta una bebida de cortesía durante tu visita.</p></article>
      </div>
    </div></motion.section>

    <EditorialDivider />
    <motion.section {...reveal} variants={item} id="visitanos" aria-labelledby="visit-title" className={section}>
      <h2 id="visit-title" className={heading}>VISÍTANOS</h2>
      <div className="mt-8 grid gap-8 sm:mt-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-center lg:gap-14">
        <div className="overflow-hidden rounded-lg border border-border bg-card shadow-lg shadow-photo-surface/15">
          <iframe title={`Mapa de ${address}`} src={mapEmbed} loading="lazy" referrerPolicy="no-referrer-when-downgrade"
            className="map-frame block h-[300px] w-full border-0 sm:h-[380px]" />
          <a href={mapLink} target="_blank" rel="noopener noreferrer"
            className="flex min-h-12 items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm font-bold text-accent hover:bg-accent-gold/10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:px-5">
            Abrir en Google Maps <ArrowUpRight aria-hidden="true" size={17} strokeWidth={1.5} />
          </a>
        </div>
        <div className="border-t border-accent-gold/60 pt-5 sm:pt-7">
          <p className="font-editorial text-2xl italic leading-snug text-foreground sm:text-3xl">{address}</p>
          <dl className="mt-6 grid gap-5 border-t border-border pt-5 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-bold uppercase tracking-widest text-accent">Horario</dt>
              <dd className="mt-2 leading-relaxed text-muted">{hours}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase tracking-widest text-accent">Teléfono</dt>
              <dd className="mt-2 text-muted"><a href={phoneLink} className={contactLink}>{phoneDisplay}</a></dd>
            </div>
          </dl>
        </div>
      </div>
    </motion.section>

    <EditorialDivider />
    <footer aria-label="Información de la barbería"
      className="bg-background bg-[radial-gradient(ellipse_at_center,color-mix(in_srgb,var(--accent-gold)_13%,transparent),transparent_75%)]">
      <div className="mx-auto w-full max-w-7xl px-4 pb-20 pt-14 sm:px-6 lg:px-8 lg:pb-12 lg:pt-20">
        <div className="grid items-start gap-x-10 gap-y-9 border-b border-border pb-10 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] lg:pb-14">
          <div className="flex flex-col items-start gap-5 sm:col-span-2 lg:col-span-1">
            <Logo />
            <p className="max-w-xs font-editorial text-xl italic leading-relaxed text-foreground">El oficio de verte bien, en un espacio para disfrutar cada visita.</p>
            <TapButton type="button" onClick={onBook} className={primary}>Reservar Cita</TapButton>
          </div>
          <div>
            <h2 className="text-xs font-bold uppercase tracking-widest text-accent">Ubicación y horario</h2>
            <p className="mt-4 text-muted"><a href="#visitanos" className={contactLink}>{address}</a></p>
            <p className="mt-2 leading-relaxed text-muted">{hours}</p>
          </div>
          <div>
            <h2 className="text-xs font-bold uppercase tracking-widest text-accent">Conversemos</h2>
            <div className="mb-4 mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <a href={phoneLink} className={`py-2 text-muted ${contactLink}`}>{phoneDisplay}</a>
              <a href={whatsappLink} target="_blank" rel="noopener noreferrer"
                className={`inline-flex items-center gap-1 py-2 font-bold text-accent ${contactLink}`}>
                WhatsApp <ArrowUpRight aria-hidden="true" size={15} strokeWidth={1.5} />
              </a>
            </div>
            <SocialLinks />
          </div>
        </div>
        <div className="flex flex-wrap justify-between gap-x-6 gap-y-2 pt-6 text-xs tracking-wide text-muted">
          <p>Hecho por Josue Contreras.</p>
          <p>© {new Date().getFullYear()} Josue Contreras. Todos los derechos reservados.</p>
        </div>
      </div>
    </footer>

    <a data-magnetic href={whatsappLink} target="_blank" rel="noopener noreferrer" aria-label="Escribir por WhatsApp"
      className="whatsapp-fab group fixed bottom-5 right-5 z-40 flex size-[3.6rem] md:size-16 items-center justify-center rounded-full border-2 border-on-gold bg-accent-gold text-on-gold shadow-lg shadow-photo-surface/40 sm:bottom-7 sm:right-7">
      <span aria-hidden="true" className="pointer-events-none absolute right-full mr-3 hidden w-max max-w-[calc(100vw-7rem)] rounded bg-card px-3 py-2 text-sm text-foreground shadow-lg group-hover:block group-focus-visible:block">Escríbenos por WhatsApp</span>
      <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20.5 11.7a8.5 8.5 0 0 1-12.4 7.5L3 20l1-4.9a8.5 8.5 0 1 1 16.5-3.4Z" />
        <path d="M8.5 8.2c-.4.3-.6.8-.5 1.5.3 2.2 2.8 4.7 5 5.1.7.1 1.2-.1 1.6-.5l.6-1.1-1.9-.9-.8.7c-1.1-.5-2-1.4-2.5-2.5l.7-.8-.9-1.9-1.3.4Z" />
      </svg>
    </a>
  </main>;
}
