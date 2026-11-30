import { create } from 'zustand';

export interface MenuAction {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}

export type MenuSpec =
  | { kind: 'menu'; title?: string; actions: MenuAction[] }
  | { kind: 'confirm'; title: string; message: string; yes: string; destructive: boolean; onYes: () => void };

/** The menu / confirmation sheet currently on screen (drawn by MenuHost). */
export const useMenu = create<{ spec: MenuSpec | null; close: () => void }>((set) => ({
  spec: null,
  close: () => set({ spec: null }),
}));
