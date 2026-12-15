import axios from 'axios';

/** A field photo of a saved building (3D field map). Image bytes are read through `contentUrl`, never embedded. */
export interface BuildingPhoto {
  id: string;
  takenAt: string;
  useAsFacade: boolean;
  lat: number | null;
  lon: number | null;
  hasRectified: boolean;
  createdBy: string | null;
}

/** An inspection photo of a household linked to the building; `url` is its permission-checked endpoint. */
export interface BuildingHouseholdPhoto {
  householdId: number;
  id: string;
  url: string;
  caption: string;
  category: string;
  timestamp: string;
}

export interface BuildingPhotoListing {
  photos: BuildingPhoto[];
  householdPhotos: BuildingHouseholdPhoto[];
}

export interface BuildingPhotoUpload {
  full: string;
  thumb: string;
  lat?: number;
  lon?: number;
  householdId?: number;
}

export type BuildingPhotoVariant = 'full' | 'thumb' | 'rectified';

export interface FacadePhotoRef {
  buildingId: string;
  photoId: string;
  variant: BuildingPhotoVariant;
}

const ROOT = '/api/gis/field-buildings';
const photosUrl = (buildingId: string) => `${ROOT}/${encodeURIComponent(buildingId)}/photos`;
const photoUrl = (buildingId: string, photoId: string) => `${photosUrl(buildingId)}/${encodeURIComponent(photoId)}`;

export const buildingPhotoService = {
  async list(buildingId: string, signal?: AbortSignal): Promise<BuildingPhotoListing> {
    const { data } = await axios.get<Partial<BuildingPhotoListing>>(photosUrl(buildingId), { signal });
    return {
      photos: Array.isArray(data?.photos) ? data.photos : [],
      householdPhotos: Array.isArray(data?.householdPhotos) ? data.householdPhotos : [],
    };
  },
  async upload(buildingId: string, upload: BuildingPhotoUpload): Promise<BuildingPhoto> {
    const { data } = await axios.post<BuildingPhoto>(photosUrl(buildingId), upload);
    return data;
  },
  async setFacade(buildingId: string, photoId: string): Promise<BuildingPhoto> {
    const { data } = await axios.patch<BuildingPhoto>(photoUrl(buildingId, photoId), { useAsFacade: true });
    return data;
  },
  async remove(buildingId: string, photoId: string): Promise<void> {
    await axios.delete(photoUrl(buildingId, photoId));
  },
  async saveRectified(buildingId: string, photoId: string, image: string): Promise<BuildingPhoto> {
    const { data } = await axios.put<BuildingPhoto>(`${photoUrl(buildingId, photoId)}/rectified`, { image });
    return data;
  },
  contentUrl(buildingId: string, photoId: string, variant: BuildingPhotoVariant = 'full'): string {
    return `${photoUrl(buildingId, photoId)}/content?variant=${variant}`;
  },
  async facadePhotos(signal?: AbortSignal): Promise<FacadePhotoRef[]> {
    const { data } = await axios.get<FacadePhotoRef[]>(`${ROOT}/facade-photos`, { signal });
    return Array.isArray(data) ? data : [];
  },
};
