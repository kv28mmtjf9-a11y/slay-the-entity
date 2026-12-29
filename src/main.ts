import { AssetManager } from './core/AssetManager';
import gameDataJson from './data/characters_and_cards.json';
import './styles.css';
import type { GameData } from './types';
import { SanctumStage } from './ui/SanctumStage';

async function bootstrap(): Promise<void> {
  const root = document.getElementById('app');
  if (!root) {
    throw new Error('Missing #app mount node');
  }

  const assetManager = new AssetManager();
  await assetManager.init('./assets/asset_manifest.json');

  const gameData = gameDataJson as unknown as GameData;
  new SanctumStage(root, gameData, assetManager);

  assetManager.startClock();
}

void bootstrap();
