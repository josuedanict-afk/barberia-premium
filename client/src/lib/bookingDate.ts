const zone = "America/Caracas";
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
const offsetFormat = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" });
const longDate = new Intl.DateTimeFormat("es-VE", { timeZone: zone, dateStyle: "long" });
const monthName = new Intl.DateTimeFormat("es-VE", { timeZone: zone, year: "numeric", month: "long" });
export const confirmationDate = new Intl.DateTimeFormat("es-VE", { timeZone: zone, dateStyle: "long", timeStyle: "short", hour12: true });

export function caracasToday(now = new Date()) {
  const parts = dayFormat.formatToParts(now);
  return ["year", "month", "day"].map(type => parts.find(part => part.type === type)!.value).join("-");
}

export function startIso(date: string, time: string) {
  const offset = offsetFormat.formatToParts(new Date(date + "T16:00:00Z")).find(part => part.type === "timeZoneName")?.value.slice(3);
  if (!offset) throw new Error("No se pudo determinar la hora de Caracas.");
  return date + "T" + time + ":00" + offset;
}

// Los huecos del servidor ya son horas civiles de Caracas.
export function time12(time: string) {
  const [hour, minutes] = time.split(":");
  return String(Number(hour) % 12 || 12).padStart(2, "0") + ":" + minutes + (Number(hour) < 12 ? " AM" : " PM");
}

export function dateLabel(date: string) {
  return longDate.format(new Date(date + "T16:00:00Z"));
}

export function calendarMonth(month: string) {
  const [year, number] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, number - 1, 1, 16));
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const adjacent = (delta: number) => new Date(Date.UTC(year, number - 1 + delta, 1, 16)).toISOString().slice(0, 7);
  return {
    label: monthName.format(first), previous: adjacent(-1), next: adjacent(1),
    leading: (first.getUTCDay() + 6) % 7,
    days: Array.from({ length }, (_, i) => month + "-" + String(i + 1).padStart(2, "0")),
  };
}
