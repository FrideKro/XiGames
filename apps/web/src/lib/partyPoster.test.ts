import { describe, expect, it, vi } from 'vitest';
import { renderPartyPosterDataUrl } from './partyPoster';

describe('partyPoster 暖木风聚会战报海报导出', () => {
  it('在 Canvas 2D 可用时安全渲染长昵称与缺头像并导出 PNG DataURL', () => {
    const fillText = vi.fn();
    const mockCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      fillText
    };
    const origCreateElement = document.createElement.bind(document);
    const spy = vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      if (tagName === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => mockCtx,
          toDataURL: () => 'data:image/png;base64,MOCKPNG'
        } as unknown as HTMLCanvasElement;
      }
      return origCreateElement(tagName);
    });

    try {
      const url = renderPartyPosterDataUrl({
        title: '这是一个非常非常非常非常长的聚会标题需要截断展示',
        playerCount: 8,
        matchCount: 5,
        sessionDurationSec: 5400,
        awards: [
          {
            id: 'party-mvp',
            title: '本场 MVP',
            emoji: '🏆',
            description: '胜率最高',
            metricLabel: '胜率 80%（4/5 局）',
            holders: [
              {
                participantKey: 'seat:1',
                userId: null,
                nickname: '超级无敌非常长的测试玩家昵称',
                avatar: '',
                isGuest: true
              }
            ]
          }
        ],
        summary: {
          source: 'template',
          headline: '今晚战况火热',
          paragraphs: ['8 人连玩 5 局，欢声笑语不断。'],
          generatedAt: Date.now()
        }
      });

      expect(url).toBe('data:image/png;base64,MOCKPNG');
      // 缺头像自动兜底 🦊 且长昵称被截断带省略号
      const renderedTexts = fillText.mock.calls.map((c) => String(c[0]));
      expect(renderedTexts.some((t) => t.includes('🦊'))).toBe(true);
      expect(renderedTexts.some((t) => t.includes('…'))).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });
});
