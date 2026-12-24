import { playSaveErrorSound, playSaveSuccessSound } from './soundFeedback';

export type SaveFeedbackType = 'success' | 'error';

export interface SaveFeedbackEvent {
  id: string;
  type: SaveFeedbackType;
  title: string;
  message: string;
  createdAt: number;
  mutationPath?: string;
}

type FeedbackListener = (event: SaveFeedbackEvent) => void;

const listeners = new Set<FeedbackListener>();

export function emitSaveFeedback(
  type: SaveFeedbackType,
  message: string,
  options?: { title?: string; playSound?: boolean; mutationPath?: string }
): void {
  const shouldPlay = options?.playSound !== false;
  if (shouldPlay) {
    if (type === 'success') playSaveSuccessSound();
    else playSaveErrorSound();
  }

  const event: SaveFeedbackEvent = {
    id: `fb-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    type,
    title: options?.title || (type === 'success' ? 'تم الحفظ الفوري بنجاح' : 'تعذر حفظ البيانات'),
    message,
    createdAt: Date.now(),
    mutationPath: options?.mutationPath,
  };

  for (const listener of listeners) {
    listener(event);
  }
}

export function subscribeSaveFeedback(listener: FeedbackListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
