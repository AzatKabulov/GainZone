import { useMenu, type MenuAction } from '@/store/menu';

export type { MenuAction };

/** A list of actions in an in-app bottom sheet (see MenuHost). */
export function openMenu(title: string | undefined, actions: MenuAction[]) {
  useMenu.setState({ spec: { kind: 'menu', title, actions } });
}

/** Yes / no question in the same sheet style. */
export function confirm(title: string, message: string, yes: string, onYes: () => void, destructive = true) {
  useMenu.setState({ spec: { kind: 'confirm', title, message, yes, destructive, onYes } });
}
