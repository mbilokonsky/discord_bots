import https from 'https';
import { URL } from 'url';

export class ImageProcessor {
    private static readonly MAX_SIZE_MB = 10;
    private static readonly SUPPORTED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/heic'];

    /**
     * Downloads an image from a URL and converts it to a base64 string.
     * @param url The URL of the image to download.
     * @returns A promise that resolves to an object containing the base64 string and mime type.
     */
    static async processImage(url: string): Promise<{ base64: string; mimeType: string }> {
        return new Promise((resolve, reject) => {
            const parsedUrl = new URL(url);

            https.get(url, (res) => {
                if (res.statusCode !== 200) {
                    reject(new Error(`Failed to download image: Status Code ${res.statusCode}`));
                    return;
                }

                const mimeType = res.headers['content-type'];
                if (!mimeType || !this.SUPPORTED_TYPES.includes(mimeType)) {
                    reject(new Error(`Unsupported image type: ${mimeType}. Supported types: ${this.SUPPORTED_TYPES.join(', ')}`));
                    return;
                }

                const contentLength = res.headers['content-length'];
                if (contentLength && parseInt(contentLength) > this.MAX_SIZE_MB * 1024 * 1024) {
                    reject(new Error(`Image too large. Max size is ${this.MAX_SIZE_MB}MB`));
                    return;
                }

                const chunks: Buffer[] = [];
                res.on('data', (chunk) => chunks.push(chunk));
                res.on('end', () => {
                    const buffer = Buffer.concat(chunks);

                    if (buffer.length > this.MAX_SIZE_MB * 1024 * 1024) {
                        reject(new Error(`Image too large. Max size is ${this.MAX_SIZE_MB}MB`));
                        return;
                    }

                    const base64 = buffer.toString('base64');
                    resolve({ base64, mimeType });
                });
                res.on('error', (err) => reject(err));
            }).on('error', (err) => reject(err));
        });
    }
}
