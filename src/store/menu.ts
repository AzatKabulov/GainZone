import { create } from 'zustand';

export interface MenuAction {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}

export type MenuSpec =
  | { kind: 'menu'; title?: string; actions: MenuAction[] }
  | { kind: 'confirm'; title: string; message: string; yes: string; destructive: boolean; onYes: () => void };

interface MenuState {
  /** The menu / confirmation on screen right now. */
  spec: MenuSpec | null;
  /** Mounted MenuHosts, the topmost screen's last: that one draws the menu. */
  hosts: string[];
  close: () => void;
}

export const useMenu = create<MenuState>((set) => ({
  spec: null,
  hosts: [],
  close: () => set({ spec: null }),
}));
