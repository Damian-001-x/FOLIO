/**
 * Client-side HTML5 Canvas color palette, lighting temperature, and mood extractor.
 * Runs instantaneously with zero API keys so every uploaded photo immediately enriches a character dossier.
 */

export interface PhotoAnalysis {
  palette: string[]; // 5 dominant hex colors
  lightingMood: string;
  warmth: 'warm' | 'cool' | 'balanced';
  contrast: 'high-key' | 'balanced' | 'chiaroscuro';
  aspectLabel: string;
  avgBrightness: number; // 0..255
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function colorDist(a: number[], b: number[]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export async function analyzePhotoOnCanvas(dataUrl: string): Promise<PhotoAnalysis> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = 96;
        const h = Math.max(1, Math.round((img.height / Math.max(1, img.width)) * w));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.drawImage(img, 0, 0, w, h);
        const { data } = ctx.getImageData(0, 0, w, h);

        // Bucket colors by coarse RGB quantization
        const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();
        let sumBright = 0;
        let sumWarm = 0;
        let darkPixels = 0;
        let lightPixels = 0;
        let total = 0;

        for (let i = 0; i < data.length; i += 4) {
          const alpha = data[i + 3];
          if (alpha < 120) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const bright = 0.299 * r + 0.587 * g + 0.114 * b;
          sumBright += bright;
          sumWarm += r - b;
          if (bright < 64) darkPixels++;
          if (bright > 192) lightPixels++;
          total++;

          const kr = Math.floor(r / 32) * 32;
          const kg = Math.floor(g / 32) * 32;
          const kb = Math.floor(b / 32) * 32;
          const key = `${kr},${kg},${kb}`;
          const cur = buckets.get(key) || { r: 0, g: 0, b: 0, count: 0 };
          cur.r += r;
          cur.g += g;
          cur.b += b;
          cur.count += 1;
          buckets.set(key, cur);
        }

        const sorted = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
        const picked: number[][] = [];
        for (const bk of sorted) {
          const avg = [bk.r / bk.count, bk.g / bk.count, bk.b / bk.count];
          if (picked.every((p) => colorDist(p, avg) > 44)) {
            picked.push(avg);
          }
          if (picked.length === 5) break;
        }
        const fallbacks = [
          [43, 58, 66],
          [126, 90, 60],
          [201, 162, 91],
          [217, 203, 181],
          [154, 52, 45],
        ];
        while (picked.length < 5) picked.push(fallbacks[picked.length]);

        const avgBrightness = total ? sumBright / total : 128;
        const avgWarm = total ? sumWarm / total : 0;
        const warmth: PhotoAnalysis['warmth'] = avgWarm > 14 ? 'warm' : avgWarm < -10 ? 'cool' : 'balanced';
        const contrastRatio = total ? (darkPixels + lightPixels) / total : 0.3;
        const contrast: PhotoAnalysis['contrast'] =
          avgBrightness < 96 || (darkPixels / Math.max(1, total) > 0.38)
            ? 'chiaroscuro'
            : avgBrightness > 175
            ? 'high-key'
            : 'balanced';

        const lightingMood =
          contrast === 'chiaroscuro' && warmth === 'warm'
            ? 'Amber candlelight & deep shadow chiaroscuro'
            : contrast === 'chiaroscuro' && warmth === 'cool'
            ? 'Moody nocturnal rim-light & slate twilight'
            : warmth === 'warm'
            ? 'Golden-hour editorial warmth with soft highlights'
            : warmth === 'cool'
            ? 'Crisp overcast silver-blue studio daylight'
            : 'Balanced gallery daylight with natural skin tones';

        const ratio = img.width / Math.max(1, img.height);
        const aspectLabel = ratio > 1.2 ? 'Landscape plate' : ratio < 0.85 ? 'Portrait plate (2:3 / 3:4)' : 'Square editorial frame';

        resolve({
          palette: picked.map((p) => rgbToHex(p[0], p[1], p[2])),
          lightingMood,
          warmth,
          contrast,
          aspectLabel,
          avgBrightness: Math.round(avgBrightness),
        });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Could not decode uploaded image.'));
    img.src = dataUrl;
  });
}

/** Downscales large photos client-side so Vercel payloads & localStorage stay snappy (<250 KB). */
export async function compressUploadedImage(file: File, maxDim = 900, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas context unavailable'));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Failed to load image file.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}
