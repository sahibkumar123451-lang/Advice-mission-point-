export type AppScreen =
  | 'home'
  | 'notes-home'
  | 'pdf-notes'
  | 'photo-notes'
  | 'written-notes'
  | 'self-create-notes'
  | 'document-editor'
  | 'videos'
  | 'updates'
  | 'about'
  | 'settings'
  | 'student-profile'
  | 'terms'
  | 'privacy';

export const VALID_APP_SCREENS: readonly AppScreen[] = [
  'home',
  'notes-home',
  'pdf-notes',
  'photo-notes',
  'written-notes',
  'self-create-notes',
  'document-editor',
  'videos',
  'updates',
  'about',
  'settings',
  'student-profile',
  'terms',
  'privacy',
] as const;

export function isAppScreen(value: string | null | undefined): value is AppScreen {
  if (!value) return false;
  return (VALID_APP_SCREENS as readonly string[]).includes(value);
}

export function shouldShowBackButton(screen: AppScreen): boolean {
  return screen !== 'home';
}

export function getScreenParentFallback(screen: AppScreen): AppScreen {
  switch (screen) {
    case 'home':
      return 'home';
    case 'pdf-notes':
    case 'photo-notes':
    case 'written-notes':
    case 'self-create-notes':
      return 'notes-home';
    case 'document-editor':
      return 'self-create-notes';
    case 'notes-home':
    case 'videos':
    case 'updates':
    case 'about':
    case 'settings':
    case 'student-profile':
    case 'terms':
    case 'privacy':
    default:
      return 'home';
  }
}

export function getScreenLabel(screen: AppScreen): string {
  switch (screen) {
    case 'home':
      return 'Home';
    case 'notes-home':
      return 'Study Notes';
    case 'pdf-notes':
      return 'PDF Notes';
    case 'photo-notes':
      return 'Photo Notes';
    case 'written-notes':
      return 'Written Notes';
    case 'self-create-notes':
      return 'Self Create Notes';
    case 'document-editor':
      return 'Document Editor';
    case 'videos':
      return 'Video Classes';
    case 'updates':
      return 'Daily Updates';
    case 'about':
      return 'About Institute';
    case 'settings':
      return 'Settings';
    case 'student-profile':
      return 'Student Profile';
    case 'terms':
      return 'Terms & Conditions';
    case 'privacy':
      return 'Privacy Policy';
  }
}

export interface NavigationHistoryState {
  stack: AppScreen[];
}

export function createNavigationHistory(initialScreen: AppScreen = 'home'): NavigationHistoryState {
  if (initialScreen === 'home') {
    return { stack: ['home'] };
  }
  const parent = getScreenParentFallback(initialScreen);
  if (parent === 'home') {
    return { stack: ['home', initialScreen] };
  }
  return { stack: ['home', parent, initialScreen] };
}

export function getCurrentScreen(state: NavigationHistoryState): AppScreen {
  return state.stack[state.stack.length - 1] || 'home';
}

export function pushScreenHistory(
  state: NavigationHistoryState,
  target: AppScreen,
): NavigationHistoryState {
  const current = getCurrentScreen(state);
  if (current === target) {
    return state;
  }
  if (target === 'home') {
    return { stack: ['home'] };
  }
  return {
    stack: [...state.stack, target],
  };
}

export function popScreenHistory(state: NavigationHistoryState): {
  nextState: NavigationHistoryState;
  navigated: boolean;
} {
  if (state.stack.length <= 1) {
    const current = getCurrentScreen(state);
    if (current !== 'home') {
      const fallback = getScreenParentFallback(current);
      return {
        nextState: { stack: fallback === 'home' ? ['home'] : ['home', fallback] },
        navigated: true,
      };
    }
    return { nextState: { stack: ['home'] }, navigated: false };
  }

  return {
    nextState: { stack: state.stack.slice(0, -1) },
    navigated: true,
  };
}

export function parseScreenFromSearch(search: string): AppScreen {
  try {
    const params = new URLSearchParams(search);
    const view = params.get('view');
    if (isAppScreen(view)) {
      return view;
    }
  } catch {
    // Ignore malformed query string
  }
  return 'home';
}

export function buildUrlForScreen(screen: AppScreen, currentSearch = ''): string {
  const params = new URLSearchParams(currentSearch);
  if (screen === 'home') {
    params.delete('view');
  } else {
    params.set('view', screen);
  }
  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
}
