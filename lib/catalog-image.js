export async function prepareCatalogImage(file, limit = 8) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > limit * 1024 * 1024) {
    throw new Error(limit + ' MB gacha JPG, PNG yoki WebP rasm tanlang.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const image = canvas.toDataURL('image/webp', .78);
    if (image.length > 350000) throw new Error('Rasm hajmi katta. Kichikroq rasm tanlang.');
    return image;
  } finally {
    bitmap.close();
  }
}

