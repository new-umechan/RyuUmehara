import path from 'node:path';

export const imageType = name => ({
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.mp4': 'video/mp4', '.webm': 'video/webm'
})[path.extname(name).toLowerCase()];
export const isNote = name => /\.md$/i.test(name);
export const isPublicDocument = name => /^publish\/(articles|notes)\//.test(name) && isNote(name);
const encode = name => name.split('/').map(encodeURIComponent).join('/');
export const docURL = name => `/doc/${encode(name)}/`;
export const assetURL = name => `/media/${encode(name)}`;
