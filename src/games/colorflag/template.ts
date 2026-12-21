/**
 * About half of the flag drawings carry only width and height, no viewBox. An
 * inline SVG scaled by CSS then shows just its top-left corner instead of the
 * whole flag, so most areas to colour were out of view. Adds the missing box.
 */
export function withViewBox(template: string): string {
  const root = /<svg\b[^>]*>/i.exec(template)?.[0];
  if (!root || /\bviewBox\s*=/i.test(root)) return template;
  const size = (name: string) => Number(new RegExp(`\\s${name}\\s*=\\s*["']\\s*([\\d.]+)(?:px)?\\s*["']`, "i").exec(root)?.[1]);
  const width = size("width");
  const height = size("height");
  if (!(width > 0 && height > 0)) return template;
  return template.replace(root, root.replace(/<svg\b/i, `<svg viewBox="0 0 ${width} ${height}"`));
}
