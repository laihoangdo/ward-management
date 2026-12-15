/**
 * Re-encodes an image as a JPEG data URL whose long side is at most `maxSide` (never enlarged), keeping the aspect ratio.
 * Runs on the device only.
 */
export function resizeImage(dataUrl: string, maxSide: number, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      if (!width || !height) {
        reject(Error('Không đọc được ảnh.'));
        return;
      }
      const scale = Math.min(1, maxSide / Math.max(width, height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext('2d');
      if (!context) {
        reject(Error('Thiết bị không xử lý được ảnh.'));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    image.onerror = () => reject(Error('Không đọc được ảnh.'));
    image.src = dataUrl;
  });
}
