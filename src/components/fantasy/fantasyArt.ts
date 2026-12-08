// The fantasy UI's images: public/fantasy-ui/<name>.webp (copied by scripts/fantasy-ui-assets.mjs, which
// lists them in public/fantasy-ui/manifest.json).
export const fantasyArt = (name: string): string => `${import.meta.env.BASE_URL}fantasy-ui/${name}.webp`;
