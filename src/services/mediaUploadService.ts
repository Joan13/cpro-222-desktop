import { getDb } from '../db/client';
import apiClient from './api';

/**
 * Uploads one or more images for a business article via `/yambi/API/upload_item_image`
 * (matching Yambi Mobile `EditBusinessItem.tsx`) and persists the updated image list in `assemble.db`.
 */
export const uploadArticleImages = async (params: {
  itemId: string;
  existingImages: string;
  files: File[];
}): Promise<{ ok: boolean; itemImages: string; message?: string }> => {
  let latestImages = params.existingImages || '';

  for (let i = 0; i < params.files.length; i++) {
    const file = params.files[i];
    const formData = new FormData();
    formData.append('assemble', params.itemId);
    formData.append('item_images', latestImages);
    formData.append(
      'image',
      file,
      `${Date.now()}-${i}-${Math.round(Math.random() * 1e9)}item.jpg`
    );

    try {
      const res = await apiClient.post('/yambi/API/upload_item_image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 30000,
      });
      if (res.data?.message === '1' && res.data?.item_images) {
        latestImages = String(res.data.item_images);
      } else {
        return {
          ok: false,
          itemImages: latestImages,
          message: String(res.data?.message || 'Upload failed'),
        };
      }
    } catch (err) {
      return {
        ok: false,
        itemImages: latestImages,
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }

  const db = await getDb();
  if (db && latestImages) {
    await db.execute(
      `UPDATE business_articles SET item_image = $1, updatedAt = $2 WHERE _id = $3`,
      [latestImages, new Date().toISOString(), params.itemId]
    );
  }

  return { ok: true, itemImages: latestImages };
};

/**
 * Uploads a business logo via `/yambi/API/upload_business_logo`
 * (matching Yambi Mobile `EditBusiness.tsx`) and updates `assemble.db`.
 */
export const uploadBusinessLogo = async (params: {
  businessId: string;
  existingLogo: string;
  file: File;
}): Promise<{ ok: boolean; logo: string; message?: string }> => {
  const formData = new FormData();
  formData.append('assemble', params.businessId);
  formData.append('business_profile', params.existingLogo || '');
  formData.append(
    'image',
    params.file,
    `${Date.now()}-logo.jpg`
  );

  try {
    const res = await apiClient.post('/yambi/API/upload_business_logo', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 30000,
    });
    if (res.data?.message === '1' && res.data?.business_profile) {
      const newLogo = String(res.data.business_profile);
      const db = await getDb();
      if (db) {
        await db.execute(
          `UPDATE businesses SET business_logo = $1, updatedAt = $2 WHERE _id = $3`,
          [newLogo, new Date().toISOString(), params.businessId]
        );
      }
      return { ok: true, logo: newLogo };
    }
    return {
      ok: false,
      logo: params.existingLogo,
      message: String(res.data?.message || 'Upload failed'),
    };
  } catch (err) {
    return {
      ok: false,
      logo: params.existingLogo,
      message: err instanceof Error ? err.message : String(err),
    };
  }
};
