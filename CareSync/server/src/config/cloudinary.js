import { v2 as cloudinary } from 'cloudinary';
import { env } from './env.js';
import { AppError } from '../utils/AppError.js';

export function isCloudinaryConfigured() {
  return Boolean(
    env.CLOUDINARY_CLOUD_NAME &&
    env.CLOUDINARY_API_KEY &&
    env.CLOUDINARY_API_SECRET
  );
}

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
  });
}

/**
 * Upload an image Buffer (from multer.memoryStorage) to Cloudinary.
 */
export async function uploadImageBuffer(buffer, options = {}) {
  if (!isCloudinaryConfigured()) {
    throw new AppError('Cloudinary image hosting is not configured on the server', 503);
  }
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError('Image file is required', 400);
  }

  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
  });

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: options.folder || 'medimitra',
        public_id: options.publicId,
        overwrite: true,
        invalidate: true,
        resource_type: 'image',
      },
      (error, result) => {
        if (error || !result?.secure_url) {
          reject(new AppError('Image upload to Cloudinary failed', 502));
          return;
        }
        resolve(result);
      }
    );

    uploadStream.end(buffer);
  });
}
