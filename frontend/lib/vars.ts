/**
 * Values only known at run time (a custom colour, a width in percent) go on the element through the CSSOM: the CSP
 * has no 'unsafe-inline', so a `style="…"` attribute in the server's HTML would be ignored.
 *
 *   <i {...vars({ width: `${pct}%`, "--gc": color })} />
 */
export function vars(values: Record<string, string | undefined>): { ref: (el: HTMLElement | SVGElement | null) => void } {
  return {
    ref: (el) => {
      if (!el) return;
      for (const [name, value] of Object.entries(values)) {
        if (value === undefined) el.style.removeProperty(name);
        else el.style.setProperty(name, value);
      }
    },
  };
}
