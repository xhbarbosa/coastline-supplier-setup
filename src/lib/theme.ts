import { useLayoutEffect } from 'react';

/** Two brands, one system: the supplier setup wears Coastline's brand, the reseller console Flxpoint's (index.css).
 *  Set on <html> so portals (tooltips, modals) get the same theme. */
export function useTheme(theme: 'flx' | 'coast') {
  useLayoutEffect(() => {
    document.documentElement.classList.remove('theme-flx', 'theme-coast');
    document.documentElement.classList.add(`theme-${theme}`);
  }, [theme]);
}
