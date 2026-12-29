import { byId, isAmazonImage, removeOwnImage, uploadImage } from './admin';
import { setFieldError } from './forms';
import { storageUrl } from './env';

// Wires an ImageField.astro block. get() returns the columns to save, or an error message.
export function imageField(prefix: string) {
  const url = byId(`${prefix}-url`), file = byId(`${prefix}-file`), path = byId(`${prefix}-path`);
  const alt = byId(`${prefix}-alt`), preview = byId<HTMLImageElement>(`${prefix}-preview`);
  let saved = ''; // path stored in the database
  // Drops an unsaved upload that is being replaced; the saved one goes only after a successful save.
  const replacePath = (next: string) => { if (path.value && path.value !== saved) removeOwnImage(path.value); path.value = next; };
  const refresh = () => {
    const src = path.value ? storageUrl(path.value) : isAmazonImage(url.value) ? url.value : '';
    preview.hidden = !src;
    if (src) preview.src = src;
  };
  url.addEventListener('input', () => { if (url.value) replacePath(''); setFieldError(url, null); refresh(); });
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    setFieldError(file, 'Uploading...');
    const res = await uploadImage(f);
    file.value = '';
    setFieldError(file, res.error ?? null);
    if (res.path) { replacePath(res.path); url.value = ''; refresh(); }
  });
  byId(`${prefix}-clear`).addEventListener('click', () => { url.value = ''; replacePath(''); refresh(); });

  return {
    set(v: { url: string | null; path: string | null; alt: string | null }) {
      url.value = v.url ?? ''; path.value = saved = v.path ?? ''; alt.value = v.alt ?? ''; refresh();
    },
    // Call after the record is saved: removes the previously saved upload if it was replaced.
    async saved() { if (saved && saved !== path.value) await removeOwnImage(saved); saved = path.value; },
    // Call after the record is deleted.
    async removeAll() { await removeOwnImage(path.value); if (saved !== path.value) await removeOwnImage(saved); },
    get(): { url: string | null; path: string | null; alt: string; error?: string } {
      const u = url.value.trim();
      const bad = u && !isAmazonImage(u) ? 'Use an https link from m.media-amazon.com or images-na.ssl-images-amazon.com.' : null;
      setFieldError(url, bad);
      const hasImage = !!(path.value || u);
      const altErr = hasImage && !alt.value.trim() ? 'Describe the image for people who cannot see it.' : null;
      setFieldError(alt, altErr);
      return { url: u || null, path: path.value || null, alt: alt.value.trim(), error: bad ?? altErr ?? undefined };
    },
  };
}
