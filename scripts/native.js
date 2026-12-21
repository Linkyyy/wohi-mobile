import { Capacitor, CapacitorHttp, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Clipboard } from '@capacitor/clipboard';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export const native = Capacitor.isNativePlatform();

export async function request(url, options) {
  if (!native) return fetch(url, { ...options, credentials: 'include' });
  const { method = 'GET', headers = {}, body } = options;
  const response = await CapacitorHttp.request({
    url, method, headers, data: body ? JSON.parse(body) : undefined,
    // URLSession uses connectTimeout for the entire request, including online lookups.
    connectTimeout: Capacitor.getPlatform() === 'ios' ? 30000 : 8000,
    readTimeout: 30000, disableRedirects: true,
    responseType: method === 'HEAD' ? 'text' : 'json'
  });
  const empty = method === 'HEAD' || [204, 205, 304].includes(response.status);
  return new Response(empty ? null : JSON.stringify(response.data), {
    status: response.status, headers: { 'Content-Type': 'application/json' }
  });
}

export function copyText(string) {
  return native ? Clipboard.write({ string }) : navigator.clipboard.writeText(string);
}

export async function shareBackup(blob, filename) {
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  // Use a cache URI instead of requesting access to the user's storage.
  const { uri } = await Filesystem.writeFile({
    path: 'exports/' + filename, directory: Directory.Cache, recursive: true, data
  });
  await Share.share({ files: [uri], title: 'Wohi 生词本' });
}

export function setupDevice(closeSearch) {
  if (!native) return;
  const setBars = () => SystemBars.setStyle({
    style: document.documentElement.dataset.theme === 'night' ? SystemBarsStyle.Dark : SystemBarsStyle.Light
  });
  setBars();
  document.addEventListener('woji-theme-change', setBars);
  if (Capacitor.getPlatform() === 'android') {
    App.addListener('backButton', ({ canGoBack }) => {
      const dialog = document.activeElement?.closest('dialog[open]') ?? document.querySelector('dialog[open]');
      const menu = document.querySelector('.collection-actions[open]');
      if (dialog) dialog.close();
      else if (menu) menu.open = false;
      else if (document.body.dataset.searchActive === 'true') closeSearch();
      else if (canGoBack) history.back();
      else App.exitApp();
    });
  }
}
