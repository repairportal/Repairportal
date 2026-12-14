/**
 * Screen quality rules (set by the shop):
 *  - iPhone screens: only Incell (good) and Soft OLED (best). Every other grade is ignored.
 *  - Samsung screens: only OLED (good) and Premium (best). Every other grade is ignored.
 * Other parts and other brands are not filtered.
 */
export type Grade = { keep: boolean; grade: "" | "good" | "best"; label: string };

const SCREEN = /\b(screen|lcd|display|digitizer|oled|incell|in-cell)\b/i;

export function screenGrade(name: string): Grade {
  const n = name.toLowerCase();
  if (!SCREEN.test(n) || /protector|tempered|glass only|adhesive|tool|frame only|flex/.test(n)) return { keep: true, grade: "", label: "" };
  if (/\biphone\b/.test(n)) {
    if (/soft/.test(n) && /oled/.test(n)) return { keep: true, grade: "best", label: "Best · Soft OLED" };
    if (/\bin[\s-]?cell\b/.test(n) && !/hard|soft/.test(n)) return { keep: true, grade: "good", label: "Good · Incell" };
    return { keep: false, grade: "", label: "" };
  }
  if (/\b(samsung|galaxy)\b/.test(n)) {
    if (/\bpremium\b/.test(n)) return { keep: true, grade: "best", label: "Best · Premium" };
    if (/\boled\b/.test(n) && !/soft|hard|incell|in-cell|tft|refurb|service pack|oem/.test(n)) return { keep: true, grade: "good", label: "Good · OLED" };
    return { keep: false, grade: "", label: "" };
  }
  return { keep: true, grade: "", label: "" };
}
