import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GAME_LIST, getGameModule } from '@xigames/games';
import type { PlayerPublic, RoomPublicSnapshot } from '@xigames/shared';
import { ScreenGameStage } from './ScreenGameStage';

const PLAYERS: PlayerPublic[] = [
  {
    id: 'p1',
    userId: null,
    name: '甲',
    avatar: '🦊',
    isAdmin: true,
    isGuest: true,
    ready: true,
    online: true,
    joinedAt: 1000
  },
  {
    id: 'p2',
    userId: null,
    name: '乙',
    avatar: '🐼',
    isAdmin: false,
    isGuest: true,
    ready: true,
    online: true,
    joinedAt: 1001
  },
  {
    id: 'p3',
    userId: null,
    name: '丙',
    avatar: '🐸',
    isAdmin: false,
    isGuest: true,
    ready: true,
    online: true,
    joinedAt: 1002
  },
  {
    id: 'p4',
    userId: null,
    name: '丁',
    avatar: '🦁',
    isAdmin: false,
    isGuest: true,
    ready: true,
    online: true,
    joinedAt: 1003
  }
];

describe('ScreenGameStage 全 14 款公屏大屏视图渲染与防窥保护', () => {
  for (const meta of GAME_LIST) {
    it(`${meta.name} (${meta.id}) 公屏脱敏状态渲染正常`, () => {
      const mod = getGameModule(meta.id);
      const config = mod.configSchema.parse(mod.defaultConfig);
      const serverState = mod.createInitialState({
        players: PLAYERS.map((p) => ({
          id: p.id,
          name: p.name,
          avatar: p.avatar,
          isAdmin: p.isAdmin
        })),
        config,
        now: 1_750_000_000_000
      });
      const projected = mod.projectState(serverState, '__public_screen__');

      const snapshot: RoomPublicSnapshot = {
        roomId: 'rm_screen_test',
        title: '客厅电视聚会局',
        phase: 'playing',
        locked: false,
        hasPassword: false,
        entryPolicy: 'guest',
        ownerUserId: 'usr_root_admin',
        ownerName: '房主',
        gameId: meta.id,
        gameConfig: config as Record<string, unknown>,
        players: PLAYERS,
        selfPlayerId: '',
        isSelfAdmin: false,
        isPublicScreen: true,
        screenCount: 1,
        gameState: projected,
        createdAt: 1000,
        updatedAt: 1000
      };

      const { unmount } = render(<ScreenGameStage snapshot={snapshot} />);

      if (meta.id === 'taboo-head') {
        expect(screen.getByText(/防窥保护已开启/)).toBeInTheDocument();
      } else if (meta.id === 'secret-missions') {
        expect(screen.getByText(/任务内容已隐藏/)).toBeInTheDocument();
      } else {
        expect(document.body.textContent?.length).toBeGreaterThan(0);
      }

      unmount();
    });
  }
});
