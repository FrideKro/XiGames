import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type GameCatalogItem } from '../../lib/api';

export function useRoomCatalog() {
  const [games, setGames] = useState<GameCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const pending = useRef(false);
  const failed = useRef(false);

  const load = useCallback(async () => {
    if (pending.current) return;
    pending.current = true;
    setLoading(true);
    try {
      const result = await api.getGames();
      failed.current = !result.games.length;
      setGames(result.games);
    } catch {
      failed.current = true;
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }, []);

  const recover = useCallback(() => {
    if (failed.current) void load();
  }, [load]);

  useEffect(() => {
    void load();
    window.addEventListener('online', recover);
    return () => window.removeEventListener('online', recover);
  }, [load, recover]);

  return { games, loading, load, recover };
}
