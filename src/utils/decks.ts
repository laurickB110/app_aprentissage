export const SYSTEM_INBOX_NAME = 'Inbox';

export function displayDeckName(name: string, translate: (key: string) => string): string {
  return name === SYSTEM_INBOX_NAME ? translate('common.inbox') : name;
}

