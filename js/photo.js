// Photo preuve : prise avec l'appareil photo, réduite à 1600 px et recompressée dans le téléphone avant l'envoi.

/** Ouvre l'appareil photo (ou la photothèque). → Promise<File | null> */
export function choisirPhoto() {
  return new Promise((resoudre) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.setAttribute('capture', 'environment');
    input.className = 'cache-fichier';
    let fini = false;
    const fin = (f) => { if (fini) return; fini = true; input.remove(); resoudre(f); };
    input.addEventListener('change', () => fin(input.files?.[0] || null));
    input.addEventListener('cancel', () => fin(null));
    document.body.append(input);
    input.click();
  });
}

async function decoder(fichier) {
  try {
    return await createImageBitmap(fichier, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(fichier);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/** Réduit l'image (jamais agrandie) et la réencode en JPEG. → Promise<Blob> */
export async function compresser(fichier, cote = 1600, qualite = 0.8) {
  const image = await decoder(fichier);
  const l = image.width, h = image.height;
  const k = Math.min(1, cote / Math.max(l, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(l * k);
  canvas.height = Math.round(h * k);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close?.();
  return new Promise((resoudre, rejeter) => canvas.toBlob((b) => (b ? resoudre(b) : rejeter(new Error('Image illisible'))), 'image/jpeg', qualite));
}
