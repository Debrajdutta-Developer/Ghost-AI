import type { MediaModelDescriptor, MediaType } from './media-contract.ts';

export class MediaModelRegistry {
  private readonly models = new Map<string, MediaModelDescriptor>();

  constructor(models: readonly MediaModelDescriptor[]) {
    for (const model of models) {
      if (!/^[a-z0-9][a-z0-9._/-]{1,127}$/i.test(model.id) ||
          !['image','video','music'].includes(model.mediaType) ||
          typeof model.provider !== 'string' || !model.provider.trim() ||
          typeof model.revision !== 'string' || !model.revision.trim() ||
          typeof model.licenseId !== 'string' || !model.licenseId.trim() ||
          typeof model.commercialUseAllowed !== 'boolean' || typeof model.enabled !== 'boolean' ||
          !/^https:\/\//i.test(model.licenseEvidenceUrl) ||
          this.models.has(model.id)) {
        throw new Error('invalid_media_model_registry');
      }
      this.models.set(model.id, Object.freeze({ ...model }));
    }
  }

  getEnabled(id: string, mediaType?: MediaType): MediaModelDescriptor | null {
    const model = this.models.get(id);
    if (!model || !model.enabled || !model.commercialUseAllowed ||
        (mediaType && model.mediaType !== mediaType)) return null;
    return model;
  }

  listEnabled(mediaType?: MediaType): MediaModelDescriptor[] {
    return [...this.models.values()].filter((model) =>
      model.enabled && model.commercialUseAllowed && (!mediaType || model.mediaType === mediaType),
    );
  }
}

export function parseMediaModelRegistry(raw: string | undefined): MediaModelRegistry {
  if (!raw) return new MediaModelRegistry([]);
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error('invalid_media_model_registry'); }
  if (!Array.isArray(parsed) || parsed.length > 200) throw new Error('invalid_media_model_registry');
  return new MediaModelRegistry(parsed as MediaModelDescriptor[]);
}
