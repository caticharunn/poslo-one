import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';

// Isto kao shrinkImage na webu: najduža strana do maxSide px, oblik slike ostaje isti, JPG (kao rezerva na webu).
export type Picked = { uri: string; name: string; type: string };

async function shrink(asset: ImagePicker.ImagePickerAsset, maxSide: number): Promise<Picked> {
  const w = asset.width || 1600;
  const h = asset.height || 1200;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const actions = scale < 1 ? [{ resize: w >= h ? { width: Math.round(w * scale) } : { height: Math.round(h * scale) } }] : [];
  const out = await ImageManipulator.manipulateAsync(asset.uri, actions, { compress: 0.86, format: ImageManipulator.SaveFormat.JPEG });
  return { uri: out.uri, name: 'photo.jpg', type: 'image/jpeg' };
}

export async function pickImages({ multiple = false, maxSide = 1920, limit = 50 } = {}): Promise<Picked[]> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: multiple, selectionLimit: multiple ? limit : 1, quality: 1 });
  if (res.canceled || !res.assets?.length) return [];
  const out: Picked[] = [];
  for (const a of res.assets) out.push(await shrink(a, maxSide));
  return out;
}
