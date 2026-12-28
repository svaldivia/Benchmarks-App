# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

### Development Commands

- **Package manager:** Yarn 4 only (version set by `packageManager` in `package.json`; the release is committed in `.yarn/releases` and selected by `.yarnrc.yml`, so a global Yarn 1 or Corepack both run it). `yarn.lock` is the single lock file (EAS infers the package manager from it); don't use npm/pnpm/bun to install. The `resolutions` pin on `lightningcss` in `package.json` is required for NativeWind and is only honored by Yarn.

- **Start the development server:**
  ```bash
  npx expo start
  ```
  This will start the Expo development server and provide options to run the app on various platforms.

- **Run on specific platforms:**
  ```bash
  # Run on iOS simulator
  yarn ios

  # Run on Android emulator
  yarn android

  # Run in web browser
  yarn web
  ```

- **Linting:**
  ```bash
  yarn lint
  ```
  This runs ESLint to check for code quality and style issues.

- **Local test data:** to run the app with test data instead of the live Firebase project, use the Firebase emulators. Steps are in `data/firebase/README.md` → "Local emulators" (seed with `node scripts/seed-emulator.mjs`; test login `test@example.com` / `password123`). Never set `EXPO_PUBLIC_FIREBASE_EMULATOR_HOST` in EAS or any build environment: it is for local runs only.

### Project Structure Overview

- **Entry Point**: `expo-router/entry` (configured in package.json)
- **Core App Structure**: Follows Expo Router's file-based routing system, with files in the `app` directory defining routes

## Code Architecture

### Routing

This project uses Expo Router with file-based routing:

- `app/_layout.tsx`: Root layout component with theme setup
- `app/(tabs)/_layout.tsx`: Tab navigation layout
- Individual screens in `app/(tabs)/` directory correspond to tab items
- Non-tab screens (like `entry-detail.tsx`) are defined at the root `app/` level
- Navigation is handled using `router.push()` from `expo-router`

### Components

The project follows a component-based architecture with:

1. **Themed Components:** 
   - `ThemedView`, `ThemedText` - Components that automatically apply theme colors
   - These use the `useThemeColor` hook to handle light/dark modes

2. **UI Components:**
   - Platform-specific components (like `IconSymbol.ios.tsx` vs `IconSymbol.tsx`)
   - Reusable UI elements like `TabBarBackground`, `ParallaxScrollView`

3. **Feature Components:**
   - Components specific to app features (like `HelloWave`, `Collapsible`)

### Data Management

- Data is stored in static objects in the `data/` directory
- TypeScript interfaces define the shape of data (e.g., `Entry`, `Exercise`)
- No complex state management libraries (Redux, MobX, etc.) are in use

### Styling

- Uses React Native's `StyleSheet` for styling
- Theme colors defined in `constants/Colors.ts`
- Responsive design patterns with Platform-specific adjustments

### TypeScript Configuration

- Uses TypeScript with strict mode enabled
- Path alias `@/*` configured for cleaner imports from project root
- Extends Expo's base TypeScript configuration

## Development Workflow

This is an Expo-based React Native application. When making changes:

1. Ensure the Expo development server is running (`npx expo start`)
2. Changes to files will automatically refresh in the development environment
3. Use appropriate platform simulators/emulators for testing
4. Platform-specific code can be created with `.ios.tsx` or `.android.tsx` extensions

## Pull requests

### Screenshots and recordings

**Never commit screenshots or recordings to this repo.** Attach them to the pull
request instead, with GitHub CLI's `--attach`:

```bash
# on an existing PR — appends to the body
gh pr edit <number> --attach './login-error.gif#The login error state'

# or when opening one
gh pr create --title "..." --body-file body.md --attach ./before.png --attach ./after.png
```

The text after `#` is alt text; without it the filename is used. If the body
already references the file by its local path, `--attach` rewrites that
reference in place instead of appending, so you can write ordinary Markdown,
preview it locally, and post it unchanged.

`--attach` needs a recent GitHub CLI: 2.108 has it, 2.89 does not. It needs push
access to the repo, and takes image and video files only.

> **From a Claude Code cloud session:** produce the recording, hand the file to
> the user, and give them the `--attach` command to run. Do not commit the file
> instead. The upload cannot work from there — the egress proxy requires JSON
> request bodies to GitHub, so a binary upload returns 415 on every CLI version.
> Don't spend time retrying it.