const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const Upload = require('../model/upload');
const { fail } = require('./smartBioService');

function available() {
  return Boolean(process.env.HF_TOKEN && /^[\w.-]+\/[\w.-]+$/.test(process.env.HF_DATASET_REPO || '')) || (process.env.NODE_ENV !== 'production' && process.env.BIO_MEDIA_DRIVER === 'local');
}
async function storeImage(file, ownerId) {
  if (!available()) fail(503, 'MEDIA_UNAVAILABLE', 'Configure persistent image storage before uploading. You can also use an existing public image URL.');
  if (!file?.buffer?.length) fail(400, 'FILE_REQUIRED', 'Choose an image file.');
  const head = file.buffer.subarray(0, 12);
  const isImage = head.subarray(0, 3).equals(Buffer.from([255, 216, 255])) || head.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) || /^GIF8[79]a$/.test(head.subarray(0, 6).toString('ascii')) || (head.subarray(0, 4).toString('ascii') === 'RIFF' && head.subarray(8, 12).toString('ascii') === 'WEBP');
  if (!isImage) fail(400, 'INVALID_IMAGE', 'The file contents are not a supported image.');
  let buffer;
  try {
    const sharp = require('sharp');
    const instance = sharp(file.buffer, { limitInputPixels: 20000000, animated: false });
    const metadata = await instance.metadata();
    if (!['jpeg', 'png', 'webp', 'gif'].includes(metadata.format)) fail(400, 'INVALID_IMAGE', 'Only JPEG, PNG, WebP, or GIF images are supported.');
    buffer = await instance.rotate().resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  } catch (error) {
    if (error.code === 'INVALID_IMAGE') throw error;
    fail(400, 'INVALID_IMAGE', 'The image could not be decoded, or exceeds 20 megapixels. Choose a smaller valid image.');
  }
  const filename = `${crypto.randomUUID()}.webp`;
  const remotePath = `smart-bio/${ownerId}/${filename}`;
  let url;
  if (process.env.HF_TOKEN && process.env.HF_DATASET_REPO) {
    try {
      const { uploadFile } = require('@huggingface/hub');
      await uploadFile({ repo: { type: 'dataset', name: process.env.HF_DATASET_REPO }, accessToken: process.env.HF_TOKEN, abortSignal: AbortSignal.timeout(25000), file: { path: remotePath, content: new Blob([buffer], { type: 'image/webp' }) } });
    } catch { fail(502, 'UPLOAD_FAILED', 'Image storage did not accept the upload. Please try again.'); }
    url = `https://huggingface.co/datasets/${process.env.HF_DATASET_REPO}/resolve/main/${remotePath}`;
  } else {
    if (process.env.NODE_ENV === 'production') fail(503, 'MEDIA_UNAVAILABLE', 'Persistent image storage is required in production.');
    const directory = path.join(__dirname, '../uploads/bio');
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(path.join(directory, filename), buffer, { flag: 'wx' });
    url = `/bio-media/${filename}`;
  }
  await Upload.create({ userId: ownerId, filename, hfPath: url.startsWith('/bio-media/') ? `local-bio/${filename}` : remotePath, url, mimetype: 'image/webp', size: buffer.length, folder: 'smart-bio' });
  return { url, size: buffer.length, mimetype: 'image/webp' };
}
module.exports = { available, storeImage };
