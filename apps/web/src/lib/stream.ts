export interface ActiveStreamState {
  streamId: string;
  label?: string;
  text: string;
  status: 'start' | 'delta' | 'done';
}

export type StreamListener = (next: ActiveStreamState | null) => void;
export type StreamSubscriber = (listener: StreamListener) => () => void;
