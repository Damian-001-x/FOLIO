// Studio artwork is served as cacheable static assets rather than embedded in the
// JavaScript bundle, keeping the initial application payload lean.
export const STUDIO_ASSETS = {
  cover: '/assets/studio-cover.webp',
  seren: '/assets/studio-seren.webp',
  voss: '/assets/studio-voss.webp',
  mirembe: '/assets/studio-mirembe.webp',
  cassian: '/assets/studio-cassian.webp',
  tamsin: '/assets/studio-tamsin.webp',
} as const;
