/** Mobile client dossiers are for consultation only; desktop retains the editing tools. */
export function isMobileClientReadOnly(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches
}
