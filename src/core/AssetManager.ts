import type {
  AssetCounts,
  AssetManifest,
  ManifestAssetEntry,
  ResolvedAsset
} from '../types';
import { createComicPlaceholderUrl } from '../ui/ComicPlaceholders';

type AssetListener = (counts: AssetCounts) => void;
type FrameListener = (frame: number) => void;

const DEFAULT_MANIFEST_PATH = './assets/asset_manifest.json';

export class AssetManager {
  private manifest: AssetManifest | null = null;
  private assets = new Map<string, ResolvedAsset>();
  private optionalUrls = new Map<string, string | null>();
  private forcePlaceholder = false;
  private listeners = new Set<AssetListener>();
  private frameListeners = new Set<FrameListener>();
  private rafId: number | null = null;
  private lastFrame = -1;
  private breathingFps = 12;

  async init(manifestUrl: string = DEFAULT_MANIFEST_PATH): Promise<AssetCounts> {
    try {
      const bustUrl = `${manifestUrl}?v=${Date.now()}`;
      const res = await fetch(bustUrl, { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} loading manifest`);
      }
      const data = (await res.json()) as AssetManifest;
      this.manifest = data;
      this.breathingFps = data.stage?.breathingFps || 12;
      return await this.loadAllAssets(false);
    } catch {
      this.manifest = null;
      return this.getCounts();
    }
  }

  private async loadAllAssets(bustCache: boolean): Promise<AssetCounts> {
    if (!this.manifest) {
      return this.getCounts();
    }
    const entries = Object.entries(this.manifest.assets);
    const stamp = bustCache ? `?v=${Date.now()}` : '';

    for (const [key, entry] of entries) {
      const existing = this.assets.get(key);
      const placeholderUrl = existing?.placeholderUrl ?? createComicPlaceholderUrl(key, entry);
      this.assets.set(key, {
        key,
        entry,
        status: existing?.status === 'loaded' && !bustCache ? 'loaded' : 'loading',
        realUrl: existing?.realUrl ?? null,
        placeholderUrl
      });
    }

    await Promise.all([
      ...entries.map(([key, entry]) => this.probeSingleAsset(key, entry, stamp)),
      this.probeOptionalAsset('./assets/kaneki/cutin.png', stamp)
    ]);

    const counts = this.getCounts();
    this.emitChange();
    return counts;
  }

  private probeOptionalAsset(relativeUrl: string, cacheSuffix: string): Promise<void> {
    const targetUrl = `${relativeUrl}${cacheSuffix}`;
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = (): void => {
        if (img.naturalWidth > 0) this.optionalUrls.set(relativeUrl, targetUrl);
        else this.optionalUrls.set(relativeUrl, null);
        resolve();
      };
      img.onerror = (): void => {
        this.optionalUrls.set(relativeUrl, null);
        resolve();
      };
      img.src = targetUrl;
    });
  }

  private probeSingleAsset(
    key: string,
    entry: ManifestAssetEntry,
    cacheSuffix: string
  ): Promise<void> {
    const relativeUrl = entry.path.startsWith('./') ? entry.path : `./${entry.path}`;
    const targetUrl = `${relativeUrl}${cacheSuffix}`;
    const placeholderUrl =
      this.assets.get(key)?.placeholderUrl ?? createComicPlaceholderUrl(key, entry);

    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';

      const finishPlaceholder = (reason: string): void => {
        this.assets.set(key, {
          key,
          entry,
          status: 'placeholder',
          realUrl: null,
          placeholderUrl,
          errorMessage: reason
        });
        resolve();
      };

      img.onload = (): void => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          this.assets.set(key, {
            key,
            entry,
            status: 'loaded',
            realUrl: targetUrl,
            placeholderUrl
          });
          resolve();
        } else {
          finishPlaceholder('Empty image dimensions');
        }
      };

      img.onerror = (): void => {
        finishPlaceholder(`Missing PNG: ${relativeUrl}`);
      };

      img.src = targetUrl;
    });
  }

  async rescanAssets(): Promise<AssetCounts> {
    return await this.loadAllAssets(true);
  }

  setForcePlaceholder(force: boolean): void {
    this.forcePlaceholder = force;
    this.emitChange();
  }

  isForcePlaceholder(): boolean {
    return this.forcePlaceholder;
  }

  getOptionalUrl(relativeUrl: string): string | null {
    if (this.forcePlaceholder) return null;
    return this.optionalUrls.get(relativeUrl) ?? null;
  }

  getAsset(key: string): ResolvedAsset | undefined {
    return this.assets.get(key);
  }

  getAssetUrl(key: string): string {
    const record = this.assets.get(key);
    if (!record) return '';
    if (!this.forcePlaceholder && record.status === 'loaded' && record.realUrl) {
      return record.realUrl;
    }
    return record.placeholderUrl;
  }

  isRealPngLoaded(key: string): boolean {
    const record = this.assets.get(key);
    return Boolean(record && record.status === 'loaded' && record.realUrl);
  }

  getCounts(): AssetCounts {
    let loaded = 0;
    let placeholder = 0;
    for (const record of this.assets.values()) {
      if (record.status === 'loaded') loaded += 1;
      else placeholder += 1;
    }
    return {
      loaded,
      placeholder,
      total: this.assets.size
    };
  }

  onChange(listener: AssetListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitChange(): void {
    const counts = this.getCounts();
    for (const listener of this.listeners) {
      listener(counts);
    }
  }

  subscribeFrame(listener: FrameListener): () => void {
    this.frameListeners.add(listener);
    if (this.lastFrame >= 0) listener(this.lastFrame);
    return () => {
      this.frameListeners.delete(listener);
    };
  }

  startClock(): void {
    if (this.rafId !== null) return;
    const stepMs = 1000 / this.breathingFps;

    const tick = (): void => {
      const frame = Math.floor(performance.now() / stepMs) % 12;
      if (frame !== this.lastFrame) {
        this.lastFrame = frame;
        for (const listener of this.frameListeners) {
          listener(frame);
        }
      }
      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  stopClock(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
