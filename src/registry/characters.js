/**
 * Character registry mapping character IDs to their cut-out manifest JSON
 * and optional per-character asset metadata.
 */
import anyaManifest from '../../public/assets/characters/anya/anya_parts.json';

export const CharacterRegistry = new Map([
  [
    'anya',
    {
      id: 'anya',
      displayName: anyaManifest.meta?.character || 'Anya',
      manifest: anyaManifest,
    },
  ],
]);

/**
 * Retrieve a registered character entry by id (falls back to 'anya').
 * @param {string} id
 */
export function getCharacterDefinition(id = 'anya') {
  return CharacterRegistry.get(id) || CharacterRegistry.get('anya');
}

/**
 * Register a new playable or NPC character manifest at runtime or boot.
 * @param {string} id
 * @param {object} manifest
 */
export function registerCharacter(id, manifest) {
  CharacterRegistry.set(id, {
    id,
    displayName: manifest.meta?.displayName || id,
    manifest,
  });
}
