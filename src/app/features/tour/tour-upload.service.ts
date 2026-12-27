import { Injectable, inject } from '@angular/core';
import { FileService } from '@wawjs/ngx-bos';

/** Cloudflare container of the site's files (it.webart.work, /api/cloudflare). */
export const TOUR_CONTAINER = 'Neryxomka';

/** The panorama is sent as base64 JSON; the API takes bodies up to 10 MB, so stay well under it. */
const MAX_DATA_URL = 8.5 * 1024 * 1024;
const MAX_WIDTH = 6144;
const THUMB_WIDTH = 480;

export interface PreparedPanorama {
	full: string;
	thumb: string;
	width: number;
	height: number;
	/** the photo is not 2:1 (it will look stretched) */
	notEquirect: boolean;
}

/**
 * Turns a photo into a WebP panorama small enough for the upload (at most 6144 x 3072) and a 480 px
 * thumbnail, then uploads both to Cloudflare through the site API.
 */
@Injectable({ providedIn: 'root' })
export class TourUploadService {
	private readonly _files = inject(FileService);

	async prepare(file: File): Promise<PreparedPanorama> {
		if (!file.type.startsWith('image/')) throw new Error('Це не зображення.');
		const bitmap = await createImageBitmap(file);
		try {
			const ratio = bitmap.width / bitmap.height;
			let width = Math.min(bitmap.width, MAX_WIDTH);
			let quality = 0.85;
			let full = this._encode(bitmap, width, quality);

			// shrink until the base64 fits the API body limit
			while (full.length > MAX_DATA_URL && width > 1024) {
				if (quality > 0.7) quality -= 0.08;
				else width = Math.round(width * 0.8);
				full = this._encode(bitmap, width, quality);
			}
			if (full.length > MAX_DATA_URL) throw new Error('Панорама завелика навіть після стиснення.');

			return {
				full,
				thumb: this._encode(bitmap, Math.min(THUMB_WIDTH, bitmap.width), 0.75),
				width: bitmap.width,
				height: bitmap.height,
				notEquirect: Math.abs(ratio - 2) > 0.05,
			};
		} finally {
			bitmap.close();
		}
	}

	/** Uploads a data URL and returns its public URL. */
	async upload(dataUrl: string, name: string): Promise<string> {
		const url = await this._files.uploadBase64(dataUrl, TOUR_CONTAINER, name);
		if (!url) throw new Error('Не вдалося завантажити файл.');
		return url;
	}

	private _encode(bitmap: ImageBitmap, width: number, quality: number): string {
		const height = Math.round((width * bitmap.height) / bitmap.width);
		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;
		const ctx = canvas.getContext('2d');
		if (!ctx) throw new Error('Canvas недоступний.');
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(bitmap, 0, 0, width, height);
		const webp = canvas.toDataURL('image/webp', quality);
		// browsers without WebP encoding fall back to PNG: use JPEG then
		return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', quality);
	}
}
