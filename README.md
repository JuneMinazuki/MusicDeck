<img width="2000" height="750" alt="MusicDeck" src="https://github.com/user-attachments/assets/366ce820-6150-46e6-825f-a9f20b22ef0b" />

--- 

## Download

[![Windows](https://img.shields.io/badge/-Windows_x64-blue.svg?style=for-the-badge&logo=windows)](https://github.com/JuneMinazuki/MusicDeck/releases/latest/download/MusicDeck-Windows-x64.exe)
[![macOS](https://img.shields.io/badge/-macOS_Apple_Silicon-lightblue.svg?style=for-the-badge&logo=apple)](https://github.com/JuneMinazuki/MusicDeck/releases/latest/download/MusicDeck-macOS-aarch64.dmg)
[![Linux](https://img.shields.io/badge/-Linux_x64-darkslategray.svg?style=for-the-badge&logo=linux)](https://github.com/JuneMinazuki/MusicDeck/releases/latest/download/MusicDeck-Linux-x64.AppImage)

> [!NOTE]
> Looking for an older version or other executable bundles (`.deb` or `.rpm`)? Browse all assets on the [Releases page](https://github.com/JuneMinazuki/MusicDeck/releases).

## Features

- **Unified Track Library**: Centralize your local audio files in a single tab with drag-and-drop import, flexible import modes, and missing-file detection.
- **Queue Management**: Dedicated queue tab with drag-and-drop reordering and customizable queue behavior.
- **Full Playback Controls**: Responsive media player with audio analysis and configurable playback settings.
- **Playlist Export & Import**: Save and load your workspace and track lists using `.mdeck` files.

## Tech Stack

- **Frontend**: [Vue 3](https://vuejs.org/), [TypeScript](https://www.typescriptlang.org/), [Tailwind CSS v4](https://tailwindcss.com/), [Vite](https://vite.dev/)
- **Backend / Desktop**: [Tauri v2](https://v2.tauri.app/) (Rust)

## Development

### Prerequisites

- [Node.js](https://nodejs.org/) (v22 recommended)
- [Rust](https://www.rust-lang.org/tools/install) (stable toolchain)
- Tauri v2 system dependencies for your OS (see the [Tauri Prerequisites](https://v2.tauri.app/start/prerequisites/) guide)

### Setup & Run

```bash
# Install dependencies
npm install

# Start the development server and Tauri window
npm run tauri dev
```

### Build

```bash
# Build the frontend and package the Tauri application
npm run tauri build
```

## License

This project is licensed under the [GNU General Public License v3.0](LICENSE).
