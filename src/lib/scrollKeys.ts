/** Touches qui font défiler la page en natif. */
export const SCROLL_KEYS: ReadonlySet<string> = new Set([
  'ArrowDown',
  'ArrowUp',
  'PageDown',
  'PageUp',
  'Home',
  'End',
  ' ',
]);

/** La touche appartient-elle au contrôle focalisé plutôt qu'au défilement ? */
export function keyBelongsToControl(event: KeyboardEvent) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.matches('input, textarea, select')) return true;
  return event.key === ' ' && Boolean(target.closest('button, summary, [role="button"]'));
}
