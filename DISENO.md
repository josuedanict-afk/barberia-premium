# DISENO.md — Sistema de Diseño Visual y Motion
# Proyecto: Sistema Web de Barbería Premium

Este archivo define la identidad visual y el sistema de animaciones. Codex debe consultarlo antes de construir cualquier componente de UI.

---

## 1. Paleta de Colores — "Whiskey & Gold"

| Rol | Color | HEX |
| :--- | :--- | :--- |
| Fondo principal | Negro Carbón / Espresso Profundo | `#1A1A1A` / `#1F1A17` |
| Color de marca / acento | Marrón Whiskey | `#8B5A2B` |
| Acento de lujo | Dorado Envejecido | `#C9A96E` |
| Acento de energía | Rojo Intenso | `#C1292E` |
| Texto principal | Blanco Roto / Crema | `#F5F0E8` |
| Texto secundario / UI | Gris Piedra | `#A0A0A0` |
| Superficie de tarjetas (dark) | Gris muy oscuro | `#2A2A2A` |
| Superficie editorial clara | Crema (texto `#1F1A17`) | `#F5F0E8` |

### Reglas de uso del color
- **Rojo (`#C1292E`):** exclusivamente para hovers, badges ("Nuevo", "Oferta") o alertas/cancelaciones. **Nunca** como color dominante.
- **Superficies claras (Crema):** solo en bloques editoriales o modales puntuales, con texto oscuro `#1F1A17` y contraste verificado.
- **Contraste mínimo:** WCAG AA (4.5:1) en texto normal; AAA (7:1) obligatorio en Modo TV y textos críticos.

---

## 2. Tipografía

- **Títulos, logotipo y Modo TV:** *Bebas Neue* u *Oswald* (condensada, mayúsculas, impacto visual).
- **Cuerpo, formularios y navegación:** *Lato* o *Montserrat* (alta legibilidad).
- **Acentos editoriales:** *Playfair Display* para citas, testimonios o detalles del pasaporte de estilo.
  - Playfair Display **nunca** en cuerpos largos.

---

## 3. Componentes de UI

- **Botones:** esquinas `4px–6px` (nunca píldora/circular).
  - Primario: fondo Dorado `#C9A96E` con texto `#1A1A1A`.
  - Secundario: contorno fino Dorado/Crema, se rellena al hover.
  - Destructivo: contorno `#C1292E`.
- **Iconografía:** íconos de línea fina (stroke `1.5px`) en Dorado o Crema. Tijeras, navaja, copa. Sin caricaturas.
- **Fotografía:** editorial, alto contraste, B/N con matices cálidos/sepia, espacio negativo generoso.
- **Estados de interfaz:** estados vacíos, skeleton loaders y mensajes de error diseñados con el mismo rigor que el flujo principal.

### Adaptación por contexto
- **Cliente:** inmersivo, visual, CTA de reserva siempre accesible con el pulgar en móvil.
- **Staff / Admin:** alta densidad de datos, bajo ruido visual, acciones en máximo 2 clics.
- **Modo TV / Sala:** tipografía gigante, alto contraste, legible a 3–5 metros, sin datos sensibles (solo nombre + inicial de apellido, servicio, estado, tiempo estimado).

---

## 4. Sistema de Animaciones (Motion Design)

- **Rendimiento primero:** animar exclusivamente `transform` y `opacity` vía CSS o GSAP.
- **Duraciones:**
  - Micro-interacciones: `100–200ms`
  - Transiciones de vista: `300–500ms`
  - Estados del panel: `150–250ms`
  - Modo TV: `400–800ms` sin dependencia de hover/cursor
- **Accesibilidad:** envolver animaciones en `@media (prefers-reduced-motion: no-preference)`.

### Aplicaciones clave
- **Sitio público:** reveal sutil en Hero, zoom suave (`1.05x`) en Galería, trazado SVG en pilares, scroll fluido.
- **Panel y Modo TV:** pulso dorado al cambiar estado de cita, animación tipo "sello" en check-in, notificaciones toast superiores con auto-cierre (4s), barra de progreso en cierre de caja, transiciones suaves en la cola de TV.

---

## 5. Estructura del Sitio Público (orden de secciones)

1. **Hero inmersivo:** visual/video de fondo optimizado, logotipo Dorado/Crema, CTA "Reservar Cita" + acceso secundario a la experiencia.
2. **Nav sticky:** fondo `#1A1A1A` con transparencia/blur sutil, navegación, botón CTA, acceso a "Mi cuenta" (opcional).
3. **La Experiencia:** bloque editorial + 3 pilares (Corte de Precisión, Bar & Lounge, Productos Premium) con íconos de línea fina.
4. **Servicios:** tarjetas `#2A2A2A` con borde superior Dorado/Rojo, precio, duración y nota de bebida de cortesía.
5. **Equipo:** retratos editoriales B/N, especialidad, enlace a portafolio/agenda prefiltrada.
6. **Galería / Portafolio:** cuadrícula/carrusel interactivo que revela barbero y servicio.
7. **Testimonios:** bloque contrastado en Crema `#F5F0E8` con texto `#1F1A17` y estrellas Doradas.
8. **Footer:** ubicación, horarios, teléfono, redes, deep link de WhatsApp, CTA final.

### Flujo de reserva (<45s)
`Servicio` → `Profesional (o "Cualquiera disponible")` → `Fecha/Hora (slots reales)` → `Datos mínimos (nombre, teléfono, email opcional)` → `Confirmación + enlace/QR de gestión`.
Si la URL trae parámetros preseleccionados (`?servicio=X&barbero=Y`), se omiten esos pasos.