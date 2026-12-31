import type { User } from 'firebase/auth';

// Website only (see session.ts). The native apps keep their login in
// AsyncStorage, which nothing splits or clears.

export async function restoreSession(): Promise<void> {}

export async function saveSession(_user: User): Promise<void> {}

export async function endSession(): Promise<void> {}

export function watchSessionActivity(): () => void {
  return () => {};
}
