import manifest from '../locales/manifest.json' with { type: 'json' };

export const defaultLanguage = manifest.defaultLanguage;
export const languages = Object.freeze(manifest.languages.map(language => Object.freeze(language)));

export function isSupportedLanguage(language) {
  return languages.some(item => item.code === language);
}

export function normalizeLanguage(language) {
  if (typeof language !== 'string') return defaultLanguage;
  const code = language.replaceAll('_', '-').toLowerCase();
  const exact = languages.find(item => item.code.toLowerCase() === code);
  const base = languages.find(item => item.code.toLowerCase() === code.split('-')[0]);
  return exact?.code || base?.code || defaultLanguage;
}
