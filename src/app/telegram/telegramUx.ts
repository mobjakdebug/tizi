export function shouldSendOnEnter(event: {
  key: string;
  shiftKey: boolean;
  isComposing: boolean;
  keyCode?: number;
}): boolean {
  return event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229;
}

export function isNearTimelineBottom(
  scrollHeight: number,
  scrollTop: number,
  clientHeight: number
): boolean {
  return scrollHeight - scrollTop - clientHeight < 160;
}
