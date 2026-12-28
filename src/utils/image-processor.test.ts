import { describe, it, expect } from 'vitest';
import {
  readFileAsDataUrl,
  compressAndResizeImage,
  compressImageForStorage,
  isQuotaExceededError,
  MAX_STORAGE_IMAGE_BYTES,
} from './image-processor';

describe('image-processor - Compresión y redimensionamiento de imágenes', () => {
  it('readFileAsDataUrl lee un archivo y retorna un data URL válido', async () => {
    const file = new File(['fake-image-bytes'], 'botella.jpg', { type: 'image/jpeg' });
    const dataUrl = await readFileAsDataUrl(file);

    expect(dataUrl).toContain('data:image/jpeg;base64,');
  });

  it('rechaza archivos que no son imágenes o tienen formato no compatible', async () => {
    const textFile = new File(['texto plano'], 'nota.txt', { type: 'text/plain' });
    await expect(compressAndResizeImage(textFile)).rejects.toThrow(
      'Formato de imagen no compatible. Usá JPEG, PNG o WebP.'
    );

    const gifFile = new File(['GIF89a'], 'anim.gif', { type: 'image/gif' });
    await expect(compressAndResizeImage(gifFile)).rejects.toThrow(
      'Formato de imagen no compatible. Usá JPEG, PNG o WebP.'
    );

    const svgFile = new File(['<svg></svg>'], 'icono.svg', { type: 'image/svg+xml' });
    await expect(compressImageForStorage(svgFile)).rejects.toThrow(
      'Formato de imagen no compatible. Usá JPEG, PNG o WebP.'
    );
  });

  it('procesa y devuelve base64Data, mimeType y dataUrl para JPEG, PNG y WebP', async () => {
    for (const [name, type] of [
      ['gin.jpg', 'image/jpeg'],
      ['gin.png', 'image/png'],
      ['gin.webp', 'image/webp'],
    ] as const) {
      const file = new File(['fake-image-bytes'], name, { type });
      const processed = await compressImageForStorage(file);

      expect(processed).toBeDefined();
      expect(typeof processed.base64Data).toBe('string');
      expect(processed.mimeType).toBe(type);
      expect(processed.dataUrl).toContain(`data:${type};base64,`);
      expect(processed.originalSize).toBe(file.size);
    }
  });

  it('rechaza imágenes cuyo Data URL supera el límite de almacenamiento configurado', async () => {
    const oversized = new Uint8Array(MAX_STORAGE_IMAGE_BYTES);
    const bigFile = new File([oversized], 'enorme.jpg', { type: 'image/jpeg' });
    await expect(compressImageForStorage(bigFile)).rejects.toThrow(
      'La imagen supera el tamaño máximo permitido (~250 KB) incluso comprimida. Probá con otra foto.'
    );
  });

  it('detecta correctamente errores QuotaExceededError', () => {
    const quotaErr = new DOMException('Quota exceeded', 'QuotaExceededError');
    expect(isQuotaExceededError(quotaErr)).toBe(true);
    expect(isQuotaExceededError({ name: 'NS_ERROR_DOM_QUOTA_REACHED' })).toBe(true);
    expect(isQuotaExceededError({ code: 22 })).toBe(true);
    expect(isQuotaExceededError(new Error('Network error'))).toBe(false);
    expect(isQuotaExceededError(null)).toBe(false);
  });
});
